const GA4_MEASUREMENT_ID = 'G-PJY6ZE4B3T';

const GA4_TAG = `
<!-- Google tag (gtag.js) - Press Ready Art -->
<script async src="https://www.googletagmanager.com/gtag/js?id=${GA4_MEASUREMENT_ID}"></script>
<script data-pra-ga4>
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () {
    window.dataLayer.push(arguments);
  };
  window.gtag('js', new Date());
  window.gtag('config', '${GA4_MEASUREMENT_ID}');
</script>
`;

function createHtmlResponse(response, html) {
  const headers = new Headers(response.headers);

  // The body has changed, so remove validators and byte lengths for the original body.
  headers.delete('content-length');
  headers.delete('content-encoding');
  headers.delete('content-md5');
  headers.delete('etag');

  return new Response(html, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export async function onRequest(context) {
  const request = context.request;

  if (request.method !== 'GET') {
    return context.next();
  }

  const parsedUrl = new URL(request.url);
  const hostname = parsedUrl.hostname.toLowerCase();
  const pathname = parsedUrl.pathname;
  const isAdminHost = hostname === 'admin.pressreadyart.com';
  const isAdminPath =
    pathname === '/admin' ||
    pathname.startsWith('/admin/') ||
    pathname === '/admin.html';

  if (isAdminHost && pathname === '/robots.txt') {
    return new Response('User-agent: *\nDisallow: /\n', {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'X-Robots-Tag': 'noindex, nofollow',
        'Cache-Control': 'public, max-age=300',
      },
    });
  }

  if (isAdminHost || isAdminPath) {
    const adminResponse = await context.next();
    const adminHeaders = new Headers(adminResponse.headers);
    adminHeaders.set('X-Robots-Tag', 'noindex, nofollow');
    const adminContentType = (adminHeaders.get('content-type') || '').toLowerCase();
    if (adminContentType.includes('text/html')) {
      const adminHtml = await adminResponse.clone().text();
      if (!/<meta[^>]+name=["']robots["']/i.test(adminHtml) && /<\/head\s*>/i.test(adminHtml)) {
        const taggedHtml = adminHtml.replace(
          /<\/head\s*>/i,
          '  <meta name="robots" content="noindex, nofollow" />\n</head>'
        );
        adminHeaders.delete('content-length');
        adminHeaders.delete('content-encoding');
        adminHeaders.delete('content-md5');
        adminHeaders.delete('etag');
        return new Response(taggedHtml, {
          status: adminResponse.status,
          statusText: adminResponse.statusText,
          headers: adminHeaders,
        });
      }
    }
    return new Response(adminResponse.body, {
      status: adminResponse.status,
      statusText: adminResponse.statusText,
      headers: adminHeaders,
    });
  }

  if (pathname.startsWith('/api/')) {
    return context.next();
  }

  const response = await context.next();
  const contentType = response.headers.get('content-type') || '';

  if (!response.ok || !contentType.toLowerCase().includes('text/html')) {
    return response;
  }

  // Read a clone so a page that already has the active tag can pass through untouched.
  const html = await response.clone().text();
  const activeTagUrl = 'https://www.googletagmanager.com/gtag/js?id=' + GA4_MEASUREMENT_ID;

  if (
    html.includes('data-pra-ga4') ||
    html.includes(activeTagUrl) ||
    !/<\/head\s*>/i.test(html)
  ) {
    return response;
  }

  const updatedHtml = html.replace(
    /<\/head\s*>/i,
    GA4_TAG + '\n</head>'
  );

  return createHtmlResponse(response, updatedHtml);
}
