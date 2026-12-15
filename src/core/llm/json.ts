/** Extrai o primeiro objeto JSON de uma resposta de LLM (tolera cercas ```json). */
export function extractJson(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf("{");
  if (start < 0) throw new Error("A resposta do modelo não contém JSON.");
  // Pega só o primeiro objeto completo (o modelo às vezes escreve texto ou outro objeto depois).
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < body.length; i++) {
    const c = body[i];
    if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return body.slice(start, i + 1);
  }
  throw new Error("A resposta do modelo não contém JSON completo.");
}
