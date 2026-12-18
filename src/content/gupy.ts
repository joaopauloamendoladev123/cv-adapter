// Extrator da Gupy (<empresa>.gupy.io/jobs/<id>). As páginas são Next.js:
// tentamos JSON-LD, depois o __NEXT_DATA__ e por fim o DOM.
import { fromJsonLd, htmlToText, registerExtractor, textOf } from "./common";

function fromNextData(): { title?: string; description?: string; location?: string } | undefined {
  const raw = document.getElementById("__NEXT_DATA__")?.textContent;
  if (!raw) return undefined;
  const data = JSON.parse(raw);
  const job = data?.props?.pageProps?.job ?? data?.props?.pageProps?.jobData;
  if (!job) return undefined;
  const parts = [job.description, job.responsibilities, job.prerequisites, job.relevantExperiences].filter(Boolean);
  return {
    title: job.name ?? job.title,
    description: parts.length ? htmlToText(parts.join("\n")) : undefined,
    location: [job.addressCity, job.addressState, job.addressCountry].filter(Boolean).join(", ") || undefined,
  };
}

registerExtractor(() => {
  if (!/\/jobs?\//.test(location.pathname)) return undefined;
  const ld = fromJsonLd() ?? {};
  let next: ReturnType<typeof fromNextData>;
  try { next = fromNextData(); } catch { next = undefined; }
  const description = ld.description ?? next?.description ?? textOf('[data-testid="text-section"]', "main section", "main");
  if (!description) return undefined;
  return {
    source: "gupy",
    url: location.href,
    title: ld.title ?? next?.title ?? textOf("h1") ?? document.title,
    company: ld.company ?? location.hostname.split(".")[0],
    location: ld.location ?? next?.location,
    country: ld.country ?? "BR",
    description,
  };
}, () => /\/jobs?\//.test(location.pathname));
