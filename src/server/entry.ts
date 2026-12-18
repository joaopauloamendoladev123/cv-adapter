// Pacote único para a Edge Function (gerado em server/supabase/functions/api/app.js).
export { handle, LIMITS, finishStats } from "./handler";
export { APP_VERSION } from "../version";
export { mercadoPagoClient } from "./mercadopago";
export type { Deps } from "./handler";
export { AnthropicProvider } from "../core/llm/providers/anthropic";
