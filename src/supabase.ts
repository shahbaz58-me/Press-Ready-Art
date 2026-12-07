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
const isSecretBrowserKey = configuredAnonKey?.startsWith('sb_secret_');
const isUnsupportedBrowserKey =
  configuredAnonKey?.startsWith('sb_publishable_') || isSecretBrowserKey;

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
} else if (isSecretBrowserKey) {
  console.warn(
    'Supabase VITE_SUPABASE_ANON_KEY uses an unsupported sb_secret_ format. Falling back to the project’s active legacy anon JWT key for Auth gateway compatibility.'
  );
}

const DEFAULT_SUPABASE_ORIGIN = new URL(DEFAULT_SUPABASE_URL).origin;

/**
 * Build the browser navigation URL for a Supabase OAuth authorization request.
 * On the production Cloudflare Pages site this uses the existing same-origin
 * proxy, so the browser does not need to establish an HTTP/3 connection to the
 * Supabase project host. On local/dev hosts it keeps the SDK's original URL.
 */
export function resolveOAuthAuthorizationUrl(
  rawUrl: string,
  currentOrigin: string,
  currentHostname: string
): string {
  return (
    resolveProxiedSupabaseUrl(rawUrl, currentOrigin, currentHostname) ??
    rawUrl
  );
}

export function shouldUseSameOriginSupabaseProxy(hostname: string): boolean {
  const normalizedHost = String(hostname || '').trim().toLowerCase();
  return (
    normalizedHost === 'pressreadyart.com' ||
    normalizedHost.endsWith('.pressreadyart.com') ||
    normalizedHost.endsWith('.pages.dev')
  );
}

export function resolveSupabaseClientStorageKey(pathname: string): string {
  return /\/admin(?:\.html)?\/?$/i.test(String(pathname || ''))
    ? 'pra-admin-auth-v1'
    : 'pra-client-auth-v2';
}

export function resolveProxiedSupabaseUrl(
  rawUrl: string,
  currentOrigin: string,
  currentHostname: string
): string | null {
  if (!shouldUseSameOriginSupabaseProxy(currentHostname)) {
    return null;
  }

  try {
    const requestUrl = new URL(rawUrl, currentOrigin);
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
      return null;
    }

    return new URL(
      `/_supabase${requestUrl.pathname}${requestUrl.search}`,
      currentOrigin
    ).toString();
  } catch {
    return null;
  }
}

/**
 * Route browser Auth, PostgREST, Storage, and the Admin login function through
 * this site's Cloudflare Pages Function when hosted on Cloudflare Pages.
 * Avoids wrapping `(input, init)` in a `Request` before calling `fetch`, which
 * turns `init.body` into a `ReadableStream` and triggers `duplex` errors in Chromium.
 */
export const supabaseBrowserFetch: typeof fetch = async (input, init) => {
  if (typeof window === 'undefined' || SUPABASE_URL !== DEFAULT_SUPABASE_URL) {
    return fetch(input, init);
  }

  const rawUrl =
    typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.toString()
        : input.url;

  const proxyUrl = resolveProxiedSupabaseUrl(
    rawUrl,
    window.location.origin,
    window.location.hostname
  );

  if (!proxyUrl) {
    return fetch(input, init);
  }

  if (typeof input === 'string' || input instanceof URL) {
    return fetch(proxyUrl, init);
  }

  const method = (init?.method || input.method || 'GET').toUpperCase();
  const headers = new Headers(input.headers);
  if (init?.headers) {
    new Headers(init.headers).forEach((value, key) => {
      headers.set(key, value);
    });
  }

  let body = init?.body;
  if (body === undefined && !['GET', 'HEAD'].includes(method) && input.body !== null) {
    const clonedBuffer = await input.clone().arrayBuffer();
    if (clonedBuffer.byteLength > 0) {
      body = clonedBuffer;
    }
  }

  return fetch(proxyUrl, {
    method,
    headers,
    body,
    cache: init?.cache ?? input.cache,
    credentials: init?.credentials ?? input.credentials,
    integrity: init?.integrity ?? input.integrity,
    keepalive: init?.keepalive ?? input.keepalive,
    mode: init?.mode ?? input.mode,
    redirect: init?.redirect ?? input.redirect,
    referrer: init?.referrer ?? input.referrer,
    referrerPolicy: init?.referrerPolicy ?? input.referrerPolicy,
    signal: init?.signal ?? input.signal,
  });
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
      typeof window !== 'undefined'
        ? resolveSupabaseClientStorageKey(window.location.pathname)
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

