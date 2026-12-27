# Detalhes técnicos

Pra quem mantém ou quer mexer no código. O uso no dia a dia está no [README](../README.md).

Site de venda de camisas de futebol construído sobre a stack do Caramujo Records.

## Stack
- HTML/CSS/JS puro (sem framework)
- Cloudflare Pages (hospedagem + funções serverless)
- Mercado Pago (pagamentos PIX + cartão)

## Abrir ou fechar as compras

Troque `COMPRAS_ABERTAS` em `index.html` e em `functions/api/_preco.js`, sempre nos 2: `true` abre, `false` fecha. Ao reabrir, tire o aviso do README. Com a loja fechada, o servidor recusa pagamento novo, e os avisos de pagamentos já feitos continuam chegando.

## Antes de publicar

1. Abra `index.html` e substitua `SUA_CHAVE_PUBLICA_MP` pela sua chave pública do Mercado Pago
2. Coloque o `produtos.json` (gerado pelo scraper) na raiz do projeto
3. Configure as variáveis de ambiente no Cloudflare Pages:
   - `MP_ACCESS_TOKEN` → chave privada do Mercado Pago
   - `RESEND_API_KEY` → chave do Resend (para emails de notificação)
   - `NOTIFY_EMAIL` → seu email para receber notificações de venda
   - `NOTIFY_FROM` → email remetente (ex: loja@seudominio.com)

## Deploy no Cloudflare Pages

```bash
# Instale o Wrangler (CLI da Cloudflare)
npm install -g wrangler

# Faça login
wrangler login

# Deploy
wrangler pages deploy . --project-name=caramujo-store
```

## Estrutura
```
caramujo-store/
├── index.html          ← site completo
├── produtos.json       ← gerado pelo scraper (você coloca aqui)
├── imagens/            ← gerado pelo scraper (você coloca aqui)
├── functions/
│   └── api/
│       ├── create-payment.js
│       ├── check-payment.js
│       └── payment-webhook.js
└── _headers
```
