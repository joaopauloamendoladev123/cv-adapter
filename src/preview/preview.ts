// Página da extensão que mostra o último CV adaptado, pronta para salvar como PDF.
// Na tela o CV aparece como uma folha A4; a barra de ações some na impressão.
import { renderCv } from "../core/formats/render";
import { store } from "../core/storage/store";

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
  const result = await store.getLastResult();
  if (!result) return void (document.body.textContent = "Nenhum CV adaptado ainda.");
  const doc = new DOMParser().parseFromString(renderCv(result.cv, result.format), "text/html");
  const style = doc.createElement("style");
  style.textContent = SCREEN_CSS;
  doc.head.append(style);
  const bar = doc.createElement("div");
  bar.className = "cva-bar";
  const title = doc.createElement("div");
  title.className = "t";
  title.append("CV adaptado", Object.assign(doc.createElement("span"), { textContent: result.format === "europass" ? "Formato Europass" : "Formato ATS padrão" }));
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
