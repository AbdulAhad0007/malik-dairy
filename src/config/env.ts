export const ENV = {
  SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
  CASHFREE_ENV: (process.env.EXPO_PUBLIC_CASHFREE_ENV ?? 'SANDBOX') as 'SANDBOX' | 'PRODUCTION',
  OSRM_BASE_URL: process.env.EXPO_PUBLIC_OSRM_BASE_URL ?? 'https://router.project-osrm.org',
  OSM_TILE_URL: process.env.EXPO_PUBLIC_OSM_TILE_URL ?? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
};

export const isSupabaseConfigured =
  Boolean(ENV.SUPABASE_URL) &&
  Boolean(ENV.SUPABASE_ANON_KEY) &&
  !ENV.SUPABASE_URL.includes('your-project-ref');
