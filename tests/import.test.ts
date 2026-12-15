import { describe, expect, it } from "vitest";
import { normalizeCv, structureCv } from "../src/core/import/structure";
import { MockProvider } from "../src/core/llm/providers/mock";
import type { LlmProvider } from "../src/core/llm/provider";

describe("importação de CV", () => {
  it("normaliza a resposta da IA: remove vazios e garante campos obrigatórios", () => {
    const cv = normalizeCv(
      { basics: { name: " Ana ", email: "", location: { city: "", country: "" } }, work: [{ company: "X", position: "Dev", startDate: "2020-01", endDate: "" }], skills: [{ name: "Tec", keywords: ["Java", ""] }] },
      "pt",
    );
    expect(cv).toEqual({
      language: "pt",
      basics: { name: "Ana" },
      work: [{ company: "X", position: "Dev", startDate: "2020-01", highlights: [] }],
      education: [],
      skills: [{ name: "Tec", keywords: ["Java"] }],
      languages: [],
    });
  });

  it("envia o texto com o prompt de estruturação e aceita JSON cercado por texto", async () => {
    let seen = "";
    const llm: LlmProvider = {
      id: "fake",
      async complete(req) {
        seen = req.system;
        return 'Segue:\n```json\n{"language":"pt","basics":{"name":"Ana"},"work":[]}\n```';
      },
    };
    const cv = await structureCv("Ana\nDesenvolvedora", llm);
    expect(seen).toMatch(/NUNCA invente/);
    expect(cv.basics.name).toBe("Ana");
  });

  it("modo mock extrai nome e contato", async () => {
    const cv = await structureCv("João da Silva\njoao@ex.com | +55 51 99999-0000\nExperiência...", new MockProvider());
    expect(cv.basics).toMatchObject({ name: "João da Silva", email: "joao@ex.com" });
  });
});
