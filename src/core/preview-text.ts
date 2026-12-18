// Texto da prévia grátis mostrado a quem está sem créditos (popup e botão na página da vaga).
import type { JobPreview } from "./analyze";

export function previewText(p: JobPreview): { headline: string; detail: string; terms: string[] } {
  const covered = p.before.matched.length;
  const req = p.missingRequired.length;
  return {
    headline: `Hoje seu CV pontua ${p.before.score} de 100 nesta vaga`,
    detail: req
      ? `Ele cobre ${covered} de ${p.total} termos que o ATS procura e não mostra ${req} ${req === 1 ? "requisito obrigatório" : "requisitos obrigatórios"}. A adaptação reescreve o CV com os termos exatos da vaga, sem inventar nada.`
      : `Ele cobre ${covered} de ${p.total} termos que o ATS procura. A adaptação reescreve o CV com os termos exatos da vaga, sem inventar nada.`,
    terms: (req ? p.missingRequired : p.before.missing).slice(0, 8),
  };
}
