// Botão "Adaptar meu CV" dentro da própria página da vaga (LinkedIn, Gupy e, com permissão, outros sites).
// 1º clique: análise ATS grátis (local). Depois: "Reescrever meu CV", que usa 1 crédito.
// Fica num Shadow DOM fechado: o CSS do site não o afeta e o site não lê o que está dentro.
import type { JobPosting } from "../core/types";
import { previewText } from "../core/preview-text";
import { api } from "./common";
import { plural, t } from "../i18n";

type Extract = () => JobPosting | undefined | Promise<JobPosting | undefined>;
type State = "idle" | "busy" | "analyzed" | "done" | "error";
export interface PageButton { analyze(job?: JobPosting): void }

const CSS = `
:host { all: initial; }
.wrap { position: fixed; right: 24px; bottom: 24px; z-index: 2147483000; font-family: ui-sans-serif, "Segoe UI", system-ui, -apple-system, Roboto, Arial, sans-serif;
  display: flex; flex-direction: column; align-items: flex-end; gap: 8px; }
.btn { display: inline-flex; align-items: center; gap: 8px; border: 0; cursor: pointer; color: #fff; font: 600 14px/1 inherit; letter-spacing: -.01em;
  padding: 12px 16px 12px 12px; border-radius: 999px; background: linear-gradient(135deg, #4f46e5, #7c3aed);
  box-shadow: 0 6px 20px rgba(79, 70, 229, .35), 0 1px 2px rgba(15, 23, 42, .2); transition: transform .12s ease, box-shadow .12s ease; }
.btn:hover { transform: translateY(-1px); box-shadow: 0 10px 26px rgba(79, 70, 229, .42), 0 1px 2px rgba(15, 23, 42, .2); }
.btn:disabled { cursor: progress; opacity: .92; transform: none; }
.ico { width: 26px; height: 26px; border-radius: 50%; background: rgba(255,255,255,.18); display: grid; place-items: center; flex: none; }
.spin { width: 14px; height: 14px; border: 2px solid rgba(255,255,255,.4); border-top-color: #fff; border-radius: 50%; animation: s .8s linear infinite; }
@keyframes s { to { transform: rotate(360deg); } }
.card { width: 300px; background: #fff; color: #0f172a; border: 1px solid #e2e8f0; border-radius: 14px; padding: 14px 16px;
  box-shadow: 0 1px 2px rgba(15,23,42,.05), 0 12px 32px rgba(15,23,42,.14); font-size: 13px; line-height: 1.45; position: relative; }
.card[hidden] { display: none; }
.title { font-weight: 700; font-size: 14px; margin: 0 0 6px; }
.score { display: flex; align-items: baseline; gap: 8px; margin: 4px 0 10px; }
.num { font-size: 26px; font-weight: 800; letter-spacing: -.02em; }
.num.before { color: #94a3b8; font-size: 20px; }
.pill { font-size: 12px; font-weight: 700; padding: 3px 8px; border-radius: 999px; background: #ecfdf5; color: #059669; }
.muted { color: #64748b; }
.err { color: #b91c1c; }
.actions { display: flex; gap: 8px; margin-top: 10px; }
.a { flex: 1; border: 0; border-radius: 10px; padding: 9px 10px; font: 600 13px/1 inherit; cursor: pointer; }
.a.primary { background: #4f46e5; color: #fff; }
.a.ghost { background: #eef2ff; color: #4f46e5; }
.tag { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: #4f46e5; margin: 0 0 4px; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0 2px; }
.chip { font-size: 12px; padding: 3px 8px; border-radius: 999px; background: #fef2f2; color: #b91c1c; border: 1px solid #fecaca; }
.small { font-size: 12px; margin: 8px 0 0; }
.card p { margin: 0 0 4px; }
.chip.ok { background: #ecfdf5; color: #059669; border-color: transparent; }
.bar { height: 6px; border-radius: 99px; background: #e2e8f0; overflow: hidden; margin: 2px 0 8px; }
.bar span { display: block; height: 100%; background: #4f46e5; border-radius: 99px; }
.lvl { font-size: 12px; font-weight: 700; padding: 3px 8px; border-radius: 999px; margin-left: auto; align-self: center; }
.lvl.low { background: #fef2f2; color: #b91c1c; } .lvl.mid { background: #fffbeb; color: #b45309; } .lvl.ok { background: #ecfdf5; color: #059669; }
.x { position: absolute; top: 6px; right: 8px; border: 0; background: none; color: #94a3b8; font-size: 18px; cursor: pointer; line-height: 1; }
`;

const ICON = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3v4a1 1 0 0 0 1 1h4"/><path d="M17 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2z"/><path d="m9 14 2 2 4-4"/></svg>`;

const send = (msg: unknown): Promise<any> =>
  Promise.resolve().then(() => api.runtime.sendMessage(msg)).catch((e: unknown) => ({ ok: false, error: String((e as Error)?.message ?? e) }));

export function mountPageButton(isJobPage: () => boolean, extract: Extract): PageButton {
  // No LinkedIn a barra de mensagens fica no canto inferior direito: sobe o botão para não cobri-la.
  const bottom = location.hostname.endsWith("linkedin.com") ? 72 : 24;
  const g = globalThis as any;
  if (g.__cvAdapterButton) return g.__cvAdapterButton as PageButton;

  const host = document.createElement("div");
  host.id = "cv-adapter-root";
  const root = host.attachShadow({ mode: "closed" });
  root.innerHTML = `<style>${CSS}.wrap{bottom:${bottom}px}</style><div class="wrap"><div class="card" hidden></div><button class="btn" type="button"><span class="ico">${ICON}</span><span class="label">Adaptar meu CV</span></button></div>`;
  const btn = root.querySelector<HTMLButtonElement>(".btn")!;
  const label = root.querySelector<HTMLElement>(".label")!;
  const ico = root.querySelector<HTMLElement>(".ico")!;
  const card = root.querySelector<HTMLElement>(".card")!;
  let state: State = "idle";
  let currentUrl = "";
  let savedId: string | undefined;
  let job: JobPosting | undefined;
  /** Vaga vinda do texto selecionado (menu do botão direito): mantém o botão visível mesmo fora de página de vaga. */
  let forced: JobPosting | undefined;

  const setButton = (s: State, text: string) => {
    state = s;
    btn.disabled = s === "busy";
    label.textContent = text;
    ico.innerHTML = s === "busy" ? `<span class="spin"></span>` : ICON;
  };
  const closeBtn = () => {
    const x = Object.assign(document.createElement("button"), { className: "x", textContent: "×", title: t("Fechar") });
    x.addEventListener("click", () => { card.hidden = true; });
    return x;
  };
  const action = (text: string, primary: boolean, fn: () => void) => {
    const b = Object.assign(document.createElement("button"), { className: `a ${primary ? "primary" : "ghost"}`, textContent: text });
    b.addEventListener("click", fn);
    return b;
  };
  const showCard = (...nodes: Node[]) => { card.replaceChildren(closeBtn(), ...nodes); card.hidden = false; };
  const el = (tag: string, cls: string, text = "") => Object.assign(document.createElement(tag), { className: cls, textContent: text });

  function showResult(r: any) {
    const { before, after } = r.entry.result;
    savedId = r.entry.id;
    const d = after.score - before.score;
    const score = el("div", "score");
    score.append(el("span", "num before", String(before.score)), el("span", "muted", "→"), el("span", "num", String(after.score)), el("span", "pill", d > 0 ? `+${d}` : d === 0 ? "=" : String(d)));
    const actions = el("div", "actions");
    actions.append(action(t("Abrir CV / PDF"), true, () => send({ type: "openPreview", id: savedId })), action(t("Detalhes"), false, () => send({ type: "openPopupOrOptions" })));
    const extra = typeof r.balance === "number" && !r.unlimited ? el("p", "muted", plural(r.balance, "{n} crédito restante", "{n} créditos restantes")) : el("span", "");
    showCard(el("p", "title", t("Seu CV está pronto")), el("p", "muted", t("Pontuação ATS para esta vaga")), score, extra, actions);
    setButton("done", t("Ver CV adaptado"));
  }

  function showError(r: any) {
    setButton("error", t("Adaptar meu CV"));
    const msg = String(r?.error ?? t("Erro desconhecido"));
    const actions = el("div", "actions");
    if (r?.code === "no_credits") {
      actions.append(action(t("Comprar adaptações"), true, () => send({ type: "openOptions", hash: "packs" })));
      if (r.preview) {
        const pv = previewText(r.preview);
        const chips = el("div", "chips");
        chips.append(...pv.terms.map((m) => el("span", "chip", m)));
        showCard(el("p", "tag", t("Análise ATS grátis")), el("p", "title", pv.headline), el("p", "muted", pv.detail), chips, actions, el("p", "muted small", t("Seus créditos acabaram. Pacotes a partir de R$ 12,90.")));
      } else showCard(el("p", "title", t("Seus créditos acabaram")), el("p", "muted", t("Compre um pacote para continuar adaptando.")), actions);
    } else if (r?.code === "no_cv" || (/cv/i.test(msg) && /cadastr/i.test(msg))) {
      actions.append(action(t("Cadastrar meu CV"), true, () => send({ type: "openOptions" })));
      showCard(el("p", "title", t("Falta seu CV")), el("p", "muted", t("Cadastre seu CV uma vez e depois é só clicar aqui em cada vaga.")), actions);
    } else if (r?.code === "login" || r?.code === "unauthorized" || /login|sess|token|auth/i.test(msg)) {
      actions.append(action(t("Entrar com Google"), true, () => send({ type: "openOptions" })));
      showCard(el("p", "title", t("Entre na sua conta")), el("p", "muted", t("Faça login com Google para ganhar 1 adaptação grátis.")), actions);
    } else showCard(el("p", "title", t("Não deu certo")), el("p", "err", msg));
  }

  function showAnalysis(a: any) {
    const s = a.before.score as number;
    const lvl = s >= 70 ? ["ok", t("Boa aderência")] : s >= 40 ? ["mid", t("Aderência média")] : ["low", t("Aderência baixa")];
    const score = el("div", "score");
    score.append(el("span", "num", String(s)), el("span", "muted", "/100"), el("span", `lvl ${lvl[0]}`, lvl[1]));
    const bar = el("div", "bar");
    const fill = el("span", "");
    fill.style.width = `${s}%`;
    bar.append(fill);
    const req: string[] = a.missingRequired ?? [];
    const others: string[] = (a.before.missing as string[]).filter((m) => !req.includes(m));
    const nodes: Node[] = [el("p", "tag", t("Análise ATS grátis")), el("p", "title", t("Seu CV para esta vaga")), score, bar,
      el("p", "muted", t("Seu CV cobre {a} de {total} termos que o ATS procura nesta vaga.", { a: a.before.matched.length, total: a.total }))];
    const missing = req.length ? req : others;
    if (missing.length) {
      const chips = el("div", "chips");
      chips.append(...missing.slice(0, 10).map((m) => el("span", "chip", m)));
      nodes.push(el("p", "small", req.length ? t("Requisitos obrigatórios que seu CV não mostra") : t("Termos da vaga que faltam")), chips);
    }
    const actions = el("div", "actions");
    actions.append(action(t("Reescrever meu CV"), true, () => adapt()));
    nodes.push(actions, el("p", "muted small", t("A análise é grátis. A reescrita completa usa 1 crédito.")));
    showCard(...nodes);
    setButton("analyzed", t("Reescrever meu CV"));
  }

  async function readJob(): Promise<JobPosting | undefined> {
    if (forced) return forced;
    try { return await extract(); } catch { return undefined; }
  }

  async function analyze(j?: JobPosting) {
    if (j) { forced = j; if (!host.isConnected) document.documentElement.append(host); }
    card.hidden = true;
    setButton("busy", t("Analisando…"));
    job = await readJob();
    if (!job?.description) { showError({ error: t("Não encontrei a descrição da vaga nesta página. Role até a descrição e tente de novo.") }); return; }
    const r = await send({ type: "analyze", job });
    if (r?.ok) showAnalysis(r.analysis); else showError(r);
  }

  async function adapt() {
    card.hidden = true;
    setButton("busy", t("Adaptando… (~10 s)"));
    job = job ?? (await readJob());
    if (!job?.description) { showError({ error: t("Não encontrei a descrição da vaga nesta página. Role até a descrição e tente de novo.") }); return; }
    const r = await send({ type: "adapt", job });
    if (r?.ok) showResult(r); else showError(r);
  }

  btn.addEventListener("click", () => {
    if (state === "busy") return;
    if (state === "done" && savedId) { send({ type: "openPreview", id: savedId }); return; }
    if (state === "analyzed") { adapt(); return; }
    analyze();
  });

  // SPA (LinkedIn troca de vaga sem recarregar): acompanha a URL e mostra o botão só em página de vaga.
  async function sync() {
    if (forced) return;
    const onJob = isJobPage();
    if (!onJob) { host.remove(); currentUrl = ""; return; }
    if (!host.isConnected) document.documentElement.append(host);
    if (location.href === currentUrl) return;
    currentUrl = location.href;
    card.hidden = true;
    savedId = undefined;
    setButton("idle", t("Adaptar meu CV"));
    const r = await send({ type: "findSaved", url: location.href });
    if (r?.ok && r.id && location.href === currentUrl) { savedId = r.id; setButton("done", t("Ver CV adaptado")); }
  }
  sync();
  setInterval(sync, 1000);
  const ctl: PageButton = { analyze: (j) => { analyze(j); } };
  g.__cvAdapterButton = ctl;
  return ctl;
}
