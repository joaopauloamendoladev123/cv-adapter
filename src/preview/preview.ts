// Página da extensão que mostra um CV adaptado: editar antes de baixar, baixar em PDF ou Word,
// e gerar carta de apresentação + respostas da candidatura. Na impressão só o CV aparece.
import { CLOUD_CONFIGURED } from "../config";
import { cloud, CloudError } from "../core/cloud/api";
import { currentSession } from "../core/cloud/auth";
import { cvToDocx } from "../core/formats/docx";
import { renderCv } from "../core/formats/render";
import { sanitizeCvHtml } from "../core/formats/sanitize";
import { writeLetter, splitQuestions } from "../core/letter";
import { createProvider } from "../core/llm/registry";
import { store } from "../core/storage/store";
import { t } from "../i18n";
import type { AdaptationResult, HistoryEntry } from "../core/types";

const api: typeof chrome = (globalThis as any).browser ?? chrome;

/** Abre um CV do histórico (?id=) ou, sem id, o último gerado. */
async function loadResult(): Promise<{ result?: AdaptationResult; entry?: HistoryEntry }> {
  const id = new URLSearchParams(location.search).get("id");
  if (!id) return { result: await store.getLastResult() };
  let entry = (await store.getHistory()).find((e) => e.id === id);
  if (!id.startsWith("local-")) {
    try { entry = (await cloud.historyItem(id)).item; await store.addHistory(entry); } catch { /* sem conexão: fica a cópia local */ }
  }
  return { result: entry?.result, entry };
}

const SCREEN_CSS = `
@media screen {
  html { background: #eef1f6; }
  body { background: transparent; max-width: none !important; margin: 0 !important; padding: 0 !important; }
  #cv { background: #fff; max-width: 210mm; min-height: 297mm; margin: 96px auto 48px; padding: 18mm; box-sizing: border-box;
    box-shadow: 0 2px 6px rgba(15,23,42,.08), 0 18px 48px rgba(15,23,42,.12); border-radius: 4px; transition: box-shadow .15s; }
  body.editing #cv { outline: 2px dashed #a5b4fc; outline-offset: 6px; box-shadow: 0 0 0 8px #eef2ff, 0 18px 48px rgba(79,70,229,.18); }
  body.panel-open #cv { margin-left: max(24px, calc(50vw - 105mm - 210px)); }
}
@media print { .cva-bar, .cva-panel, .cva-toast { display: none !important; } #cv { margin: 0; padding: 0; } }
.cva-bar, .cva-panel, .cva-toast { font-family: ui-sans-serif, "Segoe UI", system-ui, sans-serif; color: #0f172a; }
.cva-bar { position: fixed; inset: 0 0 auto 0; height: 64px; display: flex; align-items: center; justify-content: space-between; gap: 16px;
  padding: 0 20px; background: rgba(255,255,255,.94); backdrop-filter: blur(6px); border-bottom: 1px solid #e2e8f0; z-index: 10; }
.cva-bar .t { font-weight: 700; font-size: 14px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cva-bar .t span { font-weight: 500; color: #64748b; margin-left: 8px; font-size: 13px; }
.cva-bar .r { display: flex; align-items: center; gap: 8px; flex: none; }
.cva-bar .sep { width: 1px; height: 28px; background: #e2e8f0; margin: 0 4px; }
.b { font: inherit; font-weight: 600; font-size: 13px; border: 1px solid #e2e8f0; background: #fff; color: #0f172a; border-radius: 10px;
  padding: 9px 14px; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }
.b:hover { border-color: #c7d2fe; background: #f8faff; }
.b.primary { color: #fff; border: 0; background: linear-gradient(135deg, #4f46e5, #7c3aed); box-shadow: 0 6px 16px rgba(79,70,229,.28); }
.b.ok { color: #fff; border: 0; background: #059669; }
.b[hidden] { display: none; }
.cva-edit-hint { font-size: 12px; color: #4338ca; background: #eef2ff; border: 1px solid #c7d2fe; border-radius: 8px; padding: 6px 10px; }
.cva-panel { position: fixed; top: 64px; right: 0; bottom: 0; width: 400px; background: #fff; border-left: 1px solid #e2e8f0;
  box-shadow: -12px 0 32px rgba(15,23,42,.08); padding: 20px; overflow: auto; z-index: 9; display: grid; align-content: start; gap: 12px; }
.cva-panel[hidden] { display: none; }
.cva-panel h2 { font-size: 16px; margin: 0; letter-spacing: -.01em; text-transform: none; border: 0; }
.cva-panel p { margin: 0; font-size: 13px; line-height: 1.45; color: #475569; }
.cva-panel textarea { font: inherit; font-size: 13px; width: 100%; min-height: 96px; box-sizing: border-box; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px; resize: vertical; }
.cva-panel .box { border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px 14px; display: grid; gap: 8px; }
.cva-panel .box .txt { white-space: pre-wrap; font-size: 13px; line-height: 1.5; color: #0f172a; }
.cva-panel .q { font-weight: 700; font-size: 13px; color: #0f172a; }
.cva-panel .lock { background: #eef2ff; border: 1px solid #c7d2fe; border-radius: 12px; padding: 12px 14px; display: grid; gap: 8px; }
.cva-panel .err { color: #b91c1c; }
.cva-toast { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); background: #0f172a; color: #fff; font-size: 13px;
  padding: 10px 16px; border-radius: 10px; z-index: 11; box-shadow: 0 8px 24px rgba(15,23,42,.25); }
.cva-pdf-hint { position: fixed; top: 72px; right: 20px; max-width: 360px; font-size: 12px; color: #92400e; background: #fffbeb;
  border: 1px solid #fde68a; border-radius: 10px; padding: 8px 12px; z-index: 10; font-family: ui-sans-serif, "Segoe UI", system-ui, sans-serif; }
`;

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> & { className?: string } = {}, ...kids: (Node | string)[]) => {
  const el: HTMLElement = Object.assign(document.createElement(tag), props);
  el.append(...kids);
  return el as HTMLElementTagNameMap[K];
};

function toast(msg: string) {
  document.querySelector(".cva-toast")?.remove();
  const t = h("div", { className: "cva-toast", textContent: msg });
  document.body.append(t);
  setTimeout(() => t.remove(), 3200);
}

(async () => {
  const { result, entry } = await loadResult();
  if (!result) return void (document.body.textContent = t("CV não encontrado. Ele pode ter sido removido do histórico."));
  const doc = new DOMParser().parseFromString(renderCv(result.cv, result.format), "text/html");
  const style = doc.createElement("style");
  style.textContent = SCREEN_CSS;
  doc.head.append(style);
  // O título vira o nome sugerido do arquivo PDF.
  const fileTitle = ["CV", result.cv.basics?.name, entry?.job.company].filter(Boolean).join(" - ");
  (doc.querySelector("title") ?? doc.head.appendChild(doc.createElement("title"))).textContent = fileTitle;
  // O CV fica num contêiner próprio: é o que se edita, imprime e exporta para Word.
  const cvBox = doc.createElement("div");
  cvBox.id = "cv";
  cvBox.className = result.format;
  cvBox.append(...doc.body.childNodes);
  doc.body.append(cvBox);
  document.documentElement.replaceWith(document.adoptNode(doc.documentElement));
  const cv = document.getElementById("cv")!;
  const originalHtml = cv.innerHTML;
  if (result.editedHtml) cv.innerHTML = sanitizeCvHtml(result.editedHtml);

  // ---------- barra ----------
  const forJob = entry ? `${entry.job.title}${entry.job.company ? ` · ${entry.job.company}` : ""}` : "";
  const heading = forJob ? t("CV adaptado para {job}", { job: forJob }) : t("CV adaptado");
  const title = h("div", { className: "t", title: heading }, heading,
    h("span", { textContent: result.format === "europass" ? t("Formato Europass") : t("Formato ATS padrão") }));
  const bEdit = h("button", { className: "b", textContent: t("✎ Editar texto") });
  const bSave = h("button", { className: "b ok", textContent: t("Salvar alterações"), hidden: true });
  const bCancel = h("button", { className: "b", textContent: t("Cancelar"), hidden: true });
  const bRestore = h("button", { className: "b", textContent: t("Voltar ao original"), hidden: !result.editedHtml });
  const editHint = h("span", { className: "cva-edit-hint", textContent: t("Clique no texto do CV para editar"), hidden: true });
  const bLetter = h("button", { className: "b", textContent: t("Carta de apresentação") });
  const bWord = h("button", { className: "b", textContent: t("Baixar Word") });
  const bPdf = h("button", { className: "b primary", textContent: t("Baixar PDF") });
  bPdf.title = t("Abre a impressão: escolha \"Salvar como PDF\"");
  const bar = h("div", { className: "cva-bar" }, title,
    h("div", { className: "r" }, editHint, bEdit, bSave, bCancel, bRestore, h("span", { className: "sep" }), bLetter, bWord, bPdf));
  document.body.prepend(bar);

  // ---------- edição ----------
  let beforeEdit = "";
  const setEditing = (on: boolean) => {
    cv.contentEditable = on ? "true" : "false";
    document.body.classList.toggle("editing", on);
    bEdit.hidden = on; bSave.hidden = !on; bCancel.hidden = !on; editHint.hidden = !on;
    bRestore.hidden = on || !result.editedHtml;
    for (const b of [bLetter, bWord, bPdf]) b.disabled = on;
    if (on) { beforeEdit = cv.innerHTML; cv.focus(); }
  };
  // Colar só como texto, para não trazer formatação de outros sites.
  cv.addEventListener("paste", (e) => {
    if (cv.contentEditable !== "true") return;
    e.preventDefault();
    document.execCommand("insertText", false, e.clipboardData?.getData("text/plain") ?? "");
  });
  async function persist(html: string | null) {
    result!.editedHtml = html ?? undefined;
    if (entry) { entry.result = result; await store.addHistory(entry); }
    else await store.setLastResult(result!);
    if (entry && !entry.id.startsWith("local-") && CLOUD_CONFIGURED && (await currentSession())) await cloud.saveEdit(entry.id, html);
  }
  bEdit.onclick = () => setEditing(true);
  bCancel.onclick = () => { cv.innerHTML = beforeEdit; setEditing(false); };
  bSave.onclick = async () => {
    const html = sanitizeCvHtml(cv.innerHTML);
    cv.innerHTML = html;
    setEditing(false);
    try { await persist(html); bRestore.hidden = false; toast(t("Alterações salvas no seu histórico.")); }
    catch (e) { toast(t("Salvo neste navegador, mas não na conta: {msg}", { msg: (e as Error).message })); }
  };
  bRestore.onclick = async () => {
    if (bRestore.dataset.confirm !== "1") { bRestore.dataset.confirm = "1"; bRestore.textContent = t("Clique de novo para confirmar"); setTimeout(() => { bRestore.dataset.confirm = ""; bRestore.textContent = t("Voltar ao original"); }, 3000); return; }
    cv.innerHTML = originalHtml;
    bRestore.hidden = true;
    try { await persist(null); toast(t("Voltou ao CV gerado originalmente.")); } catch { /* fica local */ }
  };

  // ---------- downloads ----------
  bPdf.onclick = () => {
    if (!document.querySelector(".cva-pdf-hint"))
      document.body.append(h("div", { className: "cva-pdf-hint", textContent: t("Na janela que abrir, escolha Destino: \"Salvar como PDF\". Não use \"Microsoft Print to PDF\": ele gera uma imagem que o ATS não consegue ler.") }));
    setTimeout(() => print(), 50);
  };
  bWord.onclick = async () => {
    bWord.disabled = true;
    try {
      const blob = await cvToDocx(cv, fileTitle);
      const a = h("a", { href: URL.createObjectURL(blob), download: `${fileTitle}.docx` });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    } catch (e) { toast(t("Não consegui gerar o Word: {msg}", { msg: (e as Error).message })); }
    finally { bWord.disabled = false; }
  };

  // ---------- carta de apresentação ----------
  const panel = h("aside", { className: "cva-panel", hidden: true });
  document.body.append(panel);
  bLetter.onclick = () => { panel.hidden = !panel.hidden; document.body.classList.toggle("panel-open", !panel.hidden); if (!panel.hidden) renderPanel(); };

  const copyBtn = (text: string) => {
    const b = h("button", { className: "b", textContent: t("Copiar") });
    b.onclick = async () => { await navigator.clipboard.writeText(text); b.textContent = t("Copiado ✓"); setTimeout(() => (b.textContent = t("Copiar")), 1800); };
    return b;
  };

  function renderPanel(error?: { msg: string; locked?: boolean }) {
    const L = result!.letter;
    const close = h("button", { className: "b", textContent: t("Fechar") });
    close.onclick = () => bLetter.click();
    const head = document.createElement("div");
    head.style.cssText = "display:flex;justify-content:space-between;align-items:center";
    head.append(h("h2", { textContent: t("Carta de apresentação") }), close);
    const kids: Node[] = [head];
    if (L) {
      kids.push(h("div", { className: "box" }, h("div", { className: "txt", textContent: L.letter }), copyBtn(L.letter)));
      for (const a of L.answers) kids.push(h("div", { className: "box" }, h("div", { className: "q", textContent: a.question }), h("div", { className: "txt", textContent: a.answer }), copyBtn(a.answer)));
      kids.push(h("p", { textContent: t("Quer outra versão ou tem mais perguntas? Cole abaixo e gere de novo.") }));
    } else {
      kids.push(h("p", { textContent: t("Escrevemos uma carta curta usando só o que está no seu CV, focada nos requisitos desta vaga. Se a candidatura tiver perguntas (como na Gupy), cole uma por linha e respondemos também.") }));
    }
    const ta = h("textarea", { placeholder: t("Opcional: perguntas da candidatura, uma por linha.\nEx.: Por que você quer trabalhar conosco?") });
    const go = h("button", { className: "b primary", textContent: L ? t("Gerar de novo") : t("Gerar carta") });
    kids.push(ta, go);
    if (error?.locked) {
      const buy = h("button", { className: "b primary", textContent: t("Ver pacotes") });
      buy.onclick = () => api.tabs.create({ url: api.runtime.getURL("options/options.html#packs") });
      kids.push(h("div", { className: "lock" }, h("p", { textContent: t("A carta de apresentação e as respostas das perguntas vêm junto com os pacotes de adaptações. Depois da primeira compra, é só gerar, sem gastar crédito.") }), buy));
    } else if (error) kids.push(h("p", { className: "err", textContent: error.msg }));
    panel.replaceChildren(...kids);
    go.onclick = async () => {
      go.disabled = true; go.textContent = t("Escrevendo… (~15 s)");
      try {
        let letter;
        if (entry && !entry.id.startsWith("local-")) letter = (await cloud.letter(entry.id, ta.value)).letter;
        else { // edição de desenvolvimento: provedor local
          const out = await writeLetter(result!.cv, entry?.job ?? { source: "linkedin", url: "", title: "" }, splitQuestions(ta.value), createProvider(await store.getSettings()));
          letter = { ...out, at: new Date().toISOString() };
        }
        result!.letter = letter;
        if (entry) { entry.result = result; await store.addHistory(entry); }
        renderPanel();
      } catch (e) {
        const locked = e instanceof CloudError && e.code === "letter_locked";
        renderPanel({ msg: (e as Error).message, locked });
      }
    };
  }
})();
