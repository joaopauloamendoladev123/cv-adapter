// Pipeline de adaptação: vaga + CV -> CV adaptado (e traduzido) + relatório ATS antes/depois.
import { extractKeywords, scoreCv } from "./ats/keywords";
import { chooseFormat } from "./formats/region";
import type { LlmProvider } from "./llm/provider";
import { detectLanguage } from "./translate/detect";
import type { AdaptationResult, CV, JobPosting } from "./types";

export const SYSTEM_PROMPT = `Você é um especialista em recrutamento e sistemas ATS.
Reescreva o CV recebido para maximizar a aderência à vaga, seguindo estas regras:
1. NUNCA invente empregos, cargos, datas, diplomas, certificações ou competências que o CV não sustente.
   Você pode reformular, reordenar, priorizar e usar a terminologia exata da vaga para experiências reais.
2. Use as palavras-chave da vaga de forma literal quando houver correspondência real (ATS faz busca exata).
3. Escreva todo o conteúdo no idioma de destino indicado (traduza se necessário), mantendo nomes próprios.
4. Bullets curtos, verbos de ação, resultados quantificados quando o CV original tiver os números.
5. Responda apenas com JSON: {"cv": <CV no mesmo schema>, "notes": [<observações para o candidato>]}.
   Nas notes, liste as palavras-chave da vaga que o candidato não comprova, para ele decidir.`;

export async function adaptCv(cv: CV, job: JobPosting, llm: LlmProvider): Promise<AdaptationResult> {
  const keywords = extractKeywords(`${job.title}\n${job.description}`);
  const before = scoreCv(cv, keywords);
  const targetLanguage = job.language ?? detectLanguage(job.description);
  const format = chooseFormat(job);

  const raw = await llm.complete({
    system: SYSTEM_PROMPT,
    user: JSON.stringify({
      targetLanguage,
      outputFormat: format,
      job: { title: job.title, company: job.company, location: job.location, description: job.description },
      keywords,
      missingKeywords: before.missing,
      cv,
    }),
    maxTokens: 8000,
  });

  const parsed = JSON.parse(raw) as { cv: CV; notes?: string[] };
  const adapted: CV = { ...parsed.cv, language: targetLanguage };
  return { cv: adapted, format, before, after: scoreCv(adapted, keywords), notes: parsed.notes ?? [] };
}
