/** Adaptações grátis ao criar a conta (o valor real vem da migração 20261218000000_free_one.sql). */
export const FREE_ADAPTATIONS = 1;

// Pacotes de créditos à venda (decisão de 15/12/2026). Preço em reais.
export interface Pack { id: string; credits: number; price: number; title: string }

export const PACKS: Pack[] = [
  { id: "p10", credits: 10, price: 12.9, title: "10 adaptações de CV" },
  { id: "p30", credits: 30, price: 34.9, title: "30 adaptações de CV" },
];

export const findPack = (id: unknown) => PACKS.find((p) => p.id === id);
export const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
