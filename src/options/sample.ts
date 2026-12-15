import type { CV } from "../core/types";

export const SAMPLE_CV: CV = {
  language: "pt",
  basics: {
    name: "Maria Exemplo",
    headline: "Desenvolvedora Full Stack",
    email: "maria@exemplo.com",
    location: { city: "Porto Alegre", country: "Brasil" },
    summary: "Desenvolvedora com 6 anos de experiência em aplicações web com JavaScript e Python.",
  },
  work: [
    {
      company: "Empresa X",
      position: "Desenvolvedora Pleno",
      startDate: "2021-03",
      highlights: [
        "Desenvolvi APIs REST em Node.js usadas por 200 mil usuários",
        "Migrei o front-end para React, reduzindo o tempo de carregamento em 40%",
      ],
    },
  ],
  education: [{ institution: "UFRGS", degree: "Bacharelado", field: "Ciência da Computação", endDate: "2019" }],
  skills: [{ name: "Tecnologias", keywords: ["JavaScript", "Node.js", "React", "Python", "PostgreSQL"] }],
  languages: [
    { language: "Português", cefr: "native" },
    { language: "Inglês", cefr: "B2" },
  ],
};
