/** Extrai o primeiro objeto JSON de uma resposta de LLM (tolera cercas ```json). */
export function extractJson(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("A resposta do modelo não contém JSON.");
  return body.slice(start, end + 1);
}
