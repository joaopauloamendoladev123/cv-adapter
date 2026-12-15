// Lógica do servidor (independente de plataforma): autentica, cobra crédito, chama a IA e registra uso.
// O ponto de entrada da Supabase Edge Function só injeta as dependências reais.
import { adaptCv } from "../core/adapt";
import { structureCv } from "../core/import/structure";
import type { LlmProvider } from "../core/llm/provider";
import { jobRef } from "../core/history";
import type { AdaptationResult, CV, HistoryEntry, JobPosting, JobRef } from "../core/types";
import { SITE_URL } from "../core/site";
import { APP_VERSION } from "../version";
import { findPack, PACKS } from "../core/packs";
import { creditableFrom, makeReference, validSignature } from "./mercadopago";

export interface Usage { model: string; input_tokens?: number; output_tokens?: number }

export interface Deps {
  /** Valida o token de sessão e devolve o id do usuário (ou null). */
  getUserId(token: string): Promise<string | null>;
  /** Saldo do usuário; -1 significa conta admin (ilimitada). */
  getBalance(userId: string): Promise<number>;
  /** Debita 1 crédito (admin: não debita e devolve -1); lança erro com message "no_credits" sem saldo. */
  consumeCredit(userId: string): Promise<number>;
  refundCredit(userId: string): Promise<number>;
  registerImport(userId: string, dailyLimit: number): Promise<number>;
  /** CV mestre guardado na conta (null se não houver). */
  getCv(userId: string): Promise<CV | null>;
  saveCv(userId: string, cv: CV): Promise<void>;
  /** Registra a adaptação (uso e, se deu certo, o CV gerado). Devolve o id do histórico. */
  logAdaptation(row: { userId: string; jobUrl?: string; status: "ok" | "failed"; usage?: Usage; job?: JobRef; result?: AdaptationResult }): Promise<string | undefined>;
  /** Histórico do usuário, mais recentes primeiro, sem o CV completo. */
  listHistory(userId: string, limit: number): Promise<HistoryEntry[]>;
  getHistory(userId: string, id: string): Promise<HistoryEntry | null>;
  hideHistory(userId: string, id: string): Promise<void>;
  /** Apaga o CV e o conteúdo de todos os CVs adaptados. Saldo e compras ficam (registro financeiro). */
  deleteData(userId: string): Promise<void>;
  /** Cria o provedor de IA e devolve uma função para ler o uso da última chamada. */
  adaptLlm(): { llm: LlmProvider; usage(): Usage | undefined };
  importLlm(): LlmProvider;
  /** Pagamentos (ausente = venda desligada). */
  payments?: {
    createPreference(body: unknown): Promise<{ id: string; init_point: string }>;
    getPayment(id: string): Promise<any>;
    webhookSecret: string;
    /** URL pública desta função, ex.: https://<ref>.supabase.co/functions/v1/api */
    baseUrl: string;
  };
  addPurchaseCredits(userId: string, credits: number, paymentId: string): Promise<number>;
}

export const LIMITS = { cvBytes: 60_000, jobChars: 20_000, importChars: 40_000, importsPerDay: 10, historyItems: 100 };

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
/** Converte o saldo do banco para a resposta: -1 = admin ilimitado. */
const credit = (balance: number) => (balance < 0 ? { balance: null, unlimited: true } : { balance, unlimited: false });
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "X-App-Version": APP_VERSION, ...CORS } });

const PAGES: Record<string, string> = { sobre: "", about: "", privacidade: "privacidade.html", privacy: "privacidade.html", "mp-return": "pagamento.html" };

export async function handle(req: Request, deps: Deps): Promise<Response> {
  try { return await route(req, deps); }
  catch (e) {
    console.error(e);
    return json(500, { error: "server_error", message: `Erro no servidor: ${(e as Error).message ?? e}` });
  }
}

async function route(req: Request, deps: Deps): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  const route = new URL(req.url).pathname.split("/").filter(Boolean).pop();

  // Rotas públicas do Mercado Pago (sem login): webhook assinado e página de retorno.
  if (route === "mp-webhook") return mpWebhook(req, deps);
  // O Supabase não serve HTML no domínio supabase.co (vira texto puro). As páginas ficam no site estático
  // (pasta site/, GitHub Pages) e estes endereços antigos só redirecionam para lá.
  const page = PAGES[route ?? ""];
  if (page !== undefined) return new Response(null, { status: 302, headers: { Location: `${SITE_URL}/${page}`, ...CORS } });

  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const userId = token ? await deps.getUserId(token) : null;
  if (!userId) return json(401, { error: "unauthorized", message: "Faça login para continuar." });

  if (route === "credits" && req.method === "GET") return json(200, { ...credit(await deps.getBalance(userId)), serverVersion: APP_VERSION });
  if (route === "cv" && req.method === "GET") return json(200, { cv: await deps.getCv(userId) });
  if (route === "history" && req.method === "GET") {
    const id = new URL(req.url).searchParams.get("id");
    if (!id) return json(200, { items: await deps.listHistory(userId, LIMITS.historyItems) });
    const item = await deps.getHistory(userId, id);
    return item ? json(200, { item }) : json(404, { error: "not_found", message: "CV não encontrado no histórico." });
  }

  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });
  let body: any;
  try { body = await req.json(); } catch { return json(400, { error: "bad_request", message: "JSON inválido." }); }

  if (route === "checkout") {
    const pack = findPack(body?.pack);
    if (!pack) return json(400, { error: "bad_request", message: "Pacote inválido." });
    if (!deps.payments) return json(503, { error: "payments_off", message: "Pagamentos ainda não estão ativos." });
    const base = deps.payments.baseUrl;
    const pref = await deps.payments.createPreference({
      items: [{ id: pack.id, title: pack.title, quantity: 1, unit_price: pack.price, currency_id: "BRL" }],
      external_reference: makeReference(userId, pack),
      notification_url: `${base}/mp-webhook`,
      back_urls: { success: `${SITE_URL}/pagamento.html`, pending: `${SITE_URL}/pagamento.html`, failure: `${SITE_URL}/pagamento.html` },
      auto_return: "approved",
      statement_descriptor: "CV ADAPTER",
    });
    return json(200, { url: pref.init_point });
  }

  if (route === "cv") {
    const cv = body?.cv as CV | undefined;
    if (!cv?.basics?.name || !Array.isArray(cv.work)) return json(400, { error: "bad_request", message: "CV inválido." });
    if (JSON.stringify(cv).length > LIMITS.cvBytes) return json(413, { error: "too_large", message: "CV grande demais." });
    await deps.saveCv(userId, cv);
    return json(200, { ok: true });
  }

  if (route === "delete-data") {
    await deps.deleteData(userId);
    return json(200, { ok: true });
  }

  if (route === "history-delete") {
    if (!body?.id) return json(400, { error: "bad_request", message: "Informe o id." });
    await deps.hideHistory(userId, String(body.id));
    return json(200, { ok: true });
  }

  if (route === "import-cv") {
    const text = String(body?.text ?? "");
    if (text.length < 50 || text.length > LIMITS.importChars) return json(400, { error: "bad_request", message: "Texto do CV vazio ou grande demais." });
    try { await deps.registerImport(userId, LIMITS.importsPerDay); }
    catch (e) { if ((e as Error).message?.includes("import_limit")) return json(429, { error: "import_limit", message: "Limite diário de importações atingido." }); throw e; }
    try { return json(200, { cv: await structureCv(text, deps.importLlm()) }); }
    catch (e) { return json(502, { error: "llm_failed", message: (e as Error).message }); }
  }

  if (route === "adapt") {
    const cv = body?.cv as CV | undefined;
    const job = body?.job as JobPosting | undefined;
    if (!cv?.basics?.name || !Array.isArray(cv.work) || !job?.description) return json(400, { error: "bad_request", message: "Envie cv e job." });
    if (JSON.stringify(cv).length > LIMITS.cvBytes || job.description.length > LIMITS.jobChars) return json(413, { error: "too_large", message: "CV ou vaga grandes demais." });

    let balance: number;
    try { balance = await deps.consumeCredit(userId); }
    catch (e) {
      if ((e as Error).message?.includes("no_credits")) return json(402, { error: "no_credits", message: "Seus créditos acabaram. Compre um pacote para continuar.", balance: 0 });
      throw e;
    }
    const { llm, usage } = deps.adaptLlm();
    try {
      const result = await adaptCv(cv, job, llm);
      const historyId = await deps.logAdaptation({ userId, jobUrl: job.url, status: "ok", usage: usage(), job: jobRef(job), result });
      return json(200, { result, historyId, ...credit(balance) });
    } catch (e) {
      // Falha nossa ou do modelo: o usuário não paga por ela.
      balance = await deps.refundCredit(userId);
      await deps.logAdaptation({ userId, jobUrl: job.url, status: "failed", usage: usage() });
      return json(502, { error: "llm_failed", message: (e as Error).message, ...credit(balance) });
    }
  }
  return json(404, { error: "not_found" });
}

export { PACKS };


/** Webhook do Mercado Pago: valida a assinatura, consulta o pagamento e credita uma única vez. */
async function mpWebhook(req: Request, deps: Deps): Promise<Response> {
  if (req.method !== "POST") return json(200, { ignored: true });
  if (!deps.payments) { console.warn("mp-webhook: pagamentos desligados (falta MP_ACCESS_TOKEN ou MP_WEBHOOK_SECRET)"); return json(200, { ignored: true, reason: "payments_off" }); }
  const url = new URL(req.url);
  let body: any = {};
  try { body = await req.json(); } catch { /* corpo vazio */ }
  const type = url.searchParams.get("type") ?? url.searchParams.get("topic") ?? body?.type;
  const dataId = url.searchParams.get("data.id") ?? url.searchParams.get("id") ?? body?.data?.id;
  const ok = await validSignature({
    xSignature: req.headers.get("x-signature"),
    xRequestId: req.headers.get("x-request-id"),
    dataId: url.searchParams.get("data.id") ?? (body?.data?.id != null ? String(body.data.id) : undefined),
    secret: deps.payments.webhookSecret,
  });
  if (!ok) {
    console.warn("mp-webhook: assinatura inválida", { hasSig: !!req.headers.get("x-signature"), hasReqId: !!req.headers.get("x-request-id"), dataId });
    return json(401, { error: "bad_signature" });
  }
  if (type !== "payment" || !dataId) return json(200, { ignored: true });
  // O corpo é só um aviso; a verdade é o pagamento consultado na API.
  let payment: any;
  try { payment = await deps.payments.getPayment(String(dataId)); }
  catch (e) {
    // Pagamento inexistente (ex.: "Simular notificação" do painel usa id falso): responde 200 para o MP não reenviar.
    if (/Mercado Pago 404/.test((e as Error).message)) return json(200, { ignored: true, reason: "payment_not_found" });
    throw e;
  }
  const c = creditableFrom(payment);
  if (!c) return json(200, { credited: false, status: payment?.status });
  const balance = await deps.addPurchaseCredits(c.userId, c.credits, c.paymentId);
  return json(200, { credited: true, balance });
}


