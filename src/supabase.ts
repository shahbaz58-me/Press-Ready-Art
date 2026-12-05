import { createClient } from '@supabase/supabase-js';
import type { Database } from './supabase.types';

// The production Auth gateway currently rejects this project's sb_publishable_
// key with UNAUTHORIZED_INVALID_API_KEY (bad_length). Use its active legacy
// anon JWT for the production project. This is a public anon key, not service_role.
const DEFAULT_SUPABASE_URL = 'https://gjafmjbsnkkoofxhybky.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdqYWZtamJzbmtrb29meGh5Ymt5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMjczMjgsImV4cCI6MjExMTcwMzMyOH0.PCGIqdRXkyy85nAjLCBy1RKQ371fs2Nap-d24wLQPNg';

const clientEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
const configuredUrl = clientEnv.VITE_SUPABASE_URL?.trim();
export const SUPABASE_URL = configuredUrl || DEFAULT_SUPABASE_URL;

export function getSupabaseProjectHost(): string {
  try {
    return new URL(SUPABASE_URL).host;
  } catch {
    return '';
  }
}

const configuredAnonKey = clientEnv.VITE_SUPABASE_ANON_KEY?.trim();
const isUnsupportedBrowserKey =
  configuredAnonKey?.startsWith('sb_publishable_') ||
  configuredAnonKey?.startsWith('sb_secret_');

// Preserve project-specific legacy anon-key overrides (for example, staging),
// but never send a publishable/secret-format key through this Auth gateway.
const SUPABASE_ANON_KEY =
  configuredAnonKey && !isUnsupportedBrowserKey
    ? configuredAnonKey
    : SUPABASE_URL === DEFAULT_SUPABASE_URL
      ? DEFAULT_SUPABASE_ANON_KEY
      : '';

if (!SUPABASE_ANON_KEY) {
  const errorMsg =
    'Supabase is not configured for this project. Set VITE_SUPABASE_ANON_KEY to this project’s legacy anon JWT key; sb_publishable_ and sb_secret_ keys are not supported by this Auth configuration.';
  console.error(errorMsg);
  throw new Error(errorMsg);
} else if (isUnsupportedBrowserKey) {
  console.warn(
    'Supabase VITE_SUPABASE_ANON_KEY uses an unsupported sb_publishable_ or sb_secret_ format. Falling back to the project’s active legacy anon JWT key for Auth gateway compatibility.'
  );
}

const DEFAULT_SUPABASE_ORIGIN = new URL(DEFAULT_SUPABASE_URL).origin;

/**
 * Route browser Auth, PostgREST, Storage, and the Admin login function through
 * this site's Cloudflare Pages Function. This keeps normal browser API traffic
 * on the site's own origin when a network cannot resolve the Supabase hostname.
 * OAuth's top-level provider redirect still uses the configured Auth domain.
 */
const supabaseBrowserFetch: typeof fetch = async (input, init) => {
  const request = new Request(input, init);
  if (typeof window === 'undefined' || SUPABASE_URL !== DEFAULT_SUPABASE_URL) {
    return fetch(request);
  }

  const requestUrl = new URL(request.url);
  const isAuthApiRequest = requestUrl.pathname.startsWith('/auth/v1/');
  const isDatabaseApiRequest = requestUrl.pathname.startsWith('/rest/v1/');
  const isStorageApiRequest = requestUrl.pathname.startsWith('/storage/v1/');
  const isAdminLoginFunctionRequest =
    requestUrl.pathname === '/functions/v1/admin-login';

  if (
    requestUrl.origin !== DEFAULT_SUPABASE_ORIGIN ||
    (!isAuthApiRequest &&
      !isDatabaseApiRequest &&
      !isStorageApiRequest &&
      !isAdminLoginFunctionRequest)
  ) {
    return fetch(request);
  }

  const proxyUrl = new URL(
    `/_supabase${requestUrl.pathname}${requestUrl.search}`,
    window.location.origin
  );
  const proxyRequest = new Request(proxyUrl, request.clone() as unknown as RequestInit);
  return fetch(proxyRequest);
};

export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
    flowType: 'pkce',
    // Keep the verifier and session stable across the external OAuth round-trip.
    // Keep administrator credentials/session isolated from the client portal session.
    storageKey:
      typeof window !== 'undefined' && /\/admin(?:\.html)?\/?$/i.test(window.location.pathname)
        ? 'pra-admin-auth-v1'
        : 'pra-client-auth-v2',
  },
  global: {
    fetch: supabaseBrowserFetch,
  },
});

export function requireSupabase() {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}

