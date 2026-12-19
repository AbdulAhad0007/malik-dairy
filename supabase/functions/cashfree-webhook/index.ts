// Supabase Edge Function: cashfree-webhook
// Verifies Cashfree webhook HMAC signature, prevents duplicate processing, and updates payment/order status.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

async function verifyCashfreeSignature(
  timestamp: string,
  rawBody: string,
  signature: string,
  secret: string
): Promise<boolean> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const mac = await crypto.subtle.sign('HMAC', key, enc.encode(timestamp + rawBody));
  const expectedBase64 = btoa(String.fromCharCode(...new Uint8Array(mac)));
  return expectedBase64 === signature;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  try {
    const webhookSecret = Deno.env.get('CASHFREE_WEBHOOK_SECRET');
    if (!webhookSecret) {
      return new Response(JSON.stringify({ error: 'CASHFREE_WEBHOOK_SECRET not configured' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const rawBody = await req.text();
    const signature = req.headers.get('x-webhook-signature') ?? '';
    const timestamp = req.headers.get('x-webhook-timestamp') ?? '';

    const isValid = await verifyCashfreeSignature(timestamp, rawBody, signature, webhookSecret);
    if (!isValid) {
      return new Response(JSON.stringify({ error: 'Invalid webhook signature' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const payload = JSON.parse(rawBody);
    const eventType: string = payload.type ?? 'UNKNOWN';
    const cfOrderId: string | undefined = payload.data?.order?.order_id;
    const cfPaymentId: string | undefined = payload.data?.payment?.cf_payment_id?.toString();
    const paymentGroup: string | undefined = payload.data?.payment?.payment_group;
    const eventId = `${eventType}_${cfOrderId}_${timestamp}`;

    if (!cfOrderId) {
      return new Response(JSON.stringify({ error: 'Missing order_id in webhook payload' }), { status: 400 });
    }

    const adminClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    const { data: payment } = await adminClient
      .from('payments')
      .select('id, order_id, customer_id, amount, status')
      .eq('gateway_order_id', cfOrderId)
      .maybeSingle();

    if (!payment) {
      return new Response(JSON.stringify({ error: 'Payment record not found' }), { status: 404 });
    }

    // Idempotent event insert
    const { error: evtErr } = await adminClient.from('payment_events').insert({
      payment_id: payment.id,
      event_type: eventType,
      gateway_event_id: eventId,
      payload,
      signature_verified: true,
    });

    if (evtErr && evtErr.code === '23505') {
      return new Response(JSON.stringify({ received: true, duplicate: true }), { status: 200 });
    }

    let nextStatus = payment.status;
    if (eventType === 'PAYMENT_SUCCESS_WEBHOOK') {
      nextStatus = 'paid';
    } else if (eventType === 'PAYMENT_FAILED_WEBHOOK') {
      nextStatus = 'failed';
    } else if (eventType === 'PAYMENT_USER_DROPPED_WEBHOOK') {
      nextStatus = 'cancelled';
    } else if (eventType === 'REFUND_STATUS_WEBHOOK') {
      const refundStatus = payload.data?.refund?.refund_status;
      nextStatus = refundStatus === 'SUCCESS' ? 'refund_successful' : 'refund_initiated';
    }

    await adminClient
      .from('payments')
      .update({
        status: nextStatus,
        gateway_payment_id: cfPaymentId ?? undefined,
        payment_mode: paymentGroup ?? undefined,
        verified_at: nextStatus === 'paid' ? new Date().toISOString() : undefined,
      })
      .eq('id', payment.id);

    await adminClient
      .from('orders')
      .update({ payment_status: nextStatus })
      .eq('id', payment.order_id);

    if (nextStatus === 'paid' || nextStatus === 'failed') {
      await adminClient.from('notifications').insert({
        user_id: payment.customer_id,
        target_role: 'customer',
        type: 'payment_update',
        title: nextStatus === 'paid' ? 'Payment Successful' : 'Payment Failed',
        title_hi: nextStatus === 'paid' ? 'भुगतान सफल' : 'भुगतान विफल',
        body: `Payment of ₹${payment.amount} is ${nextStatus}.`,
        body_hi: `₹${payment.amount} का भुगतान ${nextStatus === 'paid' ? 'सफल रहा' : 'विफल रहा'}।`,
        data: { order_id: payment.order_id, payment_id: payment.id },
        dedupe_key: `pay_${payment.id}_${nextStatus}`,
      });
    }

    return new Response(JSON.stringify({ received: true, status: nextStatus }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Internal server error' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
});
