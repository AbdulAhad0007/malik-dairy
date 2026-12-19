// Supabase Edge Function: send-otp
// Integrates with 2Factor.in SMS OTP with rate limiting, resend cooldown, and HMAC hashing.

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
    const { mobile_number } = await req.json();
    const normalized = normalizeMobile(String(mobile_number ?? ''));
    if (!normalized) {
      return new Response(
        JSON.stringify({ error: 'Invalid 10-digit Indian mobile number.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const twoFactorKey = Deno.env.get('TWOFACTOR_API_KEY');
    const otpSecret = Deno.env.get('OTP_HMAC_SECRET');
    const templateName = Deno.env.get('TWOFACTOR_OTP_TEMPLATE') ?? 'MALIK_DAIRY_OTP';

    // Temporary fallback when 2Factor.in API key is not yet configured
    if (!twoFactorKey || !otpSecret) {
      return new Response(
        JSON.stringify({
          success: true,
          mobile_number: normalized,
          dev_bypass: true,
          expires_in_seconds: 300,
          resend_cooldown_seconds: 60,
          message: '2Factor.in API key not configured. Use temporary OTP 1234.',
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    // Rate limiting: max 5 OTPs in last 60 minutes, and 60s resend cooldown
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { data: recentOtps, error: recentErr } = await supabase
      .from('otp_verifications')
      .select('id, last_sent_at')
      .eq('mobile_number', normalized)
      .gte('created_at', oneHourAgo)
      .order('created_at', { ascending: false });

    if (recentErr) throw recentErr;

    if (recentOtps && recentOtps.length >= 5) {
      return new Response(
        JSON.stringify({ error: 'Too many OTP requests. Please try again after 1 hour.' }),
        { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (recentOtps && recentOtps.length > 0) {
      const lastSentMs = new Date(recentOtps[0].last_sent_at).getTime();
      const elapsedSec = Math.floor((Date.now() - lastSentMs) / 1000);
      if (elapsedSec < 60) {
        return new Response(
          JSON.stringify({
            error: `Please wait ${60 - elapsedSec} seconds before requesting another OTP.`,
            retry_after_seconds: 60 - elapsedSec,
          }),
          { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    // Generate cryptographically random 6-digit OTP
    const randomArray = new Uint32Array(1);
    crypto.getRandomValues(randomArray);
    const otp = String(100000 + (randomArray[0] % 900000));
    const otpHmac = await hmacSha256(otpSecret, `${normalized}:${otp}`);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

    const { error: insertErr } = await supabase.from('otp_verifications').insert({
      mobile_number: normalized,
      otp_hmac: otpHmac,
      expires_at: expiresAt,
      attempts: 0,
      max_attempts: 5,
      last_sent_at: new Date().toISOString(),
    });

    if (insertErr) throw insertErr;

    // Dispatch via 2Factor.in
    const tenDigit = normalized.replace('+91', '');
    const twoFactorUrl = `https://2factor.in/API/V1/${encodeURIComponent(twoFactorKey)}/SMS/${tenDigit}/${otp}/${encodeURIComponent(templateName)}`;
    const smsRes = await fetch(twoFactorUrl, { method: 'GET' });
    const smsJson = await smsRes.json();

    if (!smsRes.ok || smsJson.Status !== 'Success') {
      return new Response(
        JSON.stringify({ error: 'Failed to send SMS OTP via 2Factor.in', details: smsJson }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({
        success: true,
        mobile_number: normalized,
        expires_in_seconds: 300,
        resend_cooldown_seconds: 60,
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
