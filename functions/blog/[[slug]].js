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

function formatTimeElement(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return '<time datetime="' + escapeHtml(date.toISOString()) + '">' + escapeHtml(formatDate(value)) + '</time>';
}

function isSafeBlogLinkUrl(rawUrl) {
  const value = String(rawUrl || '').trim();
  if (!value || /[\u0000-\u001f\u007f]/.test(value)) return false;

  if (value.startsWith('/')) {
    if (value.startsWith('//') || value.includes('\\') || /%5c/i.test(value)) return false;
    try {
      return new URL(value, SITE_ORIGIN).origin === SITE_ORIGIN;
    } catch {
      return false;
    }
  }

  const lower = value.toLowerCase();
  if (lower.startsWith('mailto:')) {
    const recipient = value.slice(7).split('?')[0].trim();
    return Boolean(recipient) && !/\s/.test(recipient);
  }
  if (lower.startsWith('tel:')) {
    return /^[+0-9().\-\s]{3,}$/.test(value.slice(4).trim());
  }

  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function renderInlineMarkdown(value) {
  let text = escapeHtml(value);
  const codeTokens = [];

  text = text.replace(/\x60([^\x60]+)\x60/g, function (_match, code) {
    const index = codeTokens.push('<code>' + code + '</code>') - 1;
    return '@@CODE_' + index + '@@';
  });

  text = text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_match, label, url) {
    if (!isSafeBlogLinkUrl(url)) return label;
    const isExternal = /^https?:\/\//i.test(url);
    const attrs = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
    return '<a href="' + url + '"' + attrs + '>' + label + '</a>';
  });

  text = text.replace(/&lt;u&gt;([\s\S]+?)&lt;\/u&gt;/g, '<u>$1</u>');
  text = text.replace(/==([^=\n]+)==/g, '<mark>$1</mark>');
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

function splitMarkdownTableRow(line) {
  let value = String(line || '').trim();
  if (value.startsWith('|')) value = value.slice(1);
  if (value.endsWith('|')) value = value.slice(0, -1);

  const cells = [];
  let cell = '';
  for (let i = 0; i < value.length; i++) {
    const char = value[i];
    if (char === '\\' && value[i + 1] === '|') {
      cell += '|';
      i++;
      continue;
    }
    if (char === '|') {
      cells.push(cell.trim());
      cell = '';
      continue;
    }
    cell += char;
  }
  cells.push(cell.trim());
  return cells;
}
function isMarkdownTableSeparator(line) {
  const cells = splitMarkdownTableRow(line);
  return cells.length >= 2 && cells.every(function (cell) {
    return /^:?-{3,}:?$/.test(cell);
  });
}

function renderMarkdown(markdown) {
  const lines = String(markdown || '').replace(/\r\n?/g, '\n').split('\n');
  const output = [];
  let paragraph = [];
  let codeLines = [];
  let inCode = false;
  const listStack = [];

  function flushParagraph() {
    if (!paragraph.length) return;
    output.push('<p>' + paragraph.map(renderInlineMarkdown).join('<br>') + '</p>');
    paragraph = [];
  }

  function closeListLevel() {
    const current = listStack.pop();
    if (current) output.push('</li></' + current.type + '>');
  }

  function flushList() {
    while (listStack.length) closeListLevel();
  }

  function startList(indent, type) {
    flushParagraph();
    output.push('<' + type + '>');
    listStack.push({ indent: indent, type: type });
  }

  function addListItem(indent, type, content) {
    flushParagraph();

    if (!listStack.length) {
      startList(indent, type);
    } else {
      let current = listStack[listStack.length - 1];

      while (listStack.length && indent < current.indent) {
        closeListLevel();
        current = listStack[listStack.length - 1];
      }

      if (!listStack.length) {
        startList(indent, type);
      } else {
        current = listStack[listStack.length - 1];
        if (indent > current.indent) {
          output.push('<' + type + '>');
          listStack.push({ indent: indent, type: type });
        } else if (indent === current.indent && current.type !== type) {
          closeListLevel();
          current = listStack[listStack.length - 1];
          if (current && indent > current.indent) {
            output.push('<' + type + '>');
            listStack.push({ indent: indent, type: type });
          } else {
            startList(indent, type);
          }
        } else {
          output.push('</li>');
        }
      }
    }

    output.push('<li>' + renderInlineMarkdown(content));
  }

  function renderTable(startIndex) {
    const headers = splitMarkdownTableRow(lines[startIndex]);
    const parts = [
      '<table><thead><tr>' + headers.map(function (cell) {
        return '<th>' + renderInlineMarkdown(cell) + '</th>';
      }).join('') + '</tr></thead><tbody>'
    ];
    let index = startIndex + 2;

    while (index < lines.length && lines[index].trim() && lines[index].includes('|')) {
      const cells = splitMarkdownTableRow(lines[index]);
      while (cells.length < headers.length) cells.push('');
      parts.push('<tr>' + headers.map(function (_header, cellIndex) {
        return '<td>' + renderInlineMarkdown(cells[cellIndex] || '') + '</td>';
      }).join('') + '</tr>');
      index++;
    }

    parts.push('</tbody></table>');
    return { html: parts.join(''), nextIndex: index };
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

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

    if (i + 1 < lines.length && line.includes('|') && isMarkdownTableSeparator(lines[i + 1])) {
      flushParagraph();
      flushList();
      const table = renderTable(i);
      output.push(table.html);
      i = table.nextIndex - 1;
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.+)$/);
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

    const unordered = line.match(/^(\s*)[-*+]\s+(.+)$/);
    if (unordered) {
      addListItem(unordered[1].length, 'ul', unordered[2]);
      continue;
    }

    const ordered = line.match(/^(\s*)\d+[.)]\s+(.+)$/);
    if (ordered) {
      addListItem(ordered[1].length, 'ol', ordered[2]);
      continue;
    }

    const quote = line.match(/^\s*>\s?(.*)$/);
    if (quote) {
      flushParagraph();
      flushList();
      output.push('<blockquote><p>' + renderInlineMarkdown(quote[1]) + '</p></blockquote>');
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
  const image = safeImageUrl(meta.image) || (SITE_ORIGIN + '/assets/vector-engineering.png');
  const type = meta.type || 'website';
  const robots = meta.robots || 'index,follow,max-image-preview:large';
  const canonicalTag = meta.noCanonical ? '' : '<link rel="canonical" href="' + escapeHtml(canonical) + '">';
  const ld = jsonLd ? '<script type="application/ld+json">' + safeJson(jsonLd) + '</script>' : '';
  return [
    '<!doctype html><html lang="en"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>' + title + '</title>',
    '<meta name="description" content="' + description + '">',
    '<meta name="robots" content="' + escapeHtml(robots) + '">',
    canonicalTag,
    '<meta property="og:site_name" content="Press Ready Art"><meta property="og:type" content="' + type + '"><meta property="og:locale" content="en_US">',
    '<meta property="og:title" content="' + title + '"><meta property="og:description" content="' + description + '">',
    '<meta property="og:url" content="' + escapeHtml(canonical) + '"><meta property="og:image" content="' + escapeHtml(image) + '"><meta property="og:image:alt" content="Press Ready Art print-ready artwork and prepress resources">',
    '<meta name="twitter:card" content="summary_large_image"><meta name="twitter:url" content="' + escapeHtml(canonical) + '"><meta name="twitter:title" content="' + title + '">',
    '<meta name="twitter:description" content="' + description + '"><meta name="twitter:image" content="' + escapeHtml(image) + '"><meta name="twitter:image:alt" content="Press Ready Art print-ready artwork and prepress resources">',
    '<meta name="theme-color" content="#f7fbf9"><link rel="icon" type="image/png" sizes="48x48" href="/favicon-48x48.png"><link rel="icon" type="image/png" sizes="192x192" href="/favicon.png"><link rel="shortcut icon" href="/favicon.ico"><link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">',
    '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
    '<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">',
    ld, '<link rel="stylesheet" href="/blog.css">', '<link rel="stylesheet" href="/brand-system.css">', '</head><body>',
    '<header class="site-header"><div class="container nav">',
    '<a class="brand" href="/" aria-label="Press Ready Art home"><img src="/assets/Art%20Logo.svg" alt="Press Ready Art"></a>',
    '<nav class="nav-links" aria-label="Main navigation"><a href="/">Home</a><a href="/blog" aria-current="page">Blog</a><a class="nav-secondary" href="/#services">Services</a><a class="nav-cta" href="/brief.html">Submit a brief</a></nav>',
    '</div></header>',
    body,
    '<footer class="site-footer"><div class="container footer-inner"><span>© ' + new Date().getUTCFullYear() + ' Press Ready Art. Print-ready work, prepared with precision.</span>',
    '<div class="footer-links"><a href="/blog">Blog</a><a href="/#services">Services</a><a href="/brief.html">Submit a brief</a><a href="/privacy-policy">Privacy</a></div></div></footer>',
    '</body></html>'
  ].join('');
}

function renderBlogIndex(posts) {
  const cards = posts.map(function (post) {
    const url = '/blog/' + encodeURIComponent(post.slug);
    const image = safeImageUrl(post.featured_image_url);
    const media = image
      ? '<img class="card-image" src="' + escapeHtml(image) + '" alt="' + escapeHtml(post.title) + '" loading="lazy" decoding="async">'
      : '<div class="card-placeholder" aria-hidden="true"></div>';
    const timeMarkup = formatTimeElement(post.published_at);
    const dateMarkup = timeMarkup ? ' · ' + timeMarkup : '';
    return '<article class="card">' + media + '<div class="card-content">' +
      '<div class="meta">' + escapeHtml(post.category || 'Prepress') + dateMarkup + '</div>' +
      '<h2><a href="' + escapeHtml(url) + '">' + escapeHtml(post.title) + '</a></h2>' +
      '<p>' + escapeHtml(post.excerpt || post.seo_description || '') + '</p>' +
      '<a class="read-more" href="' + escapeHtml(url) + '">Read article →</a>' +
      '</div></article>';
  }).join('');

  const resourceIntro = '<section class="resource-intro" aria-label="Print production topics covered by Press Ready Art">' +
    '<h2>Explore print production topics</h2>' +
    '<p>Use these practical resources to prepare artwork for real production requirements. Each guide focuses on common prepress checks that help reduce file rejections, avoid preventable print defects, and deliver artwork in the formats suppliers need.</p>' +
    '<div class="resource-topics">' +
    '<article class="resource-topic"><h3>Vector tracing and artwork preparation</h3><p>Learn how to rebuild low-resolution logos and AI artwork, create clean vector paths, set final print dimensions, and prepare editable AI, EPS, SVG, and print-ready PDF files.</p><a class="read-more" href="/services/manual-vector-tracing">Explore manual vector tracing →</a></article>' +
    '<article class="resource-topic"><h3>CMYK, Pantone, and color separation</h3><p>Understand RGB-to-CMYK conversion, Pantone spot colors, screen-print separations, DTF artwork requirements, and practical color checks for commercial printing.</p><a class="read-more" href="/services/color-separation-prepress">Explore color separation services →</a></article>' +
    '<article class="resource-topic"><h3>Packaging dielines, bleed, and finishing</h3><p>Explore cut and fold lines, bleed, trim, safe areas, and finishing specifications so labels, cartons, boxes, and stickers match the printer’s approved production template.</p><a class="read-more" href="/services/packaging-dielines">Explore packaging prepress →</a></article>' +
    '</div></section>';

  const preflightChecklist = '<section class="preflight-checklist" id="preflight-checklist" aria-labelledby="preflight-checklist-heading">' +
    '<h2 id="preflight-checklist-heading">A practical preflight checklist before print</h2>' +
    '<p>Start with the receiving printer’s specifications rather than a generic export preset. A file prepared for offset packaging may need different settings from a screen-print separation, DTF transfer, or sublimation layout.</p>' +
    '<ol>' +
    '<li><strong>Confirm the print process.</strong> Record the method, substrate, ink system, and any RIP or supplier requirements before preparing the final file.</li>' +
    '<li><strong>Check final dimensions.</strong> Match the artwork or artboard to the finished size, placement, garment panel, or supplied packaging template.</li>' +
    '<li><strong>Review artwork structure.</strong> Inspect vector paths, fonts, linked images, transparency, and layers. Outline fonts only when the printer’s workflow requires it and keep an editable source copy.</li>' +
    '<li><strong>Set the correct colour plan.</strong> Use CMYK process colours or named spot inks as specified. Do not convert every file to CMYK automatically; some digital workflows require a different hand-off.</li>' +
    '<li><strong>Check production allowances.</strong> Confirm bleed, safe areas, cut and fold lines, trapping, underbase, and registration details where the process calls for them.</li>' +
    '<li><strong>Inspect the exported file.</strong> Reopen the final PDF or image, confirm its dimensions and separations, and check that the export matches the agreed deliverables.</li>' +
    '</ol>' +
    '<p class="preflight-links">Need a production file prepared by a specialist? See our <a href="/services/apparel-artwork">apparel artwork and seamless pattern service</a>, <a href="/services/manual-vector-tracing">manual vector tracing</a>, <a href="/services/color-separation-prepress">colour separation and print prepress</a>, or <a href="/services/packaging-dielines">packaging dieline preparation</a>.</p>' +
    '</section>';

  const body = '<main id="main-content" class="container">' +
    '<nav class="breadcrumbs" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">/</span><span aria-current="page">Blog</span></nav>' +
    '<section class="hero"><div class="eyebrow">Press Ready Art · Resource Library</div>' +
    '<h1>Print-Ready Artwork &amp; Prepress Guides</h1>' +
    '<p>Practical guides to print-ready artwork, manual vector tracing, CMYK and Pantone color separation, DTF printing, and packaging dielines—written for apparel brands, print shops, and packaging teams. Use the library to understand file requirements, review production checks, and prepare a clear hand-off to your printer.</p></section>' +
    resourceIntro +
    preflightChecklist +
    (posts.length
      ? '<section class="article-grid" aria-label="Published print production articles"><h2 class="visually-hidden">Latest print production articles</h2>' + cards + '</section>'
      : '<section class="empty-state"><strong>New articles are on the way.</strong><br>Our print production resource library is being prepared. Please check back soon.</section>') +
    '</main>';

  const blogUrl = SITE_ORIGIN + '/blog';
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': SITE_ORIGIN + '/#website',
        'url': SITE_ORIGIN + '/',
        'name': 'Press Ready Art'
      },
      {
        '@type': 'CollectionPage',
        '@id': blogUrl + '#webpage',
        'url': blogUrl,
        'name': 'Print-Ready Artwork & Prepress Guides | Press Ready Art',
        'description': 'Practical guides to print-ready artwork, manual vector tracing, CMYK and Pantone color separation, DTF printing, and packaging dielines.',
        'isPartOf': { '@id': SITE_ORIGIN + '/#website' },
        'mainEntity': { '@id': blogUrl + '#article-list' }
      },
      {
        '@type': 'ItemList',
        '@id': blogUrl + '#article-list',
        'name': 'Published print production articles',
        'numberOfItems': posts.length,
        'itemListOrder': 'https://schema.org/ItemListOrderDescending',
        'itemListElement': posts.map(function (post, index) {
          const articleUrl = blogUrl + '/' + encodeURIComponent(post.slug);
          return {
            '@type': 'ListItem',
            'position': index + 1,
            'item': {
              '@type': 'BlogPosting',
              '@id': articleUrl + '#article',
              'url': articleUrl,
              'headline': post.title,
              'description': post.seo_description || post.excerpt || ''
            }
          };
        })
      },
      {
        '@type': 'BreadcrumbList',
        'itemListElement': [
          { '@type': 'ListItem', 'position': 1, 'name': 'Home', 'item': SITE_ORIGIN + '/' },
          { '@type': 'ListItem', 'position': 2, 'name': 'Blog', 'item': blogUrl }
        ]
      }
    ]
  };

  return pageShell({
    title: 'Print-Ready Artwork & Prepress Guides | Press Ready Art',
    description: 'Explore practical guides on print-ready artwork, manual vector tracing, CMYK and Pantone color separation, DTF printing, and packaging dielines.',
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

  const articleUrl = SITE_ORIGIN + path;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BlogPosting',
        '@id': articleUrl + '#article',
        'url': articleUrl,
        'headline': post.title,
        'description': description,
        'image': image ? [image] : [SITE_ORIGIN + '/assets/vector-engineering.png'],
        'datePublished': post.published_at,
        'dateModified': post.updated_at || post.published_at,
        'mainEntityOfPage': { '@type': 'WebPage', '@id': articleUrl },
        'author': { '@type': 'Organization', 'name': 'Press Ready Art', 'url': SITE_ORIGIN },
        'publisher': {
          '@type': 'Organization',
          'name': 'Press Ready Art',
          'logo': { '@type': 'ImageObject', 'url': SITE_ORIGIN + '/assets/Art%20Logo.svg' }
        },
        'articleSection': post.category || 'Prepress',
        'keywords': tags.join(', ')
      },
      {
        '@type': 'BreadcrumbList',
        'itemListElement': [
          { '@type': 'ListItem', 'position': 1, 'name': 'Home', 'item': SITE_ORIGIN + '/' },
          { '@type': 'ListItem', 'position': 2, 'name': 'Blog', 'item': SITE_ORIGIN + '/blog' },
          { '@type': 'ListItem', 'position': 3, 'name': post.title, 'item': articleUrl }
        ]
      }
    ]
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
  return pageShell({
    title: title + ' | Press Ready Art',
    description: message,
    path: '/blog',
    robots: 'noindex,follow',
    noCanonical: true
  }, body, null);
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

  const requestUrl = new URL(request.url);
  const pathname = requestUrl.pathname;
  const rawSlug = context.params && context.params.slug;
  const slug = Array.isArray(rawSlug) ? rawSlug.join('/') : (rawSlug || '');
  if (pathname.length > 1 && pathname.endsWith('/')) {
    const canonicalUrl = SITE_ORIGIN + pathname.replace(/\/+$/, '') + requestUrl.search;
    return Response.redirect(canonicalUrl, 301);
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
