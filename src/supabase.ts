import { createClient } from '@supabase/supabase-js';
import type { Database } from './supabase.types';

const defaultUrl = 'https://gjafmjbsnkkoofxhybky.supabase.co';
const defaultAnonKey = 'sb_publishable_a-_vh2tKHtGhP6qY2Wh0BA_R7_KV297';

const url =
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_SUPABASE_URL) ||
  defaultUrl;
const anonKey =
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_SUPABASE_ANON_KEY) ||
  defaultAnonKey;

export const supabase = url && anonKey ? createClient<Database>(url, anonKey) : null;
export function requireSupabase() {
  if (!supabase) throw new Error('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  return supabase;
}
