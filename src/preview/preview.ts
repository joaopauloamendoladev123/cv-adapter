// Página da extensão que mostra o último CV adaptado, pronta para Ctrl+P > Salvar como PDF.
import { renderCv } from "../core/formats/render";
import { store } from "../core/storage/store";

(async () => {
  const result = await store.getLastResult();
  if (!result) return void (document.body.textContent = "Nenhum CV adaptado ainda.");
  const doc = new DOMParser().parseFromString(renderCv(result.cv, result.format), "text/html");
  document.documentElement.replaceWith(document.adoptNode(doc.documentElement));
})();
