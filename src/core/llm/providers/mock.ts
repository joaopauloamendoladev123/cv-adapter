// Provedor de desenvolvimento: não chama rede. Devolve o CV recebido com os termos
// ausentes acrescentados como competências, para exercitar o pipeline ponta a ponta.
import type { LlmProvider, LlmRequest } from "../provider";

export class MockProvider implements LlmProvider {
  readonly id = "mock";
  async complete(req: LlmRequest): Promise<string> {
    const payload = JSON.parse(req.user) as { cv: { skills: { name: string; keywords: string[] }[] }; missingKeywords: string[] };
    const cv = structuredClone(payload.cv);
    if (payload.missingKeywords?.length) {
      cv.skills.push({ name: "Competências relacionadas à vaga (mock)", keywords: payload.missingKeywords.slice(0, 10) });
    }
    return JSON.stringify({ cv, notes: ["Resposta gerada pelo provedor mock, sem LLM real."] });
  }
}
