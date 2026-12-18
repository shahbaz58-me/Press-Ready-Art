const SITE_ORIGIN = 'https://pressreadyart.com';
const DEFAULT_SUPABASE_URL = 'https://gjafmjbsnkkoofxhybky.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdqYWZtamJzbmtrb29meGh5Ymt5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMjczMjgsImV4cCI6MjExMTcwMzMyOH0.PCGIqdRXkyy85nAjLCBy1RKQ371fs2Nap-d24wLQPNg';

function xmlEscape(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function fetchPublishedPosts(env) {
  const configuredUrl = String((env && (env.SUPABASE_URL || env.VITE_SUPABASE_URL)) || DEFAULT_SUPABASE_URL).replace(/\/+$/, '');
  const configuredKey = env && (env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY);
  const key = configuredKey || (configuredUrl === DEFAULT_SUPABASE_URL ? DEFAULT_SUPABASE_ANON_KEY : '');
  if (!key) throw new Error('Blog sitemap data source is not configured.');

  const url = new URL(configuredUrl + '/rest/v1/blog_posts');
  url.searchParams.set('select', 'slug,updated_at');
  url.searchParams.set('status', 'eq.published');
  url.searchParams.set('order', 'published_at.desc');
  url.searchParams.set('limit', '1000');

  const response = await fetch(url.toString(), {
    headers: {
      apikey: key,
      Authorization: 'Bearer ' + key,
      Accept: 'application/json'
    }
  });
  if (!response.ok) throw new Error('Could not load blog sitemap entries.');
  const rows = await response.json();
  return Array.isArray(rows) ? rows : [];
}

export async function onRequest(context) {
  if (context.request.method !== 'GET' && context.request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  }

  try {
    const posts = await fetchPublishedPosts(context.env);
    const today = new Date().toISOString().slice(0, 10);
    const fixedUrls = [
      { loc: SITE_ORIGIN + '/', lastmod: today, freq: 'weekly', priority: '1.0' },
      { loc: SITE_ORIGIN + '/about', lastmod: today, freq: 'monthly', priority: '0.8' },
      { loc: SITE_ORIGIN + '/blog', lastmod: today, freq: 'daily', priority: '0.8' },
      { loc: SITE_ORIGIN + '/services/manual-vector-tracing', lastmod: today, freq: 'monthly', priority: '0.9' },
      { loc: SITE_ORIGIN + '/services/color-separations', lastmod: today, freq: 'monthly', priority: '0.9' },
      { loc: SITE_ORIGIN + '/services/custom-packaging-dieline-design', lastmod: today, freq: 'monthly', priority: '0.9' },
      { loc: SITE_ORIGIN + '/services/apparel-artwork', lastmod: today, freq: 'monthly', priority: '0.9' },
      { loc: SITE_ORIGIN + '/services/pod-prepress-vector-design', lastmod: today, freq: 'monthly', priority: '0.8' },
      { loc: SITE_ORIGIN + '/de/', lastmod: today, freq: 'monthly', priority: '0.8' },
      { loc: SITE_ORIGIN + '/de/services/verpackungsdruckvorstufe', lastmod: today, freq: 'monthly', priority: '0.7' },
      { loc: SITE_ORIGIN + '/de/services/manuelle-vektorisierung', lastmod: today, freq: 'monthly', priority: '0.7' },
      { loc: SITE_ORIGIN + '/de/services/farbseparation-druckvorstufe', lastmod: today, freq: 'monthly', priority: '0.7' },
      { loc: SITE_ORIGIN + '/de/services/textildruck-artwork', lastmod: today, freq: 'monthly', priority: '0.7' },
      { loc: SITE_ORIGIN + '/privacy-policy', lastmod: today, freq: 'yearly', priority: '0.3' },
      { loc: SITE_ORIGIN + '/terms-of-service', lastmod: today, freq: 'yearly', priority: '0.3' }
    ];
    const POD_SERVICE_SLUG = 'prepress-and-vector-design-service-for-pod-sellers';
    const articleUrls = posts
      .filter(function (post) {
        return post && post.slug !== POD_SERVICE_SLUG;
      })
      .map(function (post) {
        return {
          loc: SITE_ORIGIN + '/blog/' + encodeURIComponent(post.slug),
          lastmod: String(post.updated_at || today).slice(0, 10),
          freq: 'monthly',
          priority: '0.7'
        };
      });
    const entries = fixedUrls.concat(articleUrls).map(function (item) {
      return '<url><loc>' + xmlEscape(item.loc) + '</loc><lastmod>' + xmlEscape(item.lastmod) +
        '</lastmod><changefreq>' + item.freq + '</changefreq><priority>' + item.priority + '</priority></url>';
    }).join('');
    const xml = '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + entries + '</urlset>';
    return new Response(context.request.method === 'HEAD' ? null : xml, {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'no-store, max-age=0',
        'CDN-Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      }
    });
  } catch {
    return new Response('Sitemap temporarily unavailable', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }
    });
  }
}
