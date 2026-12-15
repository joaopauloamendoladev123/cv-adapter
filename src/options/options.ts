import { PROVIDERS } from "../core/llm/registry";
import { store } from "../core/storage/store";
import type { CV } from "../core/types";
import { SAMPLE_CV } from "./sample";

const api: typeof chrome = (globalThis as any).browser ?? chrome;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const providerSel = $<HTMLSelectElement>("provider");

const HINTS: Record<string, string> = {
  anthropic: "Crie a chave em platform.claude.com (Console da Anthropic). O modelo padrão é claude-opus-5-5.",
  openai: "Crie a chave em platform.openai.com e informe o nome do modelo que quer usar.",
  ollama: 'Instale o Ollama, baixe um modelo (ollama pull <modelo>) e inicie com OLLAMA_ORIGINS="chrome-extension://*,moz-extension://*".',
  mock: "Não usa IA: só acrescenta as palavras-chave ausentes, para testar o fluxo.",
};

for (const p of PROVIDERS) providerSel.append(new Option(p.label, p.id));

function refreshFields() {
  const info = PROVIDERS.find((p) => p.id === providerSel.value)!;
  $("keyRow").hidden = !info.needsKey;
  $("urlRow").hidden = info.id !== "ollama";
  $<HTMLInputElement>("model").placeholder = info.defaultModel ?? (info.id === "mock" ? "não se aplica" : "obrigatório");
  $<HTMLInputElement>("baseUrl").placeholder = info.defaultBaseUrl ?? "";
  $("hint").textContent = HINTS[info.id] ?? "";
}
providerSel.addEventListener("change", refreshFields);

async function load() {
  $<HTMLTextAreaElement>("cv").value = JSON.stringify((await store.getCv()) ?? SAMPLE_CV, null, 2);
  const s = await store.getSettings();
  providerSel.value = s.providerId;
  $<HTMLInputElement>("model").value = s.model ?? "";
  $<HTMLInputElement>("apiKey").value = s.apiKey ?? "";
  $<HTMLInputElement>("baseUrl").value = s.baseUrl ?? "";
  refreshFields();
}

/** Origem que precisa de permissão para o provedor escolhido. */
function originFor(providerId: string, baseUrl?: string): string | undefined {
  if (providerId === "ollama" && baseUrl) {
    const u = new URL(baseUrl);
    return `${u.protocol}//${u.hostname}/*`;
  }
  return PROVIDERS.find((p) => p.id === providerId)?.origin?.replace(":11434", "");
}

$("save").addEventListener("click", async () => {
  const status = $("status");
  try {
    const cv = JSON.parse($<HTMLTextAreaElement>("cv").value) as CV;
    if (!cv.basics?.name || !Array.isArray(cv.work)) throw new Error("O CV precisa de basics.name e work[].");
    const providerId = providerSel.value;
    const baseUrl = $<HTMLInputElement>("baseUrl").value.trim() || undefined;
    const origin = originFor(providerId, baseUrl);
    // Pedido de permissão precisa acontecer dentro do clique do usuário.
    if (origin && !(await api.permissions.request({ origins: [origin] }))) {
      throw new Error(`Sem permissão para acessar ${origin}, a extensão não consegue chamar o provedor.`);
    }
    await store.setCv(cv);
    await store.setSettings({
      providerId,
      model: $<HTMLInputElement>("model").value.trim() || undefined,
      apiKey: $<HTMLInputElement>("apiKey").value.trim() || undefined,
      baseUrl,
    });
    status.className = "ok";
    status.textContent = "Salvo.";
  } catch (e) {
    status.className = "error";
    status.textContent = `Erro: ${(e as Error).message}`;
  }
});

load();
