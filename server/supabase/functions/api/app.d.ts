// Tipos do pacote app.js (gerado de src/server/entry.ts). Manter em sincronia com src/server/handler.ts.
export interface Usage { model: string; input_tokens?: number; output_tokens?: number }
export interface LlmProvider { readonly id: string; complete(req: { system: string; user: string; maxTokens?: number }): Promise<string> }
export interface Deps {
  getUserId(token: string): Promise<string | null>;
  getBalance(userId: string): Promise<number>;
  consumeCredit(userId: string): Promise<number>;
  refundCredit(userId: string): Promise<number>;
  registerImport(userId: string, dailyLimit: number): Promise<number>;
  getCv(userId: string): Promise<any | null>;
  saveCv(userId: string, cv: any): Promise<void>;
  logAdaptation(row: { userId: string; jobUrl?: string; status: "ok" | "failed"; usage?: Usage; job?: any; result?: any }): Promise<string | undefined>;
  listHistory(userId: string, limit: number): Promise<any[]>;
  getHistory(userId: string, id: string): Promise<any | null>;
  hideHistory(userId: string, id: string): Promise<void>;
  deleteData(userId: string): Promise<void>;
  adaptLlm(): { llm: LlmProvider; usage(): Usage | undefined };
  importLlm(): LlmProvider;
  payments?: {
    createPreference(body: unknown): Promise<{ id: string; init_point: string }>;
    getPayment(id: string): Promise<any>;
    webhookSecret: string;
    baseUrl: string;
  };
  addPurchaseCredits(userId: string, credits: number, paymentId: string): Promise<number>;
  registerUsage(userId: string, kind: string, dailyLimit: number): Promise<number>;
  hasPurchased(userId: string): Promise<boolean>;
  updateHistoryResult(userId: string, id: string, patch: Record<string, any>): Promise<boolean>;
  adminStats(days: number): Promise<AdminStats>;
}
export interface AdminStats {
  days: number;
  users: { total: number; new: number };
  sales: { count: number; credits: number; revenue: number };
  adaptations: { ok: number; failed: number; inputTokens: number; outputTokens: number; costUsd: number };
  perDay: { day: string; ok: number; failed: number; sales: number }[];
  recentErrors: { at: string; jobUrl?: string }[];
}
export declare const LIMITS: { cvBytes: number; jobChars: number; importChars: number; importsPerDay: number };
export declare const APP_VERSION: string;
export declare function finishStats(raw: any, model: string): AdminStats;
export declare function mercadoPagoClient(accessToken: string, fetchFn?: typeof fetch): {
  createPreference(body: unknown): Promise<{ id: string; init_point: string }>;
  getPayment(id: string): Promise<any>;
};
export declare function handle(req: Request, deps: Deps): Promise<Response>;
export declare class AnthropicProvider implements LlmProvider {
  readonly id: "anthropic";
  lastMeta?: { model: string; usage: { input_tokens: number; output_tokens: number }; stop_reason: string | null };
  constructor(settings: { providerId: string; apiKey?: string; model?: string });
  complete(req: { system: string; user: string; maxTokens?: number }): Promise<string>;
}
