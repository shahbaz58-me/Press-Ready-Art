const SITE_ORIGIN = 'https://pressreadyart.com';
const DEFAULT_SUPABASE_URL = 'https://gjafmjbsnkkoofxhybky.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdqYWZtamJzbmtrb29meGh5Ymt5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMjczMjgsImV4cCI6MjExMTcwMzMyOH0.PCGIqdRXkyy85nAjLCBy1RKQ371fs2Nap-d24wLQPNg';
const PAGE_CACHE = 'public, max-age=0, s-maxage=60, stale-while-revalidate=300';

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJson(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

function safeImageUrl(value) {
  if (!value) return '';
  try {
    const url = new URL(value, SITE_ORIGIN);
    return url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

function formatDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC'
  }).format(date);
}

function renderInlineMarkdown(value) {
  let text = escapeHtml(value);
  const codeTokens = [];

  text = text.replace(/\x60([^\x60]+)\x60/g, function (_match, code) {
    const index = codeTokens.push('<code>' + code + '</code>') - 1;
    return '@@CODE_' + index + '@@';
  });
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, function (_match, label, url) {
    return '<a href="' + url + '" target="_blank" rel="noopener noreferrer">' + label + '</a>';
  });
  text = text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/__(.+?)__/g, '<strong>$1</strong>');
  text = text.replace(/\*(.+?)\*/g, '<em>$1</em>');
  text = text.replace(/_(.+?)_/g, '<em>$1</em>');
  text = text.replace(/~~(.+?)~~/g, '<del>$1</del>');
  text = text.replace(/@@CODE_(\d+)@@/g, function (_match, index) {
    return codeTokens[Number(index)] || '';
  });
  return text;
}

function renderMarkdown(markdown) {
  const lines = String(markdown || '').replace(/\r\n?/g, '\n').split('\n');
  const output = [];
  let paragraph = [];
  let listType = '';
  let codeLines = [];
  let inCode = false;

  function flushParagraph() {
    if (!paragraph.length) return;
    output.push('<p>' + paragraph.map(renderInlineMarkdown).join('<br>') + '</p>');
    paragraph = [];
  }

  function flushList() {
    if (!listType) return;
    output.push('</' + listType + '>');
    listType = '';
  }

  function startList(type) {
    if (listType === type) return;
    flushParagraph();
    flushList();
    listType = type;
    output.push('<' + type + '>');
  }

  for (const line of lines) {
    if (/^\s*\x60{3}/.test(line)) {
      flushParagraph();
      flushList();
      if (inCode) {
        output.push('<pre><code>' + escapeHtml(codeLines.join('\n')) + '</code></pre>');
        codeLines = [];
        inCode = false;
      } else {
        inCode = true;
      }
      continue;
    }

    if (inCode) {
      codeLines.push(line);
      continue;
    }

    if (!line.trim()) {
      flushParagraph();
      flushList();
      continue;
    }

    const heading = line.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      flushParagraph();
      flushList();
      const level = heading[1].length;
      output.push('<h' + level + '>' + renderInlineMarkdown(heading[2]) + '</h' + level + '>');
      continue;
    }

    if (/^([-*_])\1\1+\s*$/.test(line.trim())) {
      flushParagraph();
      flushList();
      output.push('<hr>');
      continue;
    }

    const unordered = line.match(/^\s*[-*+]\s+(.+)$/);
    if (unordered) {
      startList('ul');
      output.push('<li>' + renderInlineMarkdown(unordered[1]) + '</li>');
      continue;
    }

    const ordered = line.match(/^\s*\d+[.)]\s+(.+)$/);
    if (ordered) {
      startList('ol');
      output.push('<li>' + renderInlineMarkdown(ordered[1]) + '</li>');
      continue;
    }

    const quote = line.match(/^\s*>\s?(.*)$/);
    if (quote) {
      flushParagraph();
      flushList();
      output.push('<blockquote>' + renderInlineMarkdown(quote[1]) + '</blockquote>');
      continue;
    }

    flushList();
    paragraph.push(line);
  }

  flushParagraph();
  flushList();
  if (inCode) output.push('<pre><code>' + escapeHtml(codeLines.join('\n')) + '</code></pre>');
  return output.join('\n');
}

function getSupabaseConfig(env) {
  const url = String((env && (env.SUPABASE_URL || env.VITE_SUPABASE_URL)) || DEFAULT_SUPABASE_URL).replace(/\/+$/, '');
  const configuredKey = env && (env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY);
  const key = configuredKey || (url === DEFAULT_SUPABASE_URL ? DEFAULT_SUPABASE_ANON_KEY : '');
  if (!key) throw new Error('Blog data source is not configured.');
  return { url: url, key: key };
}

async function fetchPublishedPosts(env, slug) {
  const config = getSupabaseConfig(env);
  const url = new URL(config.url + '/rest/v1/blog_posts');
  url.searchParams.set('select', 'id,title,slug,excerpt,content_markdown,featured_image_url,category,tags,seo_title,seo_description,published_at,updated_at');
  url.searchParams.set('status', 'eq.published');
  url.searchParams.set('order', 'published_at.desc');
  url.searchParams.set('limit', slug ? '1' : '60');
  if (slug) url.searchParams.set('slug', 'eq.' + slug);

  const result = await fetch(url.toString(), {
    method: 'GET',
    headers: {
      apikey: config.key,
      Authorization: 'Bearer ' + config.key,
      Accept: 'application/json'
    }
  });
  if (!result.ok) throw new Error('Could not load published articles.');
  const posts = await result.json();
  return Array.isArray(posts) ? posts : [];
}



function pageShell(meta, body, jsonLd) {
  const title = escapeHtml(meta.title || 'Press Ready Art Blog');
  const description = escapeHtml(meta.description || 'Practical print production and prepress insights from Press Ready Art.');
  const canonical = SITE_ORIGIN + (meta.path || '/blog');
  const image = safeImageUrl(meta.image) || (SITE_ORIGIN + '/assets/hero-showcase-1.png');
  const type = meta.type || 'website';
  const ld = jsonLd ? '<script type="application/ld+json">' + safeJson(jsonLd) + '</script>' : '';
  return [
    '<!doctype html><html lang="en"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>' + title + '</title>',
    '<meta name="description" content="' + description + '">',
    '<meta name="robots" content="index,follow">',
    '<link rel="canonical" href="' + escapeHtml(canonical) + '">',
    '<meta property="og:site_name" content="Press Ready Art"><meta property="og:type" content="' + type + '">',
    '<meta property="og:title" content="' + title + '"><meta property="og:description" content="' + description + '">',
    '<meta property="og:url" content="' + escapeHtml(canonical) + '"><meta property="og:image" content="' + escapeHtml(image) + '">',
    '<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="' + title + '">',
    '<meta name="twitter:description" content="' + description + '"><meta name="twitter:image" content="' + escapeHtml(image) + '">',
    '<meta name="theme-color" content="#f7fbf9"><link rel="icon" type="image/png" href="/assets/public/assets/fav-01.png">',
    '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
    '<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">',
    ld, '<link rel="stylesheet" href="/blog.css">', '</head><body>',
    '<header class="site-header"><div class="container nav">',
    '<a class="brand" href="/" aria-label="Press Ready Art home"><img src="/assets/Art%20Logo.svg" alt="Press Ready Art"></a>',
    '<nav class="nav-links" aria-label="Main navigation"><a href="/">Home</a><a href="/blog" aria-current="page">Blog</a><a class="nav-secondary" href="/#services">Services</a><a class="nav-cta" href="/brief.html">Submit a brief</a></nav>',
    '</div></header>',
    body,
    '<footer class="site-footer"><div class="container footer-inner"><span>© ' + new Date().getUTCFullYear() + ' Press Ready Art. Print-ready work, prepared with precision.</span>',
    '<div class="footer-links"><a href="/blog">Blog</a><a href="/#services">Services</a><a href="/brief.html">Submit a brief</a><a href="/privacy-policy.html">Privacy</a></div></div></footer>',
    '</body></html>'
  ].join('');
}

function renderBlogIndex(posts) {
  const cards = posts.map(function (post) {
    const url = '/blog/' + encodeURIComponent(post.slug);
    const image = safeImageUrl(post.featured_image_url);
    const media = image
      ? '<img class="card-image" src="' + escapeHtml(image) + '" alt="' + escapeHtml(post.title) + '" loading="lazy">'
      : '<div class="card-placeholder" aria-hidden="true"></div>';
    return '<article class="card">' + media + '<div class="card-content">' +
      '<div class="meta">' + escapeHtml(post.category || 'Prepress') + (post.published_at ? ' · ' + escapeHtml(formatDate(post.published_at)) : '') + '</div>' +
      '<h2><a href="' + escapeHtml(url) + '">' + escapeHtml(post.title) + '</a></h2>' +
      '<p>' + escapeHtml(post.excerpt || post.seo_description || '') + '</p>' +
      '<a class="read-more" href="' + escapeHtml(url) + '">Read article →</a>' +
      '</div></article>';
  }).join('');

  const resourceIntro = '<section class="resource-intro" aria-label="Topics covered in the Press Ready Art resource library">' +
    '<h2>Practical production guidance, from artwork to press.</h2>' +
    '<p>Print files can look correct on screen and still fail during production. This resource library explains the checks that help prevent avoidable artwork, colour and finishing problems before a job reaches the printer. The guidance is written for apparel brands, print-on-demand sellers, screen printers, packaging teams and design studios that need dependable production files.</p>' +
    '<div class="resource-topics">' +
    '<article class="resource-topic"><h3>Vector artwork and file preparation</h3><p>Learn how to rebuild low-resolution artwork, prepare clean paths, set final dimensions and choose suitable AI, EPS, SVG or print-ready PDF formats.</p></article>' +
    '<article class="resource-topic"><h3>Colour separation and print methods</h3><p>Understand RGB-to-CMYK conversion, Pantone spot colours, screen-print separations, DTF artwork limits and the checks that keep printed colours predictable.</p></article>' +
    '<article class="resource-topic"><h3>Packaging, dielines and finishing</h3><p>Explore bleed, trim, folds, safe areas, cut lines and production specifications so labels, boxes, stickers and other printed pieces are prepared to the supplier’s requirements.</p></article>' +
    '</div></section>';
  const body = '<main class="container"><section class="hero"><div class="eyebrow">Press Ready Art · Resource Library</div>' +
    '<h1>Practical insights for print-ready work.</h1>' +
    '<p>Clear guidance on artwork preparation, vector cleanup, color separation, packaging dielines and commercial prepress—written for people who need files that are ready for production.</p></section>' +
    resourceIntro +
    (posts.length
      ? '<section class="article-grid" aria-label="Published articles">' + cards + '</section>'
      : '<section class="empty-state"><strong>New articles are on the way.</strong><br>Our resource library is being prepared. Please check back soon.</section>') +
    '</main>';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: 'Press Ready Art Blog',
    url: SITE_ORIGIN + '/blog',
    description: 'Practical print production and prepress insights.',
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: posts.map(function (post, index) {
        return {
          '@type': 'ListItem',
          position: index + 1,
          url: SITE_ORIGIN + '/blog/' + post.slug,
          name: post.title
        };
      })
    }
  };
  return pageShell({
    title: 'Prepress & Print Production Blog | Press Ready Art',
    description: 'Practical guides on print-ready artwork, vector tracing, color separation, DTF printing and packaging dielines.',
    path: '/blog'
  }, body, jsonLd);
}

function renderArticle(post) {
  const slug = encodeURIComponent(post.slug);
  const path = '/blog/' + slug;
  const title = post.seo_title || post.title;
  const description = post.seo_description || post.excerpt || 'Practical print production guidance from Press Ready Art.';
  const image = safeImageUrl(post.featured_image_url);
  const cover = image
    ? '<img class="cover-image" src="' + escapeHtml(image) + '" alt="' + escapeHtml(post.title) + '">'
    : '';
  const tags = Array.isArray(post.tags) ? post.tags.filter(Boolean).slice(0, 12) : [];
  const tagMarkup = tags.length
    ? '<div class="article-byline">' + tags.map(function (tag) { return '<span>#' + escapeHtml(tag) + '</span>'; }).join('') + '</div>'
    : '';
  const body = '<main class="container">' +
    '<section class="article-top"><a class="back-link" href="/blog">← All articles</a>' +
    '<div class="eyebrow">' + escapeHtml(post.category || 'Prepress') + '</div>' +
    '<h1>' + escapeHtml(post.title) + '</h1>' +
    (post.excerpt ? '<p class="article-excerpt">' + escapeHtml(post.excerpt) + '</p>' : '') +
    '<div class="article-byline"><span>Published ' + escapeHtml(formatDate(post.published_at)) + '</span>' +
    (post.updated_at ? '<span>Updated ' + escapeHtml(formatDate(post.updated_at)) + '</span>' : '') + '</div>' +
    tagMarkup + '</section>' +
    cover +
    '<div class="article-layout"><article class="article-content">' + renderMarkdown(post.content_markdown) + '</article>' +
    '<aside class="sidebar-card"><div class="eyebrow">Need production-ready artwork?</div><h2>Prepare your files before they reach the press.</h2>' +
    '<p>Get specialist help with vector reconstruction, color separations, packaging dielines and print production setup.</p><a href="/brief.html">Tell us about your project</a></aside></div>' +
    '</main>';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: description,
    image: image ? [image] : [SITE_ORIGIN + '/assets/hero-showcase-1.png'],
    datePublished: post.published_at,
    dateModified: post.updated_at || post.published_at,
    mainEntityOfPage: { '@type': 'WebPage', '@id': SITE_ORIGIN + path },
    author: { '@type': 'Organization', name: 'Press Ready Art', url: SITE_ORIGIN },
    publisher: {
      '@type': 'Organization',
      name: 'Press Ready Art',
      logo: { '@type': 'ImageObject', url: SITE_ORIGIN + '/assets/Art%20Logo.svg' }
    },
    articleSection: post.category || 'Prepress',
    keywords: tags.join(', ')
  };

  return pageShell({
    title: title + ' | Press Ready Art',
    description: description,
    path: path,
    image: image,
    type: 'article'
  }, body, jsonLd);
}

function errorPage(title, message) {
  const body = '<main class="container"><section class="not-found"><div class="eyebrow">Press Ready Art · Blog</div>' +
    '<h1>' + escapeHtml(title) + '</h1><p>' + escapeHtml(message) + '</p>' +
    '<a class="nav-cta" href="/blog">Back to the blog</a></section></main>';
  return pageShell({ title: title + ' | Press Ready Art', description: message, path: '/blog' }, body, null);
}

function htmlResponse(html, status, method) {
  return new Response(method === 'HEAD' ? null : html, {
    status: status || 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': PAGE_CACHE,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Frame-Options': 'SAMEORIGIN'
    }
  });
}

export async function onRequest(context) {
  const request = context.request;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  }

  const pathname = new URL(request.url).pathname;
  const rawSlug = context.params && context.params.slug;
  const slug = Array.isArray(rawSlug) ? rawSlug.join('/') : (rawSlug || '');
  if (pathname.endsWith('/') && pathname !== '/blog/') {
    return Response.redirect(SITE_ORIGIN + pathname.slice(0, -1), 301);
  }
  if (slug && (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.includes('/'))) {
    return htmlResponse(errorPage('Article not found', 'The requested article is not available.'), 404, request.method);
  }

  try {
    const posts = await fetchPublishedPosts(context.env, slug || undefined);
    if (!slug) {
      return htmlResponse(renderBlogIndex(posts), 200, request.method);
    }
    if (!posts.length) {
      return htmlResponse(errorPage('Article not found', 'The requested article is not available.'), 404, request.method);
    }
    return htmlResponse(renderArticle(posts[0]), 200, request.method);
  } catch {
    return htmlResponse(errorPage('Blog temporarily unavailable', 'Please try again shortly.'), 503, request.method);
  }
}
