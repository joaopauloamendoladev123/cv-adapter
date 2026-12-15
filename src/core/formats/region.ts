// Decide o formato de saída a partir do país/idioma da vaga.
import type { JobPosting, OutputFormat } from "../types";

// UE + EEE + Suíça: mercados onde o Europass é aceito/esperado com frequência.
const EUROPASS_COUNTRIES = new Set([
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU",
  "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE", "IS", "LI", "NO", "CH",
]);

const COUNTRY_HINTS: Record<string, string> = {
  portugal: "PT", lisboa: "PT", lisbon: "PT", porto: "PT",
  germany: "DE", alemanha: "DE", deutschland: "DE", berlin: "DE", munich: "DE",
  spain: "ES", espanha: "ES", madrid: "ES", barcelona: "ES",
  france: "FR", franca: "FR", paris: "FR",
  italy: "IT", italia: "IT", netherlands: "NL", holanda: "NL", amsterdam: "NL",
  ireland: "IE", irlanda: "IE", dublin: "IE", belgium: "BE", poland: "PL",
  brasil: "BR", brazil: "BR", "sao paulo": "BR",
  "united states": "US", usa: "US", "united kingdom": "GB", london: "GB",
};

export function guessCountry(location = ""): string | undefined {
  const norm = location.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  for (const [hint, code] of Object.entries(COUNTRY_HINTS)) if (norm.includes(hint)) return code;
  return undefined;
}

export function chooseFormat(job: JobPosting): OutputFormat {
  const country = job.country ?? guessCountry(job.location);
  if (country && EUROPASS_COUNTRIES.has(country)) return "europass";
  if (/\beuropass\b/i.test(job.description)) return "europass";
  return "ats-standard";
}
