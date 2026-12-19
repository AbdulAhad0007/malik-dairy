import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { ENV } from '../config/env';

const ExpoSecureStoreAdapter = {
  getItem: (key: string) => SecureStore.getItemAsync(key),
  setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value),
  removeItem: (key: string) => SecureStore.deleteItemAsync(key),
};

const fallbackUrl = 'https://unconfigured.supabase.co';
const fallbackKey = 'unconfigured-anon-key';

export const supabase = createClient(
  ENV.SUPABASE_URL || fallbackUrl,
  ENV.SUPABASE_ANON_KEY || fallbackKey,
  {
    auth: {
      storage: ExpoSecureStoreAdapter,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  }
);
