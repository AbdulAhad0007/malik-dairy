// Supabase Edge Function: create-cashfree-session
// Creates a Cashfree PG order & payment_session_id using server-side order amount.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const appId = Deno.env.get('CASHFREE_APP_ID');
    const secretKey = Deno.env.get('CASHFREE_SECRET_KEY');
    const apiVersion = Deno.env.get('CASHFREE_API_VERSION') ?? '2023-08-01';
    const cfEnv = Deno.env.get('CASHFREE_ENV') ?? 'SANDBOX';

    if (!appId || !secretKey) {
      return new Response(
        JSON.stringify({
          code: 'INTEGRATION_NOT_CONFIGURED',
          error: 'Cashfree payment gateway credentials are not configured on the server.',
        }),
        { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: 'Invalid session' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { order_id } = await req.json();
    if (!order_id) {
      return new Response(JSON.stringify({ error: 'order_id is required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceKey);

    const { data: order, error: orderErr } = await adminClient
      .from('orders')
      .select('id, order_number, customer_id, total_amount, payment_method, payment_status')
      .eq('id', order_id)
      .single();

    if (orderErr || !order) {
      return new Response(JSON.stringify({ error: 'Order not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (order.customer_id !== userData.user.id) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (order.payment_status === 'paid') {
      return new Response(JSON.stringify({ error: 'Order is already paid' }), {
        status: 409,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: payment } = await adminClient
      .from('payments')
      .select('*')
      .eq('order_id', order.id)
      .single();

    if (payment?.cashfree_payment_session_id && payment?.gateway_order_id) {
      return new Response(
        JSON.stringify({
          payment_session_id: payment.cashfree_payment_session_id,
          cf_order_id: payment.gateway_order_id,
          environment: cfEnv,
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { data: profile } = await adminClient
      .from('profiles')
      .select('full_name, mobile_number')
      .eq('id', userData.user.id)
      .single();

    const cfBaseUrl =
      cfEnv === 'PRODUCTION' ? 'https://api.cashfree.com/pg/orders' : 'https://sandbox.cashfree.com/pg/orders';
    const gatewayOrderId = `CF_${order.order_number}_${Date.now()}`;

    const cfResponse = await fetch(cfBaseUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-client-id': appId,
        'x-client-secret': secretKey,
        'x-api-version': apiVersion,
        'x-idempotency-key': payment?.idempotency_key ?? order.id,
      },
      body: JSON.stringify({
        order_id: gatewayOrderId,
        order_amount: Number(order.total_amount),
        order_currency: 'INR',
        customer_details: {
          customer_id: userData.user.id,
          customer_name: profile?.full_name ?? 'Malik Dairy Customer',
          customer_phone: (profile?.mobile_number ?? '+919999999999').replace('+91', ''),
        },
        order_meta: {
          notify_url: `${supabaseUrl}/functions/v1/cashfree-webhook`,
        },
      }),
    });

    const cfJson = await cfResponse.json();
    if (!cfResponse.ok || !cfJson.payment_session_id) {
      return new Response(
        JSON.stringify({ error: 'Cashfree session creation failed', details: cfJson }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    await adminClient
      .from('payments')
      .update({
        gateway_order_id: gatewayOrderId,
        cashfree_payment_session_id: cfJson.payment_session_id,
      })
      .eq('order_id', order.id);

    return new Response(
      JSON.stringify({
        payment_session_id: cfJson.payment_session_id,
        cf_order_id: gatewayOrderId,
        environment: cfEnv,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Internal server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
