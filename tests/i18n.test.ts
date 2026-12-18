// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
// @ts-ignore tipos do Node não estão instalados (o projeto é de navegador)
import { readFileSync } from "node:fs";
import { detectLang, plural, setLang, t, translateDom } from "../src/i18n";
import { MESSAGES } from "../src/i18n/messages";

// Textos que ficam só em português: painel do admin e opções da versão de desenvolvimento.
const PT_ONLY = new Set(["CV Adapter", "Painel do administrador", "Só você vê isto. Números da conta de produção.", "7 dias", "30 dias", "90 dias",
  "Erros recentes", "Adaptações por dia", "Inteligência artificial", "Versão de desenvolvimento: escolha quem faz a adaptação.", "Provedor", "Modelo",
  "Chave de API", "Endereço do servidor", "fica só neste navegador"]);

const SOURCES = ["src/popup/popup.ts", "src/options/options.ts", "src/preview/preview.ts", "src/content/page-button.ts", "src/core/preview-text.ts", "src/background/index.ts"];

function codeKeys(): string[] {
  const keys = new Set<string>();
  for (const f of SOURCES) {
    const s = readFileSync(f, "utf8");
    for (const m of s.matchAll(/\b(?:t|plural)\(\s*(?:[\w.]+,\s*)?("(?:[^"\\]|\\.)*")(?:\s*,\s*("(?:[^"\\]|\\.)*"))?/g)) for (const g of [m[1], m[2]]) if (g) keys.add(JSON.parse(g));
    for (const m of s.matchAll(/\? ("(?:[^"\\]|\\.)*") : ("(?:[^"\\]|\\.)*"), \{ a: covered/g)) { keys.add(JSON.parse(m[1])); keys.add(JSON.parse(m[2])); }
  }
  return [...keys];
}

function htmlKeys(file: string): string[] {
  const doc = new DOMParser().parseFromString(readFileSync(file, "utf8"), "text/html");
  const out = new Set<string>([doc.title]);
  const w = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) { const s = (w.currentNode.textContent ?? "").trim(); if (/[A-Za-zÀ-ú]{2}/.test(s)) out.add(s); }
  for (const el of doc.querySelectorAll("[placeholder],[title],[aria-label]")) for (const a of ["placeholder", "title", "aria-label"]) { const v = el.getAttribute(a); if (v) out.add(v); }
  return [...out].filter((k) => k && !PT_ONLY.has(k));
}

describe("traduções", () => {
  it("todo texto da interface tem inglês e espanhol", () => {
    const missing = [...codeKeys(), ...htmlKeys("src/popup/popup.html"), ...htmlKeys("src/options/options.html")].filter((k) => !MESSAGES[k]);
    expect(missing).toEqual([]);
  });
  it("as variáveis {x} são as mesmas em cada idioma", () => {
    const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
    for (const [pt, tr] of Object.entries(MESSAGES)) { expect(vars(tr.en), pt).toBe(vars(pt)); expect(vars(tr.es), pt).toBe(vars(pt)); }
  });
  it("escolhe o idioma pelo navegador (padrão inglês)", () => {
    expect(detectLang("pt-BR")).toBe("pt");
    expect(detectLang(["es-AR", "en"])).toBe("es");
    expect(detectLang(["de-DE", "fr"])).toBe("en");
    expect(detectLang(["ro-RO", "pt-PT"])).toBe("pt");
  });
  it("traduz textos, variáveis, plural e a página", () => {
    setLang("es");
    expect(t("Economize {n}%", { n: 7 })).toBe("Ahorra 7%");
    expect(plural(1, "{n} crédito", "{n} créditos")).toBe("1 crédito");
    setLang("en");
    expect(plural(3, "{n} crédito", "{n} créditos")).toBe("3 credits");
    document.body.innerHTML = `<button title="Configurações"> Sair </button><p>Seu CV</p><p>Texto desconhecido</p>`;
    translateDom(document);
    expect(document.body.innerHTML).toBe(`<button title="Settings"> Sign out </button><p>Your resume</p><p>Texto desconhecido</p>`);
    setLang("pt");
    expect(t("Sair")).toBe("Sair");
  });
});
