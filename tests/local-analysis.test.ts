import { describe, expect, it } from "vitest";
import { analyzeLocal, localKeywords } from "../src/core/ats/local-analysis";

const JOB = {
  title: "Desenvolvedor Front-end Pleno",
  description: `Sobre a vaga
Buscamos pessoa desenvolvedora para nosso time de produto.
Requisitos:
- Experiência com React e TypeScript
- Conhecimento em testes automatizados (Jest)
- Git e CI/CD
- Boa comunicação
Diferenciais:
- Next.js
- AWS
- Inglês avançado
Benefícios:
- Plano de saúde, VR de R$ 1.000
- Go to the gym com Gympass`,
};

describe("análise ATS local", () => {
  const kws = localKeywords(JOB);
  const by = (t: string) => kws.find((k) => k.term === t);
  it("acha os termos da vaga e separa obrigatório de diferencial", () => {
    for (const t of ["React", "TypeScript", "Jest", "Git", "CI/CD", "Testes automatizados"]) expect(by(t)?.required, t).toBe(true);
    for (const t of ["Next.js", "AWS"]) expect(by(t)?.required, t).toBe(false);
    expect(by("Front-end")?.required).toBe(true);
  });
  it("ignora benefícios, siglas soltas e termos repetidos", () => {
    expect(by("Saúde")).toBeUndefined();
    expect(by("Go")).toBeUndefined();
    expect(by("Inglês")).toBeUndefined();
    expect(by("Inglês fluente")).toBeDefined();
  });
  it("lê vagas em inglês", () => {
    const en = localKeywords({ title: "Senior Data Engineer", description: "What you'll do\nBuild ETL pipelines with Python, Spark and Airflow on GCP.\nNice to have\nKafka, dbt, Terraform." });
    expect(en.filter((k) => k.required).map((k) => k.term)).toEqual(expect.arrayContaining(["Python", "Spark", "Airflow", "GCP", "Engenheiro de dados", "Sênior"]));
    expect(en.find((k) => k.term === "Kafka")?.required).toBe(false);
  });
  it("pontua o CV e lista o que falta", () => {
    const cv: any = { basics: { name: "A", headline: "Frontend developer", summary: "React, JavaScript e Git." }, work: [], education: [], skills: [{ name: "Next.js", keywords: [] }], languages: [] };
    const r = analyzeLocal(cv, JOB);
    expect(r.before.matched).toEqual(expect.arrayContaining(["React", "Git", "Next.js", "Front-end", "Desenvolvedor"]));
    expect(r.missingRequired).toEqual(expect.arrayContaining(["TypeScript", "Jest", "CI/CD"]));
    expect(r.before.score).toBeGreaterThan(0);
    expect(r.before.score).toBeLessThan(100);
  });
  it("vaga fora do dicionário cai nos termos mais frequentes", () => {
    const r = localKeywords({ title: "Soldador", description: "Soldagem MIG e TIG em estruturas metálicas. Leitura de desenho técnico de soldagem." });
    expect(r.length).toBeGreaterThanOrEqual(3);
  });
});

describe("diferencial na mesma linha", () => {
  it("separa o que vem antes e depois de 'Desejável'", () => {
    const k = localKeywords({ title: "Analista Financeiro Sênior", description: "Requisitos: contas a pagar, conciliação bancária, Excel avançado e SAP FI. Desejável: IFRS e Power BI." });
    const req = (t: string) => k.find((x) => x.term === t)?.required;
    expect(req("Contas a pagar")).toBe(true);
    expect(req("SAP FI")).toBe(true);
    expect(req("IFRS")).toBe(false);
    expect(req("Power BI")).toBe(false);
  });
});
