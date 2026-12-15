// Provedor de desenvolvimento: não chama rede.
// - adaptação: devolve o CV com os termos ausentes acrescentados como competências;
// - importação: estrutura o texto com heurísticas simples (nome, e-mail, telefone, resumo).
import { extractKeywords } from "../../ats/keywords";
import type { LlmProvider, LlmRequest } from "../provider";

export class MockProvider implements LlmProvider {
  readonly id = "mock";
  async complete(req: LlmRequest): Promise<string> {
    const payload = JSON.parse(req.user);
    if (payload.task === "structureCv") return JSON.stringify(heuristicCv(payload.text));
    const cv = structuredClone(payload.cv);
    const keywords = extractKeywords(`${payload.job?.title ?? ""}\n${payload.job?.description ?? ""}`, 15);
    cv.skills.push({ name: "Competências relacionadas à vaga (mock)", keywords: keywords.slice(0, 10) });
    return JSON.stringify({ keywords: keywords.map((term) => ({ term })), cv, notes: ["Resposta gerada pelo provedor mock, sem LLM real."] });
  }
}

function heuristicCv(text: string) {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  return {
    basics: {
      name: lines[0] ?? "",
      email: text.match(/[\w.+-]+@[\w-]+\.[\w.-]+/)?.[0],
      phone: text.match(/\+?\d[\d\s().-]{8,}\d/)?.[0],
      summary: lines.slice(1).join(" ").slice(0, 600),
    },
    work: [],
    education: [],
    skills: [],
    languages: [],
  };
}
