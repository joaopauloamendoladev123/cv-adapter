// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Packer } from "docx";
import { docxParagraphs, cvToDocument } from "../src/core/formats/docx";
import { renderCv } from "../src/core/formats/render";
import { sanitizeCvHtml } from "../src/core/formats/sanitize";
import { SAMPLE_CV } from "../src/options/sample";

const body = () => new DOMParser().parseFromString(renderCv(SAMPLE_CV, "ats-standard"), "text/html").body;

describe("Word e edição", () => {
  it("converte o CV renderizado em parágrafos do Word com nome, seções e bullets", async () => {
    const paras = docxParagraphs(body());
    expect(paras.length).toBeGreaterThan(8);
    const bytes = new Uint8Array(await Packer.toBuffer(cvToDocument(body(), "CV - teste")));
    expect(bytes[0]).toBe(0x50); // "PK": .docx é um zip
    expect(bytes[1]).toBe(0x4b);
    expect(bytes.length).toBeGreaterThan(3000);
  });
  it("limpa o HTML editado: tira script, eventos, links e imagens, mantém o texto", () => {
    const dirty = `<h1 onclick="x()">Maria</h1><script>alert(1)</script><p style="color:red">Olá <a href="javascript:x">link</a> <img src=x onerror=y></p><ul><li class="a b">React</li></ul><iframe></iframe>`;
    const clean = sanitizeCvHtml(dirty);
    expect(clean).toBe(`<h1>Maria</h1><p>Olá link </p><ul><li class="a b">React</li></ul>`);
  });
});
