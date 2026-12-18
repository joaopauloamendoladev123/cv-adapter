// Extrator do LinkedIn Jobs. O LinkedIn é uma SPA e troca classes CSS com frequência, então:
// 1) o script roda em todo linkedin.com e só age em URLs de vaga;
// 2) tenta seletores conhecidos, depois JSON-LD, depois a seção "Sobre a vaga" pelo título.
import { fromJsonLd, registerExtractor, sectionByHeading, textOf } from "./common";

const JOB_HEADINGS = /^(sobre a vaga|about the job|acerca del empleo|à propos de l’offre d’emploi|à propos de l'offre d'emploi|informazioni sull’offerta di lavoro|über den job|info over de vacature)$/i;

function currentJobId(): string | undefined {
  return location.pathname.match(/\/jobs\/view\/(\d+)/)?.[1] ?? new URLSearchParams(location.search).get("currentJobId") ?? undefined;
}

/** "Cargo | Empresa | LinkedIn" -> { title, company } */
function fromDocumentTitle(): { title?: string; company?: string } {
  const parts = document.title.replace(/^\(\d+\)\s*/, "").split(" | ").map((p) => p.trim());
  if (parts.length >= 3 && /linkedin/i.test(parts[parts.length - 1])) return { title: parts[0], company: parts[1] };
  return {};
}

/** Linha "Itália · há 1 mês · Mais de 100 pessoas…" do cabeçalho da vaga -> "Itália". */
function locationFromMetaLine(): string | undefined {
  let best: string | undefined;
  for (const el of document.querySelectorAll<HTMLElement>("span,div,p")) {
    const t = (el.innerText ?? "").trim();
    // Fica com o menor elemento que contém a linha (o mais interno), não com os contêineres.
    if (t.length < 200 && !t.includes("\n") && / · /.test(t) && /(há \d|\d+ (day|week|month|hour)s? ago|hace \d|reposted|republicad)/i.test(t)) {
      if (!best || t.length < best.length) best = t;
    }
  }
  return best?.split(" · ")[0].trim() || undefined;
}

registerExtractor(async () => {
  if (!currentJobId()) return undefined;
  const ld = fromJsonLd() ?? {};
  const dt = fromDocumentTitle();
  const description =
    textOf("#job-details", ".jobs-description__content", ".jobs-description-content__text", ".jobs-box__html-content", ".show-more-less-html__markup", ".description__text") ??
    ld.description ??
    (await sectionByHeading(JOB_HEADINGS));
  if (!description) return undefined;
  return {
    source: "linkedin",
    url: `https://www.linkedin.com/jobs/view/${currentJobId()}/`,
    title: textOf(".job-details-jobs-unified-top-card__job-title", ".jobs-unified-top-card__job-title", ".top-card-layout__title") ?? ld.title ?? dt.title ?? textOf("h1") ?? document.title,
    company: textOf(".job-details-jobs-unified-top-card__company-name", ".jobs-unified-top-card__company-name", ".topcard__org-name-link") ?? ld.company ?? dt.company,
    location: textOf(".job-details-jobs-unified-top-card__primary-description-container .tvm__text", ".jobs-unified-top-card__bullet", ".topcard__flavor--bullet") ?? ld.location ?? locationFromMetaLine(),
    country: ld.country,
    description,
  };
}, () => !!currentJobId());
