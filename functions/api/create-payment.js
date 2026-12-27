/**
 * Cloudflare Pages Function: create-payment
 * Variáveis de ambiente: MP_ACCESS_TOKEN, NOTIFY_EMAIL, NOTIFY_FROM, RESEND_API_KEY
 */

import { COMPRAS_ABERTAS, totalDoPedido } from './_preco.js';

// ── Helpers ──────────────────────────────────────────────────────────────────

function isValidEmail(v) {
  return typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
}
function isValidCpf(v) {
  const d = String(v).replace(/\D/g, '');
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
  let s = 0;
  for (let i = 0; i < 9; i++) s += +d[i] * (10 - i);
  let r = (s * 10) % 11; if (r === 10 || r === 11) r = 0;
  if (r !== +d[9]) return false;
  s = 0;
  for (let i = 0; i < 10; i++) s += +d[i] * (11 - i);
  r = (s * 10) % 11; if (r === 10 || r === 11) r = 0;
  return r === +d[10];
}
function sanitize(v, maxLen = 200) {
  return String(v ?? '').trim().slice(0, maxLen).replace(/[<>"']/g, '');
}
function fmtCpf(cpf) {
  return cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
}

// ── Email via Resend ──────────────────────────────────────────────────────────

async function sendNotificationEmail({ env, payment, name, email, cpf, address, itemsList, categoryLabel, couponCode, amount, selectedPaymentMethod, termsAcceptance }) {
  const resendKey   = env.RESEND_API_KEY;
  const notifyEmail = env.NOTIFY_EMAIL || 'contato@caramujorecords.com.br';
  const fromEmail   = env.NOTIFY_FROM  || 'contato@caramujorecords.com.br';

  if (!resendKey) { console.warn('[email] RESEND_API_KEY não configurado — skip.'); return; }

  const statusPt = { approved: '✅ APROVADO', pending: '⏳ PENDENTE (PIX)', in_process: '🔄 EM ANÁLISE', rejected: '❌ RECUSADO' };
  const statusLabel = statusPt[payment.status] || payment.status.toUpperCase();
  const dataHora = new Date(termsAcceptance.timestamp).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const isPending = payment.status === 'pending';

  const notifHtml = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><style>
  body{font-family:'Courier New',monospace;background:#1a1108;color:#f0e6c8;margin:0;padding:0;}
  .wrap{max-width:560px;margin:0 auto;padding:32px 24px;}
  .hd{background:#7a1a08;padding:20px 24px;}
  .hd h1{margin:0;font-size:1.1rem;letter-spacing:.12em;color:#fff;text-transform:uppercase;}
  .hd p{margin:4px 0 0;font-size:.75rem;color:#f0c060;}
  .bdy{background:#2a1e0e;padding:24px;border:1px solid #4a3010;border-top:none;}
  .status{font-size:1rem;font-weight:700;margin-bottom:16px;padding:10px 14px;background:#3a2810;border-left:3px solid #e84c18;color:#fff;}
  table{width:100%;border-collapse:collapse;margin-bottom:16px;}
  td{padding:7px 4px;font-size:.8rem;border-bottom:1px solid #3a2810;vertical-align:top;color:#f0e6c8;}
  td:first-child{color:#d4a060;width:38%;white-space:nowrap;font-weight:700;}
  .sect{color:#e84c18;font-size:.65rem;letter-spacing:.2em;text-transform:uppercase;padding:12px 0 4px;border-top:1px solid #4a3010;}
  .ft{margin-top:24px;padding-top:16px;border-top:1px solid #4a3010;font-size:.68rem;color:#a08050;text-align:center;}
  </style></head><body><div class="wrap">
  <div class="hd"><h1>🐌 Caramujo Store — Nova Venda</h1><p>${dataHora}</p></div>
  <div class="bdy">
    <div class="status">${statusLabel} — R$ ${amount}</div>
    <table>
      <tr class="sect"><td colspan="2">PEDIDO</td></tr>
      <tr><td>ID</td><td>${payment.id}</td></tr>
      <tr><td>Categoria</td><td>${categoryLabel || '—'}</td></tr>
      <tr><td>Itens</td><td>${itemsList}</td></tr>
      <tr><td>Valor</td><td>R$ ${amount}</td></tr>
      <tr><td>Método</td><td>${selectedPaymentMethod === 'bank_transfer' ? 'PIX' : 'Cartão'}</td></tr>
      ${couponCode ? `<tr><td>Cupom</td><td>${couponCode}</td></tr>` : ''}
      <tr class="sect"><td colspan="2">CLIENTE</td></tr>
      <tr><td>Nome</td><td>${name}</td></tr>
      <tr><td>Email</td><td>${email}</td></tr>
      <tr><td>CPF</td><td>${fmtCpf(cpf)}</td></tr>
      <tr><td>Endereço</td><td>${address}</td></tr>
      <tr class="sect"><td colspan="2">ACEITE</td></tr>
      <tr><td>Versão</td><td>${termsAcceptance.version}</td></tr>
      <tr><td>Timestamp</td><td>${termsAcceptance.timestamp}</td></tr>
    </table>
  </div>
  <div class="ft">Caramujo Store · São Carlos, SP — 016</div>
</div></body></html>`;

  const isPendingSubject = isPending
    ? `🐌 Novo pedido R$${amount} — ${itemsList} [PIX PENDENTE]`
    : `🐌 PAGO R$${amount} — ${itemsList} — PREPARAR PEDIDO`;

  const r1 = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: `Caramujo Store <${fromEmail}>`,
      to: [notifyEmail],
      subject: isPendingSubject,
      html: notifHtml,
    }),
  });
  if (!r1.ok) throw new Error(`Resend error (notif): ${r1.status} — ${await r1.text()}`);
  console.log(`[email] Notificação enviada para ${notifyEmail} via Resend`);
}

// ── Email de confirmação ao comprador ────────────────────────────────────────

async function sendBuyerConfirmationEmail({ env, name, email, itemsList, address }) {
  const resendKey = env.RESEND_API_KEY;
  const fromEmail = env.NOTIFY_FROM || 'noreply@caramujorecords.com.br';

  if (!resendKey) { console.warn('[email-buyer] RESEND_API_KEY não configurado — skip.'); return; }
  if (!email || email === '—') { console.warn('[email-buyer] Email do comprador inválido — skip.'); return; }

  console.log(`[email-buyer] Enviando para: "${email}" | Nome: "${name}" | Itens: "${itemsList}"`);

  const greeting = (name || '').split(' ')[0] || 'cliente';

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>Caramujo Store — Pedido Recebido</title>
</head>
<body style="margin:0;padding:0;background:#0a0905;font-family:'Courier New',Courier,monospace;">

<table width="100%" cellpadding="0" cellspacing="0" border="0"
  style="background:#0a0905;min-height:100vh;">
  <tr>
    <td align="center" style="padding:40px 16px;">

      <table width="100%" cellpadding="0" cellspacing="0" border="0"
        style="max-width:560px;background:#111009;border:1px solid #2a2415;">

        <tr><td style="background:#b82c08;padding:4px 0;font-size:0;line-height:0;">&nbsp;</td></tr>

        <tr>
          <td style="padding:40px 40px 28px;border-bottom:1px solid #2a2415;">
            <div style="font-family:'Courier New',Courier,monospace;font-size:9px;
              letter-spacing:0.4em;text-transform:uppercase;color:#b82c08;margin-bottom:10px;">
              // CARAMUJO STORE
            </div>
            <div style="font-family:Georgia,'Times New Roman',serif;font-size:28px;
              font-weight:bold;color:#f5f0e8;letter-spacing:0.05em;
              text-transform:uppercase;line-height:1.1;">
              PEDIDO<br/>
              <span style="color:#b82c08;">CONFIRMADO.</span>
            </div>
          </td>
        </tr>

        <tr>
          <td style="padding:36px 40px 28px;">

            <div style="font-family:'Courier New',Courier,monospace;font-size:8px;
              letter-spacing:0.3em;color:#8a7a54;text-transform:uppercase;margin-bottom:28px;">
              -------- OBRIGADO PELA CONFIANÇA --------
            </div>

            <p style="font-family:Georgia,'Times New Roman',serif;font-size:15px;
              color:#c8bfa0;line-height:1.85;margin:0 0 16px;">
              Olá, ${greeting}.
            </p>

            <p style="font-family:Georgia,'Times New Roman',serif;font-size:15px;
              color:#c8bfa0;line-height:1.85;margin:0 0 28px;">
              Recebemos seu pedido de <strong style="color:#f5f0e8;">${itemsList}</strong> e ele já está
              em processamento. Entraremos em contato assim que seu pedido for despachado.
            </p>

            <table width="100%" cellpadding="0" cellspacing="0" border="0"
              style="background:#0f0d07;border-left:2px solid #b82c08;margin-bottom:28px;">
              <tr>
                <td style="padding:16px 20px;">
                  <div style="font-family:'Courier New',Courier,monospace;font-size:8px;
                    letter-spacing:0.3em;color:#b82c08;text-transform:uppercase;margin-bottom:10px;">
                    // PRÓXIMOS PASSOS
                  </div>
                  <table cellpadding="0" cellspacing="0" border="0"
                    style="font-family:'Courier New',Courier,monospace;font-size:11px;color:#8a8070;">
                    <tr>
                      <td style="padding:3px 16px 3px 0;white-space:nowrap;">&mdash; Confirmação</td>
                      <td style="padding:3px 0;">você receberá em breve</td>
                    </tr>
                    <tr>
                      <td style="padding:3px 16px 3px 0;white-space:nowrap;">&mdash; Prazo de entrega</td>
                      <td style="padding:3px 0;">20 a 45 dias úteis</td>
                    </tr>
                    <tr>
                      <td style="padding:3px 16px 3px 0;white-space:nowrap;">&mdash; Rastreamento</td>
                      <td style="padding:3px 0;">enviado por email ao despachar</td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>

            <table width="100%" cellpadding="0" cellspacing="0" border="0"
              style="background:#0f0d07;border-left:2px solid #4a3010;margin-bottom:28px;">
              <tr>
                <td style="padding:16px 20px;">
                  <div style="font-family:'Courier New',Courier,monospace;font-size:8px;
                    letter-spacing:0.3em;color:#b82c08;text-transform:uppercase;margin-bottom:8px;">
                    // ENDEREÇO DE ENTREGA
                  </div>
                  <p style="font-family:'Courier New',Courier,monospace;font-size:12px;
                    color:#c8bfa0;line-height:1.7;margin:0;">
                    ${address}
                  </p>
                </td>
              </tr>
            </table>

            <p style="font-family:Georgia,'Times New Roman',serif;font-size:14px;
              color:#8a8070;line-height:1.85;margin:0 0 8px;">
              Qualquer dúvida, estamos aqui.
            </p>

            <div style="margin-top:32px;padding-top:24px;border-top:1px solid #2a2415;">
              <div style="font-family:'Courier New',Courier,monospace;font-size:8px;
                letter-spacing:0.3em;color:#8a7a54;text-transform:uppercase;margin-bottom:12px;">
                // DE
              </div>
              <div style="font-family:Georgia,'Times New Roman',serif;font-size:18px;
                font-weight:bold;color:#f5f0e8;letter-spacing:0.08em;
                text-transform:uppercase;margin-bottom:4px;">
                Caramujo Store
              </div>
              <div style="font-family:'Courier New',Courier,monospace;font-size:10px;
                color:#6a5e42;letter-spacing:0.15em;">
                São Carlos, SP — 016
              </div>
            </div>

          </td>
        </tr>

        <tr>
          <td style="background:#0f0d07;padding:20px 40px;border-top:1px solid #2a2415;">
            <table width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td>
                  <div style="font-family:'Courier New',Courier,monospace;font-size:8px;
                    letter-spacing:0.2em;color:#7a6e52;text-transform:uppercase;">
                    contato@caramujorecords.com.br
                  </div>
                </td>
                <td align="right">
                  <div style="font-family:'Courier New',Courier,monospace;font-size:8px;
                    letter-spacing:0.2em;color:#7a6e52;">
                    &copy; 2026
                  </div>
                </td>
              </tr>
            </table>
          </td>
        </tr>

        <tr><td style="background:#b82c08;padding:3px 0;font-size:0;line-height:0;">&nbsp;</td></tr>

      </table>

      <table width="100%" cellpadding="0" cellspacing="0" border="0"
        style="max-width:560px;margin-top:20px;">
        <tr>
          <td style="text-align:center;padding:0 40px;">
            <div style="font-family:'Courier New',Courier,monospace;font-size:9px;
              letter-spacing:0.15em;color:#6a5e3a;text-transform:uppercase;">
              Caramujo Store &middot; São Carlos, SP — 016
            </div>
          </td>
        </tr>
      </table>

    </td>
  </tr>
</table>

</body>
</html>`;

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: `Caramujo Store <${fromEmail}>`,
      to: [email],
      subject: `Caramujo Store — Pedido confirmado ✓`,
      html,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Resend buyer email error ${res.status}: ${err}`);
  }
  console.log(`[email-buyer] ✅ Confirmação enviada para ${email}`);
}

// ── Handler principal ─────────────────────────────────────────────────────────

export async function onRequestPost({ request, env }) {
  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };

  if (!COMPRAS_ABERTAS)
    return Response.json({ error: 'As compras estão indisponíveis no momento. Nada foi cobrado.' }, { status: 503, headers: cors });

  let body;
  try { body = await request.json(); }
  catch { return Response.json({ error: 'Dados inválidos.' }, { status: 400, headers: cors }); }

  const { formData, selectedPaymentMethod, amount: amountCliente, description, email: rawEmail, name: rawName, cpf: rawCpf, address: rawAddress, items, termsAcceptance, couponCode: rawCoupon } = body;
  const email      = sanitize(rawEmail, 254);
  const name       = sanitize(rawName, 120);
  const cpf        = String(rawCpf ?? '').replace(/\D/g, '').slice(0, 11);
  const address    = sanitize(rawAddress || '', 300);
  const couponCode = rawCoupon ? sanitize(rawCoupon, 30).toUpperCase() : null;

  // O preço é calculado aqui. Se não bater com o que a tela mostrou, não cobra.
  const amount = totalDoPedido(items, couponCode);
  if (amount === null || Number(amountCliente) !== amount)
    return Response.json({ error: 'O valor do pedido não confere. Recarregue a página e monte o carrinho de novo.' }, { status: 400, headers: cors });
  if (!isValidEmail(email))
    return Response.json({ error: 'Email inválido.' }, { status: 400, headers: cors });
  if (!name || name.length < 3)
    return Response.json({ error: 'Nome inválido.' }, { status: 400, headers: cors });
  if (!isValidCpf(cpf))
    return Response.json({ error: 'CPF inválido.' }, { status: 400, headers: cors });
  if (!formData || typeof formData !== 'object')
    return Response.json({ error: 'Dados de pagamento incompletos.' }, { status: 400, headers: cors });
  if (!termsAcceptance?.accepted)
    return Response.json({ error: 'Aceite dos termos de compra é obrigatório.' }, { status: 400, headers: cors });

  const ACCESS_TOKEN = env.MP_ACCESS_TOKEN;
  if (!ACCESS_TOKEN)
    return Response.json({ error: 'Configuração de pagamento incompleta. Entre em contato.' }, { status: 500, headers: cors });

  try {
    const idempotencyKey = `caramujo-store-${Date.now()}-${btoa(email).slice(0, 12)}`;

    const itemsList = (Array.isArray(items) ? items : []).map(i => {
      const base = sanitize(i.name, 80);
      const tam  = i.tamanho ? ` (${sanitize(i.tamanho, 5)})` : '';
      const pers = i.personalizado && i.personalNome
        ? ` (${sanitize(i.personalNome, 30)}${i.personalNum ? ', ' + sanitize(i.personalNum, 5) : ''})`
        : '';
      const qty  = i.qty && i.qty > 1 ? `${i.qty}x ` : '';
      return `${qty}${base} [${sanitize(i.tipo, 20)}]${tam}${pers}`;
    }).join(', ');

    const categoryLabel = [...new Set(
      (Array.isArray(items) ? items : []).map(i => sanitize(i.categoria || i.type || '—', 60))
    )].join(', ');

    const mpPayload = {
      transaction_amount: amount,
      description: `Caramujo Store — ${sanitize(description, 200)}`,
      payment_method_id: formData.payment_method_id,
      payer: {
        email,
        first_name: name.split(' ')[0],
        last_name: name.split(' ').slice(1).join(' ') || '-',
        identification: { type: 'CPF', number: cpf },
      },
    };
    if (formData.token)        mpPayload.token = formData.token;
    if (formData.installments) mpPayload.installments = Number(formData.installments);
    if (formData.issuer_id)    mpPayload.issuer_id = formData.issuer_id;

    mpPayload.metadata = {
      buyer_email:    email,
      buyer_name:     name,
      buyer_cpf:      cpf,
      items_display:  itemsList,
      category_label: categoryLabel,
      ...(couponCode ? { coupon_code: couponCode } : {}),
    };

    const mpRes = await fetch('https://api.mercadopago.com/v1/payments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${ACCESS_TOKEN}`,
        'X-Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify(mpPayload),
    });

    const payment = await mpRes.json();
    if (!mpRes.ok || payment.error)
      return Response.json({ error: payment.message || 'Erro ao processar pagamento.' }, { status: 400, headers: cors });
    if (payment.status === 'rejected')
      return Response.json({ error: `Pagamento recusado: ${payment.status_detail || 'tente outro método.'}` }, { status: 400, headers: cors });

    const pixInfo = payment.point_of_interaction?.transaction_data;

    console.log(JSON.stringify({ event: 'NOVA_VENDA', paymentId: payment.id, status: payment.status, amount, name, email, cpf: cpf.slice(0,3)+'***', items: itemsList, coupon: couponCode || null }));

    try {
      await sendNotificationEmail({ env, payment, name, email, cpf, address, itemsList, categoryLabel, couponCode, amount, selectedPaymentMethod, termsAcceptance });
    } catch (e) { console.error('[email] Erro notificação:', e.message); }

    if (payment.status === 'approved') {
      try {
        await sendBuyerConfirmationEmail({ env, name, email, itemsList, address });
      } catch (e) { console.error('[email] Erro confirmação comprador:', e.message); }
    }

    return Response.json({
      success: true,
      paymentId: payment.id,
      status: payment.status,
      pix: pixInfo ? { qrCode: pixInfo.qr_code, qrCodeBase64: pixInfo.qr_code_base64, expiresAt: pixInfo.date_of_expiration } : null,
    }, { status: 200, headers: cors });

  } catch (err) {
    console.error('[create-payment] Erro interno:', err);
    return Response.json({ error: 'Erro interno. Tente novamente ou entre em contato.' }, { status: 500, headers: cors });
  }
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });
}
