import assert from 'node:assert/strict';
import { test } from 'node:test';
import { onRequest as blogRequest } from '../functions/blog/[[slug]].js';
import { onRequest as sitemapRequest } from '../functions/sitemap.xml.js';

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
    assert.match(html, /id="preflight-checklist"/);
    assert.match(html, /Confirm the print process/);
    assert.match(html, /Do not convert every file to CMYK automatically/);
    assert.match(html, /href="\/services\/manual-vector-tracing"/);
    assert.match(html, /href="\/services\/color-separation-prepress"/);
    assert.match(html, /href="\/services\/packaging-dielines"/);
    assert.match(html, /href="\/services\/apparel-artwork"/);
    assert.match(html, /href="\/blog\.css"/);
    assert.match(html, /href="\/blog\/preparing-artwork-for-production"/);
    assert.match(html, /"@type":"CollectionPage"/);
    assert.match(html, /"@type":"BreadcrumbList"/);
    const schemaStartTag = '<script type="application/ld+json">';
    const schemaStart = html.indexOf(schemaStartTag);
    const schemaEnd = html.indexOf('</script>', schemaStart);
    assert.ok(schemaStart >= 0 && schemaEnd > schemaStart, 'Collection page JSON-LD should be present');
    const schema = JSON.parse(html.slice(schemaStart + schemaStartTag.length, schemaEnd));
    assert.ok(schema['@graph'].some((node) => node['@type'] === 'ItemList'));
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
