// Pipeline de adaptação: vaga + CV -> CV adaptado (e traduzido) + relatório ATS antes/depois.
import { extractKeywords, type JobKeyword, sanitizeKeywords, scoreWeighted } from "./ats/keywords";
import { chooseFormat } from "./formats/region";
import type { LlmProvider } from "./llm/provider";
import { detectLanguage } from "./translate/detect";
import type { AdaptationResult, CV, JobPosting } from "./types";

export const SYSTEM_PROMPT = `Você é um especialista em recrutamento e em sistemas ATS (Gupy, Workday, Greenhouse, Lever etc.).
Sua tarefa tem duas partes.

PARTE 1 — Palavras-chave da vaga (olhe só a VAGA, não o CV):
Liste de 10 a 25 termos que um filtro ATS usaria para ranquear candidatos: linguagens, frameworks, ferramentas,
plataformas, bancos de dados, metodologias, certificações, formação exigida, título do cargo e senioridade,
domínio de negócio e competências comportamentais pedidas explicitamente.
Ignore palavras genéricas, nome da empresa, benefícios, textos institucionais (missão, diversidade, cultura) e verbos comuns.
Escreva cada termo como aparece na vaga, no idioma de destino. required=true para requisito obrigatório,
false para desejável. Em aliases, variações aceitas (siglas, grafias: "JS", "Javascript"; "CI/CD", "integração contínua").
kind: "hard" (técnica), "tool" (ferramenta/plataforma), "cert", "domain", "title" ou "soft".

PARTE 2 — Reescreva o CV para maximizar a aderência a esses termos:
1. NUNCA invente empregos, cargos, datas, diplomas, certificações, números ou competências que o CV não sustente.
2. Para cada termo que o CV comprova (direta ou claramente equivalente — ex.: o CV diz "testes unitários com Jest" e a vaga
   pede "testes automatizados"), use o termo EXATO da vaga: no resumo, nas competências e no bullet da experiência correspondente.
   ATS faz busca literal, então sinônimos não contam.
3. Crie ou ajuste um grupo de competências com os termos exatos da vaga que o candidato possui.
4. O headline pode usar o título da vaga apenas se for compatível com a experiência real.
5. Escreva todo o conteúdo no idioma de destino (traduza se necessário), mantendo nomes próprios.
   Em português, use a variante do país da vaga (Brasil ou Portugal) de forma consistente.
6. Bullets curtos, verbos de ação, resultados quantificados apenas com números que já estão no CV.
7. Responda apenas com JSON, sem texto antes ou depois:
   {"keywords": [{"term": "...", "aliases": ["..."], "required": true, "kind": "hard"}],
    "cv": <CV no mesmo schema>, "notes": [<observações para o candidato>]}
   Nas notes, diga quais requisitos obrigatórios o candidato não comprova, para ele decidir se tem e quer acrescentar.`;

/** Lista de reserva (sem LLM): termos mais frequentes da vaga. */
const fallbackKeywords = (job: JobPosting): JobKeyword[] =>
  extractKeywords(`${job.title}\n${job.description}`, 20).map((term) => ({ term }));

export async function adaptCv(cv: CV, job: JobPosting, llm: LlmProvider): Promise<AdaptationResult> {
  const targetLanguage = job.language ?? detectLanguage(job.description);
  const format = chooseFormat(job);

  const raw = await llm.complete({
    system: SYSTEM_PROMPT,
    user: JSON.stringify({
      targetLanguage,
      outputFormat: format,
      job: { title: job.title, company: job.company, location: job.location, description: job.description },
      cv,
    }),
    maxTokens: 8000,
  });

  const parsed = JSON.parse(raw) as { cv: CV; notes?: string[]; keywords?: unknown };
  const adapted: CV = { ...parsed.cv, language: targetLanguage };
  const keywords = sanitizeKeywords(parsed.keywords) ?? fallbackKeywords(job);
  return { cv: adapted, format, before: scoreWeighted(cv, keywords), after: scoreWeighted(adapted, keywords), notes: parsed.notes ?? [] };
}
