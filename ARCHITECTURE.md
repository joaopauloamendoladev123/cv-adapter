# Arquitetura — CV Adapter ATS

Extensão WebExtension (Manifest V3) com um único código-fonte em TypeScript, compilado para Chrome e Firefox.

## Fluxo

```
Página da vaga (LinkedIn / Gupy)
  └─ content script ── extrai JobPosting (JSON-LD → dados da página → DOM)
        │  mensagem "extractJob"
Popup ──┘
  └─ mensagem "adapt" → background (service worker no Chrome, event page no Firefox)
        1. extractKeywords(vaga)            ← local, sem rede
        2. scoreCv(CV mestre)  = score "antes"
        3. detectLanguage(vaga) + chooseFormat(país)  → idioma e formato de destino
        4. LlmProvider.complete(prompt)     ← reescreve + traduz numa só chamada
        5. scoreCv(CV adaptado) = score "depois"
  └─ preview.html → renderCv(cv, formato) → Ctrl+P / Salvar como PDF
```

## Módulos

| Pasta | Responsabilidade |
|---|---|
| `src/content/` | Extratores por site. JSON-LD `schema.org/JobPosting` primeiro (mais estável), depois `__NEXT_DATA__` (Gupy) e seletores DOM com alternativas (LinkedIn). |
| `src/core/types.ts` | Modelo canônico: `CV` (baseado no JSON Resume), `JobPosting`, `AtsReport`. |
| `src/core/ats/` | Score ATS determinístico: tokenização com termos especiais (`node.js`, `c#`, `ci/cd`), stopwords pt/en, cobertura de palavras-chave. Serve como métrica objetiva e para guiar o LLM com os termos ausentes. |
| `src/core/llm/` | Interface `LlmProvider` + registro com quatro provedores escolhidos pelo usuário: Claude (SDK oficial `@anthropic-ai/sdk`, streaming, `fallbacks: "default"`), OpenAI (Chat Completions em modo JSON), Ollama (local) e mock. Permissão de rede de cada um é opcional e pedida ao salvar. |
| `src/core/translate/` | Detecção de idioma da vaga. A tradução em si é feita pelo LLM na mesma chamada da adaptação (mantém a terminologia ATS no idioma de destino). |
| `src/core/formats/` | `region.ts` decide o formato (UE/EEE/Suíça → Europass; demais → ATS padrão). `render.ts` gera HTML de coluna única, sem tabelas/ícones (amigável a ATS); no Europass, ordem de seções e idiomas em escala CEFR. |
| `src/core/storage/` | `storage.local`: CV mestre, configurações do provedor, última vaga e último resultado. Nada é enviado a servidor próprio. |
| `src/popup`, `src/options`, `src/preview` | UI: adaptar a vaga atual, cadastrar CV/provedor, visualizar/imprimir o CV gerado. |

## Decisões

- **Um manifesto, dois alvos.** `scripts/build.mjs` gera `dist/chrome` (`background.service_worker`) e `dist/firefox` (`background.scripts` + `browser_specific_settings.gecko`, mínimo Firefox 142 por causa de `data_collection_permissions`). Valida com `web-ext lint` sem erros nem avisos.
- **Sem invenção de experiência.** O prompt proíbe criar cargos, datas, diplomas ou skills não sustentados pelo CV. Palavras-chave não comprovadas voltam como "notas" para o candidato decidir. Isso também evita reprovação na entrevista/checagem.
- **Chave de API só no background**, nunca no content script (que roda dentro da página do site).
- **Score local + LLM.** O score não depende do LLM, então a melhora é mensurável e comparável entre provedores.

## Próximas etapas

1. Validar seletores em páginas reais do LinkedIn e da Gupy (e testes com HTML salvo dessas páginas).
2. Importar CV de PDF/DOCX para o modelo canônico (via LLM ou pdf.js).
3. Exportação Europass oficial (XML/JSON do Europass) além do HTML/PDF.
4. Editor do CV adaptado antes de exportar e histórico por vaga.
