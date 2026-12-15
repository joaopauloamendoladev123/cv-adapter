// Pontuação ATS local e determinística. Não depende de LLM: serve para medir
// o CV antes e depois da adaptação e para orientar o prompt com os termos ausentes.
import type { AtsReport, CV } from "../types";

const STOPWORDS = new Set(
  (
    // pt
    "a o as os um uma uns umas de do da dos das em no na nos nas por para com sem sobre entre e ou que se " +
    "como mais menos muito ser ter estar sua seu suas seus nosso nossa voce você vaga vagas empresa time equipe " +
    "experiencia experiência conhecimento conhecimentos desejavel desejável diferencial requisitos requisito " +
    "atividades responsabilidades area área trabalho será sera buscamos procuramos " +
    // en
    "the a an and or of to in on for with without at by from as is are be will you your our we they their this that " +
    "experience knowledge skills skill requirements requirement nice plus strong ability years year team work role job"
  ).split(/\s+/),
);

/** Termos técnicos com símbolos que a tokenização simples quebraria. */
const SPECIAL_TERMS = ["c++", "c#", ".net", "node.js", "next.js", "vue.js", "react.js", "ci/cd", "power bi", "machine learning", "scrum master"];

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

export function tokenize(text: string): string[] {
  const norm = normalize(text);
  const found: string[] = [];
  for (const term of SPECIAL_TERMS) if (norm.includes(term)) found.push(term);
  for (const raw of norm.split(/[^a-z0-9+#.]+/)) {
    const t = raw.replace(/^\.+|\.+$/g, "");
    if (t.length < 2 || STOPWORDS.has(t) || /^\d+$/.test(t)) continue;
    found.push(t);
  }
  return found;
}

/**
 * Extrai os termos mais relevantes da vaga (frequência simples, uni e bigramas).
 * Bom o suficiente para um primeiro score; o LLM refina a lista depois.
 */
export function extractKeywords(jobText: string, limit = 30): string[] {
  const tokens = tokenize(jobText);
  const counts = new Map<string, number>();
  for (let i = 0; i < tokens.length; i++) {
    counts.set(tokens[i], (counts.get(tokens[i]) ?? 0) + 1);
    if (i + 1 < tokens.length) {
      const bigram = `${tokens[i]} ${tokens[i + 1]}`;
      counts.set(bigram, (counts.get(bigram) ?? 0) + 0.5);
    }
  }
  return [...counts.entries()]
    .filter(([, n]) => n >= 1)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([term]) => term);
}

export function cvToText(cv: CV): string {
  return [
    cv.basics.headline,
    cv.basics.summary,
    ...cv.work.flatMap((w) => [w.position, w.company, ...w.highlights]),
    ...cv.education.flatMap((e) => [e.degree, e.field, e.institution]),
    ...cv.skills.flatMap((s) => [s.name, ...s.keywords]),
    ...(cv.certifications ?? []).map((c) => c.name),
    ...cv.languages.map((l) => l.language),
  ]
    .filter(Boolean)
    .join("\n");
}

export function scoreCv(cv: CV, keywords: string[]): AtsReport {
  const haystack = ` ${tokenize(cvToText(cv)).join(" ")} `;
  const matched: string[] = [];
  const missing: string[] = [];
  for (const kw of keywords) (haystack.includes(` ${kw} `) ? matched : missing).push(kw);
  const score = keywords.length ? Math.round((matched.length / keywords.length) * 100) : 0;
  return { score, matched, missing };
}
