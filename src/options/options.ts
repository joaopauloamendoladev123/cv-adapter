import { CLOUD_CONFIGURED, EDITION } from "../config";
import { disableExtraSites, enableExtraSites, grantedExtraSites } from "../core/extra-sites";
import { cloud } from "../core/cloud/api";
import { currentSession, signIn, signOut } from "../core/cloud/auth";
import { extractText } from "../core/import/extract";
import { PROVIDERS } from "../core/llm/registry";
import { brl, PACKS } from "../core/packs";
import { SITE_URL } from "../core/site";
import { store } from "../core/storage/store";
import type { CV, HistoryEntry } from "../core/types";
import { APP_VERSION } from "../version";
import { locale, plural, t, translateDom } from "../i18n";

const api: typeof chrome = (globalThis as any).browser ?? chrome;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const providerSel = $<HTMLSelectElement>("provider");

const HINTS: Record<string, string> = {
  anthropic: "Crie a chave em platform.claude.com (Console da Anthropic). O modelo padrão é claude-sonnet-5-5.",
  openai: "Crie a chave em platform.openai.com e informe o nome do modelo que quer usar.",
  ollama: 'Instale o Ollama, baixe um modelo (ollama pull <modelo>) e inicie com OLLAMA_ORIGINS="chrome-extension://*,moz-extension://*".',
  mock: "Não usa IA: só acrescenta as palavras-chave ausentes, para testar o fluxo.",
  cloud: t("Entre com sua conta Google. Você ganha 1 adaptação grátis; depois, compre pacotes de créditos."),
};

for (const p of PROVIDERS) providerSel.append(new Option(p.label, p.id));

function refreshFields() {
  const info = PROVIDERS.find((p) => p.id === providerSel.value)!;
  $("providerCard").hidden = EDITION === "cloud";
  $("keyRow").hidden = !info.needsKey;
  $("urlRow").hidden = info.id !== "ollama";
  $("modelRow").hidden = info.id === "cloud" || info.id === "mock";
  const showAccount = CLOUD_CONFIGURED && info.id === "cloud";
  $("accountCard").hidden = !showAccount;
  $("cvStepN").textContent = showAccount ? "2" : "1";
  if (showAccount) refreshAccount(); else $("accountChip").hidden = true;
  $<HTMLInputElement>("model").placeholder = info.defaultModel ?? (info.id === "mock" ? "não se aplica" : "obrigatório");
  $<HTMLInputElement>("baseUrl").placeholder = info.defaultBaseUrl ?? "";
  $("hint").textContent = HINTS[info.id] ?? "";
}
providerSel.addEventListener("change", refreshFields);

/** Conta em nuvem ativa (login feito e provedor "cloud")? */
async function cloudActive(): Promise<boolean> {
  return CLOUD_CONFIGURED && (await store.getSettings()).providerId === "cloud" && !!(await currentSession());
}

/** Sincroniza o CV com a conta: traz do servidor se não há CV local; envia se o servidor ainda não tem. */
async function syncCv() {
  if (!(await cloudActive())) return;
  try {
    const local = await store.getCv();
    const { cv: remote } = await cloud.getCv();
    if (!local && remote) {
      await store.setCv(remote);
      $<HTMLTextAreaElement>("cv").value = JSON.stringify(remote, null, 2);
      showCv(remote);
    } else if (local && !remote) await cloud.saveCv(local);
  } catch (e) { console.warn("sync do CV falhou", e); }
}

/** Grava o CV no navegador e, com login, também na conta. */
async function persistCv(cv: CV) {
  await store.setCv(cv);
  showCv(cv);
  if (await cloudActive()) await cloud.saveCv(cv);
}

async function refreshAccount() {
  $("accountMsg").textContent = "";
  const s = await currentSession();
  $("loggedOut").hidden = !!s;
  $("loggedIn").hidden = !s;
  $("accountChip").hidden = !s;
  if (!s) return;
  const email = s.email ?? "";
  $("avatar").textContent = email.slice(0, 1) || "?";
  $("chipEmail").textContent = email;
  $("chipCredits").textContent = "…";
  const r: any = await api.runtime.sendMessage({ type: "credits" });
  if (!r?.ok) {
    $("balanceNum").textContent = "–";
    $("chipCredits").hidden = true;
    $("accountMsg").textContent = t("Não consegui consultar seus créditos: {msg}", { msg: r?.error ?? t("erro desconhecido") });
    return;
  }
  $("chipCredits").hidden = false;
  $("verLine").textContent = t("Extensão v{a} · servidor v{b}", { a: APP_VERSION, b: r.serverVersion ?? "?" });
  const mismatch = r.serverVersion && r.serverVersion !== APP_VERSION;
  $("verWarn").hidden = !mismatch;
  if (mismatch) $("verWarn").textContent = `Versões diferentes: extensão ${APP_VERSION}, servidor ${r.serverVersion}. Rode "npm run deploy" e recarregue a extensão.`;
  if (r.unlimited) {
    $("balanceNum").textContent = t("Ilimitadas");
    $("chipCredits").textContent = t("Ilimitado");
    $("balanceNote").textContent = t("Conta de administrador.");
  } else {
    $("balanceNum").textContent = String(r.balance);
    $("chipCredits").textContent = plural(r.balance, "{n} crédito", "{n} créditos");
    $("balanceNote").textContent = r.balance > 0 ? t("Cada adaptação usa 1 crédito. Se der erro, o crédito volta.") : t("Seus créditos acabaram. Escolha um pacote abaixo.");
  }
  $("buyBox").hidden = !!r.unlimited;
  $("adminCard").hidden = !r.unlimited;
  if (r.unlimited) loadAdmin();
}

const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });
function kpi(k: string, v: string, sub = "") {
  const d = document.createElement("div"); d.className = "kpi";
  d.append(Object.assign(document.createElement("span"), { className: "k", textContent: k }), Object.assign(document.createElement("span"), { className: "v", textContent: v }), Object.assign(document.createElement("span"), { className: "s", textContent: sub }));
  return d;
}
async function loadAdmin() {
  $("adminStatus").textContent = "Carregando…";
  try {
    const s = await cloud.adminStats(Number($<HTMLSelectElement>("adminDays").value));
    $("adminStatus").textContent = "";
    const a = s.adaptations;
    const total = a.ok + a.failed;
    const perAdapt = a.ok ? a.costUsd / a.ok : 0;
    $("adminKpis").replaceChildren(
      kpi("Receita", brl(s.sales.revenue), `${s.sales.count} ${s.sales.count === 1 ? "venda" : "vendas"} · ${s.sales.credits} créditos`),
      kpi("Adaptações", String(a.ok), total ? `${Math.round((a.failed / total) * 100)}% com erro (${a.failed})` : "nenhuma ainda"),
      kpi("Custo de IA", usd(a.costUsd), a.ok ? `${usd(perAdapt)} por adaptação` : ""),
      kpi("Usuários", String(s.users.total), `${s.users.new} novos no período`),
    );
    const max = Math.max(1, ...s.perDay.map((d) => d.ok + d.failed));
    $("adminChart").replaceChildren(...s.perDay.map((d) => {
      const bar = document.createElement("div"); bar.className = "bar";
      bar.style.height = `${((d.ok + d.failed) / max) * 100}%`;
      bar.title = `${d.day.split("-").reverse().join("/")}: ${d.ok} ok, ${d.failed} com erro, ${d.sales} vendas`;
      for (const [cls, n] of [["ok", d.ok], ["fail", d.failed]] as const) if (n) { const seg = document.createElement("span"); seg.className = cls; seg.style.flex = String(n); bar.append(seg); }
      return bar;
    }));
    $("adminErrors").replaceChildren(...(s.recentErrors.length ? s.recentErrors : [{ at: "", jobUrl: "Nenhum erro no período 🎉" }]).map((e) =>
      Object.assign(document.createElement("li"), { textContent: e.at ? `${new Date(e.at).toLocaleString("pt-BR")} · ${e.jobUrl ?? "(sem link)"}` : e.jobUrl })));
  } catch (e) {
    $("adminStatus").textContent = `Não consegui carregar o painel: ${(e as Error).message}`;
  }
}
$("adminDays").addEventListener("change", () => loadAdmin());

function renderPacks() {
  const box = $("packs");
  box.replaceChildren();
  const unit10 = PACKS[0].price / PACKS[0].credits;
  for (const p of PACKS) {
    const b = document.createElement("button");
    b.className = "pack";
    const name = document.createElement("strong"); name.textContent = t("{n} adaptações", { n: p.credits });
    const price = document.createElement("span"); price.className = "price"; price.textContent = brl(p.price);
    const unit = document.createElement("span"); unit.className = "muted small"; unit.textContent = t("{price} por adaptação", { price: brl(p.price / p.credits) });
    b.append(name, price, unit);
    if (p.price / p.credits < unit10 - 0.001) {
      const best = document.createElement("span"); best.className = "best";
      best.textContent = t("Economize {n}%", { n: Math.round((1 - p.price / p.credits / unit10) * 100) });
      b.prepend(best);
    }
    b.addEventListener("click", () => buy(p.id, b));
    box.append(b);
  }
}

async function buy(pack: string, btn: HTMLButtonElement) {
  $("accountMsg").textContent = "";
  btn.disabled = true;
  try {
    const { url } = await cloud.checkout(pack);
    await api.tabs.create({ url });
  } catch (e) {
    $("accountMsg").textContent = t("Não consegui abrir o pagamento: {msg}", { msg: (e as Error).message });
  } finally { btn.disabled = false; }
}

$("refreshBal").addEventListener("click", () => refreshAccount());
renderPacks();

$("login").addEventListener("click", async () => {
  try { await signIn(); } catch (e) { $("accountMsg").textContent = t("Erro no login: {msg}", { msg: (e as Error).message }); return; }
  await refreshAccount();
  await syncCv();
  loadHistory();
});
$("logout").addEventListener("click", async () => {
  await signOut();
  await store.clearPersonal();
  $<HTMLTextAreaElement>("cv").value = "";
  showCv(undefined);
  refreshAccount();
  loadHistory();
});

const LANG: Record<string, string> = { pt: t("Português"), en: t("Inglês"), es: t("Espanhol"), de: t("Alemão"), fr: t("Francês"), it: t("Italiano") };

function showCv(cv: CV | undefined) {
  $("cvEmpty").hidden = !!cv;
  $("cvView").hidden = !cv;
  $("dropTitle").textContent = cv ? t("Trocar o CV: arraste outro arquivo ou clique") : t("Arraste seu CV aqui ou clique para escolher");
  if (!cv) return;
  $("cvName").textContent = cv.basics.name;
  $("cvHeadline").textContent = cv.basics.headline ?? "";
  $("cvLang").textContent = LANG[cv.language] ?? cv.language;
  $("nWork").textContent = String(cv.work.length);
  $("nEdu").textContent = String(cv.education?.length ?? 0);
  $("nSkills").textContent = String((cv.skills ?? []).reduce((n, g) => n + g.keywords.length, 0));
  $("nLangs").textContent = String(cv.languages?.length ?? 0);
  $("workList").replaceChildren(...cv.work.slice(0, 6).map((w) => {
    const li = document.createElement("li");
    li.append(
      Object.assign(document.createElement("span"), { textContent: `${w.position} · ${w.company}` }),
      Object.assign(document.createElement("span"), { textContent: `${w.startDate} – ${w.endDate ?? t("atual")}` }),
    );
    return li;
  }));
}

function parseCv(): CV | undefined {
  const raw = $<HTMLTextAreaElement>("cv").value.trim();
  if (!raw) return undefined;
  const cv = JSON.parse(raw) as CV;
  if (!cv.basics?.name || !Array.isArray(cv.work)) throw new Error(t("O CV precisa de basics.name e work[]."));
  return cv;
}

async function load() {
  const cv = await store.getCv();
  $<HTMLTextAreaElement>("cv").value = cv ? JSON.stringify(cv, null, 2) : "";
  showCv(cv);
  const s = await store.getSettings();
  providerSel.value = s.providerId;
  $<HTMLInputElement>("model").value = s.model ?? "";
  $<HTMLInputElement>("apiKey").value = s.apiKey ?? "";
  $<HTMLInputElement>("baseUrl").value = s.baseUrl ?? "";
  refreshFields();
}

/** Origem que precisa de permissão para o provedor escolhido. */
function originFor(providerId: string, baseUrl?: string): string | undefined {
  if (providerId === "ollama" && baseUrl) {
    const u = new URL(baseUrl);
    return `${u.protocol}//${u.hostname}/*`;
  }
  return PROVIDERS.find((p) => p.id === providerId)?.origin?.replace(":11434", "");
}

async function saveAll(status: HTMLElement) {
  try {
    const cv = parseCv();
    const providerId = providerSel.value;
    const baseUrl = $<HTMLInputElement>("baseUrl").value.trim() || undefined;
    const origin = originFor(providerId, baseUrl);
    // Pedido de permissão precisa acontecer dentro do clique do usuário.
    if (origin && !(await api.permissions.request({ origins: [origin] }))) {
      throw new Error(`Sem permissão para acessar ${origin}, a extensão não consegue chamar o provedor.`);
    }
    if (cv) await persistCv(cv);
    await store.setSettings({
      providerId,
      model: $<HTMLInputElement>("model").value.trim() || undefined,
      apiKey: $<HTMLInputElement>("apiKey").value.trim() || undefined,
      baseUrl,
    });
    status.className = "status save-status ok";
    status.textContent = t("Tudo salvo.");
  } catch (e) {
    status.className = "status save-status error";
    status.textContent = t("Erro: {msg}", { msg: (e as Error).message });
  }
}
for (const b of document.querySelectorAll<HTMLButtonElement>(".save")) {
  b.addEventListener("click", () => saveAll(b.parentElement!.querySelector(".save-status")!));
}

async function importFile(file: File) {
  const status = $("importStatus");
  status.className = "status";
  const busy = (msg: string) => status.replaceChildren(Object.assign(document.createElement("span"), { className: "spinner dark" }), msg);
  try {
    busy(t("Lendo o arquivo…"));
    const text = await extractText(file);
    $("rawText").textContent = text;
    const settings = await store.getSettings();
    busy(t("Organizando seu CV com IA… (cerca de 15 segundos)"));
    const r: any = await api.runtime.sendMessage({ type: "importCv", text });
    if (!r?.ok) throw new Error(r?.error ?? t("Erro desconhecido"));
    const cv = r.cv as CV;
    $<HTMLTextAreaElement>("cv").value = JSON.stringify(cv, null, 2);
    await persistCv(cv);
    status.className = "status ok";
    status.textContent =
      settings.providerId === "mock"
        ? "Importado em modo teste (só nome, contato e resumo)."
        : t("CV importado e salvo. Confira os dados abaixo.");
  } catch (e) {
    status.className = "status error";
    status.textContent = t("Erro: {msg}", { msg: (e as Error).message });
  }
}

$<HTMLInputElement>("file").addEventListener("change", (e) => {
  const f = (e.target as HTMLInputElement).files?.[0];
  if (f) importFile(f);
  (e.target as HTMLInputElement).value = "";
});
const drop = $("drop");
drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
drop.addEventListener("dragleave", () => drop.classList.remove("over"));
drop.addEventListener("drop", (e) => {
  e.preventDefault();
  drop.classList.remove("over");
  const f = e.dataTransfer?.files?.[0];
  if (f) importFile(f);
});

$("ver").textContent = `v${APP_VERSION}`;
$("verLine").textContent = t("Extensão v{a}", { a: APP_VERSION });
const SRC: Record<string, string> = { linkedin: "LinkedIn", gupy: "Gupy" };
const fmtDate = (iso: string) => new Date(iso).toLocaleString(locale(), { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Lista do histórico: a da conta (quando logado) junto com a deste navegador. */
async function loadHistory() {
  const local = await store.getHistory();
  let items: HistoryEntry[] = local;
  $("histStatus").textContent = "";
  if (await cloudActive()) {
    try {
      const { items: remote } = await cloud.history();
      const ids = new Set(remote.map((r) => r.id));
      items = [...remote, ...local.filter((l) => !ids.has(l.id) && l.id.startsWith("local-"))].sort((a, b) => b.at.localeCompare(a.at));
    } catch (e) { $("histStatus").textContent = t("Mostrando só o que está neste navegador ({msg}).", { msg: (e as Error).message }); }
  }
  renderHistory(items);
}

function renderHistory(items: HistoryEntry[]) {
  $("histEmpty").hidden = items.length > 0;
  $("histList").replaceChildren(...items.map((e) => {
    const li = document.createElement("li"); li.className = "hist-item";
    const main = document.createElement("div"); main.className = "hist-main";
    const ttl = document.createElement("strong");
    const link = Object.assign(document.createElement("a"), { href: e.job.url, target: "_blank", rel: "noopener", textContent: e.job.title, title: t("Abrir a vaga") });
    ttl.append(link);
    const meta = document.createElement("span"); meta.className = "muted small";
    meta.textContent = [e.job.company, SRC[e.job.source] ?? e.job.source, fmtDate(e.at), e.format === "europass" ? "Europass" : ""].filter(Boolean).join(" · ");
    main.append(ttl, meta);
    const score = document.createElement("div"); score.className = "hist-score";
    score.append(Object.assign(document.createElement("span"), { textContent: `${e.before} → ` }), String(e.after));
    score.title = t("Pontuação ATS antes → depois");
    const acts = document.createElement("div"); acts.className = "hist-actions";
    const open = Object.assign(document.createElement("button"), { className: "btn btn-primary btn-sm", textContent: t("Abrir CV") });
    open.addEventListener("click", () => api.tabs.create({ url: api.runtime.getURL(`preview/preview.html?id=${encodeURIComponent(e.id)}`) }));
    const del = Object.assign(document.createElement("button"), { className: "btn btn-ghost btn-sm", textContent: t("Remover"), title: t("Tirar da lista") });
    del.addEventListener("click", async () => {
      if (del.dataset.confirm !== "1") { del.dataset.confirm = "1"; del.textContent = t("Confirmar"); return; }
      del.disabled = true;
      try {
        if (!e.id.startsWith("local-") && (await cloudActive())) await cloud.deleteHistory(e.id);
        await store.removeHistory(e.id);
        li.remove();
        $("histEmpty").hidden = $("histList").children.length > 0;
      } catch (err) { $("histStatus").textContent = t("Não consegui remover: {msg}", { msg: (err as Error).message }); del.disabled = false; }
    });
    acts.append(open, del);
    li.append(main, score, acts);
    return li;
  }));
}

$<HTMLAnchorElement>("privacyLink").href = `${SITE_URL}/privacidade.html`;
$("privacyLink").hidden = !CLOUD_CONFIGURED;
cloudActive().then((on) => ($("deleteData").hidden = !on));
$("deleteData").addEventListener("click", async () => {
  const b = $<HTMLButtonElement>("deleteData");
  if (b.dataset.confirm !== "1") { b.dataset.confirm = "1"; b.textContent = t("Clique de novo para apagar seu CV e todo o histórico da conta"); return; }
  b.disabled = true;
  try {
    await cloud.deleteData();
    await store.clearPersonal();
    $<HTMLTextAreaElement>("cv").value = "";
    showCv(undefined);
    renderHistory([]);
    b.textContent = t("Dados apagados. Seus créditos continuam na conta.");
  } catch (e) { b.textContent = t("Não consegui apagar: {msg}", { msg: (e as Error).message }); b.disabled = false; }
});

async function showSites() {
  const n = (await grantedExtraSites().catch(() => [])).length;
  $("sitesStatus").textContent = n ? t("Ligado: o botão aparece nesses sites.") : "";
  $("sitesToggle").textContent = n ? t("Desligar nesses sites") : t("Mostrar o botão também no Indeed, Catho, Vagas.com e InfoJobs");
  $("sitesToggle").dataset.on = n ? "1" : "";
}
$("sitesToggle").addEventListener("click", async () => {
  try {
    if ($("sitesToggle").dataset.on) await disableExtraSites();
    else if (!(await enableExtraSites())) $("sitesStatus").textContent = t("Permissão não concedida.");
  } catch (e) { $("sitesStatus").textContent = (e as Error).message; }
  showSites();
});
showSites();

translateDom();
load().then(syncCv).then(loadHistory);
if (location.hash === "#historico") setTimeout(() => $("historico").scrollIntoView({ behavior: "smooth" }), 300);

// Deixa impossível confundir a versão de teste com a de produção.
if (EDITION === "dev") {
  const b = document.createElement("div");
  b.className = "dev-banner";
  b.textContent = "VERSÃO DE TESTE (desenvolvimento): não usa sua conta. Para produção: npm run build ou npm run deploy.";
  document.body.prepend(b);
}
