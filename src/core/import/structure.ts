// Converte o texto bruto do CV no modelo canônico (CV) usando o provedor de IA escolhido.
import { extractJson } from "../llm/json";
import type { LlmProvider } from "../llm/provider";
import { detectLanguage } from "../translate/detect";
import type { CV } from "../types";

export const STRUCTURE_PROMPT = `Você converte currículos em texto para JSON estruturado.
Regras:
1. Copie as informações exatamente como estão no texto. NUNCA invente, complete ou "melhore" nada.
2. Campo ausente no texto: omita-o (ou use lista vazia). Não chute datas.
3. Datas no formato AAAA-MM (ou AAAA se só houver o ano). Emprego atual: sem endDate.
4. Cada conquista/atividade de um emprego vira um item de "highlights".
5. Idiomas: preencha "cefr" (A1–C2 ou "native") só se o texto permitir inferir com segurança (ex.: "fluente" = C1, "nativo" = native, "intermediário" = B1).
6. Responda apenas com JSON neste formato:
{"language":"<ISO 639-1 do texto>","basics":{"name":"","headline":"","email":"","phone":"","location":{"city":"","country":""},"links":[{"label":"","url":""}],"summary":""},
 "work":[{"company":"","position":"","startDate":"","endDate":"","location":"","highlights":[""]}],
 "education":[{"institution":"","degree":"","field":"","startDate":"","endDate":""}],
 "skills":[{"name":"<categoria>","keywords":[""]}],
 "languages":[{"language":"","cefr":""}],
 "certifications":[{"name":"","issuer":"","date":""}]}`;

/** Remove strings vazias e garante os campos obrigatórios do modelo. */
export function normalizeCv(raw: any, fallbackLanguage: string): CV {
  const clean = (v: any): any => {
    if (Array.isArray(v)) return v.map(clean).filter((x) => x !== undefined && !(typeof x === "object" && !Array.isArray(x) && Object.keys(x).length === 0));
    if (v && typeof v === "object") {
      const o: any = {};
      for (const [k, x] of Object.entries(v)) {
        const c = clean(x);
        if (c !== undefined && c !== "" && !(typeof c === "object" && !Array.isArray(c) && Object.keys(c).length === 0)) o[k] = c;
      }
      return o;
    }
    return typeof v === "string" ? v.trim() || undefined : v;
  };
  const cv = clean(raw) ?? {};
  return {
    language: cv.language ?? fallbackLanguage,
    basics: { name: "", ...cv.basics },
    work: (cv.work ?? []).map((w: any) => ({ highlights: [], ...w })),
    education: cv.education ?? [],
    skills: (cv.skills ?? []).map((s: any) => ({ name: "", keywords: [], ...s })),
    languages: cv.languages ?? [],
    ...(cv.certifications?.length ? { certifications: cv.certifications } : {}),
  };
}

export async function structureCv(text: string, llm: LlmProvider): Promise<CV> {
  const raw = await llm.complete({
    system: STRUCTURE_PROMPT,
    user: JSON.stringify({ task: "structureCv", text }),
    maxTokens: 16000,
  });
  const cv = normalizeCv(JSON.parse(extractJson(raw)), detectLanguage(text));
  if (!cv.basics.name) throw new Error("Não consegui identificar o nome no CV. Revise o JSON antes de salvar.");
  return cv;
}
