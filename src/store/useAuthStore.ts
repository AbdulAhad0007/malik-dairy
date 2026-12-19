import { create } from 'zustand';
import { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { isSupabaseConfigured } from '../config/env';
import { Profile, UserRoleCode } from '../types/database';

export type AppDashboardMode = 'customer' | 'admin' | 'delivery_partner';

interface AuthState {
  session: Session | null;
  profile: Profile | null;
  roles: UserRoleCode[];
  permissions: string[];
  activeMode: AppDashboardMode;
  isInitialized: boolean;
  isLoading: boolean;

  initialize: () => Promise<void>;
  setSession: (session: Session | null) => Promise<void>;
  signInUnconfiguredLocal: (mobileNumber: string, fullName?: string) => void;
  refreshProfileAndRoles: () => Promise<void>;
  switchMode: (mode: AppDashboardMode) => void;
  hasPermission: (code: string) => boolean;
  signOut: () => Promise<void>;
}

function resolveDefaultMode(roles: UserRoleCode[]): AppDashboardMode {
  if (roles.includes('super_admin') || roles.includes('admin')) {
    return 'admin';
  }
  if (roles.includes('delivery_partner')) {
    return 'delivery_partner';
  }
  return 'customer';
}

export const useAuthStore = create<AuthState>((set, get) => ({
  session: null,
  profile: null,
  roles: [],
  permissions: [],
  activeMode: 'customer',
  isInitialized: false,
  isLoading: false,

  initialize: async () => {
    if (!isSupabaseConfigured) {
      set({ isInitialized: true, isLoading: false });
      return;
    }

    set({ isLoading: true });
    try {
      const { data } = await supabase.auth.getSession();
      if (data.session) {
        set({ session: data.session });
        await get().refreshProfileAndRoles();
      }
    } finally {
      set({ isInitialized: true, isLoading: false });
    }

    supabase.auth.onAuthStateChange(async (_event, session) => {
      set({ session });
      if (session) {
        await get().refreshProfileAndRoles();
      } else {
        set({ profile: null, roles: [], permissions: [], activeMode: 'customer' });
      }
    });
  },

  setSession: async (session) => {
    set({ session });
    if (session) {
      await get().refreshProfileAndRoles();
    } else {
      set({ profile: null, roles: [], permissions: [], activeMode: 'customer' });
    }
  },

  signInUnconfiguredLocal: (mobileNumber, fullName) => {
    if (isSupabaseConfigured) return;
    const now = new Date().toISOString();
    const digits = mobileNumber.replace(/\D/g, '');
    const isAdminTest = digits === '1234567890';
    const normalized = mobileNumber.startsWith('+91') ? mobileNumber : `+91${digits}`;
    set({
      session: {
        access_token: 'unconfigured-local-token',
        refresh_token: '',
        expires_in: 3600,
        token_type: 'bearer',
        user: {
          id: isAdminTest ? 'local-admin-user' : 'local-unconfigured-user',
          aud: 'authenticated',
          role: 'authenticated',
          email: '',
          app_metadata: {},
          user_metadata: {},
          created_at: now,
        },
      } as Session,
      profile: {
        id: isAdminTest ? 'local-admin-user' : 'local-unconfigured-user',
        full_name: fullName || (isAdminTest ? 'Malik Dairy Admin' : 'Malik Dairy Customer'),
        mobile_number: normalized,
        is_active: true,
        preferred_language: 'en',
        preferred_theme: 'system',
        default_order_notes: null,
        created_at: now,
        updated_at: now,
      },
      roles: isAdminTest ? ['admin', 'super_admin', 'customer'] : ['customer'],
      permissions: [],
      activeMode: isAdminTest ? 'admin' : 'customer',
    });
  },

  refreshProfileAndRoles: async () => {
    const session = get().session;
    if (!session?.user?.id || !isSupabaseConfigured) return;

    const userId = session.user.id;
    const [{ data: profile }, { data: userRoles }] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
      supabase
        .from('user_roles')
        .select('is_active, role:roles(code)')
        .eq('user_id', userId)
        .eq('is_active', true),
    ]);

    const roleCodes: UserRoleCode[] = (userRoles ?? [])
      .map((ur: any) => ur.role?.code as UserRoleCode)
      .filter(Boolean);

    const uniqueRoles = Array.from(new Set(roleCodes));
    const defaultMode = resolveDefaultMode(uniqueRoles);

    // Fetch effective permissions for admin/super_admin
    let perms: string[] = [];
    if (uniqueRoles.includes('super_admin')) {
      const { data: allPerms } = await supabase.from('permissions').select('code');
      perms = (allPerms ?? []).map((p: any) => p.code);
    } else if (uniqueRoles.includes('admin')) {
      const { data: rolePerms } = await supabase
        .from('role_permissions')
        .select('permission:permissions(code), role:roles!inner(code)')
        .eq('role.code', 'admin');
      perms = (rolePerms ?? []).map((rp: any) => rp.permission?.code).filter(Boolean);
    }

    set({
      profile: (profile as Profile) ?? null,
      roles: uniqueRoles.length > 0 ? uniqueRoles : ['customer'],
      permissions: perms,
      activeMode: defaultMode,
    });
  },

  switchMode: (mode) => {
    const { roles } = get();
    if (mode === 'admin' && (roles.includes('admin') || roles.includes('super_admin'))) {
      set({ activeMode: 'admin' });
    } else if (mode === 'customer' && (roles.includes('customer') || roles.includes('admin') || roles.includes('super_admin'))) {
      set({ activeMode: 'customer' });
    } else if (mode === 'delivery_partner' && roles.includes('delivery_partner')) {
      set({ activeMode: 'delivery_partner' });
    }
  },

  hasPermission: (code) => {
    const { roles, permissions } = get();
    if (roles.includes('super_admin')) return true;
    return permissions.includes(code);
  },

  signOut: async () => {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut();
    }
    set({
      session: null,
      profile: null,
      roles: [],
      permissions: [],
      activeMode: 'customer',
    });
  },
}));
