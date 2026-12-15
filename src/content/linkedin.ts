// Extrator do LinkedIn Jobs (/jobs/view/<id> e /jobs/search?currentJobId=<id>).
// Os seletores do LinkedIn mudam com frequência: mantenha várias alternativas e valide em páginas reais.
import { fromJsonLd, registerExtractor, textOf } from "./common";

registerExtractor(() => {
  const ld = fromJsonLd() ?? {};
  const description =
    textOf("#job-details", ".jobs-description__content", ".jobs-description-content__text", ".jobs-box__html-content", ".description__text") ??
    ld.description;
  if (!description) return undefined;
  return {
    source: "linkedin",
    url: location.href,
    title: textOf(".job-details-jobs-unified-top-card__job-title", ".jobs-unified-top-card__job-title", ".top-card-layout__title", "h1") ?? ld.title ?? document.title,
    company: textOf(".job-details-jobs-unified-top-card__company-name", ".jobs-unified-top-card__company-name", ".topcard__org-name-link") ?? ld.company,
    location: textOf(".job-details-jobs-unified-top-card__primary-description-container .tvm__text", ".jobs-unified-top-card__bullet", ".topcard__flavor--bullet") ?? ld.location,
    country: ld.country,
    description,
  };
});
