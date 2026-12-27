/**
 * Conta do pedido feita no servidor. O valor que o navegador manda só serve
 * pra conferir: quem define o preço é este arquivo.
 * Mudou preço, frete ou cupom no index.html, muda aqui também.
 */

// Loja fechada: false. Pra reabrir, troque pra true aqui e no index.html.
export const COMPRAS_ABERTAS = false;

const PRECOS = {
  'Fan Version': 105,
  'Retrô': 145,
  'Player Version': 145,
  'Feminino': 105,
  'Treino': 265,
  'Infantil': 105,
};
const PERSONALIZA = ['Fan Version', 'Player Version', 'Retrô', 'Feminino'];
const PRECO_PERSONALIZACAO = 20;
const FRETE = 30;
const FRETE_GRATIS_A_PARTIR = 3;
const CUPONS = { CARAMUJO10: { pct: 10 }, FRETEOG: { frete: true } };

/** Total do pedido em reais, ou null se algum item ou cupom não existir. */
export function totalDoPedido(items, codigoCupom) {
  if (!Array.isArray(items) || !items.length || items.length > 50) return null;
  let subtotal = 0, quantidade = 0;
  for (const item of items) {
    if (!item || !Object.hasOwn(PRECOS, item.tipo)) return null;
    const qty = item.qty ?? 1;
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) return null;
    if (item.personalizado && !PERSONALIZA.includes(item.tipo)) return null;
    subtotal += (PRECOS[item.tipo] + (item.personalizado ? PRECO_PERSONALIZACAO : 0)) * qty;
    quantidade += qty;
  }
  let cupom = {};
  if (codigoCupom) {
    if (!Object.hasOwn(CUPONS, codigoCupom)) return null;
    cupom = CUPONS[codigoCupom];
  }
  if (cupom.pct) subtotal = Math.round(subtotal * (1 - cupom.pct / 100));
  const freteGratis = cupom.frete || quantidade >= FRETE_GRATIS_A_PARTIR;
  return subtotal + (freteGratis ? 0 : FRETE);
}
