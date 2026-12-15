// Utilidades compartilhadas pelos extratores de vaga.
import type { JobPosting } from "../core/types";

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
export function registerExtractor(extract: () => JobPosting | undefined): void {
  api.runtime.onMessage.addListener((msg: any, _sender: unknown, sendResponse: (r: unknown) => void) => {
    if (msg?.type !== "extractJob") return;
    try {
      const job = extract();
      sendResponse(job?.description ? { ok: true, job } : { ok: false, error: "Não encontrei a descrição da vaga nesta página." });
    } catch (e) {
      sendResponse({ ok: false, error: String(e) });
    }
  });
}
