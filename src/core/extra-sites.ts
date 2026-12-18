// Botão na página também em Indeed, Catho, Vagas.com e InfoJobs: só se o usuário permitir (permissão opcional),
// para a extensão não pedir acesso a esses sites na instalação.
import { EXTRA_SITES } from "./sources";

const api: typeof chrome = (globalThis as any).browser ?? chrome;
const ID = "cva-extra-sites";

/** Quais dos sites extras o usuário já liberou. */
export async function grantedExtraSites(): Promise<string[]> {
  const out: string[] = [];
  for (const o of EXTRA_SITES) if (await api.permissions.contains({ origins: [o] }).catch(() => false)) out.push(o);
  return out;
}

/** Registra (ou atualiza) o leitor genérico nos sites liberados; remove se nenhum estiver liberado. */
export async function syncExtraSites(): Promise<number> {
  const matches = await grantedExtraSites();
  const s = api.scripting as any;
  const existing = await s.getRegisteredContentScripts({ ids: [ID] }).catch(() => []);
  if (existing.length) await s.unregisterContentScripts({ ids: [ID] }).catch(() => {});
  if (matches.length) await s.registerContentScripts([{ id: ID, matches, js: ["content/generic.js"], runAt: "document_idle", persistAcrossSessions: true }]);
  return matches.length;
}

/** Pede a permissão (precisa vir de um clique do usuário) e liga o botão nesses sites. */
export async function enableExtraSites(): Promise<boolean> {
  const ok = await api.permissions.request({ origins: EXTRA_SITES });
  if (ok) await syncExtraSites();
  return ok;
}

export async function disableExtraSites(): Promise<void> {
  await api.permissions.remove({ origins: EXTRA_SITES }).catch(() => false);
  await syncExtraSites();
}
