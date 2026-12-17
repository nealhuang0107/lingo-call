import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { AppEnv } from '../../config/env';

export function createSupabaseClient(env: Pick<AppEnv, 'supabaseUrl' | 'supabaseAnonKey'>): SupabaseClient {
  return createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
}
