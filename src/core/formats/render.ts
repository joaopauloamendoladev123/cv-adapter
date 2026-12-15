// Renderizadores HTML prontos para "Imprimir > Salvar como PDF".
// Layout ATS: uma coluna, sem tabelas, ícones ou imagens; títulos de seção padrão.
import type { CV, OutputFormat } from "../types";

const esc = (s = "") => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

const LABELS: Record<string, Record<string, string>> = {
  pt: { summary: "Resumo", work: "Experiência Profissional", education: "Formação", skills: "Competências", languages: "Idiomas", certs: "Certificações", present: "Atual" },
  en: { summary: "Summary", work: "Work Experience", education: "Education", skills: "Skills", languages: "Languages", certs: "Certifications", present: "Present" },
  es: { summary: "Resumen", work: "Experiencia Profesional", education: "Formación", skills: "Competencias", languages: "Idiomas", certs: "Certificaciones", present: "Actual" },
  de: { summary: "Profil", work: "Berufserfahrung", education: "Ausbildung", skills: "Kenntnisse", languages: "Sprachen", certs: "Zertifikate", present: "Heute" },
  fr: { summary: "Profil", work: "Expérience professionnelle", education: "Formation", skills: "Compétences", languages: "Langues", certs: "Certifications", present: "Présent" },
};

function section(title: string, body: string): string {
  return body ? `<section><h2>${esc(title)}</h2>${body}</section>` : "";
}

export function renderCv(cv: CV, format: OutputFormat): string {
  const L = LABELS[cv.language] ?? LABELS.en;
  const b = cv.basics;
  const contact = [b.email, b.phone, [b.location?.city, b.location?.country].filter(Boolean).join(", "), ...(b.links ?? []).map((l) => l.url)]
    .filter(Boolean).map((x) => esc(x)).join(" | ");

  const work = cv.work.map((w) => `<div class="item"><h3>${esc(w.position)} — ${esc(w.company)}</h3>
    <p class="meta">${esc(w.startDate)} – ${esc(w.endDate ?? L.present)}${w.location ? ` · ${esc(w.location)}` : ""}</p>
    <ul>${w.highlights.map((h) => `<li>${esc(h)}</li>`).join("")}</ul></div>`).join("");
  const edu = cv.education.map((e) => `<div class="item"><h3>${esc(e.degree)}${e.field ? `, ${esc(e.field)}` : ""}</h3>
    <p class="meta">${esc(e.institution)}${e.endDate ? ` · ${esc(e.endDate)}` : ""}</p></div>`).join("");
  const skills = cv.skills.map((s) => `<p><strong>${esc(s.name)}:</strong> ${s.keywords.map(esc).join(", ")}</p>`).join("");
  const langs = format === "europass"
    // Europass exige autoavaliação pelo Quadro Europeu Comum de Referência (CEFR).
    ? `<table class="cefr"><tr><th></th><th>CEFR</th></tr>${cv.languages.map((l) => `<tr><td>${esc(l.language)}</td><td>${esc(l.cefr ?? "")}</td></tr>`).join("")}</table>`
    : `<p>${cv.languages.map((l) => `${esc(l.language)}${l.cefr ? ` (${esc(l.cefr)})` : ""}`).join(", ")}</p>`;
  const certs = (cv.certifications ?? []).map((c) => `<li>${esc(c.name)}${c.issuer ? ` — ${esc(c.issuer)}` : ""}${c.date ? ` (${esc(c.date)})` : ""}</li>`).join("");

  const order = format === "europass"
    ? [section(L.work, work), section(L.education, edu), section(L.languages, langs), section(L.skills, skills), section(L.certs, certs && `<ul>${certs}</ul>`)]
    : [section(L.summary, b.summary ? `<p>${esc(b.summary)}</p>` : ""), section(L.skills, skills), section(L.work, work), section(L.education, edu), section(L.certs, certs && `<ul>${certs}</ul>`), section(L.languages, langs)];

  return `<!DOCTYPE html><html lang="${esc(cv.language)}"><head><meta charset="utf-8"><title>${esc(b.name)} - CV</title>
<style>body{font-family:Arial,Helvetica,sans-serif;max-width:800px;margin:24px auto;color:#111;line-height:1.4;font-size:11pt}
h1{margin:0;font-size:20pt}h2{font-size:12pt;text-transform:uppercase;border-bottom:1px solid #999;margin-top:18px}
h3{font-size:11pt;margin:8px 0 2px}.meta{color:#444;margin:0}ul{margin:4px 0 0 18px;padding:0}
${format === "europass" ? ".europass h2{color:#0e47cb;border-color:#0e47cb}.cefr td,.cefr th{padding:2px 12px;text-align:left}" : ""}
@page{size:A4;margin:0}@media print{body{margin:0;max-width:none;padding:14mm 16mm}}</style></head>
<body class="${format}"><header><h1>${esc(b.name)}</h1>${b.headline ? `<p>${esc(b.headline)}</p>` : ""}<p class="meta">${contact}</p>
${format === "europass" && b.summary ? `<p>${esc(b.summary)}</p>` : ""}</header>
${order.join("\n")}</body></html>`;
}
