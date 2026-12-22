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

  const pathname = new URL(request.url).pathname;
  if (
    pathname === '/admin' ||
    pathname.startsWith('/admin/') ||
    pathname === '/admin.html' ||
    pathname.startsWith('/api/')
  ) {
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
