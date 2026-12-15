// Página da extensão que mostra o último CV adaptado, pronta para salvar como PDF.
// Na tela o CV aparece como uma folha A4; a barra de ações some na impressão.
import { renderCv } from "../core/formats/render";
import { cloud } from "../core/cloud/api";
import { store } from "../core/storage/store";
import type { AdaptationResult, HistoryEntry } from "../core/types";

/** Abre um CV do histórico (?id=) ou, sem id, o último gerado. */
async function loadResult(): Promise<{ result?: AdaptationResult; entry?: HistoryEntry }> {
  const id = new URLSearchParams(location.search).get("id");
  if (!id) return { result: await store.getLastResult() };
  let entry = (await store.getHistory()).find((e) => e.id === id);
  if (!entry?.result && !id.startsWith("local-")) {
    try { entry = (await cloud.historyItem(id)).item; await store.addHistory(entry); } catch { /* sem conexão ou removido */ }
  }
  return { result: entry?.result, entry };
}

const SCREEN_CSS = `
@media screen {
  html { background: #eef1f6; }
  body { background: #fff; max-width: 210mm !important; min-height: 297mm; margin: 84px auto 40px !important;
    padding: 18mm 18mm !important; box-shadow: 0 2px 6px rgba(15,23,42,.08), 0 18px 48px rgba(15,23,42,.12); border-radius: 4px; }
}
@media print { .cva-bar { display: none !important; } }
.cva-bar { position: fixed; inset: 0 0 auto 0; height: 60px; display: flex; align-items: center; justify-content: space-between;
  padding: 0 24px; background: rgba(255,255,255,.92); backdrop-filter: blur(6px); border-bottom: 1px solid #e2e8f0;
  font-family: ui-sans-serif, "Segoe UI", system-ui, sans-serif; z-index: 10; }
.cva-bar .t { font-weight: 700; color: #0f172a; font-size: 14px; }
.cva-bar .t span { font-weight: 500; color: #64748b; margin-left: 8px; font-size: 13px; }
.cva-bar .r { display: flex; align-items: center; gap: 16px; }
.cva-bar .h { font-size: 12px; color: #92400e; background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; padding: 6px 10px; max-width: 460px; line-height: 1.35; }
.cva-bar button { font: inherit; font-weight: 600; font-size: 14px; color: #fff; border: 0; border-radius: 10px; padding: 10px 18px; cursor: pointer;
  background: linear-gradient(135deg, #4f46e5, #7c3aed); box-shadow: 0 6px 16px rgba(79,70,229,.3); }
`;

(async () => {
  const { result, entry } = await loadResult();
  if (!result) return void (document.body.textContent = "CV não encontrado. Ele pode ter sido removido do histórico.");
  const doc = new DOMParser().parseFromString(renderCv(result.cv, result.format), "text/html");
  const style = doc.createElement("style");
  style.textContent = SCREEN_CSS;
  doc.head.append(style);
  const bar = doc.createElement("div");
  bar.className = "cva-bar";
  const title = doc.createElement("div");
  title.className = "t";
  const forJob = entry ? ` para ${entry.job.title}${entry.job.company ? ` · ${entry.job.company}` : ""}` : "";
  title.append(`CV adaptado${forJob}`, Object.assign(doc.createElement("span"), { textContent: result.format === "europass" ? "Formato Europass" : "Formato ATS padrão" }));
  // O título vira o nome sugerido do arquivo PDF.
  const t = doc.querySelector("title") ?? doc.head.appendChild(doc.createElement("title"));
  t.textContent = ["CV", result.cv.basics?.name, entry?.job.company].filter(Boolean).join(" - ");
  const btn = doc.createElement("button");
  btn.textContent = "Baixar PDF";
  btn.title = "Abre a impressão: escolha \"Salvar como PDF\"";
  const hint = doc.createElement("div");
  hint.className = "h";
  hint.textContent = "Na janela que abrir, escolha Destino: \"Salvar como PDF\". Não use \"Microsoft Print to PDF\": ele gera uma imagem que o ATS não consegue ler.";
  const right = doc.createElement("div");
  right.className = "r";
  right.append(hint, btn);
  bar.append(title, right);
  doc.body.prepend(bar);
  document.documentElement.replaceWith(document.adoptNode(doc.documentElement));
  document.querySelector(".cva-bar button")!.addEventListener("click", () => print());
})();
