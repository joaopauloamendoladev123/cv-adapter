// Cliente do servidor em nuvem: adaptação e importação cobradas/limitadas por conta.
import type { JobPreview } from "../analyze";
import type { AdminStats } from "../../server/handler";
import { API_BASE, SUPABASE_ANON_KEY } from "../../config";
import type { AdaptationResult, CV, HistoryEntry, JobPosting } from "../types";
import { getAccessToken } from "./auth";

export class CloudError extends Error {
  constructor(public code: string, message: string, public balance?: number) { super(message); }
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}/${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${await getAccessToken()}`, apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new CloudError(data.error ?? `http_${res.status}`, data.message ?? `Erro do servidor (${res.status})`, data.balance);
  return data as T;
}

export const cloud = {
  credits: () => call<{ balance: number | null; unlimited?: boolean; serverVersion?: string }>("credits"),
  adapt: (cv: CV, job: JobPosting, uiLang?: string) => call<{ result: AdaptationResult; historyId?: string; balance: number | null; unlimited?: boolean }>("adapt", { cv, job, uiLang }),
  history: () => call<{ items: HistoryEntry[] }>("history"),
  historyItem: (id: string) => call<{ item: HistoryEntry }>(`history?id=${encodeURIComponent(id)}`),
  deleteHistory: (id: string) => call<{ ok: true }>("history-delete", { id }),
  deleteData: () => call<{ ok: true }>("delete-data", {}),
  getCv: () => call<{ cv: CV | null }>("cv"),
  saveCv: (cv: CV) => call<{ ok: true }>("cv", { cv }),
  importCv: (text: string) => call<{ cv: CV }>("import-cv", { text }),
  preview: (cv: CV, job: JobPosting) => call<{ preview: JobPreview }>("preview", { cv, job }),
  letter: (id: string, questions: string) => call<{ letter: NonNullable<AdaptationResult["letter"]> }>("letter", { id, questions }),
  saveEdit: (id: string, editedHtml: string | null) => call<{ ok: true }>("history-update", { id, editedHtml }),
  adminStats: (days = 30) => call<AdminStats>(`admin-stats?days=${days}`),
  checkout: (pack: string) => call<{ url: string }>("checkout", { pack }),
};
