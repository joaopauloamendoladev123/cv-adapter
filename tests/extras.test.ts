import { describe, expect, it } from "vitest";
import { finishStats, handle, type Deps } from "../src/server/handler";
import { MockProvider } from "../src/core/llm/providers/mock";
import { splitQuestions } from "../src/core/letter";
import { SAMPLE_CV } from "../src/options/sample";

function deps(balance = 1, purchased = false) {
  const st = { balance, logs: [] as any[], usage: {} as Record<string, number>, purchased };
  const d: Deps = {
    getUserId: async (t) => (t === "good" ? "u1" : null),
    getBalance: async () => st.balance,
    consumeCredit: async () => { if (st.balance === -1) return -1; if (st.balance <= 0) throw new Error("no_credits"); return --st.balance; },
    refundCredit: async () => ++st.balance,
    registerImport: async () => 1,
    getCv: async () => null, saveCv: async () => {},
    logAdaptation: async (r) => { st.logs.push(r); return String(st.logs.length); },
    listHistory: async () => [],
    getHistory: async (_u, id) => { const l = st.logs[Number(id) - 1]; return l?.result ? { id, at: "", job: l.job, before: 0, after: 0, format: l.result.format, result: l.result } : null; },
    hideHistory: async () => {}, deleteData: async () => {},
    adaptLlm: () => ({ llm: new MockProvider(), usage: () => ({ model: "mock" }) }),
    importLlm: () => new MockProvider(),
    addPurchaseCredits: async () => st.balance,
    registerUsage: async (_u, k, lim) => { const n = st.usage[k] ?? 0; if (n >= lim) throw new Error("usage_limit"); st.usage[k] = n + 1; return lim - n - 1; },
    hasPurchased: async () => st.purchased,
    updateHistoryResult: async (_u, id, patch) => { const l = st.logs[Number(id) - 1]; if (!l?.result) return false; Object.assign(l.result, patch); return true; },
    adminStats: async (days) => finishStats({ days, sales: { count: 2, credits: 40, byCredits: { "10": 1, "30": 1 } }, adaptations: { ok: 3, failed: 1, inputTokens: 1_000_000, outputTokens: 100_000 } }, "claude-sonnet-5-5"),
  };
  return { d, st };
}
const job = { source: "linkedin" as const, url: "https://www.linkedin.com/jobs/view/9/", title: "Dev Full Stack", description: "Buscamos pessoa com React, Node.js, TypeScript, Docker, AWS, Kubernetes, GraphQL e PostgreSQL para o time de produto." };
const req = (path: string, body?: unknown) =>
  new Request(`https://srv/functions/v1/api/${path}`, { method: body ? "POST" : "GET", headers: { authorization: "Bearer good" }, body: body ? JSON.stringify(body) : undefined });

describe("prévia grátis", () => {
  it("funciona sem créditos e não gasta crédito", async () => {
    const { d, st } = deps(0);
    const r = await handle(req("preview", { cv: SAMPLE_CV, job }), d);
    expect(r.status).toBe(200);
    const { preview } = await r.json();
    expect(preview.total).toBeGreaterThan(0);
    expect(preview.before.score).toBeGreaterThanOrEqual(0);
    expect(Array.isArray(preview.missingRequired)).toBe(true);
    expect(st.balance).toBe(0);
  });
  it("tem limite diário", async () => {
    const { d } = deps(0);
    for (let i = 0; i < 20; i++) expect((await handle(req("preview", { cv: SAMPLE_CV, job }), d)).status).toBe(200);
    expect((await handle(req("preview", { cv: SAMPLE_CV, job }), d)).status).toBe(429);
  });
});

describe("carta de apresentação (só quem comprou)", () => {
  it("bloqueia sem compra, libera com compra e guarda no histórico", async () => {
    const { d, st } = deps(5);
    const { historyId } = await (await handle(req("adapt", { cv: SAMPLE_CV, job }), d)).json();
    const locked = await handle(req("letter", { id: historyId }), d);
    expect(locked.status).toBe(402);
    expect((await locked.json()).error).toBe("letter_locked");
    st.purchased = true;
    const before = st.balance;
    const r = await handle(req("letter", { id: historyId, questions: "Por que você quer trabalhar aqui?\nConte um desafio técnico que resolveu." }), d);
    expect(r.status).toBe(200);
    const { letter } = await r.json();
    expect(letter.letter).toContain("Dev Full Stack");
    expect(letter.answers).toHaveLength(2);
    expect(st.balance).toBe(before); // não gasta crédito
    expect(st.logs[0].result.letter.letter).toBe(letter.letter);
  });
  it("admin usa sem comprar", async () => {
    const { d } = deps(-1);
    const { historyId } = await (await handle(req("adapt", { cv: SAMPLE_CV, job }), d)).json();
    expect((await handle(req("letter", { id: historyId }), d)).status).toBe(200);
  });
  it("separa perguntas coladas", () => {
    expect(splitQuestions("Pergunta um sobre você?\n\n  Pergunta dois sobre o time?\nok")).toEqual(["Pergunta um sobre você?", "Pergunta dois sobre o time?"]);
  });
});

describe("edição do CV", () => {
  it("salva o HTML editado no histórico e recusa texto gigante", async () => {
    const { d, st } = deps(2);
    const { historyId } = await (await handle(req("adapt", { cv: SAMPLE_CV, job }), d)).json();
    expect((await handle(req("history-update", { id: historyId, editedHtml: "<h1>Maria</h1>" }), d)).status).toBe(200);
    expect(st.logs[0].result.editedHtml).toBe("<h1>Maria</h1>");
    expect((await handle(req("history-update", { id: historyId, editedHtml: "x".repeat(200_000) }), d)).status).toBe(400);
    expect((await handle(req("history-update", { id: "99", editedHtml: "<p/>" }), d)).status).toBe(404);
  });
});

describe("painel de admin", () => {
  it("só admin vê; receita pela tabela de pacotes e custo pelos tokens", async () => {
    expect((await handle(req("admin-stats"), deps(3).d)).status).toBe(403);
    const r = await handle(req("admin-stats?days=7"), deps(-1).d);
    expect(r.status).toBe(200);
    const s = await r.json();
    expect(s.days).toBe(7);
    expect(s.sales.revenue).toBe(47.8); // 12,90 + 34,90
    expect(s.adaptations.costUsd).toBe(3); // 1M in × $2 + 0,1M out × $10
  });
});
