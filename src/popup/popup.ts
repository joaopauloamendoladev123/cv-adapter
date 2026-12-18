import { CLOUD_CONFIGURED, EDITION } from "../config";
import { cloud } from "../core/cloud/api";
import { currentSession } from "../core/cloud/auth";
import { findByJob, jobKey } from "../core/history";
import { store } from "../core/storage/store";
import { analyzeLocal } from "../core/ats/local-analysis";
import type { AdaptationResult, CV, HistoryEntry, JobPosting } from "../core/types";
import { APP_VERSION } from "../version";
import { locale, plural, t, translateDom } from "../i18n";
import { SOURCE_LABEL, sourceOf } from "../core/sources";

const api: typeof chrome = (globalThis as any).browser ?? chrome;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
let job: JobPosting | undefined;
let result: AdaptationResult | undefined;
let entryId: string | undefined;
let cvCache: CV | undefined;

const CONTENT_SCRIPTS: [RegExp, string][] = [
  [/^https:\/\/www\.linkedin\.com\//, "content/linkedin.js"],
  [/^https:\/\/[^/]+\.gupy\.io\//, "content/gupy.js"],
  // Demais sites de vagas: o leitor genérico entra só quando o usuário abre o popup (permissão activeTab, sem aviso extra).
  [/^https?:\/\//, "content/generic.js"],
];

/** Pede a vaga ao content script; se a aba foi aberta antes da instalação, injeta o script e tenta de novo. */
async function extractFromTab(tab: chrome.tabs.Tab): Promise<any> {
  try {
    return await api.tabs.sendMessage(tab.id!, { type: "extractJob" });
  } catch {
    const file = CONTENT_SCRIPTS.find(([re]) => re.test(tab.url ?? ""))?.[1];
    if (!file) throw new Error("Site não suportado");
    await api.scripting.executeScript({ target: { tabId: tab.id! }, files: [file] });
    return await api.tabs.sendMessage(tab.id!, { type: "extractJob" });
  }
}

/** Plano C: o usuário seleciona o texto da vaga na página e a extensão usa a seleção. */
async function jobFromSelection(tab: chrome.tabs.Tab): Promise<JobPosting | undefined> {
  const [res] = await api.scripting.executeScript({ target: { tabId: tab.id! }, func: () => String(getSelection() ?? "") });
  const text = String(res?.result ?? "").trim();
  if (text.length < 100) return undefined;
  return { source: sourceOf(tab.url ?? ""), url: tab.url ?? "", title: tab.title ?? t("Vaga"), description: text };
}

function showJob(j: JobPosting, fromSelection = false) {
  job = j;
  $("jobEmpty").hidden = true;
  $("jobInfo").hidden = false;
  $("source").textContent = SOURCE_LABEL[j.source] ?? (j.source === "other" ? hostLabel(j.url) : j.source);
  $("selectionTag").hidden = !fromSelection;
  $("jobTitle").textContent = j.title;
  $("jobMeta").textContent = [j.company, j.location].filter(Boolean).join(" · ");
  $("desc").textContent = j.description;
  refreshAdaptButton();
  showAnalysis();
  restoreSaved(j).catch(() => {});
}

const hostLabel = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return t("Vaga"); } };

const chip = (text: string, cls = "") => Object.assign(document.createElement("span"), { className: `chip ${cls}`.trim(), textContent: text });

/** Análise ATS local: aparece assim que há vaga e CV, sem gastar crédito nem chamar a IA. */
function showAnalysis() {
  if (!job || !cvCache || result) return;
  const a = analyzeLocal(cvCache, job);
  if (!a.total) return;
  const s = a.before.score;
  $("anScore").textContent = String(s);
  $("anLevel").className = `pill ${s >= 70 ? "pill-ok" : s >= 40 ? "pill-mid" : "pill-low"}`;
  $("anLevel").textContent = s >= 70 ? t("Boa aderência") : s >= 40 ? t("Aderência média") : t("Aderência baixa");
  $("anBar").style.width = `${s}%`;
  $("anCoverage").textContent = t("Seu CV cobre {a} de {total} termos que o ATS procura nesta vaga.", { a: a.before.matched.length, total: a.total });
  $("anReq").replaceChildren(...a.missingRequired.map((m) => chip(m, "chip-miss")));
  $("anReqBox").hidden = !a.missingRequired.length;
  const others = a.before.missing.filter((m) => !a.missingRequired.includes(m));
  $("anOpt").replaceChildren(...others.map((m) => chip(m)));
  $("anOptBox").hidden = !others.length;
  $("anHave").replaceChildren(...a.before.matched.map((m) => chip(m, "chip-have")));
  $("anHaveBox").hidden = !a.before.matched.length;
  $("analysis").hidden = false;
}

/** Se o usuário já adaptou o CV para esta vaga, mostra o resultado guardado em vez de pedir outro. */
async function restoreSaved(j: JobPosting) {
  let e = findByJob(await store.getHistory(), j.url);
  if (!e && CLOUD_CONFIGURED && (await currentSession())) {
    const { items } = await cloud.history();
    const hit = items.find((x) => jobKey(x.job.url) === jobKey(j.url));
    if (hit) { e = (await cloud.historyItem(hit.id)).item; await store.addHistory(e); }
  }
  if (e?.result && job === j && !result) showResult(e);
}

const fmtDate = (iso: string) => new Date(iso).toLocaleString(locale(), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

let ready = { cv: false, login: true };
function refreshAdaptButton() {
  $<HTMLButtonElement>("adapt").disabled = !(job && ready.cv && ready.login);
}

function showCredits(r: { balance?: number | null; unlimited?: boolean }) {
  const el = $("credits");
  el.hidden = false;
  if (r.unlimited) { el.className = "pill pill-brand"; el.textContent = t("Ilimitado"); return; }
  const n = r.balance ?? 0;
  el.className = n > 0 ? "pill pill-ok" : "pill pill-muted";
  el.textContent = plural(n, "{n} crédito", "{n} créditos");
}

function versionCheck(server?: string) {
  if (!server || server === APP_VERSION) return;
  $("verWarn").hidden = false;
  $("verWarn").textContent = `Versões diferentes: extensão ${APP_VERSION}, servidor ${server}. Rode "npm run deploy" e recarregue a extensão.`;
}

async function checkSetup() {
  let [cv, settings] = await Promise.all([store.getCv(), store.getSettings()]);
  if (settings.providerId === "cloud" && CLOUD_CONFIGURED) {
    const s = await currentSession();
    ready.login = !!s;
    $("noLogin").hidden = ready.login;
    // Sem CV neste navegador: tenta o que está guardado na conta.
    if (s && !cv) {
      try { const r = await cloud.getCv(); if (r.cv) { cv = r.cv; await store.setCv(r.cv); } } catch { /* segue sem */ }
    }
    if (s) api.runtime.sendMessage({ type: "credits" }).then((r: any) => { if (r?.ok) { showCredits(r); versionCheck(r.serverVersion); } }).catch(() => {});
  }
  ready.cv = !!cv;
  cvCache = cv ?? undefined;
  $("noCv").hidden = ready.cv;
  refreshAdaptButton();
  showAnalysis();
}

async function init() {
  checkSetup();
  const [tab] = await api.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;
  try {
    const r: any = await extractFromTab(tab);
    if (!r?.ok) throw new Error(r?.error);
    showJob(r.job as JobPosting);
    return;
  } catch (e) {
    const msg = (e as Error).message;
    if (msg && msg !== "Site não suportado" && !/Cannot access|Cannot be scripted|chrome:|extensions gallery/i.test(msg)) $("jobHelp").textContent = t("Não consegui ler esta vaga automaticamente ({msg}). Selecione o texto da descrição na página e abra a extensão de novo.", { msg });
  }
  // Leitura automática falhou: oferece usar o texto selecionado na página.
  try {
    const sel = await jobFromSelection(tab);
    if (sel) { showJob(sel, true); return; }
  } catch {
    /* página onde não podemos injetar (ex.: chrome://) */
  }
  // Vaga enviada pelo menu do botão direito numa página onde o cartão não pôde aparecer.
  const last = await store.getLastJob();
  if (last && last.url === tab.url) showJob(last, true);
}

function setBusy(busy: boolean, label: string) {
  $<HTMLButtonElement>("adapt").disabled = busy;
  $("adaptSpin").hidden = !busy;
  $("adaptHint").hidden = !busy;
  $("adaptLabel").textContent = label;
}

$("adapt").addEventListener("click", async () => {
  $("error").textContent = "";
  setBusy(true, t("Adaptando seu CV…"));
  const r: any = await api.runtime.sendMessage({ type: "adapt", job });
  setBusy(false, t("Adaptar novamente"));
  if (!r?.ok) {
    if (r?.code === "no_credits") {
      $("adaptLabel").textContent = t("Adaptar meu CV para esta vaga");
      const buy = (e: Event) => { e.preventDefault(); api.tabs.create({ url: api.runtime.getURL("options/options.html#packs") }); };
      $("error").textContent = t("Seus créditos acabaram. A análise continua grátis; para a reescrita, compre um pacote.") + " ";
      const a = document.createElement("a");
      a.href = "#"; a.textContent = t("Comprar mais adaptações");
      a.addEventListener("click", buy);
      $("error").append(a);
    } else $("error").textContent = r?.error ?? t("Erro desconhecido");
    return;
  }
  if (r.unlimited || typeof r.balance === "number") showCredits(r);
  showResult(r.entry as HistoryEntry);
});

function showResult(e: HistoryEntry) {
  result = e.result!;
  entryId = e.id;
  $("savedAt").textContent = t("Gerado em {date} · guardado no seu histórico", { date: fmtDate(e.at) });
  $("adaptLabel").textContent = t("Adaptar novamente");
  const { before, after } = result;
  $("before").textContent = `${before.score}`;
  $("after").textContent = `${after.score}`;
  const d = after.score - before.score;
  $("delta").textContent = d > 0 ? t("+{n} pontos", { n: d }) : d === 0 ? t("sem mudança") : t("{n} pontos", { n: d });
  $("delta").className = d > 0 ? "pill pill-ok" : "pill pill-muted";
  $("barBefore").style.width = `${Math.min(before.score, after.score)}%`;
  $("barAfter").style.width = `${after.score}%`;
  const total = after.matched.length + after.missing.length;
  $("coverage").textContent = t("Seu CV agora cobre {a} de {total} termos que o ATS procura nesta vaga (antes: {b}).", { a: after.matched.length, total, b: before.matched.length });
  $("format").textContent = result.format === "europass" ? t("Formato Europass") : t("Formato ATS padrão");
  $("missing").replaceChildren(...after.missing.map((m) => Object.assign(document.createElement("span"), { className: "chip", textContent: m })));
  $("missingBox").hidden = after.missing.length === 0;
  $("notes").replaceChildren(...result.notes.map((n) => Object.assign(document.createElement("li"), { textContent: n })));
  $("result").hidden = false;
  $("analysis").hidden = true;
  $("adaptCost").hidden = true;
}

$("open").addEventListener("click", () => {
  if (result) api.tabs.create({ url: api.runtime.getURL(`preview/preview.html${entryId ? `?id=${encodeURIComponent(entryId)}` : ""}`) });
});
$("history").addEventListener("click", (e) => {
  e.preventDefault();
  api.tabs.create({ url: api.runtime.getURL("options/options.html#historico") });
});

for (const id of ["options", "goCv", "goLogin"]) {
  $(id).addEventListener("click", (e) => {
    e.preventDefault();
    api.runtime.openOptionsPage();
  });
}

translateDom();
$("ver").textContent = `v${APP_VERSION}`;
init();

// Deixa impossível confundir a versão de teste com a de produção.
if (EDITION === "dev") {
  const b = document.createElement("div");
  b.className = "dev-banner";
  b.textContent = "VERSÃO DE TESTE (desenvolvimento): não usa sua conta. Para produção: npm run build ou npm run deploy.";
  document.body.prepend(b);
}
