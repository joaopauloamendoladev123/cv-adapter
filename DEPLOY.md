# Deploy automático (GitHub Actions)

Onde cada parte roda:
- **Servidor** (créditos, login, chamada à IA): Supabase, na nuvem. Funciona com seu PC desligado.
- **Extensão**: no navegador de cada usuário.
- **Seu PC**: só era usado para gerar e publicar. Com a pipeline, nem isso.

## O que a pipeline faz (`.github/workflows/ci.yml`)
| Evento | O que roda |
|---|---|
| Pull request ou push | typecheck, testes, build |
| Push na `main` | + migrações do banco e função `api` no Supabase (ambiente `production`) e zips da extensão como artefato |
| Tag `vX.Y.Z` | + Release no GitHub com os zips da extensão e o CHANGELOG |

## Configurar uma vez (GitHub → Settings do repositório)
**Secrets and variables → Actions → Secrets**
- `SUPABASE_ACCESS_TOKEN`: supabase.com → Account → Access Tokens → Generate new token.
- `SUPABASE_DB_PASSWORD`: a senha do banco do projeto.

**Secrets and variables → Actions → Variables** (valores públicos)
- `SUPABASE_PROJECT_REF` = `tueitlxfxybztsmfelrz`
- `SUPABASE_URL` = `https://tueitlxfxybztsmfelrz.supabase.co`
- `SUPABASE_ANON_KEY` = a chave publishable

**Environments → New environment → `production`** (opcional): marque *Required reviewers* com você
para cada deploy em produção esperar sua aprovação com um clique.

A chave da Anthropic continua só no Supabase (`supabase secrets`), nunca no GitHub.

## Publicar uma versão
1. Suba a versão em `src/version.ts`, `package.json`, `manifest.base.json` e no `CHANGELOG.md`.
2. Merge na `main` → produção atualizada.
3. `git tag v0.9.1 && git push --tags` → Release com os zips.
