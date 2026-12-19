const SUPABASE_UPSTREAM_ORIGIN = 'https://gjafmjbsnkkoofxhybky.supabase.co';
const AUTH_PROXY_PREFIX = '/_supabase';
const UPSTREAM_TIMEOUT_MS = 20_000;

// Keep diagnostic IDs opaque. Never log request bodies, query strings, tokens,
// authorization headers, or client IPs from this proxy.
function jsonError(message, status, requestId) {
  return Response.json(
    { message, request_id: requestId },
    {
      status,
      headers: {
        'Cache-Control': 'no-store',
        'X-Request-ID': requestId,
      },
    }
  );
}

export async function onRequest({ request }) {
  const requestId = crypto.randomUUID();
  const incomingUrl = new URL(request.url);
  const upstreamPath = incomingUrl.pathname.slice(AUTH_PROXY_PREFIX.length);

  // This route is deliberately limited to this project's Auth, PostgREST,
  // Storage APIs, and the one server-side username/password admin-login function.
  const isAuthApiRequest = upstreamPath.startsWith('/auth/v1/');
  const isDatabaseApiRequest = upstreamPath.startsWith('/rest/v1/');
  const isStorageApiRequest = upstreamPath.startsWith('/storage/v1/');
  const isAdminLoginFunctionRequest =
    upstreamPath === '/functions/v1/admin-login';

  if (
    !isAuthApiRequest &&
    !isDatabaseApiRequest &&
    !isStorageApiRequest &&
    !isAdminLoginFunctionRequest
  ) {
    return new Response('Not found', { status: 404 });
  }

  const allowedMethods = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']);
  if (!allowedMethods.has(request.method)) {
    return new Response('Method not allowed', {
      status: 405,
      headers: { Allow: 'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS' },
    });
  }

  const upstreamUrl = new URL(
    `${upstreamPath}${incomingUrl.search}`,
    SUPABASE_UPSTREAM_ORIGIN
  );
  if (upstreamUrl.origin !== SUPABASE_UPSTREAM_ORIGIN) {
    return new Response('Forbidden', { status: 403 });
  }

  const headers = new Headers(request.headers);
  headers.delete('host');
  headers.delete('content-length');
  headers.delete('cookie');
  headers.delete('origin');
  headers.delete('referer');
  headers.set('X-Request-ID', requestId);

  const methodHasBody = !['GET', 'HEAD', 'OPTIONS'].includes(request.method);
  const rawBody = methodHasBody ? await request.arrayBuffer() : undefined;
  const body = rawBody && rawBody.byteLength > 0 ? rawBody : undefined;

  const upstreamRequest = new Request(upstreamUrl.toString(), {
    method: request.method,
    headers,
    body,
    redirect: 'manual',
  });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort('upstream_timeout'), UPSTREAM_TIMEOUT_MS);
  const startedAt = Date.now();

  try {
    const upstreamResponse = await fetch(new Request(upstreamRequest, {
      signal: controller.signal,
    }));
    const responseHeaders = new Headers(upstreamResponse.headers);
    responseHeaders.set('Cache-Control', 'no-store');
    responseHeaders.set('X-Request-ID', requestId);
    responseHeaders.set('Server-Timing', `supabase_upstream;dur=${Date.now() - startedAt}`);

    return new Response(upstreamResponse.body, {
      status: upstreamResponse.status,
      statusText: upstreamResponse.statusText,
      headers: responseHeaders,
    });
  } catch (error) {
    const timedOut = controller.signal.aborted;
    return jsonError(
      timedOut
        ? 'Supabase upstream request timed out. Please retry.'
        : 'Supabase upstream request failed. Please retry.',
      timedOut ? 504 : 502,
      requestId
    );
  } finally {
    clearTimeout(timeout);
  }
}
