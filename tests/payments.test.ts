import { describe, expect, it } from "vitest";
import { handle, type Deps } from "../src/server/handler";
import { buildManifest, creditableFrom, validSignature } from "../src/server/mercadopago";
import { MockProvider } from "../src/core/llm/providers/mock";

const USER = "11111111-2222-3333-4444-555555555555";
const SECRET = "segredo-de-teste";
const enc = new TextEncoder();
async function sign(dataId: string, reqId: string, ts: number) {
  const key = await crypto.subtle.importKey("raw", enc.encode(SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(buildManifest(dataId, reqId, String(ts)))));
  return `ts=${ts},v1=${[...sig].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

function deps(payment: any) {
  const state = { balance: 0, paid: new Set<string>(), prefs: [] as any[] };
  const d: Deps = {
    getUserId: async (t) => (t === "good" ? USER : null),
    getBalance: async () => state.balance,
    consumeCredit: async () => --state.balance,
    refundCredit: async () => ++state.balance,
    registerImport: async () => 9,
    getCv: async () => null,
    saveCv: async () => {},
    logAdaptation: async () => undefined,
    listHistory: async () => [],
    getHistory: async () => null,
    hideHistory: async () => {},
    deleteData: async () => {},
    adaptLlm: () => ({ llm: new MockProvider(), usage: () => ({ model: "mock" }) }),
    importLlm: () => new MockProvider(),
    registerUsage: async (_u, kind, lim) => { const n = ((state as any)[`use_${kind}`] ?? 0); if (n >= lim) throw new Error("usage_limit"); (state as any)[`use_${kind}`] = n + 1; return lim - n - 1; },
    hasPurchased: async () => state.paid.size > 0,
    updateHistoryResult: async () => false,
    adminStats: async (days) => ({ days, users: { total: 1, new: 1 }, sales: { count: state.paid.size, credits: 0, revenue: 0 }, adaptations: { ok: 0, failed: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 }, perDay: [], recentErrors: [] }),
    addPurchaseCredits: async (_u, c, ref) => { if (!state.paid.has(ref)) { state.paid.add(ref); state.balance += c; } return state.balance; },
    payments: {
      createPreference: async (b) => { state.prefs.push(b); return { id: "pref1", init_point: "https://mp.test/checkout/pref1" }; },
      getPayment: async () => { if (payment === "404") throw new Error("Mercado Pago 404: Payment not found"); return payment; },
      webhookSecret: SECRET,
      baseUrl: "https://ref.supabase.co/functions/v1/api",
    },
  };
  return { d, state };
}

const approved = { id: 987, status: "approved", currency_id: "BRL", transaction_amount: 12.9, external_reference: `${USER}|p10` };

describe("Mercado Pago", () => {
  it("assinatura: aceita a correta e recusa alterada, sem assinatura ou antiga", async () => {
    const now = Date.now(); const ts = Math.floor(now / 1000);
    const h = await sign("987", "req-1", ts);
    expect(await validSignature({ xSignature: h, xRequestId: "req-1", dataId: "987", secret: SECRET, now })).toBe(true);
    expect(await validSignature({ xSignature: h, xRequestId: "req-1", dataId: "988", secret: SECRET, now })).toBe(false);
    expect(await validSignature({ xSignature: null, xRequestId: "req-1", dataId: "987", secret: SECRET, now })).toBe(false);
    expect(await validSignature({ xSignature: h, xRequestId: "req-1", dataId: "987", secret: SECRET, now: now + 600_000 })).toBe(false);
  });

  it("só credita pagamento aprovado, em BRL, com valor do pacote", () => {
    expect(creditableFrom(approved)).toEqual({ userId: USER, credits: 10, paymentId: "mp:987" });
    expect(creditableFrom({ ...approved, status: "pending" })).toBeUndefined();
    expect(creditableFrom({ ...approved, transaction_amount: 1 })).toBeUndefined();
    expect(creditableFrom({ ...approved, external_reference: `${USER}|p999` })).toBeUndefined();
  });

  it("checkout cria preferência com o pacote e a referência do usuário", async () => {
    const { d, state } = deps(approved);
    const r = await handle(new Request("https://x/functions/v1/api/checkout", { method: "POST", headers: { authorization: "Bearer good" }, body: JSON.stringify({ pack: "p30" }) }), d);
    expect(await r.json()).toEqual({ url: "https://mp.test/checkout/pref1" });
    expect(state.prefs[0].items[0]).toMatchObject({ unit_price: 34.9, currency_id: "BRL" });
    expect(state.prefs[0].external_reference).toBe(`${USER}|p30`);
    expect(state.prefs[0].notification_url).toBe("https://ref.supabase.co/functions/v1/api/mp-webhook");
  });

  it("webhook credita uma única vez, mesmo repetido; recusa assinatura falsa", async () => {
    const { d, state } = deps(approved);
    const call = async (sig: string) => handle(new Request("https://x/functions/v1/api/mp-webhook?data.id=987&type=payment", {
      method: "POST", headers: { "x-signature": sig, "x-request-id": "req-9" }, body: JSON.stringify({ type: "payment", data: { id: "987" } }),
    }), d);
    const sig = await sign("987", "req-9", Math.floor(Date.now() / 1000));
    expect((await call("ts=1,v1=abc")).status).toBe(401);
    expect(state.balance).toBe(0);
    expect(await (await call(sig)).json()).toEqual({ credited: true, balance: 10 });
    await call(sig);
    expect(state.balance).toBe(10);
  });

  it("simulação do painel (pagamento inexistente) responde 200 e não credita", async () => {
    const { d, state } = deps("404");
    const sig = await sign("123", "req-1", Math.floor(Date.now() / 1000));
    const r = await handle(new Request("https://x/functions/v1/api/mp-webhook?data.id=123&type=payment", {
      method: "POST", headers: { "x-signature": sig, "x-request-id": "req-1" }, body: JSON.stringify({ type: "payment", data: { id: "123" } }),
    }), d);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ignored: true, reason: "payment_not_found" });
    expect(state.balance).toBe(0);
  });

  it("aceita ts em milissegundos na assinatura", async () => {
    const { d, state } = deps(approved);
    const sig = await sign("987", "req-ms", Date.now());
    const r = await handle(new Request("https://x/functions/v1/api/mp-webhook?data.id=987&type=payment", {
      method: "POST", headers: { "x-signature": sig, "x-request-id": "req-ms" }, body: JSON.stringify({ type: "payment", data: { id: "987" } }),
    }), d);
    expect(r.status).toBe(200);
    expect(state.balance).toBe(10);
  });
});
