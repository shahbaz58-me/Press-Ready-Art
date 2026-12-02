import { createClient } from '@supabase/supabase-js';
import type { Database } from './supabase.types';

// Production project credentials. The publishable key is intentionally public;
// it must be sent in the apikey header, not treated as a user JWT.
const DEFAULT_SUPABASE_URL = 'https://gjafmjbsnkkoofxhybky.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_a-_vh2tKHtGhP6qY2Wh0BA_R7_KV297';
const clientEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
const SUPABASE_URL = clientEnv.VITE_SUPABASE_URL?.trim() || DEFAULT_SUPABASE_URL;
const SUPABASE_PUBLISHABLE_KEY =
  clientEnv.VITE_SUPABASE_ANON_KEY?.trim() || DEFAULT_SUPABASE_PUBLISHABLE_KEY;

/**
 * Supabase JS currently attaches the publishable key as both apikey and a
 * compatibility Authorization header. New Supabase API-key handling expects
 * publishable keys in apikey; Authorization is reserved for the signed-in
 * user's JWT. Remove only the publishable-key bearer value and preserve real
 * user access tokens.
 */
const supabaseFetch: typeof fetch = async (input, init: RequestInit = {}) => {
  const requestHeaders =
    typeof Request !== 'undefined' && input instanceof Request ? input.headers : undefined;
  const headers = new Headers(init.headers ?? requestHeaders ?? {});
  if (headers.get('Authorization')?.trim() === `Bearer ${SUPABASE_PUBLISHABLE_KEY}`) {
    headers.delete('Authorization');
  }
  return fetch(input, { ...init, headers });
};

export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
    flowType: 'pkce',
    // Keep Client Panel auth storage separate from the Admin Panel session.
    // The versioned key also prevents reuse of an invalid legacy browser session.
    storageKey: 'pra-client-auth-v2',
  },
  global: {
    fetch: supabaseFetch,
  },
});

export function requireSupabase() {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}
