# Publicar na Chrome Web Store

Depois de publicada, a extensão se atualiza sozinha no Chrome e no Brave de todos os usuários,
e a pipe envia cada nova versão automaticamente.

Tudo o que você precisa colar na loja está neste arquivo. As imagens estão em `store/`.

---

## Parte 1. Conta de desenvolvedor (uma vez)

1. Acesse https://chrome.google.com/webstore/devconsole com o Gmail que vai ser o dono da extensão.
2. Aceite o contrato e pague a taxa única de **US$ 5**.
3. Em **Conta**, preencha o nome do editor (ex.: seu nome ou "CV Adapter") e um **e-mail de contato**,
   que aparece para os usuários e é citado na política de privacidade. Confirme o e-mail.

## Parte 2. Primeiro envio (manual)

1. No GitHub, em **Releases** > **v0.12.0**, baixe `cv-adapter-chrome-loja-v0.12.0.zip`.
   É o pacote certo para a loja (sem o campo `key`, que a loja recusa). Não use o `cv-adapter-chrome-...` comum.
2. No painel, clique em **Novo item** e envie esse zip.
3. Preencha as abas abaixo e clique em **Enviar para revisão**. A revisão costuma levar de alguns dias a 2 semanas.

### Aba "Ficha da loja"

- **Idioma:** Português (Brasil)
- **Nome:** vem do pacote (`CV Adapter ATS`)
- **Resumo** (até 132 caracteres):

  > Adapte seu currículo a cada vaga do LinkedIn e da Gupy e aumente sua pontuação nos sistemas de recrutamento (ATS).

- **Descrição:**

  > Cansado de mandar o mesmo currículo para todas as vagas? O CV Adapter ATS reescreve o seu CV para cada vaga, usando os termos que os sistemas de recrutamento (ATS) procuram.
  >
  > Como funciona:
  > 1. Entre com sua conta Google e envie seu CV em PDF ou DOCX uma única vez.
  > 2. Abra uma vaga no LinkedIn, Gupy, Indeed, Catho, Vagas.com, InfoJobs ou em qualquer site e veja de graça a análise ATS do seu CV.
  > 3. Em cerca de 10 segundos você recebe o CV adaptado, a pontuação ATS antes e depois, e a lista de requisitos da vaga que o seu CV ainda não comprova.
  > 4. Baixe em PDF limpo, em uma coluna, legível pelo ATS.
  >
  > O que a extensão faz:
  > • Reescreve resumo, experiências e competências com as palavras-chave da vaga.
  > • Nunca inventa experiência: só reorganiza e reescreve o que você já tem.
  > • Traduz o CV quando a vaga é em outro idioma.
  > • Usa o formato Europass para vagas na União Europeia.
  > • Guarda todos os CVs adaptados no seu histórico.
  >
  > Preço: 1 adaptação grátis ao criar a conta. Depois, pacotes avulsos pagos por Pix ou cartão no Mercado Pago: 10 adaptações por R$ 12,90 ou 30 por R$ 34,90. Sem assinatura. Se uma adaptação der erro, o crédito volta.
  >
  > Privacidade: seu CV é usado só para gerar as adaptações. Não vendemos dados nem compartilhamos com recrutadores. Você pode apagar seus dados a qualquer momento nas opções da extensão.

- **Categoria:** Ferramentas (ou "Fluxo de trabalho e planejamento", se aparecer)
- **Ícone da loja (128×128):** `store/icone-128.png`
- **Capturas de tela (1280×800):** `store/captura-1-adaptacao.png`, `captura-2-historico.png`, `captura-3-pdf.png`, `captura-4-creditos.png`
- **Bloco promocional pequeno (440×280):** `store/bloco-promocional-440x280.png`
- **Bloco de letreiro (1400×560, opcional):** `store/letreiro-1400x560.png`
- **Site oficial / suporte:** pode deixar em branco ou usar o link do GitHub, se o repositório for público.

### Aba "Privacidade"

- **Finalidade única:**

  > Adaptar o currículo do usuário aos requisitos da vaga de emprego aberta no navegador (LinkedIn, Gupy, Indeed, Catho, Vagas.com, InfoJobs ou outro site), para melhorar a leitura por sistemas de recrutamento (ATS).

- **Justificativas das permissões:**
  - `storage`: guardar no navegador o CV do usuário, a sessão de login e o histórico de CVs adaptados.
  - `activeTab`: ler o texto da vaga na aba aberta somente quando o usuário clica na extensão.
  - `scripting`: injetar o leitor da vaga na aba do LinkedIn/Gupy que já estava aberta antes da instalação, ou ler o texto que o usuário selecionou.
  - `identity`: fazer o login com a conta Google.
  - **Acesso a sites** `https://www.linkedin.com/*` e `https://*.gupy.io/*`: ler título, empresa e descrição da vaga nessas páginas.
  - **Acesso ao site** `https://tueitlxfxybztsmfelrz.supabase.co/*`: servidor da própria extensão (conta, créditos, adaptação e histórico).

- **Código remoto:** **Não**, não uso código remoto. Todo o JavaScript está dentro do pacote.

- **Uso de dados.** Marque:
  - Informações de identificação pessoal (nome, e-mail e o conteúdo do CV)
  - Informações de autenticação (sessão do login)
  - Conteúdo do site (texto da vaga)

  E marque as três declarações: não vendo dados a terceiros, não uso para fins não relacionados à finalidade única, e não uso para avaliar crédito ou empréstimos.

- **URL da política de privacidade:**

  ```
  https://joaopauloamendoladev123.github.io/cv-adapter/site/privacidade.html
  ```

  Publique a v0.12.0 antes. A página só existe a partir dessa versão.

### Aba "Distribuição"

- **Pagamentos:** "Gratuito". A loja não cobra; a venda dos créditos é feita por você pelo Mercado Pago.
- **Visibilidade:** comece com **Não listado** (só quem tem o link instala) para testar com poucas pessoas. Depois mude para **Público**.
- **Regiões:** todas, ou só o Brasil.

### Conta de teste para o revisor

Se a loja pedir instruções de teste, escreva:

> Faça login com qualquer conta Google (1 adaptação grátis por conta). Envie um CV em PDF nas opções da extensão, abra qualquer vaga em linkedin.com/jobs ou em uma página *.gupy.io e clique no ícone da extensão > "Adaptar meu CV para esta vaga".

---

## Parte 3. Depois do primeiro envio (antes da aprovação)

A loja dá um **ID novo** para a extensão, diferente do `clipeplm…` que você usa hoje.
Para o login Google funcionar na versão da loja:

1. No painel da loja, copie o **ID do item** (32 letras).
2. **Supabase** > Authentication > URL Configuration > **Redirect URLs** > adicione:
   `https://ID-DO-ITEM.chromiumapp.org/**`. Mantenha a antiga também.
3. **Google Cloud** > APIs e serviços > **Tela de consentimento OAuth**: ela precisa estar
   **Em produção** ("Publicar app"). Em "Teste", só os e-mails cadastrados como testadores conseguem entrar.
4. (Recomendado) Para a versão carregada como pasta ter o mesmo ID da loja: no painel da loja, aba **Pacote**,
   clique em **Ver chave pública**, copie tudo e salve no repositório como `extension-key.store.pub`
   (na raiz, ao lado de `extension-key.pub`). O build passa a usar essa chave sozinho.

## Parte 4. Envio automático pela pipe (cada nova versão)

Com isso configurado, cada tag `vX.Y.Z` envia e publica a nova versão na loja sozinha.

1. **Google Cloud Console** (mesmo projeto do login Google ou um novo):
   - Ative a **Chrome Web Store API**.
   - Crie uma credencial **ID do cliente OAuth** do tipo **App para computador**.
   - Gere o **refresh token** seguindo o guia oficial da ferramenta:
     https://github.com/fregante/chrome-webstore-upload-keys
   Use a mesma conta Google dona do painel da loja.
2. No painel da loja, em **Conta**, copie o **ID do editor** (publisher ID).
3. **GitHub** > Settings > Secrets and variables > Actions:
   - **Secrets:** `CWS_CLIENT_ID`, `CWS_CLIENT_SECRET`, `CWS_REFRESH_TOKEN`
   - **Variables:** `CWS_EXTENSION_ID` (ID do item) e `CWS_PUBLISHER_ID` (ID do editor)

Enquanto `CWS_EXTENSION_ID` estiver vazio, a pipe pula esse passo. Nada quebra.

Cada versão enviada passa por uma revisão rápida da loja, normalmente de algumas horas a 1 dia, antes de chegar aos usuários.
