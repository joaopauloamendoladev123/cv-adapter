// Análise ATS local, grátis e ilimitada: não chama IA nem servidor.
// Acha na vaga os termos do dicionário (com variações), decide o que é obrigatório pela seção em que aparecem
// e mede o CV com a mesma pontuação ponderada usada depois da adaptação.
import type { JobPreview } from "../analyze";
import type { CV, JobPosting } from "../types";
import { extractKeywords, type JobKeyword, normalize, scoreWeighted } from "./keywords";
import { type DictTerm, SKILLS } from "./skills-dict";

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Siglas curtas (JS, IA, PM, Go...) só valem escritas como na vaga, em maiúsculas, para não casar com palavras comuns. */
const isShort = (a: string) => a.replace(/[^A-Za-z0-9]/g, "").length <= 3 || a === "Go";

function matcher(alias: string): (raw: string, norm: string) => boolean {
  if (isShort(alias)) {
    // "Go" em inglês também é verbo ("go to", "go-live"): só conta fora dessas expressões.
    const tail = alias === "Go" ? "(?![\\p{L}\\p{N}+#]|\\s+to\\b|-live|\\s+live)" : "(?![\\p{L}\\p{N}+#])";
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${esc(alias)}${tail}`, "u");
    return (raw) => re.test(raw);
  }
  const re = new RegExp(`(?<![a-z0-9])${esc(normalize(alias))}(?![a-z0-9+#])`);
  return (_raw, norm) => re.test(norm);
}

const MATCHERS = new Map<DictTerm, ((raw: string, norm: string) => boolean)[]>();
const matchersOf = (d: DictTerm) => {
  let m = MATCHERS.get(d);
  if (!m) MATCHERS.set(d, (m = [d.term, ...d.aliases].map(matcher)));
  return m;
};

const OPTIONAL = /diferencia|desejav|desejad|nice to have|nice-to-have|\bplus\b|bonus|b[oô]nus|seria (um|otimo|legal)|sera um|preferred|preferable|deseable|valorizamos|valorizado|se voce tiver|ganha pontos|good to have/;
const INLINE_OPTIONAL = /(?=\b(?:diferenciais|diferencial|desej[aá]vel|desej[aá]veis|nice to have|b[oô]nus|preferred|deseable)\b)/i;
const PERKS = /beneficio|benefits|perks|o que oferecemos|oferecemos|what we offer|we offer|plano de saude|plano odontologico|vale[- ](refeicao|alimentacao|transporte)|gympass|wellhub|\bvr\b|\bva\b|health insurance|sobre (a|nossa) empresa|quem somos|about us/;
const REQUIRED = /requisit|obrigat|exig|qualifica|requirements|must have|must-have|o que (esperamos|buscamos|precisamos)|o que voce precisa|what (you|we)|responsab|atividades|voce vai|you will|perfil/;

/** Divide a vaga em linhas marcadas como opcionais quando estão numa seção de "diferenciais" ou falam disso na própria linha. */
function lines(text: string): { raw: string; norm: string; optional: boolean }[] {
  let section: "req" | "opt" | "skip" = "req";
  const out: { raw: string; norm: string; optional: boolean }[] = [];
  for (const raw of text.split(/\n+/)) {
    const norm = normalize(raw);
    const trimmed = raw.trim();
    const heading = trimmed.length <= 70 && (/[:：]/.test(trimmed) || !/[.;,]/.test(trimmed) && trimmed.split(/\s+/).length <= 7);
    if (heading && PERKS.test(norm)) section = "skip";
    else if (heading && OPTIONAL.test(norm)) section = "opt";
    else if (heading && REQUIRED.test(norm)) section = "req";
    // Benefícios e texto institucional não são requisitos (ex.: "plano de saúde" não faz da vaga uma vaga da área de saúde).
    if (section === "skip" || PERKS.test(norm)) continue;
    // "Requisitos: A, B. Desejável: C" na mesma linha: o que vem antes do marcador segue a seção, o resto é diferencial.
    const parts = raw.split(INLINE_OPTIONAL);
    parts.forEach((part, i) => {
      if (!part.trim()) return;
      out.push({ raw: part, norm: normalize(part), optional: section === "opt" || i > 0 || (parts.length === 1 && OPTIONAL.test(norm)) });
    });
  }
  return out;
}

const KIND_ORDER: Record<string, number> = { hard: 0, tool: 0, cert: 1, title: 2, domain: 3, soft: 4 };

/** Termos que um ATS procuraria nesta vaga, só com o dicionário local (máx. 25). */
export function localKeywords(job: Pick<JobPosting, "title" | "description">): JobKeyword[] {
  const text = `${job.description ?? ""}`;
  const ls = lines(text);
  const title = { raw: job.title ?? "", norm: normalize(job.title ?? "") };
  const found: (JobKeyword & { hits: number; lines: Set<number> })[] = [];
  for (const d of SKILLS) {
    const ms = matchersOf(d);
    let hits = 0, req = false;
    const at = new Set<number>();
    ls.forEach((l, i) => { if (ms.some((m) => m(l.raw, l.norm))) { hits++; at.add(i); if (!l.optional) req = true; } });
    const inTitle = ms.some((m) => m(title.raw, title.norm));
    if (!hits && !inTitle) continue;
    found.push({ term: d.term, aliases: d.aliases, kind: d.kind, required: d.kind !== "soft" && d.kind !== "domain" && (req || inTitle), hits: hits + (inTitle ? 3 : 0), lines: inTitle ? new Set([...at, -1]) : at });
  }
  // Termo que só aparece dentro de um mais específico ("Inglês" em "inglês avançado", "React" em "React Native") fica só o específico.
  const word = (a: string, b: string) => new RegExp(`(^|\\s)${esc(normalize(a))}(\\s|$)`).test(normalize(b));
  for (let i = found.length - 1; i >= 0; i--) {
    const a = found[i];
    if (found.some((b) => b !== a && b.term.length > a.term.length && word(a.term, b.term) && [...a.lines].every((x) => b.lines.has(x)))) found.splice(i, 1);
  }
  found.sort((a, b) => Number(b.required) - Number(a.required) || KIND_ORDER[a.kind!] - KIND_ORDER[b.kind!] || b.hits - a.hits);
  let out: JobKeyword[] = found.slice(0, 25).map(({ hits: _h, lines: _l, ...k }) => k);
  if (out.length < 3) {
    // Vaga fora do dicionário (área muito específica): usa os termos mais frequentes do texto.
    const extra = extractKeywords(`${job.title ?? ""}\n${text}`, 15).filter((t) => !out.some((k) => normalize(k.term) === t));
    out = [...out, ...extra.map((term) => ({ term, required: false }))].slice(0, 15);
  }
  return out;
}

/** Análise de lacunas grátis: pontuação do CV atual e o que falta, sem IA. */
export function analyzeLocal(cv: CV, job: Pick<JobPosting, "title" | "description">): JobPreview & { keywords: JobKeyword[] } {
  const keywords = localKeywords(job);
  const before = scoreWeighted(cv, keywords);
  const missingRequired = keywords.filter((k) => k.required && before.missing.includes(k.term)).map((k) => k.term);
  return { before, total: keywords.length, missingRequired, keywords };
}
