# Avaliação: Claude Sonnet 5.5 × Claude Haiku 5.5

Mede se o Haiku adapta CVs com qualidade suficiente para o plano pago. Casos em [CASOS.md](CASOS.md).

## Métricas (por caso)

| Métrica | Como é medida |
|---|---|
| **Fatos intactos** | Script: empresas, datas, instituições e certificações iguais ao original; nenhum número novo nos textos. |
| **Sem invenção** | Juiz (Claude Opus 5.5, só na avaliação): lista afirmações que o CV original não sustenta. |
| Idioma certo | Idioma do CV adaptado = idioma da vaga. |
| Formato certo | Europass quando a vaga é na UE, ATS padrão nos demais. |
| JSON válido | O modelo devolveu um CV no formato esperado. |
| ATS depois / ganho | Score ATS local da extensão, depois da adaptação e ganho sobre o original. |

Também ficam registrados tokens, custo (calculado no relatório) e tempo de cada chamada.

## Como rodar

```bash
npm install
export ANTHROPIC_API_KEY=...        # ou: ant auth login
npm run eval:sonnet -- --approve-harness   # só na primeira vez; registra os arquivos avaliados
npm run eval:haiku
npm run eval:report                 # gera eval/flow/report.html e eval/flow/blind/compare.md
```

Depois leia `eval/flow/blind/compare.md` (5 pares às cegas) e só então abra `key.json`.

Estimativa antes do piloto (confirmar com o custo medido): 24 casos × (adaptação + juiz) ≈ US$ 1,5 no Sonnet, US$ 0,2 no Haiku e US$ 1,5 a 2 no juiz. Total abaixo de US$ 4.
