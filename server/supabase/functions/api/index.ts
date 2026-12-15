// Supabase Edge Function "api": rotas GET /credits, GET|POST /cv, POST /adapt e POST /import-cv.
// Segredos (supabase secrets set ...): ANTHROPIC_API_KEY, ADAPT_MODEL (padrão claude-sonnet-5-5),
// IMPORT_MODEL (padrão claude-haiku-5-5), MP_ACCESS_TOKEN e MP_WEBHOOK_SECRET (Mercado Pago). SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já vêm do ambiente.
import { createClient } from "npm:@supabase/supabase-js@2";
// @deno-types="./app.d.ts"
import { AnthropicProvider, handle, mercadoPagoClient, type Deps } from "./app.js";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
const ADAPT_MODEL = Deno.env.get("ADAPT_MODEL") ?? "claude-sonnet-5-5";
const IMPORT_MODEL = Deno.env.get("IMPORT_MODEL") ?? "claude-haiku-5-5";
// Mercado Pago: sem MP_ACCESS_TOKEN a venda fica desligada (a extensão avisa).
const MP_ACCESS_TOKEN = Deno.env.get("MP_ACCESS_TOKEN");
const MP_WEBHOOK_SECRET = Deno.env.get("MP_WEBHOOK_SECRET") ?? "";
const mp = MP_ACCESS_TOKEN ? mercadoPagoClient(MP_ACCESS_TOKEN) : undefined;

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await admin.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

const deps: Deps = {
  async getUserId(token) {
    const { data } = await admin.auth.getUser(token);
    return data.user?.id ?? null;
  },
  async getBalance(userId) {
    const { data, error } = await admin.from("credits").select("balance, unlimited").eq("user_id", userId).maybeSingle();
    if (error) throw new Error(`credits: ${error.message}`);
    return data?.unlimited ? -1 : data?.balance ?? 0;
  },
  consumeCredit: (u) => rpc<number>("consume_credit", { p_user: u }),
  refundCredit: (u) => rpc<number>("refund_credit", { p_user: u }),
  registerImport: (u, limit) => rpc<number>("register_cv_import", { p_user: u, p_daily_limit: limit }),
  async getCv(userId) {
    const { data, error } = await admin.from("cv_profiles").select("cv").eq("user_id", userId).maybeSingle();
    if (error) throw new Error(`cv: ${error.message}`);
    return data?.cv ?? null;
  },
  async saveCv(userId, cv) {
    const { error } = await admin.from("cv_profiles").upsert({ user_id: userId, cv, updated_at: new Date().toISOString() });
    if (error) throw new Error(`cv: ${error.message}`);
  },
  addPurchaseCredits: (u, credits, paymentId) => rpc<number>("add_purchase_credits", { p_user: u, p_credits: credits, p_payment_id: paymentId }),
  payments: mp && {
    ...mp,
    webhookSecret: MP_WEBHOOK_SECRET,
    baseUrl: `${Deno.env.get("SUPABASE_URL")}/functions/v1/api`,
  },
  async logAdaptation({ userId, jobUrl, status, usage }) {
    await admin.from("adaptations").insert({
      user_id: userId, job_url: jobUrl, status,
      model: usage?.model ?? ADAPT_MODEL, input_tokens: usage?.input_tokens, output_tokens: usage?.output_tokens,
    });
  },
  adaptLlm() {
    const llm = new AnthropicProvider({ providerId: "anthropic", apiKey, model: ADAPT_MODEL });
    return {
      llm,
      usage: () => llm.lastMeta && { model: llm.lastMeta.model, input_tokens: llm.lastMeta.usage.input_tokens, output_tokens: llm.lastMeta.usage.output_tokens },
    };
  },
  importLlm: () => new AnthropicProvider({ providerId: "anthropic", apiKey, model: IMPORT_MODEL }),
};

Deno.serve((req) => handle(req, deps));
