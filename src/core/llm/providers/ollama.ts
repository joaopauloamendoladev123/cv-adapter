// Provedor local e gratuito via Ollama (https://ollama.com). Não precisa de chave.
// O Ollama precisa aceitar a origem da extensão: OLLAMA_ORIGINS="chrome-extension://*,moz-extension://*".
import { extractJson } from "../json";
import type { LlmProvider, LlmRequest, ProviderSettings } from "../provider";

export const OLLAMA_DEFAULT_URL = "http://localhost:11434";

export class OllamaProvider implements LlmProvider {
  readonly id = "ollama";
  constructor(private settings: ProviderSettings) {
    if (!settings.model) throw new Error("Informe o modelo do Ollama nas opções (ex.: o nome mostrado por `ollama list`).");
  }

  async complete(req: LlmRequest): Promise<string> {
    const base = this.settings.baseUrl || OLLAMA_DEFAULT_URL;
    let res: Response;
    try {
      res = await fetch(`${base}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: this.settings.model,
          stream: false,
          format: "json",
          messages: [
            { role: "system", content: req.system },
            { role: "user", content: req.user },
          ],
        }),
      });
    } catch {
      throw new Error(`Não consegui falar com o Ollama em ${base}. Ele está rodando?`);
    }
    if (res.status === 403) throw new Error("O Ollama recusou a origem da extensão. Configure OLLAMA_ORIGINS (veja o README).");
    if (!res.ok) throw new Error(`Erro do Ollama (${res.status}): ${(await res.text()).slice(0, 300)}`);
    const data = await res.json();
    return extractJson(data.message?.content ?? "");
  }
}
