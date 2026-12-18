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
   Mantenha o nome de cada cargo como no original (só traduza, se o idioma mudar).
   NUNCA remova tecnologias, ferramentas ou práticas que já estão no CV (ex.: CI/CD, Jenkins); pode reagrupá-las.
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
   Nas notes, diga quais requisitos obrigatórios o candidato não comprova, para ele decidir se tem e quer acrescentar.
   Escreva as notes no idioma de "notesLanguage" (pt = português do Brasil, en = inglês, es = espanhol): são para o candidato, não para o recrutador, mesmo que o CV esteja em outro idioma.
   Não comente nas notes palavras de cultura, benefícios ou domínio da empresa.`;

/** Países/locais de língua portuguesa: vaga aí sai em português, salvo se a descrição for claramente de outro idioma. */
const PT_PLACE = /\b(brasil|brazil|portugal|s[aã]o paulo|rio de janeiro|belo horizonte|curitiba|porto alegre|recife|salvador|fortaleza|bras[ií]lia|campinas|florian[oó]polis|lisboa|porto)\b|remoto|h[ií]brido|presencial/i;

/** Idioma de saída: o da vaga. Em dúvida, o do CV do candidato (nunca um terceiro idioma "chutado"). */
export function pickTargetLanguage(cv: CV, job: JobPosting): string {
  const fallback = cv.language || "pt";
  const detected = detectLanguage(`${job.title}\n${job.description}`, fallback);
  if (detected !== "pt" && PT_PLACE.test(job.location ?? "")) {
    const strong = detectLanguage(job.description, "pt");
    return strong === detected ? detected : "pt";
  }
  return detected;
}

/** Lista de reserva (sem LLM): termos mais frequentes da vaga. */
const fallbackKeywords = (job: JobPosting): JobKeyword[] =>
  extractKeywords(`${job.title}\n${job.description}`, 20).map((term) => ({ term }));

export async function adaptCv(cv: CV, job: JobPosting, llm: LlmProvider, notesLanguage = "pt"): Promise<AdaptationResult> {
  const targetLanguage = pickTargetLanguage(cv, job);
  const format = chooseFormat(job);

  const raw = await llm.complete({
    system: SYSTEM_PROMPT,
    user: JSON.stringify({
      targetLanguage,
      notesLanguage: ["pt", "en", "es"].includes(notesLanguage) ? notesLanguage : "pt",
      outputFormat: format,
      job: { title: job.title, company: job.company, location: job.location, description: job.description },
      cv,
    }),
    maxTokens: 8000,
  });

  const parsed = JSON.parse(raw) as { cv: CV; notes?: string[]; keywords?: unknown };
  const adapted: CV = { ...parsed.cv, language: targetLanguage };
  const keywords = sanitizeKeywords(parsed.keywords) ?? fallbackKeywords(job);
  const before = scoreWeighted(cv, keywords);
  // Rede de segurança: um termo da vaga que o CV original já tinha não pode sumir na reescrita.
  const lost = before.matched.filter((t) => !scoreWeighted(adapted, keywords.filter((k) => k.term === t)).matched.length);
  if (lost.length) restoreTerms(adapted, lost, targetLanguage);
  return { cv: adapted, format, before, after: scoreWeighted(adapted, keywords), notes: parsed.notes ?? [] };
}

const EXTRA_GROUP: Record<string, string> = { pt: "Outras competências", en: "Additional skills", es: "Otras competencias", de: "Weitere Kenntnisse", fr: "Autres compétences", it: "Altre competenze" };

/** Devolve ao CV adaptado termos que existiam no original e o LLM removeu. */
export function restoreTerms(cv: CV, terms: string[], lang: string) {
  cv.skills ??= [];
  const name = EXTRA_GROUP[lang] ?? EXTRA_GROUP.en;
  let group = cv.skills.find((g) => g.name === name);
  if (!group) cv.skills.push((group = { name, keywords: [] }));
  for (const t of terms) if (!group.keywords.includes(t)) group.keywords.push(t);
}
