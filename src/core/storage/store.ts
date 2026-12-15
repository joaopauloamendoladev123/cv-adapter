// Tudo fica em storage.local do navegador; nada sai da máquina exceto a chamada ao LLM escolhido.
import { EDITION } from "../../config";
import type { ProviderSettings } from "../llm/provider";
import { pushEntry } from "../history";
import type { AdaptationResult, CV, HistoryEntry, JobPosting } from "../types";

const api: typeof chrome = (globalThis as any).browser ?? chrome;

async function get<T>(key: string): Promise<T | undefined> {
  const r = await api.storage.local.get(key);
  return r[key] as T | undefined;
}
const set = (key: string, value: unknown) => api.storage.local.set({ [key]: value });

export const store = {
  getCv: () => get<CV>("cv"),
  setCv: (cv: CV) => set("cv", cv),
  getSettings: async () => (await get<ProviderSettings>("settings")) ?? { providerId: EDITION === "cloud" ? "cloud" : "mock" },
  setSettings: (s: ProviderSettings) => set("settings", s),
  getLastJob: () => get<JobPosting>("lastJob"),
  setLastJob: (j: JobPosting) => set("lastJob", j),
  getLastResult: () => get<AdaptationResult>("lastResult"),
  setLastResult: (r: AdaptationResult) => set("lastResult", r),
  getHistory: async () => (await get<HistoryEntry[]>("history")) ?? [],
  addHistory: async (e: HistoryEntry) => set("history", pushEntry((await get<HistoryEntry[]>("history")) ?? [], e)),
  removeHistory: async (id: string) => set("history", ((await get<HistoryEntry[]>("history")) ?? []).filter((e) => e.id !== id)),
  /** Ao sair da conta: apaga do navegador o CV e as adaptações (continuam guardados na conta). */
  clearPersonal: () => api.storage.local.remove(["cv", "lastResult", "lastJob", "history"]),
};
