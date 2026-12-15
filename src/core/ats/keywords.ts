// Pontuação ATS local e determinística. Não depende de LLM: serve para medir
// o CV antes e depois da adaptação e para orientar o prompt com os termos ausentes.
import type { AtsReport, CV } from "../types";

const STOPWORDS = new Set(
  (
    // pt
    "a o as os um uma uns umas de do da dos das em no na nos nas por para pra com sem sobre entre e ou que se " +
    "como mais menos muito muita muitos muitas ser ter estar sua seu suas seus nosso nossa nossos nossas voce você voces vocês " +
    "vaga vagas empresa empresas time times equipe equipes experiencia experiência experiencias experiências conhecimento conhecimentos " +
    "desejavel desejável desejaveis desejáveis diferencial diferenciais requisitos requisito atividades responsabilidades area área areas áreas " +
    "trabalho trabalhar será sera serão buscamos procuramos temos tem têm fazer faz fazemos feito onde quando quem qual quais " +
    "nao não sim tambem também ja já ainda sempre nunca cada todo toda todos todas outro outra outros outras mesmo mesma " +
    "isso isto disso disto nisso aquilo esse essa esses essas este esta estes estas aqui ali la lá meio forma parte " +
    "pessoa pessoas gente nós nos eles elas ele ela seja sejam está estão estamos somos são foi era vai vamos pode podem " +
    "diferentes diferente continua continuar novo nova novos novas grande grandes melhor melhores dia dias ano anos " +
    "problema problemas oportunidade oportunidades beneficio benefício beneficios benefícios missao missão proposito propósito " +
    "diversidade inclusao inclusão cultura valores juntos junto mundo vida brasil país pais ambiente local horario horário " +
    "contratacao contratação modelo regime clt pj vale auxilio auxílio plano saude saúde sobre nossa voce candidato candidata " +
    "bem bom boa ótimo otimo ideal apaixonado apaixonada desafio desafios impacto crescer crescimento " +
    // en
    "the a an and or of to in on for with without at by from as is are be will you your our we they their this that these those " +
    "it its us me my he she them who what where when which how why also not no yes can could should would must may " +
    "experience knowledge skills skill requirements requirement nice plus strong ability years year team teams work role job " +
    "company people person help make making do does done new great good best world life benefits mission culture diversity " +
    "inclusion opportunity opportunities environment join apply applicants candidate candidates"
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

/** Palavra-chave da vaga extraída pelo LLM (com variações aceitas). */
export interface JobKeyword {
  term: string;
  aliases?: string[];
  required?: boolean;
  kind?: "hard" | "tool" | "cert" | "domain" | "title" | "soft";
}

/** Texto normalizado para busca literal: mantém símbolos internos (node.js, ci/cd, c#) e tira pontuação solta. */
const flat = (t: string) =>
  ` ${normalize(t).replace(/[^a-z0-9+#./]+/g, " ").replace(/[./]+(?=\s|$)|(?<=\s|^)[./]+/g, " ").replace(/\s+/g, " ").trim()} `;

const phrase = (t: string) => tokenize(t).filter((x) => !SPECIAL_TERMS.includes(x) || !t.includes(" ")).join(" ");

/** Pontuação ponderada: requisito obrigatório vale 2, desejável 1, comportamental 0,5. Aceita aliases. */
export function scoreWeighted(cv: CV, keywords: JobKeyword[]): AtsReport {
  const norm = flat(cvToText(cv));
  const toks = ` ${tokenize(cvToText(cv)).join(" ")} `;
  const has = (t: string) => {
    const n = flat(t);
    if (n.trim() && norm.includes(n)) return true;
    const p = phrase(t);
    return !!p && toks.includes(` ${p} `);
  };
  const matched: string[] = [];
  const missing: string[] = [];
  let total = 0;
  let got = 0;
  for (const k of keywords) {
    const w = k.kind === "soft" ? 0.5 : k.required ? 2 : 1;
    total += w;
    if ([k.term, ...(k.aliases ?? [])].some(has)) { got += w; matched.push(k.term); } else missing.push(k.term);
  }
  return { score: total ? Math.round((got / total) * 100) : 0, matched, missing };
}

/** Valida a lista vinda do LLM; devolve undefined se não servir. */
export function sanitizeKeywords(raw: unknown): JobKeyword[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: JobKeyword[] = [];
  for (const k of raw) {
    const term = typeof k === "string" ? k : typeof k?.term === "string" ? k.term : "";
    const key = normalize(term.trim());
    if (!key || key.length > 60 || seen.has(key)) continue;
    seen.add(key);
    out.push({
      term: term.trim(),
      aliases: Array.isArray(k?.aliases) ? k.aliases.filter((a: unknown) => typeof a === "string" && a.trim()).slice(0, 6) : undefined,
      required: k?.required === true,
      kind: typeof k?.kind === "string" ? k.kind : undefined,
    });
  }
  return out.length >= 3 ? out.slice(0, 30) : undefined;
}
