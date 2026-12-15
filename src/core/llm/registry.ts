import { EDITION } from "../../config";
import type { LlmProvider, ProviderSettings } from "./provider";
import { ANTHROPIC_DEFAULT_MODEL, AnthropicProvider } from "./providers/anthropic";
import { MockProvider } from "./providers/mock";
import { OLLAMA_DEFAULT_URL, OllamaProvider } from "./providers/ollama";
import { OpenAiProvider } from "./providers/openai";

export interface ProviderInfo {
  id: string;
  label: string;
  needsKey: boolean;
  defaultModel?: string;
  defaultBaseUrl?: string;
  /** Origem que a extensão precisa poder acessar (pedida ao salvar as opções). */
  origin?: string;
}

const ALL_PROVIDERS: ProviderInfo[] = [
  { id: "cloud", label: "Minha conta CV Adapter (créditos)", needsKey: false },
  { id: "anthropic", label: "Claude (Anthropic)", needsKey: true, defaultModel: ANTHROPIC_DEFAULT_MODEL, origin: "https://api.anthropic.com/*" },
  { id: "openai", label: "OpenAI", needsKey: true, origin: "https://api.openai.com/*" },
  { id: "ollama", label: "Ollama (local, gratuito)", needsKey: false, defaultBaseUrl: OLLAMA_DEFAULT_URL, origin: "http://localhost:11434/*" },
  { id: "mock", label: "Mock (desenvolvimento, sem IA real)", needsKey: false },
];

/** Na versão publicada só existe a conta com créditos; chave própria e Ollama ficam na versão de desenvolvimento. */
export const PROVIDERS: ProviderInfo[] = EDITION === "cloud" ? ALL_PROVIDERS.filter((p) => p.id === "cloud") : ALL_PROVIDERS;

export function createProvider(settings: ProviderSettings): LlmProvider {
  switch (settings.providerId) {
    case "anthropic":
      return new AnthropicProvider(settings);
    case "openai":
      return new OpenAiProvider(settings);
    case "ollama":
      return new OllamaProvider(settings);
    case "mock":
      return new MockProvider();
    case "cloud":
      throw new Error("A conta em nuvem é atendida pelo servidor, não por um provedor local.");
    default:
      throw new Error(`Provedor de LLM desconhecido: ${settings.providerId}`);
  }
}
