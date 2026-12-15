# Histórico de versões

A versão aparece no popup e nas opções da extensão (ao lado do nome) e é devolvida pelo servidor.
Se as duas forem diferentes, a extensão mostra um aviso: rode `npm run deploy` e recarregue a extensão.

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
