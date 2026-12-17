// Detecção de idioma leve e sem rede (heurística por palavras funcionais).
// Só usa palavras EXCLUSIVAS de cada idioma: palavras comuns a vários (ex.: "e", "con", "per", "que", "para")
// faziam vagas em português saírem como italiano.
const MARKERS: Record<string, string[]> = {
  pt: ["voce", "voces", "nao", "sao", "tambem", "experiencia", "vaga", "vagas", "conhecimento", "conhecimentos", "desenvolvimento",
       "atividades", "requisitos", "beneficios", "empresa", "trabalho", "nosso", "nossa", "nossos", "seu", "sua", "pelo", "pela",
       "uma", "um", "em", "do", "da", "dos", "das", "no", "na", "nos", "nas", "ao", "aos", "ou", "com", "mais", "como"],
  en: ["the", "and", "with", "you", "your", "experience", "will", "our", "we", "are", "of", "to", "for", "is", "skills", "team"],
  es: ["usted", "experiencia", "los", "las", "del", "con", "una", "para", "nuestro", "nuestra", "trabajo", "conocimientos",
       "requisitos", "y", "el", "es", "muy", "tambien", "desarrollo", "empresa"],
  de: ["und", "mit", "sie", "erfahrung", "wir", "die", "der", "das", "ist", "fur", "ein", "eine", "kenntnisse", "bei", "auf"],
  fr: ["et", "avec", "vous", "nous", "les", "des", "est", "pour", "une", "dans", "sur", "connaissances", "poste", "au", "aux"],
  it: ["esperienza", "siamo", "gli", "della", "delle", "degli", "il", "sono", "conoscenza", "nostro", "nostra", "lavoro",
       "anche", "requisiti", "di", "che", "nel", "nella", "alla"],
};
// Sinais ortográficos fortes (contados no texto original, com acentos).
const ORTHO: Record<string, RegExp> = {
  pt: /ção|ções|ã|õ|ê|nh(?=[aeiou])|lh(?=[aeiou])/g,
  es: /ñ|ción\b|ciones\b|¿|¡/g,
  de: /ß|ä|ö|ü/g,
  fr: /è|ç(?!ão|ões)|œ|à\b|\bl'|\bd'/g,
  it: /\bè\b|zione\b|zioni\b|\bun'/g,
};

const WORD_SETS = Object.fromEntries(Object.entries(MARKERS).map(([l, w]) => [l, new Set(w)])) as Record<string, Set<string>>;

export function languageScores(text: string): Record<string, number> {
  const lower = text.toLowerCase();
  const words = lower.normalize("NFD").replace(/[\u0300-\u036f]/g, "").match(/[a-z]+/g) ?? [];
  const scores: Record<string, number> = {};
  for (const lang of Object.keys(MARKERS)) {
    let n = 0;
    for (const w of words) if (WORD_SETS[lang].has(w)) n++;
    n += 2 * (lower.match(ORTHO[lang] ?? /$^/g)?.length ?? 0);
    scores[lang] = n;
  }
  return scores;
}

/**
 * Idioma mais provável (ISO 639-1). Se o texto for curto ou ambíguo, usa `fallback`
 * (ex.: o idioma do CV do candidato) em vez de arriscar outro idioma.
 */
export function detectLanguage(text: string, fallback = "en"): string {
  const s = languageScores(text);
  const ranked = Object.entries(s).sort((a, b) => b[1] - a[1]);
  const [best, top] = ranked[0];
  const second = ranked[1][1];
  const clear = top >= 3 && top >= second * 1.3;
  return clear ? best : fallback;
}
