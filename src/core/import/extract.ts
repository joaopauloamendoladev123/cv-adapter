// Extração de texto de CV em PDF ou DOCX, feita localmente no navegador (nada é enviado).
import mammoth from "mammoth/mammoth.browser.js";
import * as pdfjs from "pdfjs-dist";

const api: typeof chrome = (globalThis as any).browser ?? chrome;

export async function extractText(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf") || file.type === "application/pdf") return pdfToText(buf);
  if (name.endsWith(".docx")) return (await mammoth.extractRawText({ arrayBuffer: buf })).value.replace(/\n{2,}/g, "\n").trim();
  if (name.endsWith(".doc")) throw new Error("Arquivos .doc antigos não são suportados. Salve como .docx ou PDF.");
  throw new Error("Formato não suportado. Envie um PDF ou DOCX.");
}

async function pdfToText(buf: ArrayBuffer): Promise<string> {
  pdfjs.GlobalWorkerOptions.workerSrc = api.runtime.getURL("vendor/pdf.worker.min.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const content = await (await doc.getPage(i)).getTextContent();
    // Reconstrói as linhas: hasEOL marca quebra de linha no fluxo do PDF.
    let line = "";
    const lines: string[] = [];
    for (const item of content.items as any[]) {
      line += item.str;
      if (item.hasEOL) {
        lines.push(line.trim());
        line = "";
      }
    }
    if (line.trim()) lines.push(line.trim());
    pages.push(lines.filter(Boolean).join("\n"));
  }
  const text = pages.join("\n\n").trim();
  if (text.length < 50) throw new Error("Não encontrei texto no PDF. Ele pode ser uma imagem escaneada; exporte o CV como PDF com texto ou DOCX.");
  return text;
}
