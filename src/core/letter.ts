// Carta de apresentação e respostas às perguntas da candidatura (ex.: perguntas da Gupy),
// escritas a partir do CV já adaptado e da vaga. Mesmas regras: nada inventado.
import { extractJson } from "./llm/json";
import type { LlmProvider } from "./llm/provider";
import type { CV, JobRef } from "./types";

export const LETTER_PROMPT = `Você escreve cartas de apresentação curtas e respostas a perguntas de candidatura.
Regras:
1. Use SOMENTE fatos do CV (empresas, cargos, tecnologias, números). NUNCA invente experiência, números ou certificações.
2. Escreva no idioma indicado em "language" (pt = português do Brasil, salvo se a vaga for em Portugal).
3. Carta: 3 parágrafos curtos (máx. 230 palavras), tom profissional e direto, sem clichês ("sou apaixonado", "venho por meio desta").
   Parágrafo 1: cargo e por que a vaga combina. Parágrafo 2: 2 ou 3 resultados/experiências do CV ligados aos requisitos.
   Parágrafo 3: fechamento com disponibilidade. Sem cabeçalho de endereço e sem data. Termine com o nome do candidato.
4. Perguntas (se houver): uma resposta por pergunta, 40 a 120 palavras, em primeira pessoa, apoiada no CV.
   Se o CV não sustentar a resposta, diga com honestidade o que o candidato tem de mais próximo.
5. Responda apenas com JSON: {"letter": "...", "answers": [{"question": "...", "answer": "..."}]}`;

export interface LetterResult { letter: string; answers: { question: string; answer: string }[] }

export const LETTER_LIMITS = { questionsChars: 4000, maxQuestions: 10 };

/** Separa o texto colado em perguntas (uma por linha ou terminando em "?"). */
export function splitQuestions(text: string): string[] {
  return text.slice(0, LETTER_LIMITS.questionsChars).split(/\n+/).map((q) => q.trim()).filter((q) => q.length >= 8).slice(0, LETTER_LIMITS.maxQuestions);
}

export async function writeLetter(cv: CV, job: JobRef & { description?: string }, questions: string[], llm: LlmProvider): Promise<LetterResult> {
  const raw = await llm.complete({
    system: LETTER_PROMPT,
    user: JSON.stringify({ task: "letter", language: cv.language, job, cv, questions }),
    maxTokens: 2500,
  });
  const data = JSON.parse(extractJson(raw));
  const letter = String(data?.letter ?? "").trim();
  if (!letter) throw new Error("A IA não devolveu a carta.");
  const answers = Array.isArray(data?.answers)
    ? data.answers.map((a: any) => ({ question: String(a?.question ?? ""), answer: String(a?.answer ?? "").trim() })).filter((a: any) => a.answer)
    : [];
  return { letter, answers };
}
