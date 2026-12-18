// Sites de vaga reconhecidos. Fora deles a vaga vem do leitor genérico ou do texto selecionado ("other").
import type { JobSource } from "./types";

export const SOURCE_LABEL: Record<string, string> = {
  linkedin: "LinkedIn", gupy: "Gupy", indeed: "Indeed", catho: "Catho", vagas: "Vagas.com", infojobs: "InfoJobs",
};

const HOSTS: [RegExp, JobSource][] = [
  [/(^|\.)linkedin\.com$/, "linkedin"],
  [/(^|\.)gupy\.io$/, "gupy"],
  [/(^|\.)indeed\.com(\.[a-z]{2})?$|(^|\.)indeed\.[a-z]{2}$/, "indeed"],
  [/(^|\.)catho\.com\.br$/, "catho"],
  [/(^|\.)vagas\.com\.br$/, "vagas"],
  [/(^|\.)infojobs\.com\.br$/, "infojobs"],
];

export function sourceOf(url: string): JobSource {
  let host = "";
  try { host = new URL(url).hostname; } catch { /* url inválida */ }
  return HOSTS.find(([re]) => re.test(host))?.[1] ?? "other";
}

/** Sites brasileiros em que o botão na página pode aparecer, se o usuário permitir (permissão opcional). */
export const EXTRA_SITES = [
  "https://*.indeed.com/*",
  "https://*.catho.com.br/*",
  "https://www.vagas.com.br/*",
  "https://*.infojobs.com.br/*",
];

/** A URL parece ser de uma vaga específica (e não de uma busca ou da home)? */
export function looksLikeJobPage(url: string): boolean {
  let u: URL;
  try { u = new URL(url); } catch { return false; }
  switch (sourceOf(url)) {
    case "indeed": return /\/viewjob|\/m\/basecamp\/viewjob|\/rc\/clk/.test(u.pathname) || u.searchParams.has("vjk") || u.searchParams.has("jk");
    case "catho": return /\/vagas\/[^/]+\/\d+/.test(u.pathname);
    case "vagas": return /\/vagas\/v\d+/.test(u.pathname);
    case "infojobs": return /vaga-de-.+__\d+\.aspx/i.test(u.pathname);
    default: return false;
  }
}
