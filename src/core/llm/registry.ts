import type { LlmProvider, ProviderSettings } from "./provider";
import { MockProvider } from "./providers/mock";

// Provedores reais entram aqui depois da escolha do usuário.
export function createProvider(settings: ProviderSettings): LlmProvider {
  switch (settings.providerId) {
    case "mock":
      return new MockProvider();
    default:
      throw new Error(`Provedor de LLM não configurado: ${settings.providerId}`);
  }
}
