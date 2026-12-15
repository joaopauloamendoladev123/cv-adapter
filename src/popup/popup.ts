import type { AdaptationResult, JobPosting } from "../core/types";

const api: typeof chrome = (globalThis as any).browser ?? chrome;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
let job: JobPosting | undefined;
let result: AdaptationResult | undefined;

async function init() {
  const [tab] = await api.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;
  try {
    const r: any = await api.tabs.sendMessage(tab.id, { type: "extractJob" });
    if (!r?.ok) throw new Error(r?.error);
    job = r.job as JobPosting;
    $("job").textContent = `${job.title}${job.company ? ` · ${job.company}` : ""}${job.location ? ` · ${job.location}` : ""}`;
    $("desc").textContent = `Fonte: ${job.source} · País: ${job.country ?? "?"} · ${job.description.length} caracteres\n\n${job.description}`;
    $("extracted").hidden = false;
    $<HTMLButtonElement>("adapt").disabled = false;
  } catch {
    /* página não suportada: mantém a mensagem padrão */
  }
}

$("adapt").addEventListener("click", async () => {
  $("error").textContent = "";
  $<HTMLButtonElement>("adapt").disabled = true;
  $("adapt").textContent = "Adaptando…";
  const r: any = await api.runtime.sendMessage({ type: "adapt", job });
  $<HTMLButtonElement>("adapt").disabled = false;
  $("adapt").textContent = "Adaptar novamente";
  if (!r?.ok) return void ($("error").textContent = r?.error ?? "Erro desconhecido");
  result = r.result as AdaptationResult;
  $("before").textContent = `${result.before.score}`;
  $("after").textContent = `${result.after.score}`;
  $("format").textContent = result.format === "europass" ? "Europass" : "ATS padrão";
  $("missing").textContent = result.after.missing.join(", ") || "nenhuma";
  $("notes").replaceChildren(...result.notes.map((n) => Object.assign(document.createElement("li"), { textContent: n })));
  $("result").hidden = false;
});

$("open").addEventListener("click", () => {
  if (result) api.tabs.create({ url: api.runtime.getURL("preview/preview.html") });
});

$("options").addEventListener("click", (e) => {
  e.preventDefault();
  api.runtime.openOptionsPage();
});

init();
