# Ativar pagamentos com o Mercado Pago

A extensão vende pacotes de 10 adaptações (R$ 12,90) e 30 adaptações (R$ 34,90).
O usuário clica no pacote, paga no Mercado Pago (Pix ou cartão) e o servidor credita
sozinho quando recebe o aviso de pagamento aprovado.

Você só precisa configurar duas chaves no Supabase. **Nunca cole essas chaves no chat,
no código ou no GitHub.** Elas ficam só nos segredos do Supabase.

## 1. Criar a aplicação no Mercado Pago

1. Entre em https://www.mercadopago.com.br/developers/panel/app com a conta que vai receber o dinheiro.
2. Clique em **Criar aplicação**. Nome: `CV Adapter`. Tipo de solução: **Pagamentos online**,
   produto **Checkout Pro**. Não é loja de plataforma (e-commerce próprio).
3. Abra a aplicação criada.

## 2. Começar no modo de teste

Comece com credenciais de teste, assim nenhum dinheiro de verdade circula.

1. No menu da aplicação, abra **Contas de teste** e crie duas: uma **Vendedor** e uma **Comprador** (país Brasil).
2. Entre no painel de desenvolvedor com a conta de teste **Vendedor**, crie uma aplicação nela do mesmo jeito
   e copie o **Access Token** de **Credenciais de produção** dessa conta de teste
   (para contas de teste, essas credenciais já são de teste).
3. No PowerShell, na pasta do projeto:

   ```powershell
   cd server
   npx supabase secrets set MP_ACCESS_TOKEN=COLE_AQUI_O_ACCESS_TOKEN
   cd ..
   ```

   Digite o valor direto no terminal. Não envie para ninguém.

## 3. Configurar o aviso de pagamento (webhook)

1. Na aplicação (da conta Vendedor de teste, por enquanto), abra **Webhooks** > **Configurar notificações**.
2. URL (modo de teste e de produção):

   ```
   https://tueitlxfxybztsmfelrz.supabase.co/functions/v1/api/mp-webhook
   ```

3. Em eventos, marque apenas **Pagamentos**. Salve.
4. A tela mostra uma **Assinatura secreta**. Configure no Supabase:

   ```powershell
   cd server
   npx supabase secrets set MP_WEBHOOK_SECRET=COLE_AQUI_A_ASSINATURA
   cd ..
   ```

## 4. Publicar a versão 0.10.0

```powershell
npm run deploy
```

Ou faça push na `main` e deixe a pipeline do GitHub publicar. Depois recarregue a extensão (↻ em brave://extensions).

## 5. Testar uma compra

1. Abra as opções da extensão, entre com uma conta **que não seja admin** e clique num pacote.
2. Abre uma aba do Mercado Pago. Entre com a conta de teste **Comprador** e pague com um cartão de teste
   (o painel do Mercado Pago lista os cartões em **Cartões de teste**; nome do titular `APRO` aprova o pagamento).
3. Volte às opções e clique em **Atualizar saldo**. Devem aparecer 10 ou 30 créditos a mais.

Se o saldo não mudar, veja os logs em Supabase > Edge Functions > api > Logs.
Um `401` no `mp-webhook` quer dizer assinatura secreta errada.

## 6. Ir para produção

Quando o teste funcionar, troque os dois segredos pelos da sua conta real:
Access Token de **Credenciais de produção** da aplicação real e a assinatura secreta do webhook
configurado nela. Rode de novo os dois `npx supabase secrets set ...`. Não precisa publicar de novo.

## Como o servidor se protege

- Cada aviso do Mercado Pago tem a assinatura conferida (HMAC com a assinatura secreta). Aviso sem assinatura válida é recusado.
- O servidor não confia no aviso: busca o pagamento direto na API do Mercado Pago e só credita se estiver **aprovado**, em **reais** e com valor igual ou maior que o do pacote.
- Cada pagamento credita uma única vez, mesmo que o aviso chegue repetido.
