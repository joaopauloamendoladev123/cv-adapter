# CV Adapter ATS

Extensão para Chrome e Firefox que lê a vaga aberta no LinkedIn, Gupy, Indeed, Catho, Vagas.com, InfoJobs ou em qualquer página (texto selecionado), mostra grátis a análise ATS local, adapta o seu CV para maximizar a pontuação ATS, traduz para o idioma da vaga e converte para o padrão regional (Europass na UE). Veja [ARCHITECTURE.md](ARCHITECTURE.md).

## Desenvolvimento

```bash
npm install
npm test          # testes do núcleo (ATS, região, idioma, pipeline)
npm run build     # gera dist/chrome e dist/firefox de PRODUÇÃO (lê SUPABASE_URL/ANON_KEY do .env)
npm run build:dev # versão de teste/desenvolvimento (simulador, chave própria, Ollama)
```

**Chrome:** `chrome://extensions` → Modo do desenvolvedor → *Carregar sem compactação* → `dist/chrome`.
**Firefox:** `about:debugging#/runtime/this-firefox` → *Carregar extensão temporária* → `dist/firefox/manifest.json`.

Depois abra as opções da extensão, cole/salve seu CV (vem um exemplo preenchido), abra uma vaga e clique no ícone.
## Provedores de IA

Escolha nas opções da extensão. Ao salvar, o navegador pede permissão para acessar o servidor do provedor.

| Provedor | O que precisa |
|---|---|
| **Claude (Anthropic)** | Chave de API criada no Console da Anthropic (platform.claude.com). Modelo padrão: `claude-opus-5-5`. Usa recuo automático para outro modelo se uma resposta for recusada. |
| **OpenAI** | Chave de API (platform.openai.com) e o nome do modelo. |
| **Ollama** (local, gratuito) | Ollama instalado, um modelo baixado (`ollama pull <modelo>`) e o servidor iniciado aceitando a extensão: `OLLAMA_ORIGINS="chrome-extension://*,moz-extension://*" ollama serve`. |
| **Mock** | Nada. Não usa IA; só serve para testar o fluxo. |

A chave fica apenas no `storage.local` do navegador e só é usada pelo background da extensão.
