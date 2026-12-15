// Service worker (Chrome) / event page (Firefox). Orquestra a adaptação fora da página da vaga,
// para que a chave de API nunca fique exposta ao conteúdo do site.
import { adaptCv } from "../core/adapt";
import { cloud, CloudError } from "../core/cloud/api";
import { makeEntry } from "../core/history";
import { structureCv } from "../core/import/structure";
import { createProvider } from "../core/llm/registry";
import { store } from "../core/storage/store";
import type { JobPosting } from "../core/types";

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
  if (msg?.type !== "adapt") return;
  (async () => {
    const cv = await store.getCv();
    if (!cv) throw new Error("Cadastre seu CV nas opções da extensão primeiro.");
    const job = msg.job as JobPosting;
    const settings = await store.getSettings();
    let result, balance: number | null | undefined, unlimited = false, historyId: string | undefined;
    if (settings.providerId === "cloud") {
      const r = await cloud.adapt(cv, job);
      ({ result, balance, historyId } = r);
      unlimited = !!r.unlimited;
    }
    else result = await adaptCv(cv, job, createProvider(settings));
    const entry = makeEntry(historyId ?? `local-${Date.now()}`, job, result);
    await store.setLastJob(job);
    await store.setLastResult(result);
    await store.addHistory(entry);
    return { result, balance, unlimited, entry };
  })()
    .then(({ result, balance, unlimited, entry }) => sendResponse({ ok: true, result, balance, unlimited, entry }))
    .catch((e) => sendResponse({ ok: false, error: String(e?.message ?? e), code: e instanceof CloudError ? e.code : undefined }));
  return true; // resposta assíncrona
});
