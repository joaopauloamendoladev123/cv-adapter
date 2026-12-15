# CV Adapter ATS

Extensão para Chrome e Firefox que lê a vaga aberta no LinkedIn ou na Gupy, adapta o seu CV para maximizar a pontuação ATS, traduz para o idioma da vaga e converte para o padrão regional (Europass na UE). Veja [ARCHITECTURE.md](ARCHITECTURE.md).

## Desenvolvimento

```bash
npm install
npm test          # testes do núcleo (ATS, região, idioma, pipeline)
npm run build     # gera dist/chrome e dist/firefox
```

**Chrome:** `chrome://extensions` → Modo do desenvolvedor → *Carregar sem compactação* → `dist/chrome`.
**Firefox:** `about:debugging#/runtime/this-firefox` → *Carregar extensão temporária* → `dist/firefox/manifest.json`.

Depois abra as opções da extensão, cole/salve seu CV (vem um exemplo preenchido), abra uma vaga e clique no ícone.
Por enquanto o provedor de LLM é um **mock** (não usa IA real); ele só serve para testar o fluxo de ponta a ponta.
