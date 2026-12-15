// Contrato único para qualquer LLM. O provedor concreto (pago, local ou embutido
// no navegador) ainda será escolhido pelo usuário; o resto do código só conhece esta interface.
export interface LlmRequest {
  system: string;
  user: string;
  /** Quando presente, o provedor deve devolver JSON válido conforme este schema. */
  jsonSchema?: Record<string, unknown>;
  maxTokens?: number;
}

export interface LlmProvider {
  readonly id: string;
  complete(req: LlmRequest): Promise<string>;
}

export interface ProviderSettings {
  providerId: string; // ex.: "mock"
  apiKey?: string;
  model?: string;
  baseUrl?: string; // para provedores locais (ex.: Ollama)
}
