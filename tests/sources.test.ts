import { describe, expect, it } from "vitest";
import { jobKey } from "../src/core/history";
import { looksLikeJobPage, sourceOf } from "../src/core/sources";

describe("sites de vaga", () => {
  it("reconhece os sites brasileiros", () => {
    expect(sourceOf("https://br.indeed.com/viewjob?jk=abc123")).toBe("indeed");
    expect(sourceOf("https://www.catho.com.br/vagas/desenvolvedor-react/12345678/")).toBe("catho");
    expect(sourceOf("https://www.vagas.com.br/vagas/v2654321/analista-de-dados")).toBe("vagas");
    expect(sourceOf("https://www.infojobs.com.br/vaga-de-analista-em-sao-paulo__1234567.aspx")).toBe("infojobs");
    expect(sourceOf("https://carreiras.empresa.com/vaga/1")).toBe("other");
    expect(sourceOf("https://notindeed.com.evil.io/viewjob")).toBe("other");
  });
  it("só mostra o botão em página de vaga", () => {
    expect(looksLikeJobPage("https://br.indeed.com/viewjob?jk=abc123")).toBe(true);
    expect(looksLikeJobPage("https://br.indeed.com/jobs?q=react&vjk=abc123")).toBe(true);
    expect(looksLikeJobPage("https://br.indeed.com/jobs?q=react")).toBe(false);
    expect(looksLikeJobPage("https://www.catho.com.br/vagas/desenvolvedor-react/12345678/")).toBe(true);
    expect(looksLikeJobPage("https://www.catho.com.br/vagas/desenvolvedor/")).toBe(false);
    expect(looksLikeJobPage("https://www.vagas.com.br/vagas/v2654321/analista-de-dados")).toBe(true);
    expect(looksLikeJobPage("https://www.infojobs.com.br/vaga-de-analista-em-sao-paulo__1234567.aspx")).toBe(true);
    expect(looksLikeJobPage("https://www.infojobs.com.br/empregos.aspx")).toBe(false);
  });
  it("a mesma vaga do Indeed na busca e na página própria é uma só no histórico", () => {
    expect(jobKey("https://br.indeed.com/jobs?q=react&vjk=abc123")).toBe(jobKey("https://br.indeed.com/viewjob?jk=abc123&from=x"));
  });
});
