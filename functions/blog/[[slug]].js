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

const STYLES = [
  ':root{color-scheme:light;--ink:#032215;--green:#0b7a4b;--bright:#2cd48b;--line:#d4e6dc;--muted:#5b7468;--paper:#f7fbf9}',
  '*{box-sizing:border-box}',
  'html{scroll-behavior:smooth}',
  'body{margin:0;background:var(--paper);color:var(--ink);font-family:"Plus Jakarta Sans",Arial,sans-serif;line-height:1.65}',
  'a{color:inherit}',
  '.container{width:min(1120px,calc(100% - 40px));margin:0 auto}',
  '.site-header{position:sticky;top:0;z-index:10;background:rgba(247,251,249,.95);backdrop-filter:blur(16px);border-bottom:1px solid var(--line)}',
  '.nav{min-height:76px;display:flex;align-items:center;justify-content:space-between;gap:20px}',
  '.brand img{display:block;width:auto;height:52px;max-width:180px}',
  '.nav-links{display:flex;align-items:center;gap:26px;font-size:14px;font-weight:600;color:#3d5a4c}',
  '.nav-links a{text-decoration:none}.nav-links a:hover{color:var(--green)}',
  '.nav-cta{display:inline-flex;align-items:center;justify-content:center;border-radius:999px;background:var(--ink);color:white;padding:11px 18px;text-decoration:none;font-size:13px;font-weight:700}',
  '.hero{padding:76px 0 46px;max-width:780px}',
  '.eyebrow{font-size:11px;letter-spacing:.18em;text-transform:uppercase;font-weight:800;color:var(--green)}',
  'h1{font-size:clamp(36px,5vw,58px);line-height:1.08;letter-spacing:-.045em;margin:16px 0 18px}',
  '.hero p{color:var(--muted);font-size:17px;max-width:680px;margin:0}',
  '.article-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:22px;padding:8px 0 90px}',
  '.card{border:1px solid var(--line);border-radius:22px;overflow:hidden;background:white;display:flex;flex-direction:column;min-height:100%}',
  '.card-image{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;background:#e6f0ea}',
  '.card-placeholder{aspect-ratio:16/9;background:linear-gradient(135deg,#e8f7ee,#d7eee2)}',
  '.card-content{padding:22px;display:flex;flex-direction:column;flex:1}',
  '.meta{font-size:11px;color:var(--green);font-weight:800;text-transform:uppercase;letter-spacing:.09em}',
  '.card h2{font-size:19px;line-height:1.35;letter-spacing:-.025em;margin:12px 0 10px}',
  '.card h2 a{text-decoration:none}.card h2 a:hover{color:var(--green)}',
  '.card p{font-size:13px;color:var(--muted);margin:0 0 18px}',
  '.read-more{margin-top:auto;font-size:12px;font-weight:800;color:var(--green);text-decoration:none}',
  '.empty-state{padding:42px;border:1px dashed var(--line);border-radius:20px;color:var(--muted);background:white}',
  '.article-top{padding:58px 0 28px;max-width:850px}',
  '.back-link{display:inline-block;text-decoration:none;font-size:12px;font-weight:800;color:var(--green);margin-bottom:26px}',
  '.article-top h1{font-size:clamp(34px,5vw,54px)}',
  '.article-excerpt{font-size:18px;color:var(--muted);max-width:760px}',
  '.article-byline{display:flex;flex-wrap:wrap;gap:12px;font-size:12px;color:var(--muted);margin-top:24px}',
  '.cover-image{display:block;width:100%;max-height:560px;object-fit:cover;border-radius:24px;margin:12px 0 44px;background:#e6f0ea}',
  '.article-layout{display:grid;grid-template-columns:minmax(0,760px) 260px;gap:54px;align-items:start;padding-bottom:80px}',
  '.article-content{font-size:16px;color:#234536;overflow-wrap:anywhere}',
  '.article-content h1,.article-content h2,.article-content h3,.article-content h4{color:var(--ink);line-height:1.2;letter-spacing:-.03em;margin:38px 0 14px}',
  '.article-content h1{font-size:32px}.article-content h2{font-size:28px}.article-content h3{font-size:22px}.article-content h4{font-size:18px}',
  '.article-content p{margin:0 0 20px}.article-content ul,.article-content ol{padding-left:24px;margin:0 0 22px}',
  '.article-content li{padding-left:4px;margin:7px 0}.article-content a{color:var(--green);text-decoration:underline;text-underline-offset:3px}',
  '.article-content blockquote{border-left:3px solid var(--bright);padding:10px 18px;margin:26px 0;background:#effaf3;border-radius:0 12px 12px 0}',
  '.article-content code{background:#edf4ef;border:1px solid var(--line);border-radius:5px;padding:2px 5px;font-size:.9em}',
  '.article-content pre{background:#102c20;color:#e8fff1;padding:18px;border-radius:14px;overflow:auto;margin:24px 0}',
  '.article-content pre code{background:transparent;border:0;padding:0;color:inherit}',
  '.article-content hr{border:0;border-top:1px solid var(--line);margin:32px 0}',
  '.sidebar-card{position:sticky;top:105px;background:#eaf8ef;border:1px solid var(--line);border-radius:18px;padding:22px}',
  '.sidebar-card h2{font-size:18px;line-height:1.3;margin:0 0 10px}.sidebar-card p{font-size:13px;color:var(--muted)}',
  '.sidebar-card a{display:inline-flex;background:var(--ink);color:white;text-decoration:none;border-radius:999px;padding:10px 14px;font-size:12px;font-weight:800}',
  '.site-footer{border-top:1px solid var(--line);padding:28px 0;color:var(--muted);font-size:12px}',
  '.footer-inner{display:flex;justify-content:space-between;gap:18px;flex-wrap:wrap}.footer-links{display:flex;gap:18px;flex-wrap:wrap}.footer-links a{text-decoration:none}',
  '.not-found{padding:90px 0 110px;max-width:700px}.not-found p{color:var(--muted)}',
  '@media(max-width:850px){.article-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.article-layout{grid-template-columns:1fr;gap:26px}.sidebar-card{position:static}}',
  '@media(max-width:620px){.container{width:min(100% - 28px,1120px)}.nav{min-height:66px}.brand img{height:42px}.nav-links{gap:12px;font-size:12px}.nav-links .nav-secondary{display:none}.nav-cta{padding:9px 12px;font-size:11px}.hero{padding:54px 0 30px}.article-grid{grid-template-columns:1fr;gap:14px;padding-bottom:60px}.card-content{padding:18px}.article-top{padding:40px 0 22px}.article-excerpt{font-size:16px}.cover-image{border-radius:16px;margin-bottom:28px}}'
].join('\n');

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
    '<meta name="theme-color" content="#f7fbf9"><link rel="icon" href="/assets/fav-01.png">',
    '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
    '<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">',
    ld, '<style>' + STYLES + '</style></head><body>',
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

  const body = '<main class="container"><section class="hero"><div class="eyebrow">Press Ready Art · Resource Library</div>' +
    '<h1>Practical insights for print-ready work.</h1>' +
    '<p>Clear guidance on artwork preparation, vector cleanup, color separation, packaging dielines and commercial prepress—written for people who need files that are ready for production.</p></section>' +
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
