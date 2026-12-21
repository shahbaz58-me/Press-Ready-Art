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

function toDateOnly(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

function isValidBlogSlug(value) {
  return typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

const SUPABASE_PAGE_SIZE = 1000;
const SITEMAP_MAX_URLS = 50000;

async function fetchPublishedPosts(env, maxBlogPosts) {
  const configuredUrl = String((env && (env.SUPABASE_URL || env.VITE_SUPABASE_URL)) || DEFAULT_SUPABASE_URL).replace(/\/+$/, '');
  const configuredKey = env && (env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY);
  const key = configuredKey || (configuredUrl === DEFAULT_SUPABASE_URL ? DEFAULT_SUPABASE_ANON_KEY : '');
  if (!key) throw new Error('Blog sitemap data source is not configured.');

  const posts = [];
  let offset = 0;
  while (true) {
    const remaining = maxBlogPosts - posts.length;
    // One extra row is fetched at the cap so an oversized dataset fails closed
    // instead of silently generating an invalid or incomplete sitemap.
    const pageLimit = Math.min(SUPABASE_PAGE_SIZE, remaining + 1);
    const url = new URL(configuredUrl + '/rest/v1/blog_posts');
    url.searchParams.set('select', 'slug,updated_at');
    url.searchParams.set('status', 'eq.published');
    url.searchParams.set('order', 'published_at.desc,slug.asc');
    url.searchParams.set('limit', String(pageLimit));
    url.searchParams.set('offset', String(offset));

    const response = await fetch(url.toString(), {
      headers: {
        apikey: key,
        Authorization: 'Bearer ' + key,
        Accept: 'application/json'
      }
    });
    if (!response.ok) throw new Error('Could not load blog sitemap entries.');

    const rows = await response.json();
    if (!Array.isArray(rows)) throw new Error('Blog sitemap data source returned an invalid response.');
    if (posts.length + rows.length > maxBlogPosts) {
      throw new Error('Published page count exceeds the sitemap protocol URL limit.');
    }

    posts.push(...rows);
    if (rows.length < pageLimit) return posts;
    offset += rows.length;
  }
}

function buildUrlEntry(item) {
  const lastmod = item.lastmod ? '<lastmod>' + xmlEscape(item.lastmod) + '</lastmod>' : '';
  return '<url><loc>' + xmlEscape(item.loc) + '</loc>' + lastmod +
    '<changefreq>' + item.freq + '</changefreq><priority>' + item.priority + '</priority></url>';
}

// Single source of truth for fixed canonical, indexable URLs (reused to generate public/sitemap.xml).
// Fixed pages deliberately omit lastmod because there are no reliable per-page modification timestamps.
export const FIXED_SITEMAP_URLS = [
  { loc: SITE_ORIGIN + '/', freq: 'weekly', priority: '1.0' },
  { loc: SITE_ORIGIN + '/services/', freq: 'monthly', priority: '0.9' },
  { loc: SITE_ORIGIN + '/packages', freq: 'monthly', priority: '0.9' },
  { loc: SITE_ORIGIN + '/about', freq: 'monthly', priority: '0.8' },
  { loc: SITE_ORIGIN + '/contact', freq: 'monthly', priority: '0.7' },
  { loc: SITE_ORIGIN + '/blog', freq: 'daily', priority: '0.8' },
  { loc: SITE_ORIGIN + '/services/manual-vector-tracing', freq: 'monthly', priority: '0.9' },
  { loc: SITE_ORIGIN + '/services/color-separations', freq: 'monthly', priority: '0.9' },
  { loc: SITE_ORIGIN + '/services/custom-packaging-dieline-design', freq: 'monthly', priority: '0.9' },
  { loc: SITE_ORIGIN + '/services/apparel-artwork', freq: 'monthly', priority: '0.9' },
  { loc: SITE_ORIGIN + '/services/pod-prepress-vector-design', freq: 'monthly', priority: '0.8' },
  { loc: SITE_ORIGIN + '/de/', freq: 'monthly', priority: '0.8' },
  { loc: SITE_ORIGIN + '/de/leistungen/', freq: 'monthly', priority: '0.8' },
  { loc: SITE_ORIGIN + '/de/leistungen/verpackungsdruckvorstufe/', freq: 'monthly', priority: '0.8' },
  { loc: SITE_ORIGIN + '/de/leistungen/manuelle-vektorisierung/', freq: 'monthly', priority: '0.8' },
  { loc: SITE_ORIGIN + '/de/leistungen/farbseparation/', freq: 'monthly', priority: '0.8' },
  { loc: SITE_ORIGIN + '/de/leistungen/pod-druckvorstufe/', freq: 'monthly', priority: '0.8' },
  { loc: SITE_ORIGIN + '/de/leistungen/textildruck-artwork/', freq: 'monthly', priority: '0.8' },
  { loc: SITE_ORIGIN + '/de/pakete', freq: 'monthly', priority: '0.8' },
  { loc: SITE_ORIGIN + '/privacy-policy', freq: 'yearly', priority: '0.3' },
  { loc: SITE_ORIGIN + '/terms-of-service', freq: 'yearly', priority: '0.3' }
];

export function buildStaticSitemapXml() {
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    FIXED_SITEMAP_URLS.map(function (item) { return '  ' + buildUrlEntry(item); }).join('\n') +
    '\n</urlset>\n';
}

export async function onRequest(context) {
  if (context.request.method !== 'GET' && context.request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD', 'Strict-Transport-Security': 'max-age=31536000' } });
  }

  try {
    const fixedUrls = FIXED_SITEMAP_URLS;
    const posts = await fetchPublishedPosts(context.env, SITEMAP_MAX_URLS - fixedUrls.length);
    const seen = new Set();
    const entries = [];

    for (const item of fixedUrls) {
      if (!seen.has(item.loc)) {
        seen.add(item.loc);
        entries.push(buildUrlEntry(item));
      }
    }

    for (const post of posts) {
      const slug = post && typeof post.slug === 'string' ? post.slug.trim() : '';
      if (!isValidBlogSlug(slug)) continue;

      const loc = SITE_ORIGIN + '/blog/' + slug;
      if (seen.has(loc)) continue;
      seen.add(loc);

      // lastmod is supplied only from the actual edit timestamp. If updated_at
      // is missing or invalid, omit lastmod rather than substituting published_at.
      const lastmod = toDateOnly(post.updated_at);
      entries.push(buildUrlEntry({
        loc: loc,
        lastmod: lastmod,
        freq: 'monthly',
        priority: '0.7'
      }));
    }

    const xml = '<?xml version="1.0" encoding="UTF-8"?>' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      entries.join('') +
      '</urlset>';

    return new Response(context.request.method === 'HEAD' ? null : xml, {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'no-store, max-age=0',
        'CDN-Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Strict-Transport-Security': 'max-age=31536000'
      }
    });
  } catch {
    return new Response('Sitemap temporarily unavailable', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'Strict-Transport-Security': 'max-age=31536000' }
    });
  }
}
