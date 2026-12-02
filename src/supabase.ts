import { createClient } from '@supabase/supabase-js';
import type { Database } from './supabase.types';

// Keep the existing production project URL. The current publishable key is
// rejected by the project's Auth gateway with UNAUTHORIZED_INVALID_API_KEY
// (bad_length), so use this project's active legacy anon JWT API key instead.
// This key is public and has the same anon role; it is not a service-role key.
const DEFAULT_SUPABASE_URL = 'https://gjafmjbsnkkoofxhybky.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdqYWZtamJzbmtrb29meGh5Ymt5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMjczMjgsImV4cCI6MjExMTcwMzMyOH0.PCGIqdRXkyy85nAjLCBy1RKQ371fs2Nap-d24wLQPNg';
const clientEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
const SUPABASE_URL = clientEnv.VITE_SUPABASE_URL?.trim() || DEFAULT_SUPABASE_URL;

export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
    flowType: 'pkce',
    // Keep Client Panel auth storage separate from the Admin Panel session.
    // The versioned key also prevents reuse of an invalid legacy browser session.
    storageKey: 'pra-client-auth-v2',
  },
});

export function requireSupabase() {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}
