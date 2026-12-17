import { describe, expect, it } from "vitest";
import { pickTargetLanguage } from "../src/core/adapt";
import { detectLanguage } from "../src/core/translate/detect";
import type { JobPosting } from "../src/core/types";
import { SAMPLE_CV } from "../src/options/sample";

// Regressão (v0.12.5): vaga brasileira saía em italiano por causa de " e ", " con ", " per " na lista do italiano.
const PT_BR_JOB = `Sobre a vaga
Estamos em busca de uma pessoa Analista de Dados Pleno para atuar no time de BI e Analytics.
Responsabilidades e atribuições
Desenvolver dashboards e relatórios gerenciais; garantir qualidade e governança dos dados; apoiar as áreas de negócio e produto.
Requisitos e qualificações
SQL avançado, Python e Power BI; conhecimento em ETL e modelagem dimensional; inglês intermediário.
Informações adicionais
Vale refeição e alimentação, plano de saúde e odontológico, Gympass e home office.`;

const IT_JOB = `Siamo alla ricerca di uno sviluppatore con esperienza nella progettazione di applicazioni web.
Il candidato ideale ha una buona conoscenza di Java e di Spring. È richiesta la conoscenza della lingua inglese.`;

const job = (description: string, location = "São Paulo, SP"): JobPosting =>
  ({ source: "linkedin", url: "https://www.linkedin.com/jobs/view/1", title: "Analista de Dados Pleno", company: "Empresa", location, description });

describe("idioma de saída", () => {
  it("vaga brasileira cheia de 'e' é português, não italiano", () => {
    expect(detectLanguage(PT_BR_JOB)).toBe("pt");
    expect(pickTargetLanguage(SAMPLE_CV, job(PT_BR_JOB))).toBe("pt");
  });
  it("frases curtas em português", () => {
    for (const t of ["Desenvolvedor Java e Spring, remoto", "Requisitos: SQL e Python", "Você vai trabalhar com dados e produto"])
      expect(detectLanguage(t, "pt")).toBe("pt");
  });
  it("vaga em italiano continua italiano", () => {
    expect(detectLanguage(IT_JOB)).toBe("it");
    expect(pickTargetLanguage(SAMPLE_CV, job(IT_JOB, "Milano, Italia"))).toBe("it");
  });
  it("vaga em inglês no Brasil continua inglês", () => {
    const en = "We are looking for a Senior Engineer with experience in AWS and Kubernetes. You will work with our platform team.";
    expect(pickTargetLanguage(SAMPLE_CV, job(en))).toBe("en");
  });
  it("texto ambíguo usa o idioma do CV, nunca um terceiro idioma", () => {
    expect(pickTargetLanguage(SAMPLE_CV, job("Java, Spring, SQL, AWS"))).toBe("pt");
  });
  it("espanhol, alemão e francês", () => {
    expect(detectLanguage("Buscamos una persona con experiencia en desarrollo de software para nuestro equipo y los proyectos del cliente.")).toBe("es");
    expect(detectLanguage("Wir suchen eine Person mit Erfahrung in der Softwareentwicklung und Kenntnisse für das Team.")).toBe("de");
    expect(detectLanguage("Nous recherchons une personne avec des connaissances pour le poste dans les équipes et vous.")).toBe("fr");
  });
});
