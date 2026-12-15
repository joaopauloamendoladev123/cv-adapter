import { store } from "../core/storage/store";
import type { CV } from "../core/types";
import { SAMPLE_CV } from "./sample";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

async function load() {
  $<HTMLTextAreaElement>("cv").value = JSON.stringify((await store.getCv()) ?? SAMPLE_CV, null, 2);
  const s = await store.getSettings();
  $<HTMLSelectElement>("provider").value = s.providerId;
  $<HTMLInputElement>("model").value = s.model ?? "";
  $<HTMLInputElement>("apiKey").value = s.apiKey ?? "";
}

$("save").addEventListener("click", async () => {
  const status = $("status");
  try {
    const cv = JSON.parse($<HTMLTextAreaElement>("cv").value) as CV;
    if (!cv.basics?.name || !Array.isArray(cv.work)) throw new Error("O CV precisa de basics.name e work[].");
    await store.setCv(cv);
    await store.setSettings({
      providerId: $<HTMLSelectElement>("provider").value,
      model: $<HTMLInputElement>("model").value || undefined,
      apiKey: $<HTMLInputElement>("apiKey").value || undefined,
    });
    status.className = "ok";
    status.textContent = "Salvo.";
  } catch (e) {
    status.className = "error";
    status.textContent = `Erro: ${(e as Error).message}`;
  }
});

load();
