// Modelo canônico do CV, inspirado no JSON Resume (https://jsonresume.org/schema).
// Tudo o que a extensão faz (adaptar, traduzir, renderizar) parte deste formato.
export interface CV {
  language: string; // ISO 639-1 do conteúdo, ex.: "pt"
  basics: {
    name: string;
    headline?: string;
    email?: string;
    phone?: string;
    location?: { city?: string; country?: string };
    links?: { label: string; url: string }[];
    summary?: string;
  };
  work: {
    company: string;
    position: string;
    startDate: string; // AAAA-MM
    endDate?: string; // ausente = atual
    location?: string;
    highlights: string[];
  }[];
  education: {
    institution: string;
    degree: string;
    field?: string;
    startDate?: string;
    endDate?: string;
  }[];
  skills: { name: string; keywords: string[] }[];
  languages: {
    language: string;
    // Escala CEFR, exigida pelo Europass
    cefr?: "A1" | "A2" | "B1" | "B2" | "C1" | "C2" | "native";
  }[];
  certifications?: { name: string; issuer?: string; date?: string }[];
}

export type JobSource = "linkedin" | "gupy" | "indeed" | "catho" | "vagas" | "infojobs" | "other";

export interface JobPosting {
  source: JobSource;
  url: string;
  title: string;
  company?: string;
  location?: string;
  /** Texto integral da descrição, sem HTML */
  description: string;
  /** Idioma detectado da vaga (ISO 639-1) */
  language?: string;
  /** País/região, quando identificável (ISO 3166-1 alpha-2) */
  country?: string;
}

export type OutputFormat = "ats-standard" | "europass";

export interface AtsReport {
  score: number; // 0–100
  matched: string[];
  missing: string[];
}

export interface AdaptationResult {
  cv: CV;
  format: OutputFormat;
  before: AtsReport;
  after: AtsReport;
  notes: string[];
  /** HTML do CV depois que o usuário editou na prévia (substitui o gerado a partir de `cv`). */
  editedHtml?: string;
  /** Carta de apresentação e respostas da candidatura, se geradas. */
  letter?: { letter: string; answers: { question: string; answer: string }[]; at: string };
}

/** Vaga resumida guardada junto de cada CV adaptado (sem a descrição inteira). */
export interface JobRef { source: JobSource; url: string; title: string; company?: string; location?: string }

/** Um CV adaptado do histórico. Na lista, `result` pode vir vazio (carrega ao abrir). */
export interface HistoryEntry {
  id: string;
  at: string; // ISO
  job: JobRef;
  before: number;
  after: number;
  format: OutputFormat;
  result?: AdaptationResult;
}
