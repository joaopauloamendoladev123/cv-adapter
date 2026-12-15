import { describe, it, expect } from "vitest";
import { factChecks } from "../eval/app";

const base: any = {
  basics: { name: "A", headline: "Analista", summary: "Atendi 300 mil clientes." },
  work: [{ company: "X", position: "Dev", startDate: "2020-01", highlights: ["Reduzi custos em 20%"] }],
  education: [{ institution: "USP", degree: "BSc" }],
  skills: [], languages: [{ language: "Inglês", fluency: "C1" }],
};

describe("factChecks números", () => {
  it("não acusa CEFR nem 300 mil reformatado", () => {
    const a = structuredClone(base);
    a.basics.summary = "Inglês C1. Atendi 300.000 clientes (300k).";
    expect(factChecks(base, a)).toEqual([]);
  });
  it("ainda acusa número inventado", () => {
    const a = structuredClone(base);
    a.work[0].highlights = ["Reduzi custos em 45%"];
    expect(factChecks(base, a).join()).toContain("45");
  });
});
