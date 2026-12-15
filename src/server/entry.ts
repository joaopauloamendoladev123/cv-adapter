// Pacote único para a Edge Function (gerado em server/supabase/functions/api/app.js).
export { handle, LIMITS } from "./handler";
export type { Deps } from "./handler";
export { AnthropicProvider } from "../core/llm/providers/anthropic";
