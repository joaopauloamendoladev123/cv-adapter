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

const api: typeof chrome = (globalThis as any).browser ?? chrome;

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
  if (msg?.type !== "adapt") return;
  (async () => {
    let cv = await store.getCv();
    // CV guardado na conta mas ainda não neste navegador (ex.: clicou no botão da página antes de abrir o popup).
    if (!cv && (await store.getSettings()).providerId === "cloud") {
      try { cv = (await cloud.getCv()).cv ?? undefined; if (cv) await store.setCv(cv); } catch { /* segue */ }
    }
    if (!cv) throw Object.assign(new Error(t("Cadastre seu CV nas opções da extensão primeiro.")), { code: "no_cv" });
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
        try { const cv = await store.getCv(); if (cv) preview = (await cloud.preview(cv, msg.job)).preview; } catch { /* sem prévia */ }
      }
      sendResponse({ ok: false, error: String(e?.message ?? e), code, preview });
    });
  return true; // resposta assíncrona
});
