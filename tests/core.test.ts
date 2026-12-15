import { describe, expect, it } from "vitest";
import { adaptCv } from "../src/core/adapt";
import { extractKeywords, scoreCv } from "../src/core/ats/keywords";
import { chooseFormat } from "../src/core/formats/region";
import { renderCv } from "../src/core/formats/render";
import { MockProvider } from "../src/core/llm/providers/mock";
import { detectLanguage } from "../src/core/translate/detect";
import type { JobPosting } from "../src/core/types";
import { SAMPLE_CV } from "../src/options/sample";

const jobBR: JobPosting = {
  source: "gupy",
  url: "https://exemplo.gupy.io/jobs/1",
  title: "Desenvolvedor Full Stack Sênior",
  location: "Porto Alegre, RS",
  country: "BR",
  description: "Buscamos pessoa desenvolvedora com experiência em React, Node.js, TypeScript, Docker e AWS. Diferencial: Kubernetes e CI/CD.",
};

const jobPT: JobPosting = {
  source: "linkedin",
  url: "https://www.linkedin.com/jobs/view/1",
  title: "Senior Full Stack Developer",
  location: "Lisbon, Portugal",
  description: "We are looking for a developer with experience in React, Node.js and TypeScript. You will work with our team on AWS.",
};

describe("ATS", () => {
  it("extrai termos técnicos, inclusive com símbolos", () => {
    const kws = extractKeywords(jobBR.description);
    expect(kws).toEqual(expect.arrayContaining(["react", "node.js", "typescript", "docker", "aws", "ci/cd"]));
    expect(kws).not.toContain("experiencia");
  });

  it("pontua o CV pelos termos encontrados", () => {
    const r = scoreCv(SAMPLE_CV, ["react", "node.js", "docker", "aws"]);
    expect(r.matched).toEqual(["react", "node.js"]);
    expect(r.score).toBe(50);
  });
});

describe("região e idioma", () => {
  it("usa Europass para vagas na UE e ATS padrão no Brasil", () => {
    expect(chooseFormat(jobPT)).toBe("europass");
    expect(chooseFormat(jobBR)).toBe("ats-standard");
  });
  it("detecta o idioma da vaga", () => {
    expect(detectLanguage(jobPT.description)).toBe("en");
    expect(detectLanguage("Você vai trabalhar com a gente para construir a plataforma, com experiência em dados")).toBe("pt");
  });
});

describe("pipeline", () => {
  it("adapta com o provedor mock e melhora a pontuação", async () => {
    const r = await adaptCv(SAMPLE_CV, jobBR, new MockProvider());
    expect(r.after.score).toBeGreaterThan(r.before.score);
    expect(r.format).toBe("ats-standard");
  });
  it("marca o idioma de destino e renderiza Europass", async () => {
    const r = await adaptCv(SAMPLE_CV, jobPT, new MockProvider());
    expect(r.cv.language).toBe("en");
    const html = renderCv(r.cv, r.format);
    expect(html).toContain('class="europass"');
    expect(html).toContain("Work Experience");
  });
});

import { extractJson } from "../src/core/llm/json";
describe("extractJson", () => {
  it("ignora texto e objetos depois do primeiro JSON", () => {
    expect(JSON.parse(extractJson('{"a":"x}{"} \n\nNotas: {"b":1}'))).toEqual({ a: "x}{" });
  });
});
