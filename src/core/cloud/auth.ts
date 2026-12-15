// Login com Google via Supabase Auth, usando identity.launchWebAuthFlow (Chrome, Brave, Edge e Firefox).
// A sessão (tokens) fica em storage.local; o access token é renovado automaticamente.
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "../../config";

// Resolvido sob demanda para o módulo poder ser importado fora do navegador (testes).
const api = (): typeof chrome => (globalThis as any).browser ?? chrome;

export interface Session { access_token: string; refresh_token: string; expires_at: number; email?: string }

const KEY = "session";
const load = async () => (await api().storage.local.get(KEY))[KEY] as Session | undefined;
const save = (s: Session | null) => (s ? api().storage.local.set({ [KEY]: s }) : api().storage.local.remove(KEY));

function emailFromJwt(token: string): string | undefined {
  try { return JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).email; } catch { return undefined; }
}

export function sessionFromRedirect(url: string, now = Date.now()): Session {
  const p = new URLSearchParams(new URL(url).hash.slice(1));
  const err = p.get("error_description") ?? new URL(url).searchParams.get("error_description");
  if (err) throw new Error(err);
  const access_token = p.get("access_token");
  const refresh_token = p.get("refresh_token");
  if (!access_token || !refresh_token) throw new Error("Login não devolveu a sessão.");
  return { access_token, refresh_token, expires_at: now + Number(p.get("expires_in") ?? 3600) * 1000, email: emailFromJwt(access_token) };
}

export async function signIn(): Promise<Session> {
  const redirect = api().identity.getRedirectURL();
  const url = `${SUPABASE_URL}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirect)}`;
  const result = await api().identity.launchWebAuthFlow({ url, interactive: true });
  if (!result) throw new Error("Login cancelado.");
  const s = sessionFromRedirect(result);
  await save(s);
  return s;
}

export async function signOut(): Promise<void> {
  await save(null);
}

export async function currentSession(): Promise<Session | undefined> {
  return load();
}

/** Access token válido, renovando com o refresh token quando faltar menos de 1 minuto. */
export async function getAccessToken(): Promise<string> {
  const s = await load();
  if (!s) throw new Error("Faça login nas opções da extensão.");
  if (s.expires_at - Date.now() > 60_000) return s.access_token;
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ refresh_token: s.refresh_token }),
  });
  if (!res.ok) {
    await save(null);
    throw new Error("Sua sessão expirou. Faça login de novo nas opções.");
  }
  const d = await res.json();
  const next: Session = { access_token: d.access_token, refresh_token: d.refresh_token, expires_at: Date.now() + d.expires_in * 1000, email: d.user?.email ?? s.email };
  await save(next);
  return next.access_token;
}
