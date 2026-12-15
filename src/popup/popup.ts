import type { AdaptationResult, JobPosting } from "../core/types";

const api: typeof chrome = (globalThis as any).browser ?? chrome;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
let job: JobPosting | undefined;
let result: AdaptationResult | undefined;

const CONTENT_SCRIPTS: [RegExp, string][] = [
  [/^https:\/\/www\.linkedin\.com\//, "content/linkedin.js"],
  [/^https:\/\/[^/]+\.gupy\.io\//, "content/gupy.js"],
];

/** Pede a vaga ao content script; se a aba foi aberta antes da instalação, injeta o script e tenta de novo. */
async function extractFromTab(tab: chrome.tabs.Tab): Promise<any> {
  try {
    return await api.tabs.sendMessage(tab.id!, { type: "extractJob" });
  } catch {
    const file = CONTENT_SCRIPTS.find(([re]) => re.test(tab.url ?? ""))?.[1];
    if (!file) throw new Error("Site não suportado");
    await api.scripting.executeScript({ target: { tabId: tab.id! }, files: [file] });
    return await api.tabs.sendMessage(tab.id!, { type: "extractJob" });
  }
}

/** Plano C: o usuário seleciona o texto da vaga na página e a extensão usa a seleção. */
async function jobFromSelection(tab: chrome.tabs.Tab): Promise<JobPosting | undefined> {
  const [res] = await api.scripting.executeScript({ target: { tabId: tab.id! }, func: () => String(getSelection() ?? "") });
  const text = String(res?.result ?? "").trim();
  if (text.length < 100) return undefined;
  const host = new URL(tab.url ?? "https://x").hostname;
  return { source: host.includes("gupy") ? "gupy" : "linkedin", url: tab.url ?? "", title: tab.title ?? "Vaga", description: text };
}

function showJob(j: JobPosting) {
  job = j;
  $("job").textContent = `${j.title}${j.company ? ` · ${j.company}` : ""}${j.location ? ` · ${j.location}` : ""}`;
  $("desc").textContent = `Fonte: ${j.source} · Local: ${j.location ?? "?"} · País: ${j.country ?? "?"} · ${j.description.length} caracteres\n\n${j.description}`;
  $("extracted").hidden = false;
  $<HTMLButtonElement>("adapt").disabled = false;
}

async function init() {
  const [tab] = await api.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;
  try {
    const r: any = await extractFromTab(tab);
    if (!r?.ok) throw new Error(r?.error);
    showJob(r.job as JobPosting);
    return;
  } catch (e) {
    $("error").textContent = (e as Error).message && (e as Error).message !== "Site não suportado" ? `Leitura automática falhou: ${(e as Error).message}` : "";
  }
  // Leitura automática falhou: oferece usar o texto selecionado na página.
  try {
    const sel = await jobFromSelection(tab);
    if (sel) {
      showJob(sel);
      $("error").textContent = "";
      $("job").textContent += " (texto selecionado)";
    } else {
      $("job").textContent = "Não consegui ler a vaga automaticamente. Selecione o texto da descrição na página e abra o popup de novo.";
    }
  } catch {
    /* página onde não podemos injetar (ex.: chrome://) */
  }
}

$("adapt").addEventListener("click", async () => {
  $("error").textContent = "";
  $<HTMLButtonElement>("adapt").disabled = true;
  $("adapt").textContent = "Adaptando…";
  const r: any = await api.runtime.sendMessage({ type: "adapt", job });
  $<HTMLButtonElement>("adapt").disabled = false;
  $("adapt").textContent = "Adaptar novamente";
  if (!r?.ok) {
    $("error").textContent = r?.code === "no_credits" ? "Seus créditos acabaram. Compre um pacote nas opções da extensão." : r?.error ?? "Erro desconhecido";
    return;
  }
  $("balance").textContent = r.unlimited ? "Conta admin: uso ilimitado" : typeof r.balance === "number" ? `Créditos restantes: ${r.balance}` : "";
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
