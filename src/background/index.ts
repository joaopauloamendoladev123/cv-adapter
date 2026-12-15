// Service worker (Chrome) / event page (Firefox). Orquestra a adaptação fora da página da vaga,
// para que a chave de API nunca fique exposta ao conteúdo do site.
import { adaptCv } from "../core/adapt";
import { structureCv } from "../core/import/structure";
import { createProvider } from "../core/llm/registry";
import { store } from "../core/storage/store";
import type { JobPosting } from "../core/types";

const api: typeof chrome = (globalThis as any).browser ?? chrome;

api.runtime.onMessage.addListener((msg: any, _sender: unknown, sendResponse: (r: unknown) => void) => {
  if (msg?.type === "importCv") {
    (async () => structureCv(String(msg.text ?? ""), createProvider(await store.getSettings())))()
      .then((cv) => sendResponse({ ok: true, cv }))
      .catch((e) => sendResponse({ ok: false, error: String(e?.message ?? e) }));
    return true;
  }
  if (msg?.type !== "adapt") return;
  (async () => {
    const cv = await store.getCv();
    if (!cv) throw new Error("Cadastre seu CV nas opções da extensão primeiro.");
    const job = msg.job as JobPosting;
    const llm = createProvider(await store.getSettings());
    const result = await adaptCv(cv, job, llm);
    await store.setLastJob(job);
    await store.setLastResult(result);
    return result;
  })()
    .then((result) => sendResponse({ ok: true, result }))
    .catch((e) => sendResponse({ ok: false, error: String(e?.message ?? e) }));
  return true; // resposta assíncrona
});
