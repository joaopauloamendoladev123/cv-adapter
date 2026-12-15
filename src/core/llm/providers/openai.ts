// Provedor OpenAI via HTTP (Chat Completions), com a chave do próprio usuário.
import { extractJson } from "../json";
import type { LlmProvider, LlmRequest, ProviderSettings } from "../provider";

export class OpenAiProvider implements LlmProvider {
  readonly id = "openai";
  constructor(private settings: ProviderSettings) {
    if (!settings.apiKey) throw new Error("Informe a chave de API da OpenAI nas opções.");
    if (!settings.model) throw new Error("Informe o modelo da OpenAI nas opções (ex.: o nome exibido no painel da OpenAI).");
  }

  async complete(req: LlmRequest): Promise<string> {
    const base = this.settings.baseUrl || "https://api.openai.com/v1";
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.settings.apiKey}` },
      body: JSON.stringify({
        model: this.settings.model,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: req.system },
          { role: "user", content: req.user },
        ],
      }),
    });
    if (!res.ok) throw new Error(`Erro da API OpenAI (${res.status}): ${(await res.text()).slice(0, 300)}`);
    const data = await res.json();
    return extractJson(data.choices?.[0]?.message?.content ?? "");
  }
}
