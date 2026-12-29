const SITE_ORIGIN = 'https://pressreadyart.com';
const DEFAULT_SUPABASE_URL = 'https://gjafmjbsnkkoofxhybky.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdqYWZtamJzbmtrb29meGh5Ymt5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMjczMjgsImV4cCI6MjExMTcwMzMyOH0.PCGIqdRXkyy85nAjLCBy1RKQ371fs2Nap-d24wLQPNg';
const PAGE_CACHE = 'public, max-age=0, s-maxage=60, stale-while-revalidate=300';
const LEGACY_BLOG_REDIRECTS = Object.freeze({
  'fast-print-ready-design-partner-pod-brands': 'prepress-and-vector-design-service-for-pod-sellers',
  'why-ai-generated-packaging-designs-get-rejected-by-printers': 'ai-packaging-design-print-ready-files',
  'paper-bag-dieline-setup-guide': 'paper-bag-dieline-setup-print-ready-guide',
  'why-your-ai-generated-packaging-design-won-t-print-and-who-can-actually-fix-it': 'ai-packaging-design-print-ready-files',
  'convert-ai-packaging-design-to-print-ready-dieline': 'ai-packaging-design-print-ready-files',
  'paper-bag-dieline-setup-and-how-to-prepare-print-ready-packaging-files-without-press-delays': 'paper-bag-dieline-setup-print-ready-guide'
});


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
    if (parsed.hostname.toLowerCase() === 'admin.pressreadyart.com') {
      return false;
    }
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function applyInlineFormatting(text) {
  let out = text;
  out = out.replace(/&lt;u&gt;([\s\S]+?)&lt;\/u&gt;/g, '<u>$1</u>');
  out = out.replace(/==([^=\n]+)==/g, '<mark>$1</mark>');
  out = out.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[\s(>])__([^_\n]+?)__(?=$|[\s).,!?:;<])/g, '$1<strong>$2</strong>');
  out = out.replace(/\*(.+?)\*/g, '<em>$1</em>');
  out = out.replace(/(^|[\s(>])_([^_\n]+?)_(?=$|[\s).,!?:;<])/g, '$1<em>$2</em>');
  out = out.replace(/~~(.+?)~~/g, '<del>$1</del>');
  return out;
}

function renderInlineMarkdown(value) {
  let text = escapeHtml(String(value == null ? '' : value).replace(/\u0000/g, ''));
  const codeTokens = [];
  const linkTokens = [];

  text = text.replace(/\x60([^\x60\n]+)\x60/g, function (_match, code) {
    const index = codeTokens.push('<code>' + code + '</code>') - 1;
    return '\u0000CODE' + index + '\u0000';
  });

  text = text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_match, label, url) {
    const formattedLabel = applyInlineFormatting(label);
    let replacement = formattedLabel;
    if (isSafeBlogLinkUrl(url)) {
      const isExternal = /^https?:\/\//i.test(url);
      const attrs = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
      replacement = '<a href="' + url + '"' + attrs + '>' + formattedLabel + '</a>';
    }
    const index = linkTokens.push(replacement) - 1;
    return '\u0000LINK' + index + '\u0000';
  });

  text = applyInlineFormatting(text);

  text = text.replace(/\u0000LINK(\d+)\u0000/g, function (_match, index) {
    return linkTokens[Number(index)] || '';
  });
  text = text.replace(/\u0000CODE(\d+)\u0000/g, function (_match, index) {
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

function renderMarkdown(markdown, options) {
  const demoteH1 = Boolean(options && options.demoteH1);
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
      const rawLevel = heading[1].length;
      const level = demoteH1 && rawLevel === 1 ? 2 : rawLevel;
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

const POD_CHECKLIST_MARKDOWN = [
  'Uploading raw mockups or low-resolution AI images straight to Printful, Printify, or Etsy is the fastest way to get rejected artwork, muddy prints, or haloed backgrounds around your design. This practical prepress checklist walks through every file setting you should verify before publishing a print-on-demand listing.',
  '',
  '## 1. Lock Dimensions and True 300 DPI Before Designing',
  '',
  'Print-on-demand providers print from the physical pixel dimensions inside your file, not from a resized preview thumbnail.',
  '',
  '- **Apparel (DTG/DTF):** Match the exact print-area canvas at **300 DPI** (for example, `4500 x 5400 px` for a `15 x 18 in` standard adult front print).',
  '- **Wall Art & Posters:** Build each aspect ratio separately (`2:3`, `3:4`, `4:5`, `ISO A-series`) at 300 DPI instead of cropping one master JPEG.',
  '- **Mugs, Tumblers & Cases:** Use the provider template dimensions including bleed and seam wrap zones so text never wraps off an edge.',
  '- **Avoid fake upscaling:** Stretching a `1000 px` PNG inside Photoshop to `4500 px` softens edges and creates stair-stepping on curves and typography.',
  '',
  '## 2. Clean Transparent Alpha Edges (No White Halos)',
  '',
  'Most dark-garment printing defects come from semi-transparent anti-aliased fringe pixels left behind by automated background removers.',
  '',
  '- Export apparel graphics as **PNG-24 with a transparent background** and inspect them on a solid dark layer (`#111111`) at **200% zoom**.',
  '- Remove stray 1–5% opacity dust pixels, faint glow rings, and soft brush fades that trigger unintended white underbase ink.',
  '- Keep fine standalone lines thick enough to cure and wash cleanly—typically at least `0.04 in` (roughly `12 px` at 300 DPI) on dark shirts.',
  '',
  '## 3. Match Color Mode to Your Provider Spec',
  '',
  'POD fulfillment networks differ from traditional offset presses—sending the wrong color profile can flatten bright colors.',
  '',
  '- **Printful & Printify DTG:** Submit files in **sRGB** (embedded IEC61966-2.1 profile). Their RIP converts sRGB into printer ink channels automatically.',
  '- **Sublimation, Cut-and-Sew & Screen Transfers:** Check whether the factory asks for **CMYK**, **Pantone spot references**, or vector PDF/AI master files.',
  '- **Test extremes:** Neon greens, electric blues, and saturated magentas often shift on cotton; review soft proofs before ordering bulk samples.',
  '',
  '## 4. Convert AI Art and Soft Logos to Clean Vector Paths',
  '',
  'AI generators produce attractive concepts, yet they routinely leave fuzzy edges, inconsistent letterforms, warped geometry, and baked-in paper textures. Redrawing core shapes with manual Bezier paths gives you:',
  '',
  '- Infinite scalability across stickers, hoodies, tote bags, and poster sets without quality loss.',
  '- Crisp edges ready for DTF, screen printing, embroidery digitization, and vinyl cutting.',
  '- Organized color layers so you can spin out seasonal colorways in minutes.',
  '',
  'If you need clean Bezier redraws from a rough sketch or AI draft, see our [manual vector tracing service](/services/manual-vector-tracing). For packaging or branded mailers alongside your merch, check our guides on [AI packaging design to print-ready files](/blog/ai-packaging-design-print-ready-files) and [paper bag dieline setup](/blog/paper-bag-dieline-setup-print-ready-guide).',
  '',
  '## 5. Final Pre-Upload Spec Table',
  '',
  '| Check | Recommended Target | Why It Matters |',
  '| --- | --- | --- |',
  '| Resolution | 300 DPI at full print size | Prevents jagged curves and blurry lettering |',
  '| Format | Transparent PNG-24 (DTG/DTF) or PDF/AI/SVG (Vector) | Preserves clean edges and scalability |',
  '| Color Profile | sRGB for most POD; CMYK/Spot only if specified | Keeps skin tones and brand colors predictable |',
  '| Background | Zero semi-transparent halo pixels on `#111111` | Avoids white ink fringe on dark fabrics |',
  '| Text & Strokes | Live text outlined; safe thickness verified | Prevents missing fonts and broken thin lines |',
  '| Templates | Provider-matched bleed and safe-zone guides | Stops cropped seams on mugs, cases, and AOP |',
  '',
  '## When to Hand Off Prepress Preparation',
  '',
  'If you launch dozens of SKUs each month or keep running into Printful/Printify upload warnings, outsourcing cleanup saves hours of sample reprints. Our dedicated [POD prepress and vector design service](/services/pod-prepress-vector-design) handles 300 DPI PNG prep, transparent edge cleanup, multi-size resizes, and manual vector reconstruction with fixed quotes in 1 hour and standard 12-hour turnaround. Expanding into wholesale garments or all-over-print collections? Explore our [screen printing color separations](/services/color-separations), [apparel artwork & AOP prep](/services/apparel-artwork), or browse [all prepress services](/services/).',
  '',
  'Have a batch of artwork to check? You can [submit your order directly](/#order-form) or [request a print-ready quote](/contact) with your provider templates.'
].join('\n');

const EDITORIAL_SEO_OVERRIDES = {
  'prepress-and-vector-design-service-for-pod-sellers': {
    title: 'How to Prepare POD Files for Printful & Printify: Prepress Checklist',
    seo_title: 'How to Prepare POD Files for Printful & Printify',
    seo_description: 'Step-by-step checklist for preparing POD artwork for Printful and Printify. Fix 300 DPI sizing, sRGB color, transparency, and AI art before uploading.',
    excerpt: 'A practical prepress checklist for preparing artwork for Printful, Printify, and Etsy—covering 300 DPI PNG specs, transparent edges, AI image cleanup, and bleed.',
    content_markdown: POD_CHECKLIST_MARKDOWN,
    hide_cover_banner: true
  },
  'why-white-halos-appear-in-dtf-prints': {
    seo_title: 'Why White Halos Appear in DTF Prints'
  }
};

function stripAdminReferences(value) {
  if (!value) return value;
  return String(value)
    .replace(/\[([^\]]+)\]\(https?:\/\/admin\.pressreadyart\.com[^)]*\)/gi, '$1')
    .replace(/https?:\/\/admin\.pressreadyart\.com[^\s)"']*/gi, '')
    .replace(/\badmin\.pressreadyart\.com\b/gi, '');
}

function applyEditorialSeoOverride(post) {
  if (!post || !post.slug) return post;
  const override = EDITORIAL_SEO_OVERRIDES[String(post.slug).trim().toLowerCase()];
  const merged = override ? { ...post, ...override } : { ...post };
  if (merged.content_markdown) {
    merged.content_markdown = stripAdminReferences(merged.content_markdown);
  }
  if (merged.excerpt) {
    merged.excerpt = stripAdminReferences(merged.excerpt);
  }
  return merged;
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
  return Array.isArray(posts) ? posts.map(applyEditorialSeoOverride) : [];
}



const BLOG_PAGE_SIZE = 9;
const BLOG_TOPICS = [
  {
    id: 'vector-tracing',
    label: 'Vector Tracing & Artwork Preparation',
    serviceHref: '/services/manual-vector-tracing',
    serviceLabel: 'Manual Vector Tracing',
    terms: ['vector', 'tracing', 'artwork preparation', 'ai packaging', 'eps', 'svg']
  },
  {
    id: 'color-separation',
    label: 'Color Separation & Prepress',
    serviceHref: '/services/color-separations',
    serviceLabel: 'Color Separations & Prepress',
    terms: ['color', 'cmyk', 'pantone', 'separation', 'overprint', 'spot', 'underbase', 'prepress']
  },
  {
    id: 'packaging-dielines',
    label: 'Packaging Design & Dieline Prepress',
    serviceHref: '/services/custom-packaging-dieline-design',
    serviceLabel: 'Packaging Design',
    terms: ['packaging', 'dieline', 'paper bag', 'paper-bag', 'bleed', 'box', 'carton', 'gusset', 'glue']
  },
  {
    id: 'apparel-dtf',
    label: 'Apparel Graphics & DTF Printing',
    serviceHref: '/services/apparel-artwork',
    serviceLabel: 'Apparel & Merch Artwork',
    terms: ['dtf', 'apparel', 't shirt', 't-shirt', 'transparent png', 'pattern', 'sublimation', 'transfer']
  }
];

function pageShell(meta, body, jsonLd, extraScripts) {
  const title = escapeHtml(meta.title || 'Press Ready Art Blog');
  const description = escapeHtml(meta.description || 'Practical print production and prepress insights from Press Ready Art.');
  const canonical = SITE_ORIGIN + (meta.path || '/blog');
  const image = safeImageUrl(meta.image) || (SITE_ORIGIN + '/assets/brand/vector-engineering.png');
  const type = meta.type || 'website';
  const robots = meta.robots || 'index,follow,max-image-preview:large';
  const canonicalTag = meta.noCanonical ? '' : '<link rel="canonical" href="' + escapeHtml(canonical) + '">';
  const ld = jsonLd ? '<script type="application/ld+json">' + safeJson(jsonLd) + '</script>' : '';
  const isBlogIndex = meta.path === '/blog' || String(meta.path || '').startsWith('/blog?page=');
  const currentYear = new Date().getUTCFullYear();

  const navHeader = [
    '<header class="site-header"><div class="container nav">',
    '<a class="brand" href="/" aria-label="Press Ready Art Home"><img class="pra-site-logo" src="/assets/brand/Art%20Logo.svg" alt="Press Ready Art logo" width="196" height="52" loading="eager" decoding="async"></a>',
    '<nav class="nav-links" aria-label="Primary Navigation">',
    '<a href="/">Home</a>',
    '<div class="nav-dropdown-wrap" data-blog-dropdown>',
    '<button type="button" id="blogServicesBtn" class="nav-dropdown-btn" aria-haspopup="true" aria-expanded="false" aria-controls="blogServicesMenu"><span>Services</span><i class="fa-solid fa-chevron-down nav-dropdown-chevron" aria-hidden="true"></i></button>',
    '<div id="blogServicesMenu" class="nav-dropdown-menu" role="menu" aria-labelledby="blogServicesBtn">',
    '<a role="menuitem" href="/services/"><span class="nav-dd-icon" aria-hidden="true"><i class="fa-solid fa-layer-group"></i></span><span class="nav-dd-copy"><span class="nav-dropdown-title">All Services</span><span class="nav-dropdown-desc">Browse all five prepress production departments</span></span></a>',
    '<a role="menuitem" href="/services/manual-vector-tracing"><span class="nav-dd-icon" aria-hidden="true"><i class="fa-solid fa-bezier-curve"></i></span><span class="nav-dd-copy"><span class="nav-dropdown-title">Manual Vector Tracing</span><span class="nav-dropdown-desc">Clean Bezier redraws, logo cleanup &amp; laser/vinyl cut paths</span></span></a>',
    '<a role="menuitem" href="/services/color-separations"><span class="nav-dd-icon" aria-hidden="true"><i class="fa-solid fa-palette"></i></span><span class="nav-dd-copy"><span class="nav-dropdown-title">Color Separations &amp; Prepress</span><span class="nav-dropdown-desc">Spot Pantone, simulated process, CMYK &amp; halftones</span></span></a>',
    '<a role="menuitem" href="/services/custom-packaging-dieline-design"><span class="nav-dd-icon" aria-hidden="true"><i class="fa-solid fa-box-open"></i></span><span class="nav-dd-copy"><span class="nav-dropdown-title">Packaging Design</span><span class="nav-dropdown-desc">Folding cartons, labels, pouches &amp; custom CAD dielines</span></span></a>',
    '<a role="menuitem" href="/services/apparel-artwork"><span class="nav-dd-icon" aria-hidden="true"><i class="fa-solid fa-shirt"></i></span><span class="nav-dd-copy"><span class="nav-dropdown-title">Apparel &amp; Merch Artwork</span><span class="nav-dropdown-desc">Garment graphics, seamless repeat patterns &amp; sublimation AOP</span></span></a>',
    '<a role="menuitem" href="/services/pod-prepress-vector-design"><span class="nav-dd-icon" aria-hidden="true"><i class="fa-solid fa-cubes"></i></span><span class="nav-dd-copy"><span class="nav-dropdown-title">POD Prepress &amp; Vector Design</span><span class="nav-dropdown-desc">Etsy, Shopify, Printify &amp; Printful 300 DPI file compliance</span></span></a>',
    '</div></div>',
    '<a href="/packages">Packages</a>',
    '<a href="/about">About</a>',
    '<a href="/blog"' + (isBlogIndex ? ' aria-current="page"' : '') + '>Blog</a>',
    '<a href="/contact">Contact</a>',
    '</nav>',
    '<div class="header-actions">',
    '<a class="nav-order-link" href="/your-order"><i class="fa-regular fa-folder-open nav-order-icon" aria-hidden="true"></i><span>Your Order</span></a>',
    '<a class="nav-cta" href="/#order-form">Order Now</a>',
    '<button type="button" id="blogMobileMenuBtn" class="mobile-menu-btn" aria-label="Toggle navigation menu" aria-expanded="false" aria-controls="blogMobileDrawer"><i class="fa-solid fa-bars" aria-hidden="true"></i></button>',
    '</div>',
    '</div>',
    '<div id="blogMobileDrawer" class="mobile-drawer">',
    '<nav class="mobile-drawer-nav" aria-label="Mobile Navigation">',
    '<a class="mobile-drawer-link" href="/">Home</a>',
    '<button type="button" id="blogMobileServicesBtn" class="mobile-services-toggle" aria-expanded="false" aria-controls="blogMobileServicesMenu"><span>Services</span><i class="fa-solid fa-chevron-down nav-dropdown-chevron" aria-hidden="true"></i></button>',
    '<div id="blogMobileServicesMenu" class="mobile-services-submenu">',
    '<a href="/services/">All Services</a>',
    '<a href="/services/manual-vector-tracing">Manual Vector Tracing</a>',
    '<a href="/services/color-separations">Color Separations &amp; Prepress</a>',
    '<a href="/services/custom-packaging-dieline-design">Packaging Design</a>',
    '<a href="/services/apparel-artwork">Apparel &amp; Merch Artwork</a>',
    '<a href="/services/pod-prepress-vector-design">POD Prepress &amp; Vector Design</a>',
    '</div>',
    '<a class="mobile-drawer-link" href="/packages">Packages</a>',
    '<a class="mobile-drawer-link" href="/about">About</a>',
    '<a class="mobile-drawer-link" href="/blog"' + (isBlogIndex ? ' aria-current="page"' : '') + '>Blog</a>',
    '<a class="mobile-drawer-link" href="/contact">Contact</a>',
    '<a class="mobile-drawer-link" href="/your-order">Your Order</a>',
    '<a class="nav-cta mobile-drawer-cta" href="/#order-form">Order Now</a>',
    '</nav></div>',
    '</header>'
  ].join('');

  const footer = [
    '<footer class="site-footer"><div class="container">',
    '<div class="footer-grid">',
    '<div class="footer-brand">',
    '<a href="/" aria-label="Press Ready Art Home"><img class="pra-site-logo" src="/assets/brand/Art%20Logo.svg" alt="Press Ready Art" loading="lazy" decoding="async" width="196" height="52"></a>',
    '<p class="footer-lead">Specialist B2B prepress &amp; vector art department · Est. 2022.</p>',
    '<p class="footer-sub">Global Remote Studio · Overlapping EST / PST business hours.</p>',
    '</div>',
    '<div><h2>Services</h2><ul>',
    '<li><a href="/services/">All Services</a></li>',
    '<li><a href="/services/manual-vector-tracing">Manual Vector Tracing</a></li>',
    '<li><a href="/services/color-separations">Color Separations &amp; Prepress</a></li>',
    '<li><a href="/services/custom-packaging-dieline-design">Packaging Design</a></li>',
    '<li><a href="/services/apparel-artwork">Apparel &amp; Merch Artwork</a></li>',
    '<li><a href="/services/pod-prepress-vector-design">POD Prepress &amp; Vector Design</a></li>',
    '</ul></div>',
    '<div><h2>Studio</h2><ul>',
    '<li><a href="/about">About &amp; Standards</a></li>',
    '<li><a href="/#how-it-works">How It Works</a></li>',
    '<li><a href="/packages">Monthly Packages</a></li>',
    '<li><a href="/blog">Prepress Blog</a></li>',
    '<li><a href="/contact">Contact</a></li>',
    '<li><a href="/#faqs">FAQs</a></li>',
    '</ul></div>',
    '<div><h2>Turnaround &amp; Billing</h2><ul>',
    '<li>Quotes in 1 Hour · Standard 12-Hour Turnaround</li>',
    '<li>Invoices &amp; Secure Payment Links (Payoneer / Stripe / PayPal) sent after quote approval.</li>',
    '<li>Strict NDA &amp; White-Label Confidentiality</li>',
    '<li>5 Production Formats Included</li>',
    '</ul></div>',
    '<div><h2>Client Portal</h2>',
    '<p class="footer-portal-text">Submit specs, approve proofs, and download deliverables inside <a href="/your-order">Your Order</a>.</p>',
    '<a class="footer-action" href="/#order-form">Submit Order</a>',
    '</div>',
    '</div>',
    '<div class="footer-bottom">',
    '<span>&copy; ' + currentYear + ' Press Ready Art. All rights reserved.</span>',
    '<div class="footer-links">',
    '<a href="/your-order">Your Order</a>',
    '<a href="/privacy-policy">Privacy Policy</a>',
    '<a href="/terms-of-service">Terms of Service</a>',
    '<a href="/de/" lang="de-DE" hreflang="de-DE" class="footer-lang-link">Deutsch (DE)</a>',
    '<a href="#top">Back to top</a>',
    '</div>',
    '</div>',
    '</div></footer>'
  ].join('');

  const navScript = [
    '<script>',
    '(function(){',
    'var wrap=document.querySelector("[data-blog-dropdown]");',
    'var btn=document.getElementById("blogServicesBtn");',
    'var menu=document.getElementById("blogServicesMenu");',
    'if(wrap&&btn&&menu){',
    'function setOpen(o){menu.classList.toggle("is-open",o);btn.setAttribute("aria-expanded",o?"true":"false");}',
    'btn.addEventListener("click",function(e){e.preventDefault();e.stopPropagation();setOpen(!menu.classList.contains("is-open"));});',
    'document.addEventListener("click",function(e){if(!wrap.contains(e.target))setOpen(false);});',
    'document.addEventListener("keydown",function(e){if(e.key==="Escape"){setOpen(false);}});',
    '}',
    'var mBtn=document.getElementById("blogMobileMenuBtn");',
    'var mDrawer=document.getElementById("blogMobileDrawer");',
    'if(mBtn&&mDrawer){',
    'mBtn.addEventListener("click",function(){var o=mDrawer.classList.toggle("is-open");mBtn.setAttribute("aria-expanded",o?"true":"false");});',
    '}',
    'var sBtn=document.getElementById("blogMobileServicesBtn");',
    'var sMenu=document.getElementById("blogMobileServicesMenu");',
    'if(sBtn&&sMenu){',
    'sBtn.addEventListener("click",function(){var o=sMenu.classList.toggle("is-open");sBtn.setAttribute("aria-expanded",o?"true":"false");});',
    '}',
    '})();',
    '</script>'
  ].join('');

  const imageAlt = escapeHtml(meta.imageAlt || 'Press Ready Art print-ready artwork and prepress resources');
  const articleMeta = type === 'article'
    ? (meta.publishedTime ? '<meta property="article:published_time" content="' + escapeHtml(meta.publishedTime) + '">' : '') +
      (meta.modifiedTime ? '<meta property="article:modified_time" content="' + escapeHtml(meta.modifiedTime) + '">' : '')
    : '';
  return [
    '<!doctype html><html lang="en" data-pra-public="true"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>' + title + '</title>',
    '<meta name="description" content="' + description + '">',
    '<meta name="robots" content="' + escapeHtml(robots) + '">',
    canonicalTag,
    '<meta property="og:site_name" content="Press Ready Art"><meta property="og:type" content="' + type + '"><meta property="og:locale" content="en_US">',
    '<meta property="og:title" content="' + title + '"><meta property="og:description" content="' + description + '">',
    '<meta property="og:url" content="' + escapeHtml(canonical) + '"><meta property="og:image" content="' + escapeHtml(image) + '"><meta property="og:image:alt" content="' + imageAlt + '">',
    articleMeta,
    '<meta name="twitter:card" content="summary_large_image"><meta name="twitter:url" content="' + escapeHtml(canonical) + '"><meta name="twitter:title" content="' + title + '">',
    '<meta name="twitter:description" content="' + description + '"><meta name="twitter:image" content="' + escapeHtml(image) + '"><meta name="twitter:image:alt" content="' + imageAlt + '">',
    '<meta name="theme-color" content="#FFFFFF"><link rel="icon" type="image/png" sizes="48x48" href="/favicon-48x48.png"><link rel="icon" type="image/png" sizes="192x192" href="/favicon.png"><link rel="shortcut icon" href="/favicon.ico"><link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">',
    '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
    '<link rel="preload" as="style" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap">',
    '<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">',
    '<link rel="preload" as="style" href="/blog.css?v=2">',
    '<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css" media="print" onload="this.media=\'all\'">',
    '<noscript><link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css"></noscript>',
    ld, '<link rel="stylesheet" href="/blog.css?v=2">', '<link rel="stylesheet" href="/brand-system.css">', '</head><body id="top">',
    navHeader,
    body,
    footer,
    navScript,
    extraScripts || '',
    '</body></html>'
  ].join('');
}

function postMatchesTopic(post, topicId) {
  if (!topicId) return true;
  const topic = BLOG_TOPICS.find(function (t) { return t.id === topicId; });
  if (!topic) return true;
  const tagsText = Array.isArray(post.tags) ? post.tags.join(' ') : '';
  const haystack = [post.title, post.slug, post.category || '', post.excerpt || '', post.seo_description || '', tagsText].join(' ').toLowerCase();
  return topic.terms.some(function (term) { return haystack.includes(term); });
}

function buildBlogFilterHref(opts) {
  const params = new URLSearchParams();
  if (opts.q) params.set('q', opts.q);
  if (opts.category) params.set('category', opts.category);
  if (opts.topic) params.set('topic', opts.topic);
  if (opts.page && opts.page > 1) params.set('page', String(opts.page));
  const qs = params.toString();
  return '/blog' + (qs ? '?' + qs : '');
}

function renderBlogCard(post, index) {
  const url = '/blog/' + encodeURIComponent(post.slug);
  const image = safeImageUrl(post.featured_image_url);
  const loadingAttr = index < 3 ? 'eager' : 'lazy';
  const media = image
    ? '<a class="card-media-link" href="' + escapeHtml(url) + '" tabindex="-1" aria-hidden="true"><img class="card-image" src="' + escapeHtml(image) + '" alt="' + escapeHtml(post.title) + '" loading="' + loadingAttr + '" decoding="async" width="640" height="400"></a>'
    : '<a class="card-media-link" href="' + escapeHtml(url) + '" tabindex="-1" aria-hidden="true"><div class="card-placeholder"></div></a>';
  const timeMarkup = formatTimeElement(post.published_at);
  const dateMarkup = timeMarkup ? '<span aria-hidden="true">·</span>' + timeMarkup : '';
  const excerptText = post.excerpt || post.seo_description || '';
  return '<article class="card">' + media + '<div class="card-content">' +
    '<div class="meta"><span class="meta-category">' + escapeHtml(post.category || 'Prepress') + '</span>' + dateMarkup + '</div>' +
    '<h3><a href="' + escapeHtml(url) + '">' + escapeHtml(post.title) + '</a></h3>' +
    '<p>' + escapeHtml(excerptText) + '</p>' +
    '<a class="read-more" href="' + escapeHtml(url) + '">Read Article <span aria-hidden="true">→</span></a>' +
    '</div></article>';
}

function renderBlogIndex(posts, requestUrl) {
  const searchParams = requestUrl ? requestUrl.searchParams : new URLSearchParams();
  const activeQuery = String(searchParams.get('q') || '').trim();
  const activeCategory = String(searchParams.get('category') || '').trim();
  const activeTopic = String(searchParams.get('topic') || '').trim();
  const parsedPage = parseInt(String(searchParams.get('page') || '1'), 10);

  const categories = Array.from(new Set(
    posts.map(function (p) { return String(p.category || '').trim(); }).filter(Boolean)
  )).sort();

  const filteredPosts = posts.filter(function (post) {
    if (activeCategory && String(post.category || '').trim().toLowerCase() !== activeCategory.toLowerCase()) {
      return false;
    }
    if (activeTopic && !postMatchesTopic(post, activeTopic)) {
      return false;
    }
    if (activeQuery) {
      const qLower = activeQuery.toLowerCase();
      const tagsText = Array.isArray(post.tags) ? post.tags.join(' ') : '';
      const haystack = [post.title, post.category || '', post.excerpt || '', post.seo_description || '', tagsText].join(' ').toLowerCase();
      if (!haystack.includes(qLower)) return false;
    }
    return true;
  });

  const totalFiltered = filteredPosts.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / BLOG_PAGE_SIZE));
  const currentPage = Number.isFinite(parsedPage) && parsedPage > 0 ? Math.min(parsedPage, totalPages) : 1;
  const startIdx = (currentPage - 1) * BLOG_PAGE_SIZE;
  const endIdx = Math.min(startIdx + BLOG_PAGE_SIZE, totalFiltered);
  const pagedPosts = filteredPosts.slice(startIdx, endIdx);

  const cardsHtml = pagedPosts.map(renderBlogCard).join('');

  const topicNavItems = BLOG_TOPICS.map(function (topic) {
    const isActive = activeTopic === topic.id;
    const href = isActive ? '/blog' : buildBlogFilterHref({ topic: topic.id, q: activeQuery, category: activeCategory, page: 1 });
    return '<div class="topic-nav-item' + (isActive ? ' is-active' : '') + '">' +
      '<a class="topic-link" href="' + escapeHtml(href) + '" data-topic-filter="' + escapeHtml(topic.id) + '"' + (isActive ? ' aria-current="true"' : '') + '>' + escapeHtml(topic.label) + '</a>' +
      '<a class="topic-service-link" href="' + escapeHtml(topic.serviceHref) + '">' + escapeHtml(topic.serviceLabel) + ' →</a>' +
      '</div>';
  }).join('');

  const categoryOptions = ['<option value="">All Categories</option>'].concat(
    categories.map(function (cat) {
      const selected = activeCategory.toLowerCase() === cat.toLowerCase() ? ' selected' : '';
      return '<option value="' + escapeHtml(cat) + '"' + selected + '>' + escapeHtml(cat) + '</option>';
    })
  ).join('');

  const hasActiveFilter = Boolean(activeQuery || activeCategory || activeTopic);

  const paginationLinks = [];
  if (totalPages > 1) {
    paginationLinks.push(
      '<a class="page-link' + (currentPage <= 1 ? ' is-disabled' : '') + '" href="' + escapeHtml(buildBlogFilterHref({ q: activeQuery, category: activeCategory, topic: activeTopic, page: Math.max(1, currentPage - 1) })) + '" data-page-link="' + Math.max(1, currentPage - 1) + '"' + (currentPage <= 1 ? ' aria-disabled="true" tabindex="-1"' : '') + '>Previous</a>'
    );
    for (let p = 1; p <= totalPages; p += 1) {
      const isCur = p === currentPage;
      paginationLinks.push(
        '<a class="page-link' + (isCur ? ' is-active' : '') + '" href="' + escapeHtml(buildBlogFilterHref({ q: activeQuery, category: activeCategory, topic: activeTopic, page: p })) + '" data-page-link="' + p + '"' + (isCur ? ' aria-current="page"' : '') + '>' + p + '</a>'
      );
    }
    paginationLinks.push(
      '<a class="page-link' + (currentPage >= totalPages ? ' is-disabled' : '') + '" href="' + escapeHtml(buildBlogFilterHref({ q: activeQuery, category: activeCategory, topic: activeTopic, page: Math.min(totalPages, currentPage + 1) })) + '" data-page-link="' + Math.min(totalPages, currentPage + 1) + '"' + (currentPage >= totalPages ? ' aria-disabled="true" tabindex="-1"' : '') + '>Next</a>'
    );
  }

  const summaryText = totalFiltered === 0
    ? 'Showing 0 guides'
    : 'Showing ' + (startIdx + 1) + '–' + endIdx + ' of ' + totalFiltered + ' published ' + (totalFiltered === 1 ? 'guide' : 'guides');

  const lightweightPosts = posts.map(function (post) {
    return {
      title: post.title || '',
      slug: post.slug || '',
      excerpt: post.excerpt || post.seo_description || '',
      category: post.category || 'Prepress',
      tags: Array.isArray(post.tags) ? post.tags : [],
      featured_image_url: safeImageUrl(post.featured_image_url),
      published_at: post.published_at || ''
    };
  });

  const activeTopicObj = activeTopic ? BLOG_TOPICS.find(function (t) { return t.id === activeTopic; }) : null;
  const gridHeadingText = activeTopicObj ? activeTopicObj.label + ' Guides' : 'Published Prepress Guides';

  const body = '<main id="main-content" class="container">' +

    '<!-- SECTION 01 – BLOG HERO -->' +
    '<section class="hero">' +
    '<h1>Print-Ready Artwork &amp; Prepress Guides</h1>' +
    '<p>Practical guides to print-ready artwork, manual vector tracing, color separations, DTF printing, and packaging dielines.</p>' +
    '</section>' +

    '<!-- SECTION 02 – BLOG CARDS (TOP IMMEDIATELY AFTER TITLE) -->' +
    '<section class="guides-section" aria-label="Published print production articles">' +
    '<h2 id="blogGridHeading" class="visually-hidden">' + escapeHtml(gridHeadingText) + '</h2>' +
    '<div id="blogArticleGrid" class="article-grid"' + (pagedPosts.length ? '' : ' hidden') + '>' + cardsHtml + '</div>' +
    '<div id="blogEmptyState" class="empty-state"' + (pagedPosts.length ? ' hidden' : '') + '>' +
    (pagedPosts.length
      ? ''
      : '<strong>' + (posts.length ? 'No matching guides found.' : 'New articles are on the way.') + '</strong>' +
        '<p>' + (posts.length ? 'Try a different prepress keyword or clear your active topic and category filters.' : 'Our print production resource library is being prepared. Please check back soon.') + '</p>' +
        (posts.length ? '<a href="/blog" id="blogEmptyResetBtn" class="filter-reset-btn">View all published guides</a>' : '')) +
    '</div>' +

    '<!-- SECTION 03 – PAGINATION -->' +
    '<nav id="blogPagination" class="pagination-bar" aria-label="Blog pagination"' + (totalFiltered ? '' : ' hidden') + '>' +
    '<span id="blogPaginationSummary" class="pagination-summary">' + escapeHtml(summaryText) + '</span>' +
    '<div id="blogPaginationLinks" class="pagination-links">' + paginationLinks.join('') + '</div>' +
    '</nav>' +
    '</section>' +

    '<!-- SECTION 04 – SIMPLIFIED SEARCH & FILTER -->' +
    '<section class="blog-discovery" aria-label="Search and filter articles">' +
    '<h2 class="visually-hidden">Search and Filter Guides</h2>' +
    '<form id="blogDiscoveryForm" class="discovery-form" action="/blog" method="get" role="search">' +
    '<div class="discovery-search-wrap"><label for="blogSearchInput" class="visually-hidden">Search articles</label><input id="blogSearchInput" class="discovery-search-input" type="search" name="q" value="' + escapeHtml(activeQuery) + '" placeholder="Search guides (DTF, dieline, CMYK, bleed...)"></div>' +
    '<div><label for="blogCategorySelect" class="visually-hidden">Filter by category</label><select id="blogCategorySelect" class="discovery-category-select" name="category">' + categoryOptions + '</select></div>' +
    '<button type="submit" class="filter-submit-btn">Search</button>' +
    '<a href="/blog" id="blogResetBtn" class="filter-reset-btn"' + (hasActiveFilter ? '' : ' hidden') + '>Clear</a>' +
    '</form>' +
    '<div class="discovery-meta-bar"><span id="blogFilterStatus" aria-live="polite">' + escapeHtml(summaryText) + '</span><span id="blogGuidesCount" class="guides-count">' + totalFiltered + ' ' + (totalFiltered === 1 ? 'Guide' : 'Guides') + '</span></div>' +
    '</section>' +

    '<!-- SECTION 05 – TOPIC LINKS -->' +
    '<section class="resource-intro" aria-label="Explore print production topics">' +
    '<div class="topic-nav-header"><h2>Explore Topics</h2></div>' +
    '<nav class="topic-nav-grid" aria-label="Print production categories">' + topicNavItems + '</nav>' +
    '</section>' +
    '</main>';

  const blogScript = [
    '<script id="praBlogIndexData" type="application/json">' + safeJson(lightweightPosts) + '</script>',
    '<script>',
    '(function(){',
    'var dataEl=document.getElementById("praBlogIndexData");',
    'if(!dataEl)return;',
    'var allPosts=[];try{allPosts=JSON.parse(dataEl.textContent||"[]");}catch(e){return;}',
    'var PAGE_SIZE=' + BLOG_PAGE_SIZE + ';',
    'var TOPICS=' + safeJson(BLOG_TOPICS.map(function (t) { return { id: t.id, terms: t.terms }; })) + ';',
    'var form=document.getElementById("blogDiscoveryForm");',
    'var searchInput=document.getElementById("blogSearchInput");',
    'var catSelect=document.getElementById("blogCategorySelect");',
    'var resetBtn=document.getElementById("blogResetBtn");',
    'var emptyResetBtn=document.getElementById("blogEmptyResetBtn");',
    'var statusEl=document.getElementById("blogFilterStatus");',
    'var countEl=document.getElementById("blogGuidesCount");',
    'var gridEl=document.getElementById("blogArticleGrid");',
    'var emptyEl=document.getElementById("blogEmptyState");',
    'var pagBar=document.getElementById("blogPagination");',
    'var pagSummary=document.getElementById("blogPaginationSummary");',
    'var pagLinks=document.getElementById("blogPaginationLinks");',
    'var topicLinks=Array.prototype.slice.call(document.querySelectorAll("[data-topic-filter]"));',
    'var state={q:' + safeJson(activeQuery) + ',category:' + safeJson(activeCategory) + ',topic:' + safeJson(activeTopic) + ',page:' + currentPage + '};',
    'function formatUtcDate(v){if(!v)return"";var d=new Date(v);if(isNaN(d.getTime()))return"";return new Intl.DateTimeFormat("en-US",{year:"numeric",month:"long",day:"numeric",timeZone:"UTC"}).format(d);}',
    'function matchesTopic(p,tid){if(!tid)return true;var t=TOPICS.find(function(x){return x.id===tid;});if(!t)return true;var hay=[p.title,p.slug,p.category,p.excerpt,(p.tags||[]).join(" ")].join(" ").toLowerCase();return t.terms.some(function(term){return hay.indexOf(term)!==-1;});}',
    'function buildUrl(p){var sp=new URLSearchParams();if(state.q)sp.set("q",state.q);if(state.category)sp.set("category",state.category);if(state.topic)sp.set("topic",state.topic);if(p&&p>1)sp.set("page",String(p));var qs=sp.toString();return"/blog"+(qs?"?"+qs:"");}',
    'function createCard(post,idx){',
    'var art=document.createElement("article");art.className="card";',
    'var url="/blog/"+encodeURIComponent(post.slug);',
    'var mediaLink=document.createElement("a");mediaLink.className="card-media-link";mediaLink.href=url;mediaLink.tabIndex=-1;mediaLink.setAttribute("aria-hidden","true");',
    'if(post.featured_image_url){var img=document.createElement("img");img.className="card-image";img.src=post.featured_image_url;img.alt=post.title;img.loading=idx<3?"eager":"lazy";img.decoding="async";img.width=640;img.height=400;mediaLink.appendChild(img);}else{var ph=document.createElement("div");ph.className="card-placeholder";mediaLink.appendChild(ph);}',
    'var body=document.createElement("div");body.className="card-content";',
    'var meta=document.createElement("div");meta.className="meta";',
    'var cat=document.createElement("span");cat.className="meta-category";cat.textContent=post.category||"Prepress";meta.appendChild(cat);',
    'if(post.published_at){var sep=document.createElement("span");sep.setAttribute("aria-hidden","true");sep.textContent="·";meta.appendChild(sep);var tm=document.createElement("time");tm.dateTime=new Date(post.published_at).toISOString();tm.textContent=formatUtcDate(post.published_at);meta.appendChild(tm);}',
    'var h3=document.createElement("h3");var aTitle=document.createElement("a");aTitle.href=url;aTitle.textContent=post.title;h3.appendChild(aTitle);',
    'var ex=document.createElement("p");ex.textContent=post.excerpt||"";',
    'var rm=document.createElement("a");rm.className="read-more";rm.href=url;rm.textContent="Read Article →";',
    'body.appendChild(meta);body.appendChild(h3);body.appendChild(ex);body.appendChild(rm);',
    'art.appendChild(mediaLink);art.appendChild(body);return art;}',
    'function render(syncUrl){',
    'var qLow=state.q.trim().toLowerCase();',
    'var filtered=allPosts.filter(function(p){',
    'if(state.category&&String(p.category||"").toLowerCase()!==state.category.toLowerCase())return false;',
    'if(state.topic&&!matchesTopic(p,state.topic))return false;',
    'if(qLow){var hay=[p.title,p.category,p.excerpt,(p.tags||[]).join(" ")].join(" ").toLowerCase();if(hay.indexOf(qLow)===-1)return false;}',
    'return true;});',
    'var total=filtered.length;var pages=Math.max(1,Math.ceil(total/PAGE_SIZE));',
    'if(state.page>pages)state.page=pages;if(state.page<1)state.page=1;',
    'var s=(state.page-1)*PAGE_SIZE;var e=Math.min(s+PAGE_SIZE,total);var slice=filtered.slice(s,e);',
    'gridEl.replaceChildren();slice.forEach(function(p,i){gridEl.appendChild(createCard(p,i));});',
    'gridEl.hidden=slice.length===0;emptyEl.hidden=slice.length>0;',
    'if(slice.length===0&&!emptyEl.firstChild){var esStrong=document.createElement("strong");esStrong.textContent=allPosts.length?"No matching guides found.":"New articles are on the way.";var esP=document.createElement("p");esP.textContent=allPosts.length?"Try a different prepress keyword or clear your active topic and category filters.":"Our print production resource library is being prepared. Please check back soon.";emptyEl.appendChild(esStrong);emptyEl.appendChild(esP);if(allPosts.length){var esA=document.createElement("a");esA.href="/blog";esA.id="blogEmptyResetBtn";esA.className="filter-reset-btn";esA.textContent="View all published guides";esA.addEventListener("click",resetAll);emptyEl.appendChild(esA);}}',
    'var hasF=Boolean(state.q.trim()||state.category||state.topic);',
    'if(resetBtn)resetBtn.hidden=!hasF;',
    'var summary=total===0?"Showing 0 guides":"Showing "+(s+1)+"–"+e+" of "+total+" published "+(total===1?"guide":"guides");',
    'if(statusEl)statusEl.textContent=summary;',
    'if(countEl)countEl.textContent=total+" "+(total===1?"Guide":"Guides");',
    'if(pagBar)pagBar.hidden=total===0;',
    'if(pagSummary)pagSummary.textContent=summary;',
    'if(pagLinks){pagLinks.replaceChildren();if(pages>1){',
    'function mkLink(label,p,disabled,active){var a=document.createElement("a");a.className="page-link"+(disabled?" is-disabled":"")+(active?" is-active":"");a.href=buildUrl(p);a.textContent=label;if(active)a.setAttribute("aria-current","page");if(disabled){a.setAttribute("aria-disabled","true");a.tabIndex=-1;}else{a.addEventListener("click",function(ev){ev.preventDefault();state.page=p;render(true);gridEl.scrollIntoView({behavior:"smooth",block:"start"});});}return a;}',
    'pagLinks.appendChild(mkLink("Previous",Math.max(1,state.page-1),state.page<=1,false));',
    'for(var p=1;p<=pages;p++){pagLinks.appendChild(mkLink(String(p),p,false,p===state.page));}',
    'pagLinks.appendChild(mkLink("Next",Math.min(pages,state.page+1),state.page>=pages,false));',
    '}}',
    'topicLinks.forEach(function(el){var tid=el.getAttribute("data-topic-filter");var on=state.topic===tid;if(el.parentElement)el.parentElement.classList.toggle("is-active",on);if(on)el.setAttribute("aria-current","true");else el.removeAttribute("aria-current");});',
    'if(syncUrl&&window.history&&window.history.replaceState){window.history.replaceState(null,"",buildUrl(state.page));}',
    '}',
    'if(form)form.addEventListener("submit",function(e){e.preventDefault();state.q=searchInput?searchInput.value.trim():"";state.category=catSelect?catSelect.value:"";state.page=1;render(true);});',
    'if(searchInput)searchInput.addEventListener("input",function(){state.q=searchInput.value.trim();state.page=1;render(true);});',
    'if(catSelect)catSelect.addEventListener("change",function(){state.category=catSelect.value;state.page=1;render(true);});',
    'topicLinks.forEach(function(el){el.addEventListener("click",function(e){e.preventDefault();var tid=el.getAttribute("data-topic-filter")||"";state.topic=(state.topic===tid)?"":tid;state.page=1;render(true);});});',
    'function resetAll(e){e.preventDefault();state.q="";state.category="";state.topic="";state.page=1;if(searchInput)searchInput.value="";if(catSelect)catSelect.value="";render(true);}',
    'if(resetBtn)resetBtn.addEventListener("click",resetAll);',
    'if(emptyResetBtn)emptyResetBtn.addEventListener("click",resetAll);',
    '})();',
    '</script>'
  ].join('');

  const blogUrl = SITE_ORIGIN + '/blog';
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': SITE_ORIGIN + '/#website',
        'url': SITE_ORIGIN + '/',
        'name': 'Press Ready Art',
        'publisher': { '@id': SITE_ORIGIN + '/#organization' }
      },
      {
        '@type': 'CollectionPage',
        '@id': blogUrl + '#webpage',
        'url': blogUrl,
        'name': 'Print-Ready Artwork & Prepress Guides | Press Ready Art',
        'description': 'Practical guides to print-ready artwork, manual vector tracing, CMYK and Pantone color separation, DTF printing, and packaging dielines.',
        'isPartOf': { '@id': SITE_ORIGIN + '/#website' },
        'publisher': { '@id': SITE_ORIGIN + '/#organization' },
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

  // Search/category/topic result combinations are utility views, not standalone
  // landing pages. Keep them noindex/follow and consolidate canonical signals on /blog.
  const canonicalPath = hasActiveFilter ? '/blog' : (!hasActiveFilter && currentPage > 1 ? '/blog?page=' + currentPage : '/blog');
  const robots = hasActiveFilter ? 'noindex,follow' : 'index,follow,max-image-preview:large';

  return pageShell({
    title: 'Print-Ready Artwork & Prepress Guides | Press Ready Art',
    description: 'Explore practical guides on print-ready artwork, manual vector tracing, CMYK and Pantone color separation, DTF printing, and packaging dielines.',
    path: canonicalPath,
    robots: robots
  }, body, jsonLd, blogScript);
}
function renderArticle(post) {
  const slug = encodeURIComponent(post.slug);
  const path = '/blog/' + slug;
  const title = post.seo_title || post.title;
  const description = post.seo_description || post.excerpt || 'Practical print production guidance from Press Ready Art.';
  const image = safeImageUrl(post.featured_image_url);
  const cover = image && !post.hide_cover_banner
    ? '<img class="cover-image" src="' + escapeHtml(image) + '" alt="' + escapeHtml(post.title) + '" width="1200" height="675" loading="eager" fetchpriority="high" decoding="async">'
    : '';
  const tags = Array.isArray(post.tags) ? post.tags.filter(Boolean).slice(0, 12) : [];
  const tagMarkup = tags.length
    ? '<div class="article-byline">' + tags.map(function (tag) { return '<span>#' + escapeHtml(tag) + '</span>'; }).join('') + '</div>'
    : '';

  let cleanMarkdown = String(post.content_markdown || '');
  // Keep dimensions on every dynamic article body image before the browser lays it out.
  cleanMarkdown = cleanMarkdown.replace(/<img\b(?![^>]*\bwidth=)([^>]*?)>/gi, '<img width="1200" height="675"$1>');
  const titleNormalized = String(post.title || '').trim().toLowerCase();
  cleanMarkdown = cleanMarkdown.replace(/^\s*#\s+([^\r\n]+)\r?\n?/, function (match, p1) {
    if (p1.trim().toLowerCase() === titleNormalized) {
      return '';
    }
    return match;
  });

  const catLower = String(post.category || '').toLowerCase();
  const tagsStr = tags.join(' ').toLowerCase();
  let serviceRoute = '/services/manual-vector-tracing';
  let serviceLabel = 'Manual Vector Tracing';
  const slugLower = String(post.slug || '').toLowerCase();
  if (
    catLower.includes('pod') ||
    slugLower.includes('pod') ||
    catLower.includes('dtf') ||
    slugLower.includes('dtf') ||
    tagsStr.includes('dtf') ||
    tagsStr.includes('gang sheet') ||
    tagsStr.includes('white halo')
  ) {
    serviceRoute = '/services/pod-prepress-vector-design';
    serviceLabel = 'POD Prepress, DTF Halo Removal & 22" Gang Sheets';
  } else if (catLower.includes('packag') || tagsStr.includes('dieline') || tagsStr.includes('box')) {
    serviceRoute = '/services/custom-packaging-dieline-design';
    serviceLabel = 'AI Packaging Mockup to CAD Dieline Prep';
  } else if (catLower.includes('separat') || tagsStr.includes('pantone') || tagsStr.includes('screen')) {
    serviceRoute = '/services/color-separations';
    serviceLabel = 'Simulated Process & Spot Color Separations';
  } else if (
    catLower.includes('apparel') ||
    tagsStr.includes('tshirt') ||
    tagsStr.includes('pattern') ||
    tagsStr.includes('aop') ||
    tagsStr.includes('sublimation')
  ) {
    serviceRoute = '/services/apparel-artwork';
    serviceLabel = 'Seamless Repeat Pattern & AOP Apparel Prep';
  } else if (tagsStr.includes('pod')) {
    serviceRoute = '/services/pod-prepress-vector-design';
    serviceLabel = 'POD Prepress, DTF Halo Removal & 22" Gang Sheets';
  }

  const ARTICLE_INTERNAL_LINKS = {
    'ai-packaging-design-print-ready-files': {
      intro: 'Turn AI packaging concepts into converter-ready press files with our dedicated B2B prepress team:',
      links: [
        { href: '/services/custom-packaging-dieline-design', label: 'custom packaging dieline design service' },
        { href: '/services/manual-vector-tracing', label: 'manual vector tracing service' },
        { href: '/services/color-separations', label: 'Pantone & CMYK color separations' },
        { href: '/services/', label: 'all prepress services' },
        { href: '/contact', label: 'request a print-ready quote' }
      ]
    },
    'paper-bag-dieline-setup-print-ready-guide': {
      intro: 'Need accurate CAD dielines, 3mm bleed, and glue-flap knockouts built for commercial print?',
      links: [
        { href: '/services/custom-packaging-dieline-design', label: 'custom packaging dieline design service' },
        { href: '/services/color-separations', label: 'spot Pantone & CMYK color separations' },
        { href: '/services/manual-vector-tracing', label: 'manual vector redraw service' },
        { href: '/services/', label: 'all prepress services' },
        { href: '/contact', label: 'request a print-ready quote' }
      ]
    },
    'prepress-and-vector-design-service-for-pod-sellers': {
      intro: 'Scale from Etsy and Printful mockups to commercial apparel and packaging production:',
      links: [
        { href: '/services/pod-prepress-vector-design', label: 'POD prepress & vector design service' },
        { href: '/services/manual-vector-tracing', label: 'manual vector tracing service' },
        { href: '/services/apparel-artwork', label: 'apparel & merch artwork prep' },
        { href: '/services/color-separations', label: 'screen printing color separations' },
        { href: '/services/', label: 'all prepress services' },
        { href: '/contact', label: 'request a print-ready quote' }
      ]
    },
    'why-white-halos-appear-in-dtf-prints': {
      intro: 'Outsource edge cleanup, gang sheets, and dark-garment ink preparation to our prepress team:',
      links: [
        { href: '/services/pod-prepress-vector-design', label: 'POD prepress & DTF halo removal service' },
        { href: '/services/color-separations', label: 'screen printing color separations' },
        { href: '/services/apparel-artwork', label: 'apparel & merch artwork prep' },
        { href: '/services/manual-vector-tracing', label: 'manual vector tracing service' },
        { href: '/services/', label: 'all prepress services' },
        { href: '/contact', label: 'request a print-ready quote' }
      ]
    }
  };

  const relatedConfig = ARTICLE_INTERNAL_LINKS[slugLower];
  const relatedServicesMarkup = relatedConfig
    ? '<section class="related-services-box" aria-label="Recommended prepress services">' +
      '<h2>Recommended Prepress Services</h2>' +
      '<p>' + escapeHtml(relatedConfig.intro) + '</p>' +
      '<ul class="related-services-list">' +
      relatedConfig.links.map(function (link) {
        return '<li><a href="' + escapeHtml(link.href) + '">' + escapeHtml(link.label) + '</a></li>';
      }).join('') +
      '</ul></section>'
    : '';

  const calloutMarkup = '<div class="service-cta-callout"><p>Need press-calibrated master files for this production standard?</p><a href="' + serviceRoute + '">Explore ' + escapeHtml(serviceLabel) + ' &rarr;</a></div>';

  const body = '<main class="container">' +
    '<nav class="breadcrumbs" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">/</span><a href="/blog">Blog</a><span aria-hidden="true">/</span><span aria-current="page">' + escapeHtml(post.title) + '</span></nav>' +
    '<section class="article-top">' +
    '<h1>' + escapeHtml(post.title) + '</h1>' +
    (post.excerpt ? '<p class="article-excerpt">' + escapeHtml(post.excerpt) + '</p>' : '') +
    '<div class="article-byline"><span>Published ' + escapeHtml(formatDate(post.published_at)) + '</span>' +
    (post.updated_at ? '<span>Updated ' + escapeHtml(formatDate(post.updated_at)) + '</span>' : '') + '</div>' +
    tagMarkup + '</section>' +
    cover +
    '<div class="article-layout"><article class="article-content">' + renderMarkdown(cleanMarkdown, { demoteH1: true }) + relatedServicesMarkup + calloutMarkup + '</article>' +
    '<aside class="sidebar-card"><h2>Prepare your files before they reach the press.</h2>' +
    '<p>Get specialist help with vector reconstruction, color separations, packaging dielines and print production setup.</p><a class="sidebar-service-link" href="' + serviceRoute + '">Explore ' + escapeHtml(serviceLabel) + '</a><a href="/#order-form">Submit your order</a></aside></div>' +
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
        'image': image ? [image] : [SITE_ORIGIN + '/assets/brand/vector-engineering.png'],
        'datePublished': post.published_at,
        'dateModified': post.updated_at || post.published_at,
        'mainEntityOfPage': { '@type': 'WebPage', '@id': articleUrl },
        'author': { '@id': SITE_ORIGIN + '/#organization' },
        'publisher': { '@id': SITE_ORIGIN + '/#organization' },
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

  const fullTitle = title.length + ' | Press Ready Art'.length <= 60 ? title + ' | Press Ready Art' : title;
  return pageShell({
    title: fullTitle,
    description: description,
    path: path,
    image: image,
    imageAlt: post.title,
    type: 'article',
    publishedTime: post.published_at || '',
    modifiedTime: post.updated_at || post.published_at || ''
  }, body, jsonLd);
}

function errorPage(title, message) {
  const body = '<main class="container"><section class="not-found">' +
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
      'Strict-Transport-Security': 'max-age=31536000',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Frame-Options': 'SAMEORIGIN'
    }
  });
}

export async function onRequest(context) {
  const request = context.request;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD', 'Strict-Transport-Security': 'max-age=31536000' } });
  }

  const requestUrl = new URL(request.url);
  const pathname = requestUrl.pathname;
  const rawSlug = context.params && context.params.slug;
  const slug = Array.isArray(rawSlug) ? rawSlug.join('/') : (rawSlug || '');

  const legacyTarget = LEGACY_BLOG_REDIRECTS[slug];
  if (legacyTarget) {
    try {
      const targetPosts = await fetchPublishedPosts(context.env, legacyTarget);
      if (targetPosts.length) {
        return new Response(null, {
          status: 301,
          headers: {
            Location: SITE_ORIGIN + '/blog/' + legacyTarget,
            'Cache-Control': 'public, max-age=3600',
            'Strict-Transport-Security': 'max-age=31536000'
          }
        });
      }
    } catch {
      return htmlResponse(errorPage('Blog temporarily unavailable', 'Please try again shortly.'), 503, request.method);
    }
  }
  if (pathname.length > 1 && pathname.endsWith('/')) {
    const canonicalUrl = SITE_ORIGIN + pathname.replace(/\/+$/, '') + requestUrl.search;
    return new Response(null, { status: 301, headers: { Location: canonicalUrl, 'Strict-Transport-Security': 'max-age=31536000' } });
  }
  if (slug && (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.includes('/'))) {
    return htmlResponse(errorPage('Article not found', 'The requested article is not available.'), 404, request.method);
  }

  try {
    const posts = await fetchPublishedPosts(context.env, slug || undefined);
    if (!slug) {
      return htmlResponse(renderBlogIndex(posts, requestUrl), 200, request.method);
    }
    if (!posts.length) {
      return htmlResponse(errorPage('Article not found', 'The requested article is not available.'), 404, request.method);
    }
    return htmlResponse(renderArticle(posts[0]), 200, request.method);
  } catch {
    return htmlResponse(errorPage('Blog temporarily unavailable', 'Please try again shortly.'), 503, request.method);
  }
}
