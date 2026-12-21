# Histórico de versões

A versão aparece no popup e nas opções da extensão (ao lado do nome) e é devolvida pelo servidor.
Se as duas forem diferentes, a extensão mostra um aviso: rode `npm run deploy` e recarregue a extensão.

## 0.17.3 — 20/12/2026
- **Site (sem mudança na extensão):** tag do Google (`GTM-WF4XJFWF`, conta do Google Ads) instalada nas páginas inicial, Gupy, Europass e `instalar.html`. A conversão "Cliques de saída" conta cada visita ao `instalar.html`, que agora espera 1,5 s antes de abrir a Chrome Web Store para a tag registrar.

## 0.17.2 — 20/12/2026
- **Site (sem mudança na extensão):** o quadro "Antes XX / Depois YY" das páginas agora mostra uma nota real: **65 → 82** numa vaga de Engenheiro Back-End Java Sênior no LinkedIn (18 de 23 termos, antes 14).
- Site também publicado em https://cvadapter.github.io (repositório da organização `cvadapter`, mesmo conteúdo na raiz).

## 0.17.1 — 20/12/2026
- **Site (sem mudança na extensão):** nova página inicial com SEO e duas páginas de destino para anúncios e busca: `curriculo-gupy-ats.html` (passar no ATS da Gupy) e `curriculo-europass.html`. Cada uma tem descrição para o Google, Open Graph, dados estruturados (preços e perguntas frequentes) e FAQ.
- **`site/instalar.html`:** página intermediária dos botões "Instalar grátis". Registra a conversão do Google Ads e abre a Chrome Web Store com UTM da página de origem (home, gupy, europass).
- **Tag do Google Ads** pronta em todas as páginas: troque `AW-XXXXXXXXX` pelo ID da conta. Enquanto não trocar, a tag não carrega.
- `site/sitemap.xml` e `site/robots.txt` para o Search Console.
- Antes de anunciar: trocar os placeholders XX/YY do quadro antes/depois por uma nota real.

## 0.17.0 — 18/12/2026
- **Análise ATS grátis e ilimitada:** assim que a vaga é lida, o popup mostra a nota do CV atual (0 a 100), os requisitos obrigatórios que faltam, os outros termos ausentes e os que já estão no CV. Roda no próprio navegador, sem IA e sem gastar crédito. Só a reescrita usa crédito.
- Dicionário local com cerca de 400 termos (tecnologia, dados, finanças, RH, vendas, marketing, logística, certificações, cargos e competências) em português, inglês e espanhol. Separa requisito de diferencial pela seção da vaga e ignora benefícios ("plano de saúde" não vira requisito).
- **Botão na vaga em dois passos:** o 1º clique mostra a análise grátis; o botão "Reescrever meu CV" faz a adaptação (1 crédito). Sem créditos, a prévia agora vem da análise local (antes chamava o servidor).
- **Novos sites:** Indeed, Catho, Vagas.com e InfoJobs pelo popup (sem pedir permissão nova na instalação). Nas opções, "Sites de vagas" liga o botão na página também nesses sites (permissão opcional).
- **Qualquer página:** selecione o texto da vaga, clique com o botão direito e escolha "Analisar esta vaga com o CV Adapter". O popup também lê vagas de outros sites (JSON-LD ou título da seção da descrição).
- Histórico reconhece a mesma vaga do Indeed na busca (`vjk`) e na página própria (`jk`).

## 0.16.0 — 18/12/2026
- **Interface em português, inglês e espanhol**, escolhida pelo idioma do navegador (outros idiomas veem inglês). Vale para o popup, as opções, a página do CV adaptado e o botão na vaga.
- Nome e descrição da extensão na loja em cada idioma (`_locales`). Textos da ficha da loja em inglês e espanhol em `store/LISTAGEM-EN-ES.md`.
- As observações da IA para o candidato saem no idioma da interface. O CV continua no idioma da vaga.
- O painel do administrador e as opções da versão de desenvolvimento continuam só em português.

## 0.15.0 — 18/12/2026
- **Prévia grátis antes de pagar:** sem créditos, o popup e o botão na vaga mostram quanto o CV atual pontua na vaga e quais requisitos obrigatórios ele não mostra, com o botão para comprar. Usa o modelo barato (Haiku) e não gasta crédito. Limite de 20 por dia.
- **Baixar em Word (.docx):** além do PDF. O arquivo é simples, sem tabelas nem colunas, para os ATS lerem bem.
- **Editar antes de baixar:** botão "Editar texto" no CV adaptado. As alterações ficam salvas no histórico e na conta, e dá para voltar ao original. O PDF e o Word saem com as edições.
- **Carta de apresentação e respostas da candidatura:** gera uma carta curta e responde às perguntas coladas (ex.: Gupy), só com fatos do CV. Liberada para quem já comprou um pacote, sem gastar crédito. Limite de 15 por dia.
- **Painel do administrador** nas opções (só para conta admin): receita, vendas, adaptações por dia, taxa de erro, custo de IA e usuários.
- Servidor: rotas `preview`, `letter`, `history-update` e `admin-stats`, e migração `20261218100000_extras.sql`.

## 0.14.0 — 18/12/2026
- Uso gratuito passa de 3 para **1 adaptação** por conta nova (migração `20261218000000_free_one.sql`). Contas já criadas mantêm o saldo atual. Textos da extensão, do site e da loja atualizados.

## 0.13.0 — 18/12/2026
- Novo: botão **Adaptar meu CV** dentro da página da vaga (LinkedIn e Gupy), no canto inferior direito. Um clique adapta o CV e mostra a pontuação antes/depois ali mesmo, com atalho para abrir o CV/PDF. Se a vaga já foi adaptada, o botão vira **Ver CV adaptado**. Sem CV, sem login ou sem créditos, ele explica e leva direto para a tela certa.
- O botão só aparece em páginas de vaga e acompanha a troca de vaga no LinkedIn sem recarregar.

## 0.12.5 — 17/12/2026
- Correção: vagas brasileiras podiam gerar o CV em italiano. A detecção de idioma usava palavras comuns ao português e ao italiano ("e", "con", "per"). Agora usa só palavras e acentos exclusivos de cada idioma, e em caso de dúvida mantém o idioma do seu CV. Vaga com local no Brasil ou em Portugal sai em português, a não ser que o texto esteja claramente em outro idioma (ex.: vaga em inglês).

## 0.12.4 — 15/12/2026
- Pipe: permissão `contents: write` no job da extensão, para conseguir criar a Release (antes dava 403).

## 0.12.3 — 15/12/2026
- Site público passa a ser servido pelo próprio repositório `cv-adapter` (GitHub Pages, pasta `site/`): https://joaopauloamendoladev123.github.io/cv-adapter/site/ — não precisa mais do repositório `cv-adapter-site`.

## 0.12.2 — 15/12/2026
- Páginas "sobre", "privacidade" e "pagamento recebido" passam para um site estático (pasta `site/`, GitHub Pages), porque o Supabase mostra HTML como texto puro. Os endereços antigos no Supabase redirecionam para o site.
- O retorno do Mercado Pago agora abre a página do site.

## 0.12.1 — 15/12/2026
- Página pública "sobre" (`/functions/v1/api/sobre`) com explicação, preços, perguntas frequentes e suporte. Serve como página inicial no Google (login) e na Chrome Web Store.

## 0.12.0 — 15/12/2026
- Preparação para a Chrome Web Store: pacote próprio para a loja (`cv-adapter-chrome-loja-vX.Y.Z.zip`, sem o campo "key"), textos, justificativas e imagens em `store/`, guia em `store/GUIA-CHROME-WEB-STORE.md`.
- Pipe envia e publica cada tag na loja automaticamente, quando as credenciais da loja estiverem configuradas.
- Política de privacidade pública em `/functions/v1/api/privacidade`, com link nas opções.
- Botão "Apagar meus dados" nas opções: apaga o CV e o conteúdo do histórico do servidor (saldo e compras ficam).
- Se existir `extension-key.store.pub`, a versão carregada como pasta usa o mesmo ID da loja.

## 0.11.3 — 15/12/2026
- Assinatura do aviso do Mercado Pago aceita o horário em milissegundos (antes só em segundos, o que podia recusar avisos verdadeiros).
- Logs mais claros no webhook: avisa quando os pagamentos estão desligados ou a assinatura não confere. Espaços em volta das chaves MP_* são ignorados.

## 0.11.2 — 15/12/2026
- Aviso do Mercado Pago com pagamento inexistente (ex.: "Simular notificação" do painel) agora responde 200 em vez de erro 500, para o Mercado Pago não ficar reenviando.

## 0.11.1 — 15/12/2026
- `npm run build` agora gera sempre a versão de produção (ligada à sua conta e ao Supabase do .env). Se faltar o .env, o build para com uma mensagem clara em vez de sair em modo de teste.
- A versão de teste só sai com `npm run build:dev` e mostra uma faixa vermelha "VERSÃO DE TESTE" no popup e nas opções.

## 0.11.0 — 15/12/2026
- Histórico de CVs adaptados: cada CV gerado fica guardado na sua conta e neste navegador.
- Ao reabrir a extensão na mesma vaga, o resultado aparece de novo (com data e hora), sem gastar crédito. "Adaptar novamente" continua disponível.
- Nova seção "Seus CVs adaptados" nas opções: abrir, baixar o PDF ou remover da lista. Link direto no popup.
- O PDF sai com nome sugerido "CV - Seu Nome - Empresa".
- Banco: migração 20261215400000_history.sql (colunas job, result e hidden em adaptations).

## 0.10.0 — 15/12/2026
- Compra de créditos pelo Mercado Pago (Pix ou cartão): pacotes de 10 adaptações por R$ 12,90 e 30 por R$ 34,90, na tela de opções.
- Quando os créditos acabam, o popup mostra um link direto para comprar.
- O servidor confere a assinatura de cada aviso do Mercado Pago e só credita pagamentos aprovados, em reais e no valor do pacote. Cada pagamento credita uma única vez, mesmo que o aviso chegue repetido.
- Deploy da função passa a usar --no-verify-jwt (o aviso do Mercado Pago não tem login; a função continua exigindo login nas outras rotas).

## 0.9.0 — 15/12/2026
- Número de versão visível na extensão e no servidor, com aviso quando estão diferentes.
- CV mestre guardado na sua conta: volta sozinho ao entrar em outro navegador ou reinstalar; sai do navegador ao clicar em Sair.
- Notas da adaptação sempre em português.
- A adaptação não remove mais termos que o CV original já tinha (ex.: CI/CD) e mantém o nome dos cargos.
- Popup mostra "Seu CV agora cobre X de Y termos" e a lista de termos que faltam.

## 0.8.0 — 15/12/2026
- Palavras-chave da vaga extraídas pela IA (tecnologias, ferramentas, certificações, cargo), sem palavras institucionais.
- Pontuação ATS ponderada: obrigatório vale 2, desejável 1, comportamental 0,5.
- PDF sem cabeçalho/rodapé do navegador e aviso para usar "Salvar como PDF".
- Botão de login maior, centralizado e com texto "Fazer login com Google".

## 0.7.0 — 15/12/2026
- Novo visual do popup, das opções e da prévia do CV; ícone próprio.
- Tela de opções sem informações técnicas; CV de exemplo removido.
- Correção dos créditos zerados (permissões de tabela em projetos novos do Supabase).
- `npm run deploy` e arquivo `.env` no lugar de variáveis manuais.

## 0.6.0 — 15/12/2026
- Contas admin com uso ilimitado (`set_admin`).
- ID fixo da extensão e login Google funcionando.

## 0.5.0 — 15/12/2026
- Servidor de créditos no Supabase: 3 adaptações grátis por conta, Sonnet 5.5 nas adaptações e Haiku 5.5 na importação.

## 0.1.0 a 0.4.0
- Leitura de vagas do LinkedIn e da Gupy, importação de CV em PDF/DOCX, provedores de IA, formatos ATS e Europass, avaliação Sonnet × Haiku.
