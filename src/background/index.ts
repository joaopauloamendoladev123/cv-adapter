// Service worker (Chrome) / event page (Firefox). Orquestra a adaptação fora da página da vaga,
// para que a chave de API nunca fique exposta ao conteúdo do site.
import { adaptCv } from "../core/adapt";
import { cloud, CloudError } from "../core/cloud/api";
import { findByJob, makeEntry } from "../core/history";
import { structureCv } from "../core/import/structure";
import { createProvider } from "../core/llm/registry";
import { store } from "../core/storage/store";
import type { JobPosting } from "../core/types";
import { lang, t } from "../i18n";
import { currentSession } from "../core/cloud/auth";
import { analyzeLocal } from "../core/ats/local-analysis";
import { syncExtraSites } from "../core/extra-sites";
import { sourceOf } from "../core/sources";
import type { CV } from "../core/types";

const api: typeof chrome = (globalThis as any).browser ?? chrome;

/** CV deste navegador; se não houver, o guardado na conta. */
async function loadCv(): Promise<CV | undefined> {
  let cv = await store.getCv();
  if (!cv && (await store.getSettings()).providerId === "cloud" && (await currentSession())) {
    try { cv = (await cloud.getCv()).cv ?? undefined; if (cv) await store.setCv(cv); } catch { /* segue */ }
  }
  return cv ?? undefined;
}

async function requireCv(): Promise<CV> {
  const cv = await loadCv();
  if (cv) return cv;
  if ((await store.getSettings()).providerId === "cloud" && !(await currentSession())) throw Object.assign(new Error(t("Faça login nas opções da extensão.")), { code: "login" });
  throw Object.assign(new Error(t("Cadastre seu CV nas opções da extensão primeiro.")), { code: "no_cv" });
}

// Menu do botão direito: vale para qualquer site, com o texto que o usuário selecionou.
const MENU = "cva-selection";
function setupMenu() {
  try {
    api.contextMenus.removeAll(() => api.contextMenus.create({ id: MENU, title: t("Analisar esta vaga com o CV Adapter"), contexts: ["selection"] }));
  } catch { /* navegador sem menus */ }
}
api.runtime.onInstalled?.addListener(() => { setupMenu(); syncExtraSites().catch(() => {}); });
api.runtime.onStartup?.addListener(() => { setupMenu(); syncExtraSites().catch(() => {}); });
api.permissions?.onRemoved?.addListener(() => { syncExtraSites().catch(() => {}); });

api.contextMenus?.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== MENU || !tab?.id) return;
  // Relê a seleção na página para manter as quebras de linha (selectionText vem numa linha só).
  let text = String(info.selectionText ?? "");
  try {
    const [r] = await api.scripting.executeScript({ target: { tabId: tab.id }, func: () => String(getSelection() ?? "") });
    if (String(r?.result ?? "").trim().length >= text.trim().length) text = String(r.result);
  } catch { /* página protegida */ }
  text = text.trim();
  if (text.length < 80) return;
  const job: JobPosting = { source: sourceOf(tab.url ?? ""), url: tab.url ?? "", title: (tab.title ?? t("Vaga")).slice(0, 140), description: text };
  try {
    await api.scripting.executeScript({ target: { tabId: tab.id }, files: ["content/generic.js"] });
    await api.tabs.sendMessage(tab.id, { type: "analyzeSelection", job });
  } catch {
    // Página onde não dá para mostrar o cartão (ex.: PDF, loja de extensões): abre o popup com a vaga.
    await store.setLastJob(job);
    await Promise.resolve((api.action as any)?.openPopup?.()).catch(() => {});
  }
});


api.runtime.onMessage.addListener((msg: any, _sender: unknown, sendResponse: (r: unknown) => void) => {
  if (msg?.type === "importCv") {
    (async () => {
      const settings = await store.getSettings();
      if (settings.providerId === "cloud") return (await cloud.importCv(String(msg.text ?? ""))).cv;
      return structureCv(String(msg.text ?? ""), createProvider(settings));
    })()
      .then((cv) => sendResponse({ ok: true, cv }))
      .catch((e) => sendResponse({ ok: false, error: String(e?.message ?? e) }));
    return true;
  }
  if (msg?.type === "credits") {
    cloud.credits().then((r) => sendResponse({ ok: true, balance: r.balance, unlimited: !!r.unlimited, serverVersion: r.serverVersion })).catch((e) => sendResponse({ ok: false, error: String(e?.message ?? e) }));
    return true;
  }
  // Pedidos do botão dentro da página da vaga (content scripts não abrem abas sozinhos).
  if (msg?.type === "openPreview") {
    api.tabs.create({ url: api.runtime.getURL(`preview/preview.html${msg.id ? `?id=${encodeURIComponent(String(msg.id))}` : ""}`) });
    sendResponse({ ok: true });
    return;
  }
  if (msg?.type === "openOptions") {
    api.tabs.create({ url: api.runtime.getURL(`options/options.html${msg.hash ? `#${encodeURIComponent(String(msg.hash))}` : ""}`) });
    sendResponse({ ok: true });
    return;
  }
  if (msg?.type === "openPopupOrOptions") {
    Promise.resolve((api.action as any)?.openPopup?.())
      .catch(() => api.tabs.create({ url: api.runtime.getURL("options/options.html#historico") }))
      .finally(() => sendResponse({ ok: true }));
    return true;
  }
  if (msg?.type === "findSaved") {
    store.getHistory().then((h) => sendResponse({ ok: true, id: findByJob(h, String(msg.url ?? ""))?.id })).catch(() => sendResponse({ ok: false }));
    return true;
  }
  // Análise ATS grátis e ilimitada: roda aqui mesmo, sem IA e sem gastar crédito.
  if (msg?.type === "analyze") {
    requireCv()
      .then((cv) => sendResponse({ ok: true, analysis: analyzeLocal(cv, msg.job as JobPosting) }))
      .catch((e) => sendResponse({ ok: false, error: String(e?.message ?? e), code: e?.code }));
    return true;
  }
  if (msg?.type !== "adapt") return;
  (async () => {
    const cv = await requireCv();
    const job = msg.job as JobPosting;
    const settings = await store.getSettings();
    if (settings.providerId === "cloud" && !(await currentSession())) throw Object.assign(new Error(t("Faça login nas opções da extensão.")), { code: "login" });
    let result, balance: number | null | undefined, unlimited = false, historyId: string | undefined;
    if (settings.providerId === "cloud") {
      const r = await cloud.adapt(cv, job, lang());
      ({ result, balance, historyId } = r);
      unlimited = !!r.unlimited;
    }
    else result = await adaptCv(cv, job, createProvider(settings), lang());
    const entry = makeEntry(historyId ?? `local-${Date.now()}`, job, result);
    await store.setLastJob(job);
    await store.setLastResult(result);
    await store.addHistory(entry);
    return { result, balance, unlimited, entry };
  })()
    .then(({ result, balance, unlimited, entry }) => sendResponse({ ok: true, result, balance, unlimited, entry }))
    .catch(async (e) => {
      const code = e instanceof CloudError ? e.code : (e as any)?.code;
      // Sem créditos: mostra de graça quanto o CV atual pontua nesta vaga, para o usuário ver o que ganha comprando.
      let preview;
      if (code === "no_credits") {
        try { const cv = await store.getCv(); if (cv) preview = analyzeLocal(cv, msg.job); } catch { /* sem prévia */ }
      }
      sendResponse({ ok: false, error: String(e?.message ?? e), code, preview });
    });
  return true; // resposta assíncrona
});
