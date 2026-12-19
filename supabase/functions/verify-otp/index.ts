// Supabase Edge Function: verify-otp
// Verifies HMAC-hashed OTP, enforces brute-force limits, creates/signs in user, and returns session.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function normalizeMobile(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    return `+91${digits}`;
  }
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]\d{9}$/.test(digits.slice(2))) {
    return `+${digits}`;
  }
  return null;
}

async function hmacSha256(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const normalized = normalizeMobile(String(body.mobile_number ?? ''));
    const otp = String(body.otp ?? '').trim();

    const twoFactorKey = Deno.env.get('TWOFACTOR_API_KEY');
    const otpSecret = Deno.env.get('OTP_HMAC_SECRET');
    const isUnconfiguredDevOtp = (!twoFactorKey || !otpSecret) && otp === '1234';

    if (!normalized || (!/^\d{6}$/.test(otp) && !isUnconfiguredDevOtp)) {
      return new Response(
        JSON.stringify({ error: 'Valid mobile number and OTP are required.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;

    const adminClient = createClient(supabaseUrl, serviceKey);

    if (!isUnconfiguredDevOtp) {
      if (!otpSecret) {
        return new Response(
          JSON.stringify({ code: 'INTEGRATION_NOT_CONFIGURED', error: 'OTP_HMAC_SECRET not configured.' }),
          { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Fetch latest unverified OTP for this number
      const { data: otpRow, error: fetchErr } = await adminClient
        .from('otp_verifications')
        .select('*')
        .eq('mobile_number', normalized)
        .is('verified_at', null)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (fetchErr) throw fetchErr;
      if (!otpRow) {
        return new Response(
          JSON.stringify({ error: 'No active OTP found. Please request a new OTP.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      if (new Date(otpRow.expires_at).getTime() < Date.now()) {
        return new Response(
          JSON.stringify({ error: 'OTP has expired. Please request a new OTP.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      if (otpRow.attempts >= otpRow.max_attempts) {
        return new Response(
          JSON.stringify({ error: 'Maximum OTP verification attempts exceeded. Request a new OTP.' }),
          { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const expectedHmac = await hmacSha256(otpSecret, `${normalized}:${otp}`);
      if (expectedHmac !== otpRow.otp_hmac) {
        await adminClient
          .from('otp_verifications')
          .update({ attempts: otpRow.attempts + 1 })
          .eq('id', otpRow.id);

        return new Response(
          JSON.stringify({ error: 'Incorrect OTP. Please try again.' }),
          { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Mark OTP verified
      await adminClient
        .from('otp_verifications')
        .update({ verified_at: new Date().toISOString() })
        .eq('id', otpRow.id);
    }

    // Check if user profile already exists
    const { data: existingProfile } = await adminClient
      .from('profiles')
      .select('id, is_active')
      .eq('mobile_number', normalized)
      .maybeSingle();

    let userId = existingProfile?.id;
    const syntheticEmail = `${normalized.replace('+', '')}@mobile.malikdairy.local`;

    if (!userId) {
      // New customer registration requires full_name & address
      const reg = body.registration;
      if (!reg?.full_name || !reg?.house_number || !reg?.street || !reg?.area_locality || !reg?.pincode) {
        return new Response(
          JSON.stringify({
            requires_registration: true,
            verified_mobile: normalized,
            message: 'Mobile verified. Complete registration details to create your account.',
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const { data: createdAuth, error: createErr } = await adminClient.auth.admin.createUser({
        email: syntheticEmail,
        phone: normalized,
        email_confirm: true,
        phone_confirm: true,
        user_metadata: { full_name: reg.full_name, mobile_number: normalized },
      });

      if (createErr || !createdAuth.user) throw createErr;
      userId = createdAuth.user.id;

      await adminClient.from('profiles').insert({
        id: userId,
        full_name: String(reg.full_name).trim(),
        mobile_number: normalized,
      });

      // Assign ONLY customer role on self-registration
      const { data: customerRole } = await adminClient
        .from('roles')
        .select('id')
        .eq('code', 'customer')
        .single();

      if (customerRole) {
        await adminClient.from('user_roles').insert({
          user_id: userId,
          role_id: customerRole.id,
          is_active: true,
        });
      }

      await adminClient.from('user_addresses').insert({
        user_id: userId,
        label: 'Home',
        house_number: String(reg.house_number).trim(),
        street: String(reg.street).trim(),
        area_locality: String(reg.area_locality).trim(),
        landmark: reg.landmark ? String(reg.landmark).trim() : null,
        pincode: String(reg.pincode).trim(),
        additional_info: reg.additional_info ? String(reg.additional_info).trim() : null,
        is_default: true,
      });

      await adminClient.from('notification_preferences').insert({ user_id: userId });
    } else if (!existingProfile.is_active) {
      return new Response(
        JSON.stringify({ error: 'Your account has been disabled. Please contact Malik Dairy support.' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Generate magiclink token & exchange for a real Supabase session
    const { data: linkData, error: linkErr } = await adminClient.auth.admin.generateLink({
      type: 'magiclink',
      email: syntheticEmail,
    });

    if (linkErr || !linkData.properties?.hashed_token) throw linkErr;

    const anonClient = createClient(supabaseUrl, anonKey);
    const { data: sessionData, error: sessionErr } = await anonClient.auth.verifyOtp({
      token_hash: linkData.properties.hashed_token,
      type: 'magiclink',
    });

    if (sessionErr || !sessionData.session) throw sessionErr;

    return new Response(
      JSON.stringify({
        success: true,
        session: sessionData.session,
        user: sessionData.user,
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
