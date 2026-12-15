// Lógica do servidor (independente de plataforma): autentica, cobra crédito, chama a IA e registra uso.
// O ponto de entrada da Supabase Edge Function só injeta as dependências reais.
import { adaptCv } from "../core/adapt";
import { structureCv } from "../core/import/structure";
import type { LlmProvider } from "../core/llm/provider";
import { jobRef } from "../core/history";
import type { AdaptationResult, CV, HistoryEntry, JobPosting, JobRef } from "../core/types";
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
  if (route === "sobre" || route === "about") {
    return new Response(ABOUT_PAGE, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", ...CORS } });
  }
  if (route === "privacidade" || route === "privacy") {
    return new Response(PRIVACY_PAGE, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", ...CORS } });
  }
  if (route === "mp-return") {
    return new Response(RETURN_PAGE, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
  }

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
      back_urls: { success: `${base}/mp-return`, pending: `${base}/mp-return`, failure: `${base}/mp-return` },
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

const RETURN_PAGE = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>CV Adapter</title></head>
<body style="font-family:system-ui,sans-serif;display:grid;place-items:center;height:100vh;margin:0;background:#f6f7fb;color:#0f172a">
<div style="background:#fff;padding:32px 40px;border-radius:14px;box-shadow:0 8px 24px rgba(15,23,42,.08);text-align:center;max-width:420px">
<h1 style="font-size:20px;margin:0 0 8px">Pagamento recebido</h1>
<p style="color:#64748b;margin:0">Assim que o Mercado Pago aprovar, seus créditos aparecem na extensão (Pix costuma ser na hora). Pode fechar esta aba.</p>
</div></body></html>`;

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

const PRIVACY_PAGE = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Política de Privacidade · CV Adapter ATS</title>
<style>body{font:16px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif;color:#0f172a;background:#f6f7fb;margin:0}
main{max-width:760px;margin:40px auto;background:#fff;padding:36px 44px;border-radius:14px;box-shadow:0 8px 24px rgba(15,23,42,.06)}
h1{font-size:26px;margin-top:0}h2{font-size:18px;margin-top:28px}li{margin:4px 0}.muted{color:#64748b;font-size:14px}</style></head><body><main>
<h1>Política de Privacidade do CV Adapter ATS</h1>
<p class="muted">Última atualização: 15 de dezembro de 2026</p>
<p>O CV Adapter ATS é uma extensão de navegador que reescreve o seu currículo de acordo com os requisitos de uma vaga, para melhorar a leitura por sistemas de recrutamento (ATS). Esta página explica quais dados usamos, para quê e como você controla esses dados, de acordo com a Lei Geral de Proteção de Dados (LGPD).</p>
<h2>1. Dados que coletamos</h2>
<ul>
<li><strong>Conta Google:</strong> nome e e-mail, usados só para identificar sua conta, guardar seus créditos e seus CVs. Não acessamos sua senha, seus contatos nem seu Gmail.</li>
<li><strong>Seu CV:</strong> o conteúdo do currículo que você envia (experiências, formação, competências, contatos que estiverem nele).</li>
<li><strong>Texto da vaga:</strong> quando você clica em "Adaptar", a extensão lê o texto da vaga aberta no LinkedIn ou na Gupy. Ela não lê outras páginas nem seu histórico de navegação.</li>
<li><strong>CVs adaptados:</strong> cada CV gerado, com título, empresa e link da vaga, para formar o seu histórico.</li>
<li><strong>Uso e pagamentos:</strong> quantidade de adaptações, créditos comprados e o número do pagamento no Mercado Pago. Não recebemos nem guardamos dados de cartão: o pagamento é feito inteiramente no site do Mercado Pago.</li>
</ul>
<h2>2. Para que usamos</h2>
<ul>
<li>Gerar a versão adaptada do seu CV para a vaga escolhida.</li>
<li>Guardar seu CV e seu histórico para você não precisar enviar de novo.</li>
<li>Controlar seus créditos e confirmar seus pagamentos.</li>
</ul>
<p>Não vendemos seus dados, não usamos para publicidade e não compartilhamos com recrutadores ou empresas.</p>
<h2>3. Com quem compartilhamos</h2>
<ul>
<li><strong>Anthropic</strong> (modelo de IA Claude): recebe o texto do seu CV e da vaga apenas para gerar a adaptação. Pelo contrato da API, esses dados não são usados para treinar modelos.</li>
<li><strong>Supabase</strong>: hospeda nosso servidor e banco de dados, onde ficam sua conta, seu CV e seu histórico.</li>
<li><strong>Mercado Pago</strong>: processa os pagamentos.</li>
<li><strong>Google</strong>: faz o login da sua conta.</li>
</ul>
<h2>4. Por quanto tempo guardamos</h2>
<p>Seu CV e seus CVs adaptados ficam guardados até você apagá-los. Registros de créditos e pagamentos são mantidos pelo prazo exigido pela legislação fiscal.</p>
<h2>5. Seus direitos e como apagar seus dados</h2>
<ul>
<li>Nas opções da extensão você pode ver, corrigir e remover cada CV adaptado.</li>
<li>O botão <strong>"Apagar meus dados"</strong>, nas opções da extensão, apaga seu CV e todo o conteúdo do seu histórico do nosso servidor.</li>
<li>Ao clicar em "Sair", o CV e o histórico também são apagados deste navegador.</li>
<li>Para pedir uma cópia dos seus dados, a exclusão da conta ou tirar dúvidas, use o e-mail de contato mostrado na página da extensão na Chrome Web Store.</li>
</ul>
<h2>6. Segurança</h2>
<p>A comunicação é sempre criptografada (HTTPS). As chaves de acesso à IA e ao pagamento ficam só no servidor, nunca na extensão. Cada pessoa só acessa os próprios dados.</p>
<h2>7. Mudanças</h2>
<p>Se esta política mudar, a data no topo será atualizada e mudanças importantes serão avisadas na extensão.</p>
</main></body></html>`;

const ABOUT_PAGE = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>CV Adapter ATS · Seu CV sob medida para cada vaga</title>
<style>body{font:17px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif;color:#0f172a;background:#f6f7fb;margin:0}
header{background:linear-gradient(135deg,#4f46e5,#7c3aed);color:#fff;padding:56px 24px;text-align:center}
header h1{font-size:40px;margin:0 0 10px}header p{font-size:20px;margin:0;opacity:.92}
main{max-width:760px;margin:-28px auto 40px;background:#fff;padding:32px 44px;border-radius:14px;box-shadow:0 8px 24px rgba(15,23,42,.06)}
h2{font-size:20px;margin-top:28px}li{margin:4px 0}a{color:#4f46e5}.muted{color:#64748b;font-size:14px}</style></head><body>
<header><h1>CV Adapter ATS</h1><p>Seu CV sob medida para cada vaga do LinkedIn e da Gupy</p></header><main>
<p>O CV Adapter ATS é uma extensão para Chrome e Brave que reescreve o seu currículo para cada vaga, usando os termos que os sistemas de recrutamento (ATS) procuram. Ela nunca inventa experiência: só reorganiza e reescreve o que você já tem.</p>
<h2>Como funciona</h2>
<ol><li>Instale a extensão e entre com sua conta Google.</li><li>Envie seu CV em PDF ou DOCX uma única vez.</li><li>Abra uma vaga no LinkedIn ou na Gupy e clique na extensão.</li><li>Receba o CV adaptado, a pontuação ATS antes e depois, e baixe em PDF.</li></ol>
<h2>Preço</h2>
<p>3 adaptações grátis ao criar a conta. Depois, pacotes avulsos pagos por Pix ou cartão no Mercado Pago: 10 adaptações por R$ 12,90 ou 30 por R$ 34,90. Sem assinatura. Se uma adaptação der erro, o crédito volta.</p>
<h2>Perguntas frequentes</h2>
<p><strong>Preciso fazer login no LinkedIn pela extensão?</strong> Não. A extensão só lê o texto da vaga que você já está vendo.</p>
<p><strong>Meus dados ficam guardados?</strong> Seu CV e seus CVs adaptados ficam na sua conta para você não precisar enviar de novo. Você pode apagar tudo nas opções da extensão. Veja a <a href="privacidade">política de privacidade</a>.</p>
<p><strong>Comprei e os créditos não apareceram.</strong> Assim que o Mercado Pago aprova o pagamento, os créditos entram. Nas opções da extensão, clique em "Atualizar saldo". Pix e cartão costumam aprovar em segundos.</p>
<h2>Suporte</h2>
<p>Fale com a gente pelo e-mail de contato mostrado na página da extensão na Chrome Web Store.</p>
<p class="muted"><a href="privacidade">Política de privacidade</a></p>
</main></body></html>`;
