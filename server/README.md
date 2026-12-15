# Servidor (Supabase)

Guarda os créditos, autentica com Google e chama a IA com a **nossa** chave (que nunca vai para a extensão).

| Peça | Arquivo |
|---|---|
| Banco: créditos (3 grátis no cadastro), extrato, adaptações, importações | `supabase/migrations/20261215000000_credits.sql` |
| Função `api`: `GET /credits`, `POST /adapt` (debita 1 crédito, devolve se falhar), `POST /import-cv` (grátis, 10/dia) | `supabase/functions/api/index.ts` + `app.js` (gerado por `npm run server:build`) |
| Contas admin (uso ilimitado, `set_admin`) | `supabase/migrations/20261215100000_admin.sql` |
| Lógica testável (independente do Supabase) | `src/server/handler.ts`, testes em `tests/server.test.ts` |

## Colocar no ar (feito por você, com a sua conta)

Passo a passo detalhado para Windows: [GUIA-LOGIN-GOOGLE.md](GUIA-LOGIN-GOOGLE.md).

1. Crie um projeto em supabase.com e instale a CLI (`npm i -g supabase`), depois `supabase login` e `supabase link --project-ref <ref>` dentro de `server/`.
2. **Login Google:** Google Cloud Console → credenciais OAuth (aplicativo Web) com a URL de callback que o Supabase mostra em *Authentication → Providers → Google*. Cole client id/secret no Supabase.
3. **URLs de retorno da extensão** em *Authentication → URL Configuration → Redirect URLs*:
   - Chrome/Brave: `https://<id-da-extensao>.chromiumapp.org/`
   - Firefox: `https://<hash>.extensions.allizom.org/` (o valor exato aparece em `browser.identity.getRedirectURL()`).
4. Banco: `supabase db push --remote`.
5. Segredos: `supabase secrets set ANTHROPIC_API_KEY=... ADAPT_MODEL=claude-sonnet-5-5 IMPORT_MODEL=claude-haiku-5-5`
   (troque `ADAPT_MODEL` para `claude-haiku-5-5` se a avaliação aprovar).
6. Função: `npm run server:build` (na raiz) e `supabase functions deploy api --use-api` (em `server/`).
7. Extensão publicada: `SUPABASE_URL=https://<ref>.supabase.co SUPABASE_ANON_KEY=<anon key> EDITION=cloud npm run build`.

## Regras de cobrança

- Admin (`credits.unlimited = true`, ligado com `select public.set_admin('email', true)` no SQL Editor): não debita crédito nem tem limite de importação.
- Cadastro: +3 créditos (gatilho em `auth.users`).
- Adaptação: −1 crédito, debitado antes da chamada; devolvido se a IA falhar.
- Importação de CV: sem custo para o usuário, limitada a 10 por dia.
- Compras: `add_purchase_credits` é idempotente pelo id do pagamento (o webhook do Mercado Pago pode repetir).
