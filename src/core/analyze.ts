// Prévia grátis: só extrai as palavras-chave da vaga (modelo barato) e mede o CV atual, sem reescrever nada.
// Serve para mostrar ao usuário sem créditos quanto o CV dele perde nesta vaga antes de pedir que compre.
import { type JobKeyword, sanitizeKeywords, scoreWeighted } from "./ats/keywords";
import { extractJson } from "./llm/json";
import type { LlmProvider } from "./llm/provider";
import type { AtsReport, CV, JobPosting } from "./types";

export const KEYWORDS_PROMPT = `Você é especialista em sistemas ATS (Gupy, Workday, Greenhouse, Lever).
Olhe só a VAGA e liste de 10 a 25 termos que um filtro ATS usaria para ranquear candidatos: linguagens, frameworks, ferramentas,
plataformas, bancos de dados, metodologias, certificações, formação exigida, título do cargo e senioridade, domínio de negócio e
competências comportamentais pedidas explicitamente. Ignore palavras genéricas, nome da empresa, benefícios e textos institucionais.
Escreva cada termo como aparece na vaga. required=true para requisito obrigatório. Em aliases, variações aceitas (siglas, grafias).
kind: "hard", "tool", "cert", "domain", "title" ou "soft".
Responda apenas com JSON: {"keywords": [{"term": "...", "aliases": ["..."], "required": true, "kind": "hard"}]}`;

export interface JobPreview {
  before: AtsReport;
  total: number;
  /** Requisitos obrigatórios que o CV atual não mostra (os que mais pesam). */
  missingRequired: string[];
}

export async function previewJob(cv: CV, job: JobPosting, llm: LlmProvider): Promise<JobPreview> {
  const raw = await llm.complete({
    system: KEYWORDS_PROMPT,
    user: JSON.stringify({ task: "keywords", job: { title: job.title, company: job.company, location: job.location, description: job.description } }),
    maxTokens: 1500,
  });
  const keywords: JobKeyword[] = sanitizeKeywords(JSON.parse(extractJson(raw)).keywords) ?? [];
  if (!keywords.length) throw new Error("Não consegui ler os requisitos da vaga.");
  const before = scoreWeighted(cv, keywords);
  const missingRequired = keywords.filter((k) => k.required && before.missing.includes(k.term)).map((k) => k.term);
  return { before, total: keywords.length, missingRequired };
}
