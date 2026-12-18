// Histórico de CVs adaptados: chave estável por vaga e conversões.
import type { AdaptationResult, HistoryEntry, JobPosting, JobRef } from "./types";

/** Identifica a mesma vaga mesmo com URLs diferentes (ex.: LinkedIn com parâmetros de busca). */
export function jobKey(url: string): string {
  try {
    const u = new URL(url);
    if (u.hostname.endsWith("linkedin.com")) {
      const id = u.pathname.match(/\/jobs\/view\/(\d+)/)?.[1] ?? u.searchParams.get("currentJobId");
      if (id) return `linkedin:${id}`;
    }
    // Indeed mostra a vaga escolhida na própria busca (?vjk=) ou em /viewjob?jk=.
    if (/(^|\.)indeed\./.test(u.hostname)) {
      const id = u.searchParams.get("jk") ?? u.searchParams.get("vjk");
      if (id) return `indeed:${id}`;
    }
    return `${u.hostname}${u.pathname.replace(/\/$/, "")}`;
  } catch { return url; }
}

export const jobRef = (j: JobPosting): JobRef => ({ source: j.source, url: j.url, title: j.title, company: j.company, location: j.location });

export function makeEntry(id: string, job: JobPosting | JobRef, result: AdaptationResult, at = new Date().toISOString()): HistoryEntry {
  return { id, at, job: { source: job.source, url: job.url, title: job.title, company: job.company, location: job.location },
    before: result.before.score, after: result.after.score, format: result.format, result };
}

export const HISTORY_MAX = 50;

/** Junta a entrada nova no topo, sem duplicar id, e limita o tamanho. */
export function pushEntry(list: HistoryEntry[], e: HistoryEntry): HistoryEntry[] {
  return [e, ...list.filter((x) => x.id !== e.id)].slice(0, HISTORY_MAX);
}

export const findByJob = (list: HistoryEntry[], url: string) => list.find((e) => jobKey(e.job.url) === jobKey(url));
