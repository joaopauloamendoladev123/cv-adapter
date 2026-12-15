// Provedor Claude via SDK oficial da Anthropic. A chave é do próprio usuário.
import Anthropic from "@anthropic-ai/sdk";
import { extractJson } from "../json";
import type { LlmProvider, LlmRequest, ProviderSettings } from "../provider";

// Teto de custo definido pelo produto: nenhum modelo acima do Sonnet.
export const ANTHROPIC_DEFAULT_MODEL = "claude-sonnet-5-5";

// Modelos que aceitam o recuo automático no servidor quando o classificador recusa.
// O Claude Haiku 5.5 não tem esse recurso.
const SERVER_FALLBACK_MODELS = new Set(["claude-sonnet-5-5", "claude-opus-5-5", "claude-opus-5", "claude-fable-5-2", "claude-fable-5-1"]);

export interface CallMeta {
  model: string;
  usage: Anthropic.Beta.BetaUsage;
  stop_reason: string | null;
}

export class AnthropicProvider implements LlmProvider {
  readonly id = "anthropic";
  private client: Anthropic;
  private model: string;
  /** Dados da última chamada (modelo servido, tokens), usados na avaliação e na cobrança. */
  lastMeta?: CallMeta;

  constructor(settings: ProviderSettings) {
    if (!settings.apiKey) throw new Error("Informe a chave de API da Anthropic nas opções.");
    // A chamada parte do background da extensão (não da página do site), com a chave do usuário.
    this.client = new Anthropic({ apiKey: settings.apiKey, dangerouslyAllowBrowser: true });
    this.model = settings.model || ANTHROPIC_DEFAULT_MODEL;
  }

  async complete(req: LlmRequest): Promise<string> {
    try {
      // Streaming evita timeout em respostas longas (um CV inteiro reescrito).
      const message = await this.client.beta.messages
        .stream({
          model: this.model,
          max_tokens: req.maxTokens ?? 16000,
          output_config: { effort: "medium" },
          // Se o classificador de segurança recusar, a API refaz a chamada num modelo de reserva.
          ...(SERVER_FALLBACK_MODELS.has(this.model) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
          system: req.system,
          messages: [{ role: "user", content: req.user }],
        })
        .finalMessage();

      this.lastMeta = { model: message.model, usage: message.usage, stop_reason: message.stop_reason };
      if (message.stop_reason === "refusal") throw new Error("O modelo recusou a solicitação.");
      if (message.stop_reason === "max_tokens") throw new Error("A resposta foi cortada (limite de tokens).");
      const text = message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
      return extractJson(text);
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError) throw new Error("Chave de API da Anthropic inválida.");
      if (e instanceof Anthropic.RateLimitError) throw new Error("Limite de uso da Anthropic atingido; tente de novo em instantes.");
      if (e instanceof Anthropic.APIError) throw new Error(`Erro da API Anthropic (${e.status}): ${e.message}`);
      throw e;
    }
  }
}
