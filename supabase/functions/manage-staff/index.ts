// Supabase Edge Function: manage-staff
// Super Admin only endpoint to create Admins or Delivery Partners, assign roles, and log audit events.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function normalizeMobile(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]\d{9}$/.test(digits.slice(2))) return `+${digits}`;
  return null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: corsHeaders });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: callerData } = await userClient.auth.getUser();
    if (!callerData.user) {
      return new Response(JSON.stringify({ error: 'Invalid session' }), { status: 401, headers: corsHeaders });
    }

    const adminClient = createClient(supabaseUrl, serviceKey);

    // Verify caller has super_admin role
    const { data: isSuper } = await adminClient.rpc('is_super_admin', { p_user_id: callerData.user.id });
    if (!isSuper) {
      return new Response(JSON.stringify({ error: 'Forbidden: Super Admin access required' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { action, mobile_number, full_name, role_code, vehicle_number, vehicle_type } = await req.json();
    const normalized = normalizeMobile(String(mobile_number ?? ''));
    if (!normalized || !['admin', 'delivery_partner'].includes(role_code)) {
      return new Response(JSON.stringify({ error: 'Valid mobile number and role (admin or delivery_partner) required.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Find or create profile
    let { data: profile } = await adminClient
      .from('profiles')
      .select('id')
      .eq('mobile_number', normalized)
      .maybeSingle();

    if (!profile && action === 'assign') {
      if (!full_name) {
        return new Response(JSON.stringify({ error: 'full_name is required when creating new staff.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const syntheticEmail = `${normalized.replace('+', '')}@mobile.malikdairy.local`;
      const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
        email: syntheticEmail,
        phone: normalized,
        email_confirm: true,
        phone_confirm: true,
        user_metadata: { full_name, mobile_number: normalized },
      });
      if (createErr || !created.user) throw createErr;

      await adminClient.from('profiles').insert({
        id: created.user.id,
        full_name: String(full_name).trim(),
        mobile_number: normalized,
      });
      await adminClient.from('notification_preferences').insert({ user_id: created.user.id });
      profile = { id: created.user.id };
    }

    if (!profile) {
      return new Response(JSON.stringify({ error: 'Staff user not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: roleRow } = await adminClient.from('roles').select('id').eq('code', role_code).single();
    if (!roleRow) throw new Error('Role not found');

    if (action === 'assign') {
      await adminClient
        .from('user_roles')
        .upsert(
          { user_id: profile.id, role_id: roleRow.id, is_active: true, assigned_by: callerData.user.id },
          { onConflict: 'user_id,role_id' }
        );

      if (role_code === 'delivery_partner') {
        await adminClient.from('delivery_partners').upsert(
          {
            user_id: profile.id,
            vehicle_number: vehicle_number ?? null,
            vehicle_type: vehicle_type ?? 'Two-Wheeler',
            is_available: true,
          },
          { onConflict: 'user_id' }
        );
      }
    } else if (action === 'revoke') {
      await adminClient
        .from('user_roles')
        .update({ is_active: false })
        .eq('user_id', profile.id)
        .eq('role_id', roleRow.id);
    }

    await adminClient.from('audit_logs').insert({
      actor_id: callerData.user.id,
      actor_role: 'super_admin',
      action: `staff_${action}_${role_code}`,
      entity_type: 'user_roles',
      entity_id: profile.id,
      new_data: { mobile_number: normalized, role_code, action },
    });

    return new Response(JSON.stringify({ success: true, user_id: profile.id, role_code, action }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Internal server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
