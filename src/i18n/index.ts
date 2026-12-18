// Tradução da interface (pt, en, es), escolhida pelo idioma do navegador.
// As chaves são os próprios textos em português: o código continua legível e o português é o padrão.
// Textos só de desenvolvimento e do painel de admin ficam em português.
import { MESSAGES } from "./messages";

export type Lang = "pt" | "en" | "es";

export function detectLang(nav?: string | readonly string[]): Lang {
  const list = typeof nav === "string" ? [nav] : nav ?? (typeof navigator !== "undefined" ? (navigator.languages?.length ? navigator.languages : [navigator.language]) : []);
  for (const l of list) {
    const base = String(l ?? "").toLowerCase().split("-")[0];
    if (base === "pt" || base === "es" || base === "en") return base;
  }
  return "en";
}

let current: Lang = detectLang();
export const lang = () => current;
/** Só para testes. */
export const setLang = (l: Lang) => { current = l; };

/** Locale para datas e números. */
export const locale = () => ({ pt: "pt-BR", en: "en-US", es: "es-ES" })[current];

export function t(pt: string, vars?: Record<string, string | number>): string {
  let s = current === "pt" ? pt : MESSAGES[pt]?.[current] ?? pt;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
  return s;
}

/** "1 crédito" / "2 créditos": escolhe a forma pelo número. */
export const plural = (n: number, one: string, many: string) => t(n === 1 ? one : many, { n });

const ATTRS = ["placeholder", "title", "aria-label"];

/** Traduz os textos fixos de uma página HTML (nós de texto e alguns atributos). */
export function translateDom(root: ParentNode = document) {
  if (typeof document !== "undefined" && root === document) document.documentElement.lang = locale();
  if (current === "pt") return;
  const walker = document.createTreeWalker(root as Node, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);
  for (const n of nodes) {
    const raw = n.textContent ?? "";
    const key = raw.trim();
    if (!key || !MESSAGES[key]) continue;
    n.textContent = raw.replace(key, MESSAGES[key][current]);
  }
  for (const el of (root as ParentNode).querySelectorAll<HTMLElement>(ATTRS.map((a) => `[${a}]`).join(","))) {
    for (const a of ATTRS) { const v = el.getAttribute(a); if (v && MESSAGES[v]) el.setAttribute(a, MESSAGES[v][current]); }
  }
  if (typeof document !== "undefined" && MESSAGES[document.title]) document.title = MESSAGES[document.title][current];
}
