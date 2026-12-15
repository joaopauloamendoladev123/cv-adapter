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

import { extractKeywords as ek, sanitizeKeywords, scoreWeighted } from "../src/core/ats/keywords";
describe("palavras-chave", () => {
  it("lista de reserva ignora palavras institucionais", () => {
    const k = ek("Temos o desafio de acabar com a fome. Também prezamos diversidade e meio ambiente. Precisamos fazer testes com pessoas onde não há React, Node.js e Kotlin. React React Kotlin.");
    for (const bad of ["temos", "fazer", "pessoas", "onde", "nao", "tambem", "diversidade", "meio"]) expect(k).not.toContain(bad);
    expect(k).toContain("react");
  });
  it("pontuação ponderada aceita aliases e frases", () => {
    const kws = sanitizeKeywords([{ term: "JavaScript", aliases: ["JS"], required: true }, { term: "CI/CD", required: true }, { term: "testes automatizados" }, { term: "comunicação", kind: "soft" }])!;
    const cv: any = { basics: { name: "A", summary: "Uso JS e pipelines de CI/CD." }, work: [{ company: "X", position: "Dev", startDate: "2020-01", highlights: ["Escrevi testes automatizados"] }], education: [], skills: [], languages: [] };
    const r = scoreWeighted(cv, kws);
    expect(r.matched).toEqual(["JavaScript", "CI/CD", "testes automatizados"]);
    expect(r.score).toBe(Math.round((5 / 5.5) * 100));
  });
});

describe("adaptação não perde termos", () => {
  it("devolve termo da vaga que o original tinha e a IA removeu", async () => {
    const cv: any = { language: "pt", basics: { name: "A", summary: "Uso CI/CD e Java." }, work: [], education: [], skills: [], languages: [] };
    const llm = { id: "x", complete: async () => JSON.stringify({ keywords: [{ term: "CI/CD", required: true }, { term: "Java", required: true }, { term: "Kotlin" }], cv: { ...cv, basics: { name: "A", summary: "Uso Java." } }, notes: [] }) };
    const r = await adaptCv(cv, { source: "gupy", url: "u", title: "Dev", description: "Vaga para pessoa desenvolvedora com Java, Kotlin e CI/CD no Brasil." } as any, llm);
    expect(r.after.score).toBeGreaterThanOrEqual(r.before.score);
    expect(r.cv.skills.flatMap((s) => s.keywords)).toContain("CI/CD");
  });
});

import { findByJob, jobKey, makeEntry, pushEntry, HISTORY_MAX } from "../src/core/history";
describe("histórico", () => {
  it("reconhece a mesma vaga do LinkedIn com URLs diferentes", () => {
    expect(jobKey("https://www.linkedin.com/jobs/view/4490746732/?alternateChannel=search&eBP=xyz")).toBe("linkedin:4490746732");
    expect(jobKey("https://www.linkedin.com/jobs/search/?currentJobId=4490746732&keywords=java")).toBe("linkedin:4490746732");
    expect(jobKey("https://acme.gupy.io/jobs/123?jobBoardSource=x")).toBe("acme.gupy.io/jobs/123");
  });
  it("põe a mais recente no topo, sem duplicar e com limite", () => {
    const r: any = { cv: {}, format: "ats", before: { score: 32 }, after: { score: 80 }, notes: [] };
    let list: any[] = [];
    for (let i = 0; i < HISTORY_MAX + 5; i++) list = pushEntry(list, makeEntry(String(i), { source: "linkedin", url: `https://www.linkedin.com/jobs/view/${i}/`, title: "x" }, r));
    expect(list).toHaveLength(HISTORY_MAX);
    expect(list[0].id).toBe(String(HISTORY_MAX + 4));
    list = pushEntry(list, { ...list[3] });
    expect(list.filter((e) => e.id === list[0].id)).toHaveLength(1);
    expect(findByJob(list, `https://www.linkedin.com/jobs/view/${HISTORY_MAX + 4}/?x=1`)?.after).toBe(80);
  });
});
