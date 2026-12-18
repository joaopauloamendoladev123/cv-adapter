// Gera um .docx (Word) a partir do CV já renderizado na tela, inclusive depois que o usuário editou.
// Lê só a estrutura simples que renderCv produz: h1, h2, h3, p (com <strong>), ul/li e table (CEFR).
// Sem tabelas de layout, colunas ou caixas de texto: é o formato que os ATS leem melhor.
import { BorderStyle, Document, Packer, Paragraph, TextRun } from "docx";

const FONT = "Arial";
const run = (text: string, o: { bold?: boolean; size?: number; color?: string } = {}) =>
  new TextRun({ text, font: FONT, size: o.size ?? 21, bold: o.bold, color: o.color });

/** Texto de um elemento preservando negrito de <strong>/<b>. */
function runsOf(el: Element, o: { size?: number; color?: string } = {}): TextRun[] {
  const out: TextRun[] = [];
  const walk = (n: Node, bold: boolean) => {
    if (n.nodeType === 3) { const t = (n.textContent ?? "").replace(/\s+/g, " "); if (t.trim() || out.length) out.push(run(t, { bold, ...o })); return; }
    if (n.nodeType !== 1) return;
    const tag = (n as Element).tagName.toLowerCase();
    if (tag === "br") { out.push(new TextRun({ text: "", break: 1 })); return; }
    n.childNodes.forEach((c) => walk(c, bold || tag === "strong" || tag === "b"));
  };
  walk(el, false);
  return out;
}

export function docxParagraphs(body: Element): Paragraph[] {
  const out: Paragraph[] = [];
  const visit = (el: Element) => {
    const tag = el.tagName.toLowerCase();
    if (el.closest(".cva-bar, .cva-panel") || tag === "style" || tag === "script") return;
    const text = (el.textContent ?? "").trim();
    switch (tag) {
      case "h1": out.push(new Paragraph({ children: [run(text, { bold: true, size: 36 })], spacing: { after: 60 } })); return;
      case "h2": out.push(new Paragraph({
        children: [run(text.toUpperCase(), { bold: true, size: 23 })], spacing: { before: 240, after: 80 },
        border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "999999", space: 2 } },
      })); return;
      case "h3": out.push(new Paragraph({ children: runsOf(el, { size: 22 }).map((r) => r), spacing: { before: 120, after: 20 }, keepNext: true })); return;
      case "p": if (text) out.push(new Paragraph({ children: runsOf(el, el.classList.contains("meta") ? { color: "444444" } : {}), spacing: { after: 60 } })); return;
      case "li": if (text) out.push(new Paragraph({ children: runsOf(el), bullet: { level: 0 }, spacing: { after: 30 } })); return;
      case "tr": {
        const cells = [...el.children].map((c) => (c.textContent ?? "").trim()).filter(Boolean);
        if (cells.length && cells[0] !== "CEFR") out.push(new Paragraph({ children: [run(cells.join(" — "))], spacing: { after: 30 } }));
        return;
      }
      default: [...el.children].forEach(visit);
    }
  };
  [...body.children].forEach(visit);
  return out;
}

export function cvToDocument(body: Element, title: string): Document {
  return new Document({
    title, creator: "CV Adapter",
    styles: { default: { document: { run: { font: FONT, size: 21 } } } },
    sections: [{ properties: { page: { margin: { top: 1000, bottom: 1000, left: 1100, right: 1100 } } }, children: docxParagraphs(body) }],
  });
}

export const cvToDocx = (body: Element, title: string): Promise<Blob> => Packer.toBlob(cvToDocument(body, title));
