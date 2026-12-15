// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

// Página no layout novo do LinkedIn: classes geradas, sem #job-details nem JSON-LD.
const LONG = "We are looking for a Backend Developer with strong Java, Spring Boot and Kafka experience. ".repeat(6);
const PAGE = `
  <div class="x1"><div class="x2"><a>WellD</a></div>
    <div class="x3"><span>[IT] Backend Developer (Java)</span></div>
    <div class="x4"><span>Itália · há 1 mês · Mais de 100 pessoas clicaram em Candidate-se</span></div></div>
  <div class="x9"><h2>Sobre a vaga</h2><div class="x10"><p>${LONG}</p><button>… mais</button></div></div>`;

let listener: (msg: unknown, s: unknown, send: (r: any) => void) => unknown;

beforeEach(() => {
  vi.resetModules();
  (globalThis as any).__cvAdapterExtractor = false;
  (globalThis as any).chrome = { runtime: { onMessage: { addListener: (fn: any) => (listener = fn) } } };
  document.title = "[IT] Backend Developer (Java) | WellD | LinkedIn";
  document.body.innerHTML = PAGE;
  // jsdom não calcula layout: innerText = textContent
  Object.defineProperty(HTMLElement.prototype, "innerText", { configurable: true, get() { return this.textContent; } });
  history.replaceState(null, "", "/jobs/view/4493029076/");
});

describe("extrator LinkedIn (layout novo)", () => {
  it("lê descrição pela seção 'Sobre a vaga', título pelo document.title e local pela linha de metadados", async () => {
    let clicked = false;
    document.querySelector("button")!.addEventListener("click", () => (clicked = true));
    await import("../src/content/linkedin");
    const r: any = await new Promise((res) => listener({ type: "extractJob" }, {}, res));
    expect(r.ok).toBe(true);
    expect(clicked).toBe(true);
    expect(r.job.title).toBe("[IT] Backend Developer (Java)");
    expect(r.job.company).toBe("WellD");
    expect(r.job.location).toBe("Itália");
    expect(r.job.description).toContain("Spring Boot");
    expect(r.job.description).not.toMatch(/^Sobre a vaga/);
    expect(r.job.url).toBe("https://www.linkedin.com/jobs/view/4493029076/");
  });

  it("ignora páginas do LinkedIn que não são vaga", async () => {
    history.replaceState(null, "", "/feed/");
    await import("../src/content/linkedin");
    const r: any = await new Promise((res) => listener({ type: "extractJob" }, {}, res));
    expect(r.ok).toBe(false);
  });
});
