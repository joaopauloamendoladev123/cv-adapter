// Utilidades compartilhadas pelos extratores de vaga.
import type { JobPosting } from "../core/types";
import { mountPageButton } from "./page-button";

export const api: typeof chrome = (globalThis as any).browser ?? chrome;

export function htmlToText(html: string): string {
  // DOMParser não executa scripts nem carrega recursos do HTML analisado.
  const doc = new DOMParser().parseFromString(html.replace(/<(br|\/p|\/li|\/h\d)>/gi, "\n$&"), "text/html");
  return (doc.body.textContent ?? "").replace(/\n{3,}/g, "\n\n").trim();
}

export const textOf = (...selectors: string[]): string | undefined => {
  for (const s of selectors) {
    const t = document.querySelector<HTMLElement>(s)?.innerText?.trim();
    if (t) return t;
  }
  return undefined;
};

/** schema.org JobPosting em JSON-LD: o caminho mais estável quando o site o publica. */
export function fromJsonLd(): Partial<JobPosting> | undefined {
  for (const el of document.querySelectorAll<HTMLScriptElement>('script[type="application/ld+json"]')) {
    try {
      const data = JSON.parse(el.textContent ?? "");
      const items = Array.isArray(data) ? data : data["@graph"] ?? [data];
      const job = items.find((i: any) => i?.["@type"] === "JobPosting");
      if (!job) continue;
      const addr = [].concat(job.jobLocation ?? [])[0] as any;
      return {
        title: job.title,
        company: job.hiringOrganization?.name,
        description: job.description ? htmlToText(job.description) : undefined,
        location: [addr?.address?.addressLocality, addr?.address?.addressRegion, addr?.address?.addressCountry].filter(Boolean).join(", ") || undefined,
        country: typeof addr?.address?.addressCountry === "string" && addr.address.addressCountry.length === 2 ? addr.address.addressCountry.toUpperCase() : undefined,
      };
    } catch {
      /* JSON-LD inválido: ignora */
    }
  }
  return undefined;
}

/** Registra o handler que o popup chama para obter a vaga da aba atual. */
export function registerExtractor(extract: () => JobPosting | undefined | Promise<JobPosting | undefined>, isJobPage?: () => boolean): void {
  if (isJobPage) mountPageButton(isJobPage, extract);
  // Evita registrar duas vezes quando o popup injeta o script numa aba que já o tinha.
  const g = globalThis as any;
  if (g.__cvAdapterExtractor) return;
  g.__cvAdapterExtractor = true;
  api.runtime.onMessage.addListener((msg: any, _sender: unknown, sendResponse: (r: unknown) => void) => {
    if (msg?.type !== "extractJob") return;
    Promise.resolve()
      .then(extract)
      .then((job) => sendResponse(job?.description ? { ok: true, job } : { ok: false, error: "Não encontrei a descrição da vaga nesta página." }))
      .catch((e) => sendResponse({ ok: false, error: String(e) }));
    return true; // resposta assíncrona
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Plano B independente de classes CSS: acha o título da seção da descrição
 * ("Sobre a vaga", "About the job"...) e devolve o bloco que o contém.
 * Antes, clica no botão "mais"/"see more" para expandir o texto truncado.
 */
export async function sectionByHeading(headings: RegExp): Promise<string | undefined> {
  const candidates = [...document.querySelectorAll<HTMLElement>("h1,h2,h3,h4,strong,span,div,p")].filter(
    (el) => el.childElementCount <= 1 && headings.test((el.textContent ?? "").trim()),
  );
  for (const heading of candidates) {
    let box: HTMLElement | null = heading.parentElement;
    while (box && (box.innerText ?? "").trim().length < 200) box = box.parentElement;
    if (!box || box === document.body) continue;
    const more = [...box.querySelectorAll<HTMLElement>("button, a[role='button'], span[role='button']")].find((b) =>
      /^(…|\.\.\.)?\s*(mais|ver mais|exibir mais|more|see more|show more|ver más|mostrar más)$/i.test((b.innerText ?? "").trim()),
    );
    if (more) {
      more.click();
      await sleep(400);
    }
    let text = (box.innerText ?? "").trim();
    const title = (heading.textContent ?? "").trim();
    if (text.startsWith(title)) text = text.slice(title.length).trim();
    // Remove o botão "… mais" que às vezes sobra no fim do texto.
    text = text.replace(/\s*(…|\.\.\.)?\s*(mais|more|see more|ver más)$/i, "").trim();
    if (text.length >= 200 && text.length < 30000) return text;
  }
  return undefined;
}
