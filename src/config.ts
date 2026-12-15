// Configuração pública do serviço em nuvem (a anon key do Supabase é pública por definição;
// a segurança vem das políticas RLS e das funções do servidor).
// Preencha depois de criar o projeto no Supabase, ou defina SUPABASE_URL / SUPABASE_ANON_KEY no build.
declare const __SUPABASE_URL__: string;
declare const __SUPABASE_ANON_KEY__: string;
declare const __EDITION__: "dev" | "cloud";

export const SUPABASE_URL: string = typeof __SUPABASE_URL__ !== "undefined" ? __SUPABASE_URL__ : "";
export const SUPABASE_ANON_KEY: string = typeof __SUPABASE_ANON_KEY__ !== "undefined" ? __SUPABASE_ANON_KEY__ : "";
/** "cloud" = versão publicada (só conta com créditos); "dev" = também permite chave própria e Ollama. */
export const EDITION: "dev" | "cloud" = typeof __EDITION__ !== "undefined" ? __EDITION__ : "dev";
export const CLOUD_CONFIGURED = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
export const API_BASE = `${SUPABASE_URL}/functions/v1/api`;
