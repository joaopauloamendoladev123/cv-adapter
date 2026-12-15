// Detecção de idioma leve e sem rede (heurística por palavras funcionais).
// Pode ser trocada por chrome.i18n.detectLanguage / browser.i18n.detectLanguage.
const MARKERS: Record<string, string[]> = {
  pt: [" que ", " para ", " com ", " voce ", " experiencia ", " vaga ", " nao "],
  en: [" the ", " and ", " with ", " you ", " experience ", " will ", " our "],
  es: [" que ", " para ", " con ", " usted ", " experiencia ", " empresa ", " los "],
  de: [" und ", " mit ", " sie ", " erfahrung ", " wir ", " die ", " der "],
  fr: [" et ", " avec ", " vous ", " experience ", " nous ", " les ", " des "],
  it: [" e ", " con ", " esperienza ", " siamo ", " gli ", " della ", " per "],
};

export function detectLanguage(text: string): string {
  const norm = ` ${text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ")} `;
  let best = "en";
  let bestScore = 0;
  for (const [lang, words] of Object.entries(MARKERS)) {
    const score = words.reduce((n, w) => n + norm.split(w).length - 1, 0);
    if (score > bestScore) [best, bestScore] = [lang, score];
  }
  return best;
}
