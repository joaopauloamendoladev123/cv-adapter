# Colocar o login Google e o admin no ar (Windows, cmd)

Tudo aqui é feito por você, com as suas contas. Nenhuma chave ou senha deve ser colada no chat.
O ID da extensão no Chrome/Brave agora é fixo: `clipeplmbfcjmojhccbfmcdpggjjlcfd`.

## 1. Projeto no Supabase
1. Crie uma conta e um projeto em https://supabase.com (o plano grátis basta para testar).
2. Em **Project Settings → API** anote a **Project URL** (`https://<ref>.supabase.co`) e a chave **anon / publishable**.
   Essa chave pode ir na extensão; a **service_role / secret** nunca.

## 2. Cliente OAuth no Google
1. https://console.cloud.google.com → crie um projeto (ex.: "cv-adapter").
2. **Google Auth Platform** (ou *APIs e serviços → Tela de permissão OAuth*): tipo **Externo**, nome do app, seu e-mail de suporte.
   Enquanto estiver em "Teste", adicione seu e-mail em **Público-alvo → Usuários de teste**.
3. **Clientes → Criar cliente** → tipo **Aplicativo da Web**.
   Em **URIs de redirecionamento autorizados** coloque `https://<ref>.supabase.co/auth/v1/callback`
   (o Supabase mostra esse endereço exato na tela do provedor Google).
4. Copie o **ID do cliente** e a **chave secreta do cliente**.

## 3. Ligar o Google no Supabase
1. **Authentication → Sign In / Providers → Google**: ative e cole o ID e a chave secreta do passo 2.
2. **Authentication → URL Configuration → Redirect URLs**, adicione:
   - `https://clipeplmbfcjmojhccbfmcdpggjjlcfd.chromiumapp.org/**` (Chrome e Brave)
   - a URL do Firefox, que aparece nas opções da extensão em *Configuração do login*.

## 4. Banco e função (na pasta do projeto, no cmd)
```
cd server
npx supabase login
npx supabase link --project-ref <ref>
npx supabase db push --remote
npx supabase secrets set ADAPT_MODEL=claude-sonnet-5-5 IMPORT_MODEL=claude-haiku-5-5
npx supabase secrets set ANTHROPIC_API_KEY=<sua chave>
cd ..
npm run server:build
cd server
npx supabase functions deploy api --use-api
cd ..
```
Use uma chave da Anthropic **só para o servidor** (crie uma nova no Console, separada da que usou na avaliação).

## 5. Gerar a extensão ligada ao seu Supabase
Uma vez só: copie `.env.example` para `.env` na pasta do projeto e cole a chave **publishable** em `SUPABASE_ANON_KEY`
(no cmd: `copy .env.example .env` e depois `notepad .env`).

Daí em diante, para publicar tudo (banco, função e extensão) basta:
```
npm run deploy
```
Se só mudou a extensão: `npm run build:cloud`.
No Brave: `brave://extensions` → **Carregar sem compactação** → pasta `dist\chrome` (nas próximas vezes, só o botão ↻).

## 6. Entrar e virar admin
1. Opções da extensão → **Entrar com Google**. A conta nova recebe 3 créditos.
2. No Supabase, **SQL Editor**, rode (com o seu e-mail Google):
   ```sql
   select public.set_admin('seu-email@gmail.com', true);
   ```
3. Reabra as opções: deve aparecer **"Conta admin: uso ilimitado."**
   Para tirar o admin: `select public.set_admin('seu-email@gmail.com', false);`

Contas admin não gastam crédito e não têm o limite de 10 importações de CV por dia.
O uso continua registrado na tabela `adaptations`, então dá para ver quanto o admin consome.
