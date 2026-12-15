// Integração com Mercado Pago (Checkout Pro): cria o link de pagamento e valida os webhooks.
// Assinatura do webhook: x-signature "ts=...,v1=<hmac>", HMAC-SHA256 (hex) do manifesto
// "id:<data.id>;request-id:<x-request-id>;ts:<ts>;" com a chave secreta do webhook (mesma regra do SDK oficial).
import { findPack, type Pack } from "../core/packs";

const enc = new TextEncoder();

async function hmacHex(secret: string, msg: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(msg)));
  return [...sig].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export function buildManifest(dataId: string | undefined, requestId: string | undefined, ts: string) {
  const parts: string[] = [];
  if (dataId) parts.push(`id:${/^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId}`);
  if (requestId) parts.push(`request-id:${requestId}`);
  parts.push(`ts:${ts}`);
  return parts.join(";") + ";";
}

/** true se a notificação veio mesmo do Mercado Pago (e dentro de 5 min, contra replay). */
export async function validSignature(opts: { xSignature?: string | null; xRequestId?: string | null; dataId?: string | null; secret: string; now?: number }) {
  const header = opts.xSignature?.trim();
  if (!header || !opts.secret) return false;
  let ts: string | undefined;
  let v1: string | undefined;
  for (const part of header.split(",")) {
    const [k, ...rest] = part.split("=");
    const key = k?.trim().toLowerCase();
    const val = rest.join("=").trim();
    if (key === "ts") ts = val;
    if (key === "v1") v1 = val;
  }
  if (!ts || !/^\d+$/.test(ts) || !v1) return false;
  // O Mercado Pago manda ts em segundos ou em milissegundos, conforme o tipo de aviso.
  const tsMs = ts.length >= 13 ? Number(ts) : Number(ts) * 1000;
  if (Math.abs((opts.now ?? Date.now()) - tsMs) > 300_000) return false;
  const expected = await hmacHex(opts.secret, buildManifest(opts.dataId?.trim() || undefined, opts.xRequestId?.trim() || undefined, ts));
  return safeEqual(expected, v1.toLowerCase());
}

/** Referência externa do pagamento: quem comprou e qual pacote. */
export const makeReference = (userId: string, pack: Pack) => `${userId}|${pack.id}`;

export function parseReference(ref: unknown): { userId: string; pack: Pack } | undefined {
  if (typeof ref !== "string") return undefined;
  const [userId, packId] = ref.split("|");
  const pack = findPack(packId);
  if (!pack || !/^[0-9a-f-]{36}$/i.test(userId ?? "")) return undefined;
  return { userId, pack };
}

/** Pagamento aprovado, em reais, com valor do pacote: devolve quem e quanto creditar. */
export function creditableFrom(payment: any): { userId: string; credits: number; paymentId: string } | undefined {
  if (payment?.status !== "approved" || payment?.currency_id !== "BRL") return undefined;
  const ref = parseReference(payment.external_reference);
  if (!ref) return undefined;
  if (Number(payment.transaction_amount) + 0.001 < ref.pack.price) return undefined;
  return { userId: ref.userId, credits: ref.pack.credits, paymentId: `mp:${payment.id}` };
}

/** Cliente HTTP mínimo da API do Mercado Pago. */
export function mercadoPagoClient(accessToken: string, fetchFn: typeof fetch = fetch) {
  const call = async (path: string, init?: RequestInit) => {
    const res = await fetchFn(`https://api.mercadopago.com${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json", ...(init?.headers ?? {}) },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Mercado Pago ${res.status}: ${data?.message ?? "erro"}`);
    return data;
  };
  return {
    createPreference: (body: unknown) => call("/checkout/preferences", { method: "POST", body: JSON.stringify(body), headers: { "X-Idempotency-Key": crypto.randomUUID() } }) as Promise<{ id: string; init_point: string }>,
    getPayment: (id: string) => call(`/v1/payments/${encodeURIComponent(id)}`),
  };
}
