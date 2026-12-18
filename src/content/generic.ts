// Leitor de vaga para os demais sites (Indeed, Catho, Vagas.com, InfoJobs e qualquer página).
// Entra quando o usuário abre o popup (permissão activeTab) ou, se ele permitir nas opções, direto nos sites brasileiros.
// Ordem: JSON-LD (schema.org JobPosting), seletores conhecidos, título da seção da descrição, texto selecionado.
import { looksLikeJobPage, sourceOf } from "../core/sources";
import type { JobPosting } from "../core/types";
import { api, fromJsonLd, registerExtractor, sectionByHeading, textOf } from "./common";
import { mountPageButton } from "./page-button";

const SELECTORS: Record<string, { desc: string[]; title: string[]; company: string[]; location: string[] }> = {
  indeed: {
    desc: ["#jobDescriptionText", '[data-testid="jobsearch-JobComponent-description"]', ".jobsearch-JobComponent-description"],
    title: ['[data-testid="jobsearch-JobInfoHeader-title"]', "h1.jobsearch-JobInfoHeader-title", ".jobsearch-JobInfoHeader-title", "h2.jobsearch-JobInfoHeader-title"],
    company: ['[data-testid="inlineHeader-companyName"]', '[data-company-name="true"]', ".jobsearch-CompanyInfoContainer a"],
    location: ['[data-testid="inlineHeader-companyLocation"]', '[data-testid="job-location"]', '[data-testid="jobsearch-JobInfoHeader-companyLocation"]'],
  },
  vagas: {
    desc: [".job-description__text", ".job-tab-content.job-description", "[itemprop=description]", ".texto"],
    title: [".job-shortdescription__title", "h1"],
    company: [".job-shortdescription__company", "[itemprop=hiringOrganization]"],
    location: [".info-localizacao", ".job-breadcrumb__item--location", "[itemprop=jobLocation]"],
  },
  catho: {
    desc: ['[data-testid="job-description"]', "#job-description", '[class*="JobDescription"]', '[class*="job-description"]', "article"],
    title: ['[data-testid="job-title"]', "h1"],
    company: ['[data-testid="company-name"]', '[class*="CompanyName"]'],
    location: ['[data-testid="job-location"]', '[class*="Location"]'],
  },
  infojobs: {
    desc: ["#vacancyDescription", '[class*="vacancy-description"]', '[class*="description"] .text-break', "[itemprop=description]"],
    title: ["h2.font-weight-bold", "h1"],
    company: ['[class*="company"] a', "[itemprop=hiringOrganization]"],
    location: ['[class*="location"]', "[itemprop=jobLocation]"],
  },
};

const HEADINGS = /^(descri[cç][aã]o( da vaga| do cargo| completa da vaga)?|sobre a vaga|detalhes da vaga|atividades e responsabilidades|job description|full job description|about the job|about the role|descripci[oó]n( del puesto| de la vacante| del empleo)?)\s*:?$/i;

const clean = (s?: string) => s?.replace(/\s+/g, " ").trim() || undefined;

async function extract(): Promise<JobPosting | undefined> {
  const source = sourceOf(location.href);
  const sel = SELECTORS[source];
  const ld = fromJsonLd() ?? {};
  let description = ld.description ?? (sel ? textOf(...sel.desc) : undefined);
  if (!description || description.length < 150) description = (await sectionByHeading(HEADINGS)) ?? description;
  if (!description || description.length < 150) {
    // Último recurso: o texto que o usuário selecionou na página.
    const selected = String(getSelection() ?? "").trim();
    if (selected.length >= 100) description = selected;
  }
  if (!description) return undefined;
  const country = ld.country ?? (["catho", "vagas", "infojobs"].includes(source) || /^br\./.test(location.hostname) ? "BR" : undefined);
  return {
    source,
    url: location.href,
    title: clean(ld.title ?? (sel ? textOf(...sel.title) : undefined) ?? textOf("h1") ?? document.title)!,
    company: clean(ld.company ?? (sel ? textOf(...sel.company) : undefined)),
    location: clean(ld.location ?? (sel ? textOf(...sel.location) : undefined)),
    country,
    description,
  };
}

const known = sourceOf(location.href) !== "other";
registerExtractor(extract, known ? () => looksLikeJobPage(location.href) : undefined);

// Menu do botão direito ("Adaptar meu CV com o texto selecionado"): mostra a análise na própria página.
const g = globalThis as any;
if (!g.__cvAdapterSelection) {
  g.__cvAdapterSelection = true;
  api.runtime.onMessage.addListener((msg: any, _s: unknown, sendResponse: (r: unknown) => void) => {
    if (msg?.type !== "analyzeSelection" || !msg.job) return;
    mountPageButton(() => false, async () => msg.job).analyze(msg.job as JobPosting);
    sendResponse({ ok: true });
  });
}
