import { describe, expect, it } from "vitest";
import { handle, type Deps } from "../src/server/handler";
import { MockProvider } from "../src/core/llm/providers/mock";
import { SAMPLE_CV } from "../src/options/sample";

function fakeDeps(start = 3, opts: { failLlm?: boolean } = {}) {
  const state = { balance: start, logs: [] as any[], imports: 0, cv: undefined as any, paid: new Set<string>(), hidden: new Set<string>() };
  const deps: Deps = {
    getUserId: async (t) => (t === "good" ? "u1" : null),
    getBalance: async () => state.balance,
    consumeCredit: async () => { if (state.balance <= 0) throw new Error("no_credits"); return --state.balance; },
    refundCredit: async () => ++state.balance,
    registerImport: async (_u, lim) => { if (state.imports >= lim) throw new Error("import_limit"); return lim - ++state.imports; },
    logAdaptation: async (r) => { state.logs.push(r); return String(state.logs.length); },
    listHistory: async (_u, lim) => state.logs.filter((l, i) => l.status === "ok" && !state.hidden.has(String(i + 1)))
      .map((l, i) => ({ id: String(state.logs.indexOf(l) + 1), at: "2026-12-15T00:00:00Z", job: l.job, before: l.result.before.score, after: l.result.after.score, format: l.result.format })).reverse().slice(0, lim),
    getHistory: async (_u, id) => { const l = state.logs[Number(id) - 1]; return l?.result && !state.hidden.has(id) ? { id, at: "", job: l.job, before: 0, after: 0, format: l.result.format, result: l.result } : null; },
    hideHistory: async (_u, id) => void state.hidden.add(id),
    deleteData: async () => { state.cv = undefined; state.logs.forEach((_, i) => state.hidden.add(String(i + 1))); },
    addPurchaseCredits: async (_u, credits, ref) => {
      if (!state.paid.has(ref)) { state.paid.add(ref); state.balance += credits; }
      return state.balance;
    },
    getCv: async () => state.cv ?? null,
    saveCv: async (_u, cv) => void (state.cv = cv),
    adaptLlm: () => ({ llm: opts.failLlm ? { id: "x", complete: async () => "não é json" } : new MockProvider(), usage: () => ({ model: "mock" }) }),
    importLlm: () => new MockProvider(),
    registerUsage: async (_u, kind, lim) => { const n = ((state as any)[`use_${kind}`] ?? 0); if (n >= lim) throw new Error("usage_limit"); (state as any)[`use_${kind}`] = n + 1; return lim - n - 1; },
    hasPurchased: async () => state.paid.size > 0,
    updateHistoryResult: async (_u, id, patch) => { const l = state.logs[Number(id) - 1]; if (!l?.result) return false; Object.assign(l.result, patch); return true; },
    adminStats: async (days) => ({ days, users: { total: 1, new: 1 }, sales: { count: state.paid.size, credits: 0, revenue: 0 }, adaptations: { ok: state.logs.filter((l) => l.status === "ok").length, failed: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 }, perDay: [], recentErrors: [] }),
  };
  return { deps, state };
}
const job = { source: "gupy" as const, url: "https://x.gupy.io/jobs/1", title: "Dev", description: "React Node.js TypeScript Docker AWS" };
const req = (path: string, body?: unknown, token = "good") =>
  new Request(`https://srv/functions/v1/api/${path}`, { method: body ? "POST" : "GET", headers: { authorization: `Bearer ${token}` }, body: body ? JSON.stringify(body) : undefined });

describe("servidor", () => {
  it("política de privacidade é pública e 'apagar meus dados' limpa CV e histórico", async () => {
    const { deps } = fakeDeps();
    const p = await handle(new Request("https://srv/functions/v1/api/privacidade"), deps);
    expect(p.status).toBe(302);
    expect(p.headers.get("location")).toMatch(/github\.io\/cv-adapter\/site\/privacidade\.html$/);
    expect((await handle(new Request("https://srv/functions/v1/api/sobre"), deps)).headers.get("location")).toMatch(/cv-adapter\/site\/$/);
    await handle(req("cv", { cv: SAMPLE_CV }), deps);
    await handle(req("adapt", { cv: SAMPLE_CV, job }), deps);
    expect((await handle(req("delete-data", {}), deps)).status).toBe(200);
    expect((await (await handle(req("cv"), deps)).json()).cv).toBeNull();
    expect((await (await handle(req("history"), deps)).json()).items).toHaveLength(0);
  });

  it("guarda cada CV adaptado no histórico, abre por id e remove da lista", async () => {
    const { deps } = fakeDeps();
    const a = await (await handle(req("adapt", { cv: SAMPLE_CV, job }), deps)).json();
    expect(a.historyId).toBe("1");
    const list = (await (await handle(req("history"), deps)).json()).items;
    expect(list).toHaveLength(1);
    expect(list[0].job).toEqual({ source: "gupy", url: job.url, title: "Dev", company: undefined, location: undefined });
    expect(list[0].job.description).toBeUndefined();
    const item = (await (await handle(req("history?id=1"), deps)).json()).item;
    expect(item.result.cv.basics.name).toBe(SAMPLE_CV.basics.name);
    expect((await handle(req("history-delete", { id: "1" }), deps)).status).toBe(200);
    expect((await (await handle(req("history"), deps)).json()).items).toHaveLength(0);
    expect((await handle(req("history?id=1"), deps)).status).toBe(404);
  });

  it("guarda e devolve o CV da conta", async () => {
    const { deps } = fakeDeps();
    expect(await (await handle(req("cv"), deps)).json()).toEqual({ cv: null });
    expect((await handle(req("cv", { cv: SAMPLE_CV }), deps)).status).toBe(200);
    expect((await (await handle(req("cv"), deps)).json()).cv.basics.name).toBe(SAMPLE_CV.basics.name);
    expect((await handle(req("cv", { cv: { basics: {} } }), deps)).status).toBe(400);
  });

  it("admin (saldo -1) adapta sem limite e aparece como ilimitado", async () => {
    const { deps } = fakeDeps();
    deps.getBalance = async () => -1;
    deps.consumeCredit = async () => -1;
    expect(await (await handle(req("credits"), deps)).json()).toMatchObject({ balance: null, unlimited: true, serverVersion: expect.any(String) });
    for (let i = 0; i < 5; i++) {
      const r = await handle(req("adapt", { cv: SAMPLE_CV, job }), deps);
      expect(r.status).toBe(200);
      expect((await r.json()).unlimited).toBe(true);
    }
  });

  it("exige login", async () => {
    expect((await handle(req("credits", undefined, "bad"), fakeDeps().deps)).status).toBe(401);
  });

  it("3 adaptações grátis e depois 402", async () => {
    const { deps, state } = fakeDeps();
    for (let i = 2; i >= 0; i--) {
      const r = await handle(req("adapt", { cv: SAMPLE_CV, job }), deps);
      expect(r.status).toBe(200);
      expect((await r.json()).balance).toBe(i);
    }
    const r = await handle(req("adapt", { cv: SAMPLE_CV, job }), deps);
    expect(r.status).toBe(402);
    expect(state.logs.filter((l) => l.status === "ok")).toHaveLength(3);
  });

  it("devolve o crédito quando a IA falha", async () => {
    const { deps, state } = fakeDeps(1, { failLlm: true });
    const r = await handle(req("adapt", { cv: SAMPLE_CV, job }), deps);
    expect(r.status).toBe(502);
    expect(state.balance).toBe(1);
    expect(state.logs[0].status).toBe("failed");
  });

  it("recusa CV grande demais sem cobrar", async () => {
    const { deps, state } = fakeDeps();
    const big = { ...SAMPLE_CV, basics: { ...SAMPLE_CV.basics, summary: "x".repeat(70_000) } };
    expect((await handle(req("adapt", { cv: big, job }), deps)).status).toBe(413);
    expect(state.balance).toBe(3);
  });

  it("limita importações por dia", async () => {
    const { deps } = fakeDeps();
    const text = "Maria Exemplo\nmaria@ex.com\n" + "experiência ".repeat(10);
    for (let i = 0; i < 10; i++) expect((await handle(req("import-cv", { text }), deps)).status).toBe(200);
    expect((await handle(req("import-cv", { text }), deps)).status).toBe(429);
  });
});

import { sessionFromRedirect } from "../src/core/cloud/auth";
describe("login", () => {
  it("lê a sessão do redirecionamento do Supabase", () => {
    const payload = btoa(JSON.stringify({ email: "a@b.com" })).replace(/=+$/, "");
    const s = sessionFromRedirect(`https://id.chromiumapp.org/#access_token=h.${payload}.s&refresh_token=r1&expires_in=3600&token_type=bearer`, 0);
    expect(s).toEqual({ access_token: `h.${payload}.s`, refresh_token: "r1", expires_at: 3_600_000, email: "a@b.com" });
    expect(() => sessionFromRedirect("https://id.chromiumapp.org/#error=access_denied&error_description=Negado")).toThrow("Negado");
  });
});

describe("uso gratuito", () => {
  it("contas novas ganham 1 adaptação (migração mais recente e textos)", async () => {
    // @ts-ignore tipos do Node não estão instalados (o projeto é de navegador)
    const fs: any = await import("node:fs");
    const { FREE_ADAPTATIONS } = await import("../src/core/packs");
    expect(FREE_ADAPTATIONS).toBe(1);
    const dir = "server/supabase/migrations";
    const last = fs.readdirSync(dir).filter((f: string) => fs.readFileSync(`${dir}/${f}`, "utf8").includes("grant_signup_bonus()")).sort().pop()!;
    const sql = fs.readFileSync(`${dir}/${last}`, "utf8");
    expect(sql).toMatch(/values \(new\.id, 1\)/);
    expect(sql).toMatch(/values \(new\.id, 1, 'signup_bonus'\)/);
    for (const f of ["src/popup/popup.html", "src/options/options.html", "src/options/options.ts", "src/content/page-button.ts", "site/index.html"])
      expect(fs.readFileSync(f, "utf8")).not.toMatch(/3 adapta[çc][õo]es gr[áa]tis/);
  });
});
