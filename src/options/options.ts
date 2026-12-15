import { CLOUD_CONFIGURED } from "../config";
import { currentSession, signIn, signOut } from "../core/cloud/auth";
import { extractText } from "../core/import/extract";
import { PROVIDERS } from "../core/llm/registry";
import { store } from "../core/storage/store";
import type { CV } from "../core/types";
import { SAMPLE_CV } from "./sample";

const api: typeof chrome = (globalThis as any).browser ?? chrome;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const providerSel = $<HTMLSelectElement>("provider");

const HINTS: Record<string, string> = {
  anthropic: "Crie a chave em platform.claude.com (Console da Anthropic). O modelo padrão é claude-sonnet-5-5.",
  openai: "Crie a chave em platform.openai.com e informe o nome do modelo que quer usar.",
  ollama: 'Instale o Ollama, baixe um modelo (ollama pull <modelo>) e inicie com OLLAMA_ORIGINS="chrome-extension://*,moz-extension://*".',
  mock: "Não usa IA: só acrescenta as palavras-chave ausentes, para testar o fluxo.",
  cloud: "Entre com sua conta Google. Você ganha 3 adaptações grátis; depois, compre pacotes de créditos.",
};

for (const p of PROVIDERS) providerSel.append(new Option(p.label, p.id));

function refreshFields() {
  const info = PROVIDERS.find((p) => p.id === providerSel.value)!;
  $("keyRow").hidden = !info.needsKey;
  $("urlRow").hidden = info.id !== "ollama";
  $("modelRow").hidden = info.id === "cloud" || info.id === "mock";
  $("cloudBox").hidden = info.id !== "cloud";
  if (info.id === "cloud") refreshAccount();
  $<HTMLInputElement>("model").placeholder = info.defaultModel ?? (info.id === "mock" ? "não se aplica" : "obrigatório");
  $<HTMLInputElement>("baseUrl").placeholder = info.defaultBaseUrl ?? "";
  $("hint").textContent = HINTS[info.id] ?? "";
}
providerSel.addEventListener("change", refreshFields);

async function refreshAccount() {
  const box = $("account");
  if (!CLOUD_CONFIGURED) return void (box.textContent = "Serviço em nuvem ainda não configurado nesta versão.");
  $("redirectUrl").textContent = api.identity?.getRedirectURL?.() ?? "(indisponível neste navegador)";
  const s = await currentSession();
  $("login").hidden = !!s;
  $("logout").hidden = !s;
  if (!s) return void (box.textContent = "Você não está conectado.");
  box.textContent = `Conectado como ${s.email ?? "usuário"}. Consultando créditos…`;
  const r: any = await api.runtime.sendMessage({ type: "credits" });
  box.textContent = `Conectado como ${s.email ?? "usuário"}. ${r?.ok ? (r.unlimited ? "Conta admin: uso ilimitado." : `Créditos: ${r.balance}`) : r?.error ?? ""}`;
}

$("login").addEventListener("click", async () => {
  try { await signIn(); } catch (e) { $("account").textContent = `Erro no login: ${(e as Error).message}`; return; }
  refreshAccount();
});
$("logout").addEventListener("click", async () => { await signOut(); refreshAccount(); });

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

$("import").addEventListener("click", async () => {
  const status = $("importStatus");
  const file = $<HTMLInputElement>("file").files?.[0];
  if (!file) return void (status.textContent = "Escolha um arquivo primeiro.");
  const btn = $<HTMLButtonElement>("import");
  btn.disabled = true;
  status.className = "";
  try {
    status.textContent = "Lendo o arquivo…";
    const text = await extractText(file);
    $("rawText").textContent = text;
    const settings = await store.getSettings();
    status.textContent = `Organizando o CV com ${PROVIDERS.find((p) => p.id === settings.providerId)?.label ?? settings.providerId}…`;
    const r: any = await api.runtime.sendMessage({ type: "importCv", text });
    if (!r?.ok) throw new Error(r?.error ?? "Erro desconhecido");
    $<HTMLTextAreaElement>("cv").value = JSON.stringify(r.cv, null, 2);
    status.className = "ok";
    status.textContent =
      settings.providerId === "mock"
        ? "Importado em modo Mock (só nome, contato e resumo). Escolha um provedor de IA e salve para uma importação completa."
        : "Importado. Revise o JSON abaixo e clique em Salvar.";
  } catch (e) {
    status.className = "error";
    status.textContent = `Erro: ${(e as Error).message}`;
  } finally {
    btn.disabled = false;
  }
});

load();
