import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { onRequest as blogRequest } from '../functions/blog/[[slug]].js';
import { FIXED_SITEMAP_URLS, onRequest as sitemapRequest } from '../functions/sitemap.xml.js';

const publishedPost = {
  id: 'post-1',
  title: 'Preparing Artwork for Production',
  slug: 'preparing-artwork-for-production',
  excerpt: 'A practical guide for production-ready files.',
  content_markdown: '# Start here\n\nUse **clean vectors** and [trusted print guidance](https://example.com).',
  featured_image_url: 'https://gjafmjbsnkkoofxhybky.supabase.co/storage/v1/object/public/blog-media/featured/example.webp',
  category: 'Prepress',
  tags: ['vector', 'prepress'],
  seo_title: 'Artwork Preparation Guide',
  seo_description: 'How to prepare accurate artwork for commercial printing.',
  status: 'published',
  published_at: '2026-12-07T10:00:00.000Z',
  updated_at: '2026-12-07T11:00:00.000Z'
};

async function withMockedSupabase(rows, callback) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    assert.equal(url.hostname, 'gjafmjbsnkkoofxhybky.supabase.co');
    assert.equal(url.pathname, '/rest/v1/blog_posts');
    const headers = new Headers(init && init.headers);
    assert.ok(headers.get('apikey'));
    assert.ok(headers.get('authorization'));
    return new Response(JSON.stringify(rows), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  };

  try {
    await callback();
  } finally {
    globalThis.fetch = originalFetch;
  }
}

test('blog index returns server-rendered published article cards and collection schema', async () => {
  await withMockedSupabase([publishedPost], async () => {
    const response = await blogRequest({
      request: new Request('https://pressreadyart.com/blog'),
      params: {},
      env: {}
    });
    const html = await response.text();
    assert.equal(response.status, 200);
    assert.match(html, /<title>Print-Ready Artwork &amp; Prepress Guides \| Press Ready Art<\/title>/);
    assert.match(html, /<h1>Print-Ready Artwork &amp; Prepress Guides<\/h1>/);
    assert.match(html, /name=\"robots\" content=\"index,follow,max-image-preview:large\"/);
    assert.match(html, /Preparing Artwork for Production/);
    assert.match(html, /resource-intro/);
    assert.match(html, /href="\/blog\.css(?:\?v=[^"]+)?"/);
    assert.match(html, /href="\/blog\/preparing-artwork-for-production"/);
    assert.match(html, /"@type":"CollectionPage"/);
    assert.match(html, /"@type":"BreadcrumbList"/);
    const schemaStartTag = '<script type="application/ld+json">';
    const schemaStart = html.indexOf(schemaStartTag);
    const schemaEnd = html.indexOf('</script>', schemaStart);
    assert.ok(schemaStart >= 0 && schemaEnd > schemaStart, 'Collection page JSON-LD should be present');
    const schema = JSON.parse(html.slice(schemaStart + schemaStartTag.length, schemaEnd));
    assert.ok(schema['@graph'].some((node) => node['@type'] === 'ItemList'));
    const collectionNode = schema['@graph'].find((node) => node['@type'] === 'CollectionPage');
    assert.deepEqual(collectionNode.publisher, { '@id': 'https://pressreadyart.com/#organization' });
    assert.equal(JSON.stringify(schema).includes('"@type":"Organization"'), false);
    assert.match(html, /rel="canonical" href="https:\/\/pressreadyart.com\/blog"/);
  });
});

test('article page renders safe Markdown, canonical metadata and BlogPosting schema', async () => {
  const unsafePost = {
    ...publishedPost,
    title: 'Safe title <script>alert(1)</script>',
    content_markdown: '# Intro\n\nSafe **bold** content. <script>alert(1)</script>\n\n[Bad link](javascript:alert(1))'
  };

  await withMockedSupabase([unsafePost], async () => {
    const response = await blogRequest({
      request: new Request('https://pressreadyart.com/blog/preparing-artwork-for-production'),
      params: { slug: 'preparing-artwork-for-production' },
      env: {}
    });
    const html = await response.text();
    assert.equal(response.status, 200);
    assert.match(html, /"@type":"BlogPosting"/);
    assert.match(html, /<strong>bold<\/strong>/);
    assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/);
    assert.doesNotMatch(html, /href="javascript:/);
    assert.match(html, /rel="canonical" href="https:\/\/pressreadyart.com\/blog\/preparing-artwork-for-production"/);
    const articleSchemaStart = html.indexOf('<script type="application/ld+json">');
    const articleSchemaEnd = html.indexOf('</script>', articleSchemaStart);
    const articleSchema = JSON.parse(html.slice(articleSchemaStart + '<script type="application/ld+json">'.length, articleSchemaEnd));
    const postingNode = articleSchema['@graph'].find((node) => node['@type'] === 'BlogPosting');
    assert.deepEqual(postingNode.author, { '@id': 'https://pressreadyart.com/#organization' });
    assert.deepEqual(postingNode.publisher, { '@id': 'https://pressreadyart.com/#organization' });
    assert.equal(JSON.stringify(articleSchema).includes('"@type":"Organization"'), false);
  });
});

test('unknown article returns a branded 404 page', async () => {
  await withMockedSupabase([], async () => {
    const response = await blogRequest({
      request: new Request('https://pressreadyart.com/blog/does-not-exist'),
      params: { slug: 'does-not-exist' },
      env: {}
    });
    assert.equal(response.status, 404);
    assert.match(await response.text(), /Article not found/);
  });
});

test('sitemap includes published articles and the canonical blog index', async () => {
  await withMockedSupabase([{
    slug: publishedPost.slug,
    updated_at: publishedPost.updated_at
  }], async () => {
    const response = await sitemapRequest({
      request: new Request('https://pressreadyart.com/sitemap.xml'),
      env: {}
    });
    const xml = await response.text();
    assert.equal(response.status, 200);
    assert.match(xml, /<loc>https:\/\/pressreadyart\.com\/blog<\/loc>/);
    assert.match(xml, /<loc>https:\/\/pressreadyart\.com\/blog\/preparing-artwork-for-production<\/loc>/);
    assert.match(xml, /2026-12-07/);
  });
});

test('blog routes reject unsupported methods', async () => {
  const response = await blogRequest({
    request: new Request('https://pressreadyart.com/blog', { method: 'POST' }),
    params: {},
    env: {}
  });
  assert.equal(response.status, 405);
});



test('blog index redirects the slash variant to one canonical URL', async () => {
  const response = await blogRequest({
    request: new Request('https://pressreadyart.com/blog/'),
    params: {},
    env: {}
  });
  assert.equal(response.status, 301);
  assert.equal(response.headers.get('location'), 'https://pressreadyart.com/blog');
});

test('article renderer keeps internal links, H5/H6, nested lists, tables, underline and highlight semantic', async () => {
  const structuredPost = {
    ...publishedPost,
    content_markdown: [
      '##### Heading level five',
      '###### Heading level six',
      'Use [our services](/#services), [email](mailto:production@pressreadyart.com), and [external guide](https://example.com/prepress).',
      'Underlined <u>production note</u> and ==important artwork check==.',
      '- Parent item',
      '  - Nested item',
      '  - Nested [dieline guide](/blog/dieline-guide)',
      '- Second parent item',
      '| Check | Resource |\n| --- | --- |\n| Bleed | [Packaging services](/#services) |'
    ].join('\n\n').replace(
      '- Parent item\n\n  - Nested item\n\n  - Nested [dieline guide](/blog/dieline-guide)\n\n- Second parent item',
      '- Parent item\n  - Nested item\n  - Nested [dieline guide](/blog/dieline-guide)\n- Second parent item'
    )
  };

  await withMockedSupabase([structuredPost], async () => {
    const response = await blogRequest({
      request: new Request('https://pressreadyart.com/blog/preparing-artwork-for-production'),
      params: { slug: 'preparing-artwork-for-production' },
      env: {}
    });
    const html = await response.text();
    assert.equal(response.status, 200);
    assert.match(html, /<h5>Heading level five<\/h5>/);
    assert.match(html, /<h6>Heading level six<\/h6>/);
    assert.match(html, /<a href=\"\/#services\">our services<\/a>/);
    assert.match(html, /<a href=\"mailto:production@pressreadyart\.com\">email<\/a>/);
    assert.match(html, /<a href=\"https:\/\/example\.com\/prepress\" target=\"_blank\" rel=\"noopener noreferrer\">external guide<\/a>/);
    assert.match(html, /<u>production note<\/u>/);
    assert.match(html, /<mark>important artwork check<\/mark>/);
    assert.match(html, /<ul>\s*<li>Parent item\s*<ul>\s*<li>Nested item\s*<\/li>\s*<li>Nested <a href=\"\/blog\/dieline-guide\">dieline guide<\/a>\s*<\/li>\s*<\/ul>\s*<\/li>\s*<li>Second parent item\s*<\/li>\s*<\/ul>/);
    assert.match(html, /<table><thead><tr><th>Check<\/th><th>Resource<\/th><\/tr><\/thead><tbody><tr><td>Bleed<\/td><td><a href=\"\/#services\">Packaging services<\/a><\/td><\/tr><\/tbody><\/table>/);
    assert.doesNotMatch(html, /href=\"javascript:/);
  });
});

test('404 blog errors are noindex and do not declare the blog index as canonical', async () => {
  await withMockedSupabase([], async () => {
    const response = await blogRequest({
      request: new Request('https://pressreadyart.com/blog/does-not-exist'),
      params: { slug: 'does-not-exist' },
      env: {}
    });
    const html = await response.text();
    assert.equal(response.status, 404);
    assert.match(html, /name=\"robots\" content=\"noindex,follow\"/);
    assert.doesNotMatch(html, /rel=\"canonical\"/);
  });
});

test('all published posts including POD commercial post render on blog index, article route, and sitemap', async () => {
  const podPost = {
    ...publishedPost,
    id: 'post-pod',
    title: 'Prepress and Vector Design Service for POD Sellers',
    slug: 'prepress-and-vector-design-service-for-pod-sellers',
    category: 'POD',
    tags: ['pod', 'print-on-demand']
  };

  await withMockedSupabase([podPost], async () => {
    const articleResp = await blogRequest({
      request: new Request('https://pressreadyart.com/blog/prepress-and-vector-design-service-for-pod-sellers'),
      params: { slug: 'prepress-and-vector-design-service-for-pod-sellers' },
      env: {}
    });
    assert.equal(articleResp.status, 200);
    const articleHtml = await articleResp.text();
    assert.match(articleHtml, /How to Prepare POD Files for Printful &amp; Printify: Prepress Checklist/);
    assert.match(articleHtml, /<nav class="breadcrumbs" aria-label="Breadcrumb">/);
    assert.match(articleHtml, /<a href="\/services\/pod-prepress-vector-design">POD prepress and vector design service<\/a>/);
    assert.doesNotMatch(articleHtml, /admin\.pressreadyart\.com/);
  });

  await withMockedSupabase([publishedPost, podPost], async () => {
    const blogResp = await blogRequest({
      request: new Request('https://pressreadyart.com/blog'),
      params: {},
      env: {}
    });
    const blogHtml = await blogResp.text();
    assert.match(blogHtml, /prepress-and-vector-design-service-for-pod-sellers/);
    assert.match(blogHtml, /href="\/about"/);
    assert.match(blogHtml, /href="\/services\/color-separations"/);
    assert.match(blogHtml, /Quotes in 1 Hour · Standard 12-Hour Turnaround/);
    assert.match(blogHtml, /Payoneer \/ Stripe \/ PayPal/);

    const sitemapResp = await sitemapRequest({
      request: new Request('https://pressreadyart.com/sitemap.xml'),
      env: {}
    });
    const xml = await sitemapResp.text();
    assert.match(xml, /\/blog\/prepress-and-vector-design-service-for-pod-sellers/);
    assert.match(xml, /https:\/\/pressreadyart\.com\/services\/pod-prepress-vector-design/);
    assert.match(xml, /https:\/\/pressreadyart\.com\/services\/color-separations/);
    assert.match(xml, /https:\/\/pressreadyart\.com\/about/);
  });
});

test('article pages deduplicate matching leading H1 and link contextually to matching /services/ pages', async () => {
  const packagingPost = {
    ...publishedPost,
    title: 'Paper Bag Dieline Setup',
    slug: 'packaging-dieline-paper-bag',
    category: 'Packaging',
    tags: ['dieline', 'bleed'],
    content_markdown: '# Paper Bag Dieline Setup\n\nConfigure Cut and Crease overprint layers with 3mm bleed.'
  };

  await withMockedSupabase([packagingPost], async () => {
    const response = await blogRequest({
      request: new Request('https://pressreadyart.com/blog/packaging-dieline-paper-bag'),
      params: { slug: 'packaging-dieline-paper-bag' },
      env: {}
    });
    const html = await response.text();
    assert.equal(response.status, 200);
    assert.equal((html.match(/<h1>/g) || []).length, 1);
    assert.match(html, /class="service-cta-callout"[\s\S]*?href="\/services\/custom-packaging-dieline-design"/);
    assert.match(html, /class="sidebar-service-link" href="\/services\/custom-packaging-dieline-design"/);
  });
});

test('blog index renders fixed Services dropdown, 4 editorial topics, search/filter controls, and crawlable pagination', async () => {
  const samplePosts = Array.from({ length: 11 }, (_, idx) => ({
    ...publishedPost,
    id: `post-${idx + 1}`,
    title: idx === 0 ? 'DTF Edge Cleanup Guide' : `Prepress Guide ${idx + 1}`,
    slug: idx === 0 ? 'dtf-edge-cleanup-guide' : `prepress-guide-${idx + 1}`,
    category: idx === 0 ? 'DTF Printing' : 'Packaging',
    tags: idx === 0 ? ['dtf', 'transparent png'] : ['packaging', 'dieline']
  }));

  await withMockedSupabase(samplePosts, async () => {
    const page1Resp = await blogRequest({
      request: new Request('https://pressreadyart.com/blog'),
      params: {},
      env: {}
    });
    const html1 = await page1Resp.text();
    assert.equal(page1Resp.status, 200);
    assert.match(html1, /class="nav-dropdown-wrap"/);
    assert.match(html1, /class="nav-dropdown-menu"/);
    assert.match(html1, /Vector Tracing &amp; Artwork Preparation/);
    assert.match(html1, /Color Separation &amp; Prepress/);
    assert.match(html1, /Packaging Design &amp; Dieline Prepress/);
    assert.match(html1, /Apparel Graphics &amp; DTF Printing/);
    assert.match(html1, /id="blogSearchInput"/);
    assert.match(html1, /id="blogCategorySelect"/);
    assert.match(html1, /Showing 1–9 of 11 published guides/);
    assert.match(html1, /href="\/blog\?page=2"/);

    const filterResp = await blogRequest({
      request: new Request('https://pressreadyart.com/blog?category=DTF+Printing&q=Edge'),
      params: {},
      env: {}
    });
    const filterHtml = await filterResp.text();
    assert.equal(filterResp.status, 200);
    const gridMatch = filterHtml.match(/<div id="blogArticleGrid"[\s\S]*?<\/div>\s*<div id="blogEmptyState"/);
    assert.ok(gridMatch, 'Filtered article grid should be present');
    assert.match(gridMatch[0], /DTF Edge Cleanup Guide/);
    assert.doesNotMatch(gridMatch[0], /Prepress Guide 2/);
    assert.match(filterHtml, /name="robots" content="noindex,follow"/);
    assert.match(filterHtml, /rel="canonical" href="https:\/\/pressreadyart\.com\/blog"/);
  });
});


test('sitemap never fabricates lastmod dates for fixed pages and uses real blog timestamps', async () => {
  const rows = [
    { slug: 'updated-guide', updated_at: '2026-12-12T09:30:00.000Z', published_at: '2026-12-10T09:30:00.000Z' },
    { slug: 'published-only-guide', updated_at: null, published_at: '2026-12-11T18:00:00.000Z' },
    { slug: 'bad slug', updated_at: '2026-12-12T00:00:00.000Z', published_at: null },
    { slug: '../admin', updated_at: '2026-12-12T00:00:00.000Z', published_at: null },
    { slug: 'prepress-and-vector-design-service-for-pod-sellers', updated_at: '2026-12-12T00:00:00.000Z', published_at: null },
    { slug: 'updated-guide', updated_at: '2026-12-13T00:00:00.000Z', published_at: '2026-12-10T00:00:00.000Z' }
  ];

  await withMockedSupabase(rows, async () => {
    const response = await sitemapRequest({
      request: new Request('https://pressreadyart.com/sitemap.xml'),
      env: {}
    });
    const xml = await response.text();
    assert.equal(response.status, 200);
    assert.match(xml, /<loc>https:\/\/pressreadyart\.com\/blog\/updated-guide<\/loc><lastmod>2026-12-12<\/lastmod>/);
    assert.match(xml, /<loc>https:\/\/pressreadyart\.com\/blog\/published-only-guide<\/loc><changefreq>/);
    assert.doesNotMatch(xml, /<loc>https:\/\/pressreadyart\.com\/<\/loc><lastmod>/);
    assert.match(xml, /<loc>https:\/\/pressreadyart\.com\/blog\/prepress-and-vector-design-service-for-pod-sellers<\/loc>/);
    assert.match(xml, /<loc>https:\/\/pressreadyart\.com\/services\/<\/loc>/);
    assert.match(xml, /<loc>https:\/\/pressreadyart\.com\/packages<\/loc>/);
    assert.match(xml, /<loc>https:\/\/pressreadyart\.com\/contact<\/loc>/);
    assert.match(xml, /<loc>https:\/\/pressreadyart\.com\/de\/leistungen\/<\/loc>/);
    assert.match(xml, /<loc>https:\/\/pressreadyart\.com\/de\/leistungen\/manuelle-vektorisierung\/<\/loc>/);
    assert.doesNotMatch(xml, /bad%20slug|\.\.\/admin/);
    assert.equal((xml.match(/<loc>/g) || []).length, 24);
  });
});

test('sitemap supports HEAD and rejects unsupported methods', async () => {
  await withMockedSupabase([], async () => {
    const headResponse = await sitemapRequest({
      request: new Request('https://pressreadyart.com/sitemap.xml', { method: 'HEAD' }),
      env: {}
    });
    assert.equal(headResponse.status, 200);
    assert.equal(await headResponse.text(), '');

    const postResponse = await sitemapRequest({
      request: new Request('https://pressreadyart.com/sitemap.xml', { method: 'POST' }),
      env: {}
    });
    assert.equal(postResponse.status, 405);
    assert.equal(postResponse.headers.get('allow'), 'GET, HEAD');
  });
});

test('sitemap returns 503 when published blog data cannot be fetched', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('unavailable', { status: 500 });
  try {
    const response = await sitemapRequest({
      request: new Request('https://pressreadyart.com/sitemap.xml'),
      env: {}
    });
    assert.equal(response.status, 503);
    assert.match(await response.text(), /Sitemap temporarily unavailable/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test('sitemap paginates all published blog posts beyond the Supabase 1,000-row response cap', async () => {
  const rows = Array.from({ length: 1001 }, (_, index) => ({
    slug: 'sitemap-pagination-guide-' + String(index + 1).padStart(4, '0'),
    updated_at: '2026-12-17T10:00:00.000Z',
    published_at: '2026-12-16T10:00:00.000Z'
  }));
  const originalFetch = globalThis.fetch;
  const offsets = [];

  globalThis.fetch = async (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    assert.equal(url.pathname, '/rest/v1/blog_posts');
    assert.equal(url.searchParams.get('status'), 'eq.published');
    assert.equal(url.searchParams.get('order'), 'published_at.desc,slug.asc');
    const offset = Number(url.searchParams.get('offset'));
    const limit = Number(url.searchParams.get('limit'));
    offsets.push(offset);
    const headers = new Headers(init && init.headers);
    assert.ok(headers.get('apikey'));
    assert.ok(headers.get('authorization'));
    return new Response(JSON.stringify(rows.slice(offset, offset + limit)), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  };

  try {
    const response = await sitemapRequest({
      request: new Request('https://pressreadyart.com/sitemap.xml'),
      env: {}
    });
    const xml = await response.text();
    assert.equal(response.status, 200);
    assert.deepEqual(offsets, [0, 1000]);
    assert.equal((xml.match(/<loc>/g) || []).length, 1022);
    assert.match(xml, /<loc>https:\/\/pressreadyart\.com\/blog\/sitemap-pagination-guide-0001<\/loc>/);
    assert.match(xml, /<loc>https:\/\/pressreadyart\.com\/blog\/sitemap-pagination-guide-1001<\/loc>/);
    assert.match(xml, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('sitemap fails closed if published blog entries exceed the sitemap protocol limit', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    const offset = Number(url.searchParams.get('offset'));
    const limit = Number(url.searchParams.get('limit'));
    const rows = Array.from({ length: limit }, (_, index) => ({
      slug: (offset === 49000 ? 'overflow-guide-' : 'bulk-guide-') +
        String(offset + index + 1).padStart(5, '0'),
      updated_at: null,
      published_at: null
    }));
    return new Response(JSON.stringify(rows), { status: 200 });
  };

  try {
    const response = await sitemapRequest({
      request: new Request('https://pressreadyart.com/sitemap.xml'),
      env: {}
    });
    assert.equal(response.status, 503);
    assert.match(await response.text(), /Sitemap temporarily unavailable/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('public/sitemap.xml matches FIXED_SITEMAP_URLS single source of truth with zero legacy flat /de/ or dead DTF URLs', () => {
  const staticXml = fs.readFileSync(path.resolve('public/sitemap.xml'), 'utf8');
  const staticLocs = [...staticXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const expectedLocs = FIXED_SITEMAP_URLS.map((entry) => entry.loc);

  assert.deepEqual(staticLocs, expectedLocs);
  assert.equal(staticLocs.length, 21);
  assert.equal(staticLocs.some((loc) => loc.includes('dtf-file-setup-guide')), false);

  const flatLegacyGerman = [
    'https://pressreadyart.com/de/verpackungsdruckvorstufe',
    'https://pressreadyart.com/de/manuelle-vektorisierung',
    'https://pressreadyart.com/de/farbseparation',
    'https://pressreadyart.com/de/pod-druckvorstufe',
    'https://pressreadyart.com/de/textildruck-artwork',
  ];
  for (const legacyUrl of flatLegacyGerman) {
    assert.equal(staticLocs.includes(legacyUrl), false, `Legacy flat German URL ${legacyUrl} must not appear in sitemap`);
  }
});

test('blog index SSR HTML omits empty-state text when published posts exist and CSS enforces hidden display:none', async () => {
  await withMockedSupabase([publishedPost], async () => {
    const response = await blogRequest({
      request: new Request('https://pressreadyart.com/blog'),
      params: {},
      env: {}
    });
    const html = await response.text();
    assert.equal(response.status, 200);
    const markupWithoutScripts = html.replace(/<script[\s\S]*?<\/script>/gi, '');
    assert.equal(markupWithoutScripts.includes('No matching guides found.'), false);
    assert.equal(html.includes('POSTS.length'), false);
    assert.match(html, /<div id="blogEmptyState" class="empty-state" hidden><\/div>/);
  });

  const blogCss = fs.readFileSync(path.resolve('public/blog.css'), 'utf8');
  assert.match(blogCss, /\.empty-state\[hidden\]\s*\{\s*display:\s*none\s*!important;\s*\}/);
});

test('POD prepress post and multi-backtick lines render clean <code> spans with zero @CODE tokens or clipped poster banner', async () => {
  const podPost = {
    ...publishedPost,
    id: 'post-pod-live',
    title: 'Prepress and Vector Design Service for POD Sellers',
    slug: 'prepress-and-vector-design-service-for-pod-sellers',
    featured_image_url: 'https://gjafmjbsnkkoofxhybky.supabase.co/storage/v1/object/public/blog-media/featured/25f27193-08be-4de0-937b-9e1dd85f46dd.jpg',
    category: 'POD',
    tags: ['pod', 'print-on-demand']
  };

  await withMockedSupabase([podPost], async () => {
    const response = await blogRequest({
      request: new Request('https://pressreadyart.com/blog/prepress-and-vector-design-service-for-pod-sellers'),
      params: { slug: 'prepress-and-vector-design-service-for-pod-sellers' },
      env: {}
    });
    assert.equal(response.status, 200);
    const html = await response.text();

    assert.equal((html.match(/<h1\b/gi) || []).length, 1);
    assert.match(html, /<h1>How to Prepare POD Files for Printful &amp; Printify: Prepress Checklist<\/h1>/);
    assert.doesNotMatch(html, /class="cover-image"/);

    assert.match(html, /<code>4500 x 5400 px<\/code> for a <code>15 x 18 in<\/code>/);
    assert.match(html, /<code>2:3<\/code>, <code>3:4<\/code>, <code>4:5<\/code>, <code>ISO A-series<\/code>/);
    assert.match(html, /<code>1000 px<\/code> PNG inside Photoshop to <code>4500 px<\/code>/);
    assert.match(html, /<code>#111111<\/code>/);
    assert.match(html, /<code>0\.04 in<\/code> \(roughly <code>12 px<\/code> at 300 DPI\)/);
    assert.match(html, /<table><thead><tr><th>Check<\/th><th>Recommended Target<\/th><th>Why It Matters<\/th><\/tr><\/thead>/);

    assert.doesNotMatch(html, /@CODE|@@CODE|\u0000/);
    assert.doesNotMatch(html, /PROOF IMAGE NEEDED|Proof Placeholder/i);
  });
});

test('all published posts enforce single H1, safe snake_case links, bold anchors, and non-cropped cover styling', async () => {
  const edgePost = {
    ...publishedPost,
    id: 'post-edge',
    title: 'AI Packaging Design to Print Ready Files',
    slug: 'ai-packaging-design-print-ready-files',
    content_markdown: [
      '# Extra Body Heading That Must Demote',
      '',
      'Use [**Print On Demand**](https://pressreadyart.com/some_file_path) and [guide](/blog/my_dieline_v2) with `300 DPI` and `PNG-24` and `01_White_Base` layers plus _true italic_ emphasis.'
    ].join('\n')
  };

  await withMockedSupabase([edgePost], async () => {
    const response = await blogRequest({
      request: new Request('https://pressreadyart.com/blog/ai-packaging-design-print-ready-files'),
      params: { slug: 'ai-packaging-design-print-ready-files' },
      env: {}
    });
    assert.equal(response.status, 200);
    const html = await response.text();

    assert.equal((html.match(/<h1\b/gi) || []).length, 1);
    assert.match(html, /<h2>Extra Body Heading That Must Demote<\/h2>/);
    assert.match(html, /class="cover-image"/);
    assert.match(html, /<a href="https:\/\/pressreadyart\.com\/some_file_path" target="_blank" rel="noopener noreferrer"><strong>Print On Demand<\/strong><\/a>/);
    assert.match(html, /<a href="\/blog\/my_dieline_v2">guide<\/a>/);
    assert.match(html, /<code>300 DPI<\/code> and <code>PNG-24<\/code> and <code>01_White_Base<\/code>/);
    assert.match(html, /<em>true italic<\/em>/);
    assert.doesNotMatch(html, /@CODE|@@CODE|\u0000/);
  });

  const blogCss = fs.readFileSync(path.resolve('public/blog.css'), 'utf8');
  const coverBlock = blogCss.match(/\.cover-image\s*\{[^}]+\}/);
  assert.ok(coverBlock, '.cover-image CSS block must exist');
  assert.match(coverBlock[0], /object-fit:\s*contain/);
  assert.doesNotMatch(blogCss, /\.cover-image\s*\{[^}]*aspect-ratio:\s*4\s*\/\s*3/);
  assert.doesNotMatch(blogCss, /\.card-placeholder,\s*\.cover-image/);
  assert.match(blogCss, /\.article-content pre\s*\{[^}]*background:\s*#18221D/);
});




test('legacy blog slugs do not redirect when the replacement article is not published', async () => {
  await withMockedSupabase([], async () => {
    const response = await blogRequest({
      request: new Request('https://pressreadyart.com/blog/why-ai-generated-packaging-designs-get-rejected-by-printers'),
      params: { slug: 'why-ai-generated-packaging-designs-get-rejected-by-printers' },
      env: {}
    });
    assert.equal(response.status, 404);
    assert.match(await response.text(), /Article not found/);
  });
});

test('legacy blog article slugs redirect only when their canonical destination is published', async () => {
  const redirects = [
    ['fast-print-ready-design-partner-pod-brands', 'prepress-and-vector-design-service-for-pod-sellers'],
    ['why-ai-generated-packaging-designs-get-rejected-by-printers', 'ai-packaging-design-print-ready-files'],
    ['paper-bag-dieline-setup-guide', 'paper-bag-dieline-setup-print-ready-guide'],
    ['why-your-ai-generated-packaging-design-won-t-print-and-who-can-actually-fix-it', 'ai-packaging-design-print-ready-files'],
    ['convert-ai-packaging-design-to-print-ready-dieline', 'ai-packaging-design-print-ready-files'],
    ['paper-bag-dieline-setup-and-how-to-prepare-print-ready-packaging-files-without-press-delays', 'paper-bag-dieline-setup-print-ready-guide']
  ];

  for (const [legacySlug, targetSlug] of redirects) {
    await withMockedSupabase([{ ...publishedPost, slug: targetSlug }], async () => {
      const response = await blogRequest({
        request: new Request('https://pressreadyart.com/blog/' + legacySlug),
        params: { slug: legacySlug },
        env: {}
      });
      assert.equal(response.status, 301, legacySlug + ' must return a permanent redirect');
      assert.equal(
        response.headers.get('location'),
        'https://pressreadyart.com/blog/' + targetSlug,
        legacySlug + ' must resolve to the intended article'
      );
    });
  }
});

test('blog index and ?topic= views enforce strict H1 -> H2 -> H3 hierarchy and keep noindex,follow canonical /blog', async () => {
  const samplePosts = [
    {
      ...publishedPost,
      id: 'post-dtf',
      title: 'Why White Halos Appear in DTF Prints',
      slug: 'why-white-halos-appear-in-dtf-prints',
      category: 'DTF Printing',
      tags: ['dtf', 'white halo']
    }
  ];

  await withMockedSupabase(samplePosts, async () => {
    for (const reqUrl of ['https://pressreadyart.com/blog', 'https://pressreadyart.com/blog?topic=apparel-dtf']) {
      const response = await blogRequest({
        request: new Request(reqUrl),
        params: {},
        env: {}
      });
      assert.equal(response.status, 200);
      const html = await response.text();
      const bodyHtml = html.replace(/<script[\s\S]*?<\/script>/gi, '');
      const levels = [...bodyHtml.matchAll(/<h([1-6])\b[^>]*>/gi)].map((m) => Number(m[1]));
      assert.ok(levels.length >= 3, reqUrl + ' should have headings');
      assert.equal(levels[0], 1, reqUrl + ' must start with H1');
      for (let i = 1; i < levels.length; i += 1) {
        assert.ok(levels[i] <= levels[i - 1] + 1, reqUrl + ' skipped heading level: H' + levels[i - 1] + ' -> H' + levels[i]);
      }
      if (reqUrl.includes('?topic=')) {
        assert.match(html, /name="robots" content="noindex,follow"/);
        assert.match(html, /rel="canonical" href="https:\/\/pressreadyart\.com\/blog"/);
      }
    }
  });
});

test('why-white-halos post uses 54-char SEO title, strips admin.pressreadyart.com, and 4 target posts link to service pages', async () => {
  const targetCases = [
    {
      slug: 'ai-packaging-design-print-ready-files',
      title: 'AI Packaging Design to Print Ready Files',
      links: ['/services/custom-packaging-dieline-design', '/services/manual-vector-tracing', '/services/color-separations', '/services/', '/contact']
    },
    {
      slug: 'paper-bag-dieline-setup-print-ready-guide',
      title: 'Paper Bag Dieline Setup: Print Ready Guide',
      links: ['/services/custom-packaging-dieline-design', '/services/color-separations', '/services/', '/contact']
    },
    {
      slug: 'prepress-and-vector-design-service-for-pod-sellers',
      title: 'Prepress and Vector Design Service for POD Sellers',
      links: ['/services/pod-prepress-vector-design', '/services/manual-vector-tracing', '/services/apparel-artwork', '/services/color-separations', '/services/', '/contact']
    },
    {
      slug: 'why-white-halos-appear-in-dtf-prints',
      title: 'Why White Halos Appear in DTF Prints',
      seo_title: 'Why DTF Prints Have White Halos & How to Fix the File | Press Ready Ar',
      links: ['/services/pod-prepress-vector-design', '/services/color-separations', '/services/apparel-artwork', '/services/manual-vector-tracing', '/services/', '/contact']
    }
  ];

  for (const tc of targetCases) {
    const row = {
      ...publishedPost,
      slug: tc.slug,
      title: tc.title,
      seo_title: tc.seo_title || tc.title,
      content_markdown: 'Intro [Admin](https://admin.pressreadyart.com/) and raw https://admin.pressreadyart.com/login note.'
    };
    await withMockedSupabase([row], async () => {
      const response = await blogRequest({
        request: new Request('https://pressreadyart.com/blog/' + tc.slug),
        params: { slug: tc.slug },
        env: {}
      });
      assert.equal(response.status, 200);
      const html = await response.text();
      assert.doesNotMatch(html, /admin\.pressreadyart\.com/i);
      for (const href of tc.links) {
        assert.ok(html.includes('href="' + href + '"'), tc.slug + ' must link to ' + href);
      }
      if (tc.slug === 'why-white-halos-appear-in-dtf-prints') {
        const titleMatch = html.match(/<title>([^<]+)<\/title>/);
        assert.ok(titleMatch, 'Title tag missing');
        const decoded = titleMatch[1].replace(/&amp;/g, '&');
        assert.equal(decoded, 'Why White Halos Appear in DTF Prints | Press Ready Art');
        assert.ok(decoded.length >= 50 && decoded.length <= 60, 'Expected 50-60 char title, got ' + decoded.length);
      }
    });
  }
});

