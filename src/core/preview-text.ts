// Texto da prévia grátis mostrado a quem está sem créditos (popup e botão na página da vaga).
import type { JobPreview } from "./analyze";
import { t } from "../i18n";

export function previewText(p: JobPreview): { headline: string; detail: string; terms: string[] } {
  const covered = p.before.matched.length;
  const req = p.missingRequired.length;
  return {
    headline: t("Hoje seu CV pontua {n} de 100 nesta vaga", { n: p.before.score }),
    detail: req
      ? t(req === 1 ? "Ele cobre {a} de {total} termos que o ATS procura e não mostra {r} requisito obrigatório. A adaptação reescreve o CV com os termos exatos da vaga, sem inventar nada." : "Ele cobre {a} de {total} termos que o ATS procura e não mostra {r} requisitos obrigatórios. A adaptação reescreve o CV com os termos exatos da vaga, sem inventar nada.", { a: covered, total: p.total, r: req })
      : t("Ele cobre {a} de {total} termos que o ATS procura. A adaptação reescreve o CV com os termos exatos da vaga, sem inventar nada.", { a: covered, total: p.total }),
    terms: (req ? p.missingRequired : p.before.missing).slice(0, 8),
  };
}
