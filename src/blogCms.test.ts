import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  BLOG_MEDIA_MAX_BYTES,
  applyMarkdownToolbarAction,
  buildSafeBlogMediaPath,
  buildSerpPreviewData,
  computeBlogDashboardStats,
  filterAndPaginateBlogPosts,
  isValidBlogSlug,
  parseTagsInput,
  renderSafeBlogMarkdown,
  sanitizeBlogLinkUrl,
  slugifyBlogTitle,
  syncFeaturedTag,
  validateBlogImageFile,
  validateBlogPostForAction,
} from './blogCms';
import type { SupabaseBlogPost } from './supabaseWorkflow';

function makePost(overrides: Partial<SupabaseBlogPost> = {}): SupabaseBlogPost {
  return {
    id: 'post-1',
    author_id: 'admin-1',
    title: 'Packaging Dieline Setup Guide',
    slug: 'packaging-dieline-setup-guide',
    excerpt: 'Learn how to prepare clean packaging dielines with proper bleed and safe zones.',
    content_markdown: '## Dielines\n\nKeep trim and bleed layers separated.',
    featured_image_url: 'https://gjafmjbsnkkoofxhybky.supabase.co/storage/v1/object/public/blog-media/dieline.png',
    category: 'Packaging',
    tags: ['dieline', 'prepress'],
    seo_title: 'Packaging Dieline Setup Guide | Press Ready Art',
    seo_description: 'Step-by-step dieline setup for commercial printers and packaging converters.',
    status: 'published',
    published_at: '2026-12-05T10:00:00.000Z',
    created_at: '2026-12-04T10:00:00.000Z',
    updated_at: '2026-12-05T12:00:00.000Z',
    ...overrides,
  };
}

test('slugifyBlogTitle and isValidBlogSlug normalize titles to URL-safe slugs', () => {
  assert.equal(
    slugifyBlogTitle('  CMYK & Pantone Spot-Color Separation: 2026 Guide! '),
    'cmyk-pantone-spot-color-separation-2026-guide'
  );
  assert.equal(slugifyBlogTitle('Café Packaging Dielines'), 'cafe-packaging-dielines');
  assert.equal(isValidBlogSlug('cmyk-pantone-guide'), true);
  assert.equal(isValidBlogSlug('UPPERCASE'), false);
  assert.equal(isValidBlogSlug('bad/slug'), false);
  assert.equal(isValidBlogSlug('-leading-hyphen'), false);
});

test('validateBlogImageFile enforces supported raster formats and 10 MB upload limit', () => {
  assert.deepEqual(
    validateBlogImageFile({ name: 'hero.png', size: 2 * 1024 * 1024, type: 'image/png' }),
    { valid: true }
  );
  assert.deepEqual(
    validateBlogImageFile({ name: 'photo.webp', size: BLOG_MEDIA_MAX_BYTES, type: 'image/webp' }),
    { valid: true }
  );

  const overLimit = validateBlogImageFile({
    name: 'huge.jpg',
    size: BLOG_MEDIA_MAX_BYTES + 1,
    type: 'image/jpeg',
  });
  assert.equal(overLimit.valid, false);
  assert.match(overLimit.valid ? '' : overLimit.error, /10 MB/i);

  const svgRejected = validateBlogImageFile({
    name: 'vector.svg',
    size: 2048,
    type: 'image/svg+xml',
  });
  assert.equal(svgRejected.valid, false);

  const pdfRejected = validateBlogImageFile({
    name: 'artwork.pdf',
    size: 5000,
    type: 'application/pdf',
  });
  assert.equal(pdfRejected.valid, false);

  const safePath = buildSafeBlogMediaPath('My Poster.jpeg', 'Dieline Guide');
  assert.match(safePath, /^dieline-guide-\d+-[a-z0-9]+\.jpg$/);
});

test('validateBlogPostForAction enforces draft vs publish requirements', () => {
  const minimalDraft = {
    title: 'Draft Prepress Note',
    slug: 'draft-prepress-note',
    excerpt: '',
    contentMarkdown: '',
    featuredImageUrl: '',
    category: '',
    tags: [],
    seoTitle: '',
    seoDescription: '',
  };

  assert.equal(validateBlogPostForAction(minimalDraft, 'draft').valid, true);

  const publishCheck = validateBlogPostForAction(minimalDraft, 'publish');
  assert.equal(publishCheck.valid, false);
  assert.ok(publishCheck.errors.some((e) => /excerpt/i.test(e)));
  assert.ok(publishCheck.errors.some((e) => /category/i.test(e)));
  assert.ok(publishCheck.errors.some((e) => /content/i.test(e)));

  const badUrlDraft = {
    ...minimalDraft,
    featuredImageUrl: 'javascript:alert(1)',
  };
  assert.equal(validateBlogPostForAction(badUrlDraft, 'draft').valid, false);

  const validPublish = {
    ...minimalDraft,
    excerpt: 'Complete checklist for bleed, trim, and overprint checks.',
    category: 'Prepress',
    contentMarkdown: '## Checklist\n\nVerify 3mm bleed on all edges before export.',
    featuredImageUrl: 'https://gjafmjbsnkkoofxhybky.supabase.co/storage/v1/object/public/blog-media/check.png',
  };
  assert.equal(validateBlogPostForAction(validPublish, 'publish').valid, true);
});

test('renderSafeBlogMarkdown renders formatting cleanly and neutralizes HTML/XSS payloads', () => {
  const dangerous = [
    '## Vector Checklist',
    '### Subheading with *italic* and **bold**',
    '> Keep spot colors clean',
    '- First item with `inline_code`',
    '1. Step one with [Safe Link](https://pressreadyart.com/brief)',
    '2. Bad link [Click](javascript:alert(1)) and [Data](data:text/html,<script>1</script>)',
    '<script>alert("xss")</script><img src=x onerror=alert(2)>',
  ].join('\n\n');

  const html = renderSafeBlogMarkdown(dangerous);
  assert.match(html, /<h2[^>]*>Vector Checklist<\/h2>/);
  assert.match(html, /<h3[^>]*>Subheading with <em[^>]*>italic<\/em> and <strong[^>]*>bold<\/strong><\/h3>/);
  assert.match(html, /<blockquote[^>]*>Keep spot colors clean<\/blockquote>/);
  assert.match(html, /<ul[^>]*>.*<code[^>]*>inline_code<\/code>/s);
  assert.match(html, /href="https:\/\/pressreadyart\.com\/brief" target="_blank" rel="noopener noreferrer"/);
  assert.doesNotMatch(html, /<script/i);
  assert.doesNotMatch(html, /<img\b/i);
  assert.match(html, /&lt;script&gt;alert\(&quot;xss&quot;\)&lt;\/script&gt;/);
  assert.match(html, /&lt;img src=x onerror=alert\(2\)&gt;/);
  assert.doesNotMatch(html, /href="javascript:/i);
  assert.doesNotMatch(html, /href="data:/i);
  assert.equal(sanitizeBlogLinkUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeBlogLinkUrl('data:text/html,hi'), '');
  assert.equal(sanitizeBlogLinkUrl('/blog/prepress'), '/blog/prepress');
});

test('applyMarkdownToolbarAction handles all formatting toolbar buttons', () => {
  const bold = applyMarkdownToolbarAction('Hello world', 6, 11, 'bold');
  assert.equal(bold.nextValue, 'Hello **world**');

  const italic = applyMarkdownToolbarAction('Hello', 0, 5, 'italic');
  assert.equal(italic.nextValue, '*Hello*');

  const h2 = applyMarkdownToolbarAction('Intro', 0, 5, 'h2');
  assert.equal(h2.nextValue, '## Intro');

  const h3 = applyMarkdownToolbarAction('Sub', 0, 3, 'h3');
  assert.equal(h3.nextValue, '### Sub');

  const link = applyMarkdownToolbarAction('Read guide here', 5, 10, 'link', {
    label: 'guide',
    url: 'https://pressreadyart.com/blog',
  });
  assert.equal(link.nextValue, 'Read [guide](https://pressreadyart.com/blog) here');

  const ul = applyMarkdownToolbarAction('One\nTwo', 0, 7, 'ul');
  assert.equal(ul.nextValue, '- One\n- Two');

  const ol = applyMarkdownToolbarAction('One\nTwo', 0, 7, 'ol');
  assert.equal(ol.nextValue, '1. One\n2. Two');

  const quote = applyMarkdownToolbarAction('Tip', 0, 3, 'blockquote');
  assert.equal(quote.nextValue, '> Tip');

  const code = applyMarkdownToolbarAction('CMYK', 0, 4, 'code');
  assert.equal(code.nextValue, '`CMYK`');
});

test('dashboard stats, filtering, pagination, tags, and SERP preview behave accurately', () => {
  const posts: SupabaseBlogPost[] = [
    makePost({ id: '1', title: 'Alpha Guide', slug: 'alpha', status: 'published', category: 'Prepress', tags: ['featured', 'cmyk'] }),
    makePost({ id: '2', title: 'Beta Guide', slug: 'beta', status: 'draft', category: 'Packaging', tags: ['dieline'] }),
    makePost({ id: '3', title: 'Gamma Guide', slug: 'gamma', status: 'published', category: 'Packaging', tags: ['Featured', 'print'] }),
  ];

  const stats = computeBlogDashboardStats(posts);
  assert.deepEqual(stats, { total: 3, published: 2, draft: 1, featured: 2 });

  const filtered = filterAndPaginateBlogPosts(posts, {
    search: 'beta',
    status: 'all',
    category: 'all',
    page: 1,
    pageSize: 10,
  });
  assert.equal(filtered.totalFiltered, 1);
  assert.equal(filtered.items[0].id, '2');

  const publishedOnly = filterAndPaginateBlogPosts(posts, {
    search: '',
    status: 'published',
    category: 'Packaging',
    page: 1,
    pageSize: 10,
  });
  assert.equal(publishedOnly.totalFiltered, 1);
  assert.equal(publishedOnly.items[0].id, '3');

  const tags = syncFeaturedTag(parseTagsInput('dieline, prepress, Dieline'), true);
  assert.deepEqual(tags, ['featured', 'dieline', 'prepress']);

  const serp = buildSerpPreviewData({
    title: 'Fallback Title',
    slug: 'Prepress Checklist!',
    excerpt: 'Fallback excerpt text.',
    seoTitle: 'Custom SEO Title',
    seoDescription: '',
  });
  assert.equal(serp.displayTitle, 'Custom SEO Title');
  assert.equal(serp.displayDescription, 'Fallback excerpt text.');
  assert.equal(serp.canonicalUrl, 'https://pressreadyart.com/blog/prepress-checklist');
});

test('admin panel embeds Blog Management UI safely while protecting Orders, Auth, and Brief form', () => {
  const root = process.cwd();
  const adminHtml = fs.readFileSync(path.join(root, 'admin.html'), 'utf8');
  const controllerTs = fs.readFileSync(path.join(root, 'src/adminBlogController.ts'), 'utf8');
  const workflowTs = fs.readFileSync(path.join(root, 'src/supabaseWorkflow.ts'), 'utf8');
  const storageTs = fs.readFileSync(path.join(root, 'src/supabaseStorage.ts'), 'utf8');

  assert.match(adminHtml, /id="adminNavBlogBtn"/);
  assert.match(adminHtml, /id="adminBlogSection"/);
  assert.match(adminHtml, /id="blogKpiTotal"/);
  assert.match(adminHtml, /id="blogKpiPublished"/);
  assert.match(adminHtml, /id="blogKpiDraft"/);
  assert.match(adminHtml, /id="blogKpiFeatured"/);
  assert.match(adminHtml, /id="adminLoginForm"/);
  assert.match(adminHtml, /id="adminStatusForm"/);
  assert.match(adminHtml, /id="adminMessageForm"/);

  assert.match(workflowTs, /\.from\('blog_posts'\)/);
  assert.match(storageTs, /blog-media/);
  assert.doesNotMatch(controllerTs, /canonical_url|is_featured/);
});
