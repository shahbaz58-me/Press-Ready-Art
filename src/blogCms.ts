import type { SupabaseBlogPost } from './supabaseWorkflow';

export const BLOG_MEDIA_MAX_BYTES = 10 * 1024 * 1024; // 10 MB
export const BLOG_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const BLOG_PUBLIC_ORIGIN = 'https://pressreadyart.com';

export const DEFAULT_BLOG_CATEGORIES = [
  'Prepress',
  'Vector Art',
  'Packaging',
  'Color Separation',
  'Apparel & DTF',
  'Print Production',
] as const;

export const ALLOWED_BLOG_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

export const ALLOWED_BLOG_IMAGE_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'webp',
  'gif',
]);

export type BlogPostStatus = 'draft' | 'published';

export type MarkdownToolbarAction =
  | 'bold'
  | 'italic'
  | 'h2'
  | 'h3'
  | 'link'
  | 'ul'
  | 'ol'
  | 'blockquote'
  | 'code';

export interface BlogEditorDraftInput {
  title: string;
  slug: string;
  excerpt: string;
  contentMarkdown: string;
  featuredImageUrl: string;
  category: string;
  tags: string[];
  seoTitle: string;
  seoDescription: string;
}

export interface BlogDashboardStats {
  total: number;
  published: number;
  draft: number;
  featured: number;
}

export interface BlogFilterOptions {
  search: string;
  status: 'all' | BlogPostStatus;
  category: string;
  page: number;
  pageSize: number;
}

export interface PaginatedBlogResult {
  items: SupabaseBlogPost[];
  totalFiltered: number;
  totalPages: number;
  page: number;
  startIndex: number;
  endIndex: number;
  categories: string[];
}

export function slugifyBlogTitle(input: string): string {
  const normalized = String(input || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 120)
    .replace(/-+$/g, '');
  return normalized;
}

export function isValidBlogSlug(slug: string): boolean {
  const trimmed = String(slug || '').trim();
  return trimmed.length >= 2 && trimmed.length <= 120 && BLOG_SLUG_PATTERN.test(trimmed);
}

export function isValidSafeBlogUrl(rawUrl: string): boolean {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return false;
  if (/^https:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'https:' && Boolean(parsed.hostname);
    } catch {
      return false;
    }
  }
  return false;
}

export function sanitizeBlogLinkUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || /[\s\u0000-\u001F]/.test(trimmed)) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return '';
  } catch {
    return '';
  }
}

export function validateBlogImageFile(file: {
  name: string;
  size: number;
  type?: string;
}): { valid: true } | { valid: false; error: string } {
  const name = String(file.name || '').trim();
  const extMatch = name.toLowerCase().match(/\.([a-z0-9]+)$/);
  const ext = extMatch ? extMatch[1] : '';
  const mime = String(file.type || '').toLowerCase().trim();

  if (mime === 'image/svg+xml' || ext === 'svg') {
    return {
      valid: false,
      error: 'SVG files are not allowed for featured images. Use PNG, JPG, WebP, or GIF.',
    };
  }

  const hasAllowedMime = Boolean(mime) && ALLOWED_BLOG_IMAGE_MIME_TYPES.has(mime);
  const hasAllowedExt = Boolean(ext) && ALLOWED_BLOG_IMAGE_EXTENSIONS.has(ext);
  if (!hasAllowedMime && !hasAllowedExt) {
    return {
      valid: false,
      error: 'Unsupported image format. Upload a PNG, JPG, JPEG, WebP, or GIF image.',
    };
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { valid: false, error: 'Selected image file is empty.' };
  }

  if (file.size > BLOG_MEDIA_MAX_BYTES) {
    return {
      valid: false,
      error: 'Image exceeds the 10 MB upload limit. Please compress or choose a smaller file.',
    };
  }

  return { valid: true };
}

export function buildSafeBlogMediaPath(fileName: string, slugHint?: string): string {
  const cleanExtMatch = String(fileName || '')
    .toLowerCase()
    .match(/\.(png|jpe?g|webp|gif)$/);
  const ext = cleanExtMatch ? cleanExtMatch[1].replace('jpeg', 'jpg') : 'png';
  const baseSlug = slugifyBlogTitle(slugHint || '') || 'article';
  const randomSuffix = Math.random().toString(36).slice(2, 8);
  return `${baseSlug}-${Date.now()}-${randomSuffix}.${ext}`;
}

export function parseTagsInput(raw: string): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  String(raw || '')
    .split(',')
    .map((part) => part.trim().replace(/\s+/g, ' ').slice(0, 40))
    .filter(Boolean)
    .forEach((tag) => {
      const key = tag.toLowerCase();
      if (!seen.has(key) && tags.length < 20) {
        seen.add(key);
        tags.push(tag);
      }
    });
  return tags;
}

export function formatTagsInput(tags: string[] | null | undefined): string {
  if (!Array.isArray(tags) || tags.length === 0) return '';
  return tags.map((t) => String(t).trim()).filter(Boolean).join(', ');
}

export function isFeaturedPost(post: Pick<SupabaseBlogPost, 'tags'>): boolean {
  if (!Array.isArray(post.tags)) return false;
  return post.tags.some((tag) => String(tag).trim().toLowerCase() === 'featured');
}

export function syncFeaturedTag(tags: string[], featured: boolean): string[] {
  const cleaned = tags.filter((tag) => tag.trim().toLowerCase() !== 'featured');
  if (featured) {
    return ['featured', ...cleaned];
  }
  return cleaned;
}

export function validateBlogPostForAction(
  input: BlogEditorDraftInput,
  action: 'draft' | 'publish'
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const title = input.title.trim();
  const slug = input.slug.trim();
  const excerpt = input.excerpt.trim();
  const content = input.contentMarkdown.trim();
  const category = input.category.trim();
  const imageUrl = input.featuredImageUrl.trim();
  const seoTitle = input.seoTitle.trim();
  const seoDescription = input.seoDescription.trim();

  if (title.length < 3) {
    errors.push('Article title must be at least 3 characters.');
  } else if (title.length > 180) {
    errors.push('Article title must be 180 characters or fewer.');
  }

  if (!isValidBlogSlug(slug)) {
    errors.push(
      'URL slug must use lowercase letters, numbers, and hyphens only (for example: prepress-bleed-guide).'
    );
  }

  if (imageUrl && !isValidSafeBlogUrl(imageUrl)) {
    errors.push('Featured image URL must be a valid https:// URL.');
  }

  if (seoTitle.length > 120) {
    errors.push('SEO title should be 120 characters or fewer.');
  }

  if (seoDescription.length > 320) {
    errors.push('Meta description should be 320 characters or fewer.');
  }

  if (action === 'publish') {
    if (excerpt.length < 10) {
      errors.push('Short excerpt is required (at least 10 characters) before publishing.');
    }
    if (category.length < 2) {
      errors.push('Category is required before publishing.');
    }
    if (content.length < 20) {
      errors.push('Article content is required (at least 20 characters) before publishing.');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function computeBlogDashboardStats(posts: SupabaseBlogPost[]): BlogDashboardStats {
  let published = 0;
  let draft = 0;
  let featured = 0;
  posts.forEach((post) => {
    if (post.status === 'published') {
      published += 1;
    } else {
      draft += 1;
    }
    if (isFeaturedPost(post)) {
      featured += 1;
    }
  });
  return {
    total: posts.length,
    published,
    draft,
    featured,
  };
}

export function filterAndPaginateBlogPosts(
  posts: SupabaseBlogPost[],
  options: BlogFilterOptions
): PaginatedBlogResult {
  const categorySet = new Set<string>(DEFAULT_BLOG_CATEGORIES);
  posts.forEach((post) => {
    const cat = String(post.category || '').trim();
    if (cat) categorySet.add(cat);
  });
  const categories = Array.from(categorySet).sort((a, b) => a.localeCompare(b));

  const query = options.search.trim().toLowerCase();
  const filtered = posts
    .filter((post) => {
      if (options.status === 'published' && post.status !== 'published') return false;
      if (options.status === 'draft' && post.status === 'published') return false;

      if (options.category && options.category !== 'all') {
        if (String(post.category || '').trim() !== options.category) return false;
      }

      if (query) {
        const haystack = [
          post.title,
          post.slug,
          post.category || '',
          post.excerpt || '',
          Array.isArray(post.tags) ? post.tags.join(' ') : '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const msA = Date.parse(a.updated_at || a.created_at || '') || 0;
      const msB = Date.parse(b.updated_at || b.created_at || '') || 0;
      return msB - msA;
    });

  const pageSize = Math.max(1, Math.floor(options.pageSize || 10));
  const totalFiltered = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
  const page = Math.min(Math.max(1, Math.floor(options.page || 1)), totalPages);
  const startIndex = totalFiltered === 0 ? 0 : (page - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalFiltered);

  return {
    items: filtered.slice(startIndex, endIndex),
    totalFiltered,
    totalPages,
    page,
    startIndex,
    endIndex,
    categories,
  };
}

export function buildSerpPreviewData(input: {
  title: string;
  slug: string;
  excerpt: string;
  seoTitle: string;
  seoDescription: string;
}): {
  displayTitle: string;
  displayUrl: string;
  canonicalUrl: string;
  displayDescription: string;
  seoTitleLength: number;
  seoDescriptionLength: number;
} {
  const cleanTitle = input.title.trim() || 'Article Title | Press Ready Art';
  const cleanSeoTitle = input.seoTitle.trim();
  const displayTitle = cleanSeoTitle || cleanTitle;

  const cleanSlug = slugifyBlogTitle(input.slug.trim()) || 'article-slug';
  const canonicalUrl = `${BLOG_PUBLIC_ORIGIN}/blog/${cleanSlug}`;

  const cleanSeoDesc = input.seoDescription.trim();
  const cleanExcerpt = input.excerpt.trim();
  const displayDescription =
    cleanSeoDesc ||
    cleanExcerpt ||
    'Write a meta description or short excerpt to preview how this article may appear in search engine results.';

  return {
    displayTitle,
    displayUrl: `pressreadyart.com › blog › ${cleanSlug}`,
    canonicalUrl,
    displayDescription,
    seoTitleLength: cleanSeoTitle.length,
    seoDescriptionLength: cleanSeoDesc.length,
  };
}

export function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderInlineMarkdown(rawText: string): string {
  const codeTokens: string[] = [];
  let text = String(rawText || '').replace(/`([^`\n]+)`/g, (_match, code) => {
    const token = `\u0000CODE${codeTokens.length}\u0000`;
    codeTokens.push(
      `<code class="px-1.5 py-0.5 rounded bg-[#e6f7ee] text-[#095d39] font-mono text-[0.875em]">${escapeHtml(code)}</code>`
    );
    return token;
  });

  const linkTokens: string[] = [];
  text = text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_match, label, href) => {
    const safeHref = sanitizeBlogLinkUrl(href);
    const escapedLabel = escapeHtml(label);
    const token = `\u0000LINK${linkTokens.length}\u0000`;
    if (!safeHref) {
      linkTokens.push(escapedLabel);
      return token;
    }
    const isExternal = /^https?:\/\//i.test(safeHref);
    const attrs = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
    linkTokens.push(
      `<a href="${escapeHtml(safeHref)}"${attrs} class="text-[#095d39] underline decoration-[#17b978] underline-offset-2 font-semibold hover:text-[#07472b]">${escapedLabel}</a>`
    );
    return token;
  });

  text = escapeHtml(text);
  text = text.replace(/\*\*([^*]+)\*\*/g, '<strong class="font-bold text-[#0f3325]">$1</strong>');
  text = text.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em class="italic">$2</em>');

  text = text.replace(/\u0000LINK(\d+)\u0000/g, (_m, idx) => linkTokens[Number(idx)] || '');
  text = text.replace(/\u0000CODE(\d+)\u0000/g, (_m, idx) => codeTokens[Number(idx)] || '');
  return text;
}

/**
 * Converts Markdown into sanitized HTML for the Admin article preview.
 * All raw HTML tags and unsafe URL schemes (javascript:, data:, vbscript:) are neutralized.
 */
export function renderSafeBlogMarkdown(markdown: string): string {
  const lines = String(markdown || '').replace(/\r\n/g, '\n').split('\n');
  const html: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (trimmed.startsWith('```')) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      html.push(
        `<pre class="my-4 p-4 rounded-xl bg-[#032215] text-[#e6f7ee] font-mono text-xs overflow-x-auto leading-relaxed"><code>${escapeHtml(
          codeLines.join('\n')
        )}</code></pre>`
      );
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const content = renderInlineMarkdown(headingMatch[2]);
      const cls =
        level === 1
          ? 'text-2xl font-extrabold text-[#0f3325] mt-6 mb-3'
          : level === 2
          ? 'text-xl font-bold text-[#0f3325] mt-6 mb-2.5 pb-1.5 border-b border-[#e2eee7]'
          : level === 3
          ? 'text-base font-bold text-[#095d39] mt-5 mb-2'
          : 'text-sm font-bold text-[#0f3325] mt-4 mb-1.5';
      html.push(`<h${level} class="${cls}">${content}</h${level}>`);
      i += 1;
      continue;
    }

    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      html.push('<hr class="my-5 border-[#d4e6dc]" />');
      i += 1;
      continue;
    }

    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      html.push(
        `<blockquote class="my-4 pl-4 py-2 pr-3 border-l-4 border-[#17b978] bg-[#f4fbf7] rounded-r-xl text-[#3d5a4c] italic">${quoteLines
          .map(renderInlineMarkdown)
          .join('<br />')}</blockquote>`
      );
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(
          `<li class="leading-relaxed">${renderInlineMarkdown(
            lines[i].trim().replace(/^[-*]\s+/, '')
          )}</li>`
        );
        i += 1;
      }
      html.push(`<ul class="my-3 pl-5 list-disc space-y-1.5 text-[#224435]">${items.join('')}</ul>`);
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(
          `<li class="leading-relaxed">${renderInlineMarkdown(
            lines[i].trim().replace(/^\d+\.\s+/, '')
          )}</li>`
        );
        i += 1;
      }
      html.push(`<ol class="my-3 pl-5 list-decimal space-y-1.5 text-[#224435]">${items.join('')}</ol>`);
      continue;
    }

    const paragraphLines: string[] = [];
    while (i < lines.length) {
      const currentTrimmed = lines[i].trim();
      if (
        !currentTrimmed ||
        currentTrimmed.startsWith('```') ||
        currentTrimmed.startsWith('>') ||
        /^(#{1,4})\s+/.test(currentTrimmed) ||
        /^[-*]\s+/.test(currentTrimmed) ||
        /^\d+\.\s+/.test(currentTrimmed) ||
        /^(-{3,}|\*{3,})$/.test(currentTrimmed)
      ) {
        break;
      }
      paragraphLines.push(currentTrimmed);
      i += 1;
    }
    html.push(
      `<p class="my-3 text-sm leading-7 text-[#224435]">${renderInlineMarkdown(
        paragraphLines.join(' ')
      )}</p>`
    );
  }

  return html.join('');
}

export function applyMarkdownToolbarAction(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  action: MarkdownToolbarAction,
  linkOptions?: { url?: string; label?: string }
): {
  nextValue: string;
  nextSelectionStart: number;
  nextSelectionEnd: number;
} {
  const safeStart = Math.max(0, Math.min(selectionStart, value.length));
  const safeEnd = Math.max(safeStart, Math.min(selectionEnd, value.length));
  const before = value.slice(0, safeStart);
  const selected = value.slice(safeStart, safeEnd);
  const after = value.slice(safeEnd);

  const insertBlockLines = (prefix: string, placeholder: string) => {
    const needsLeadingNewline = before.length > 0 && !before.endsWith('\n');
    const leading = needsLeadingNewline ? '\n' : '';
    const content = selected.trim() || placeholder;
    const formatted = content
      .split('\n')
      .map((line, index) => {
        if (action === 'ol') return `${index + 1}. ${line.replace(/^\d+\.\s+/, '')}`;
        return `${prefix}${line}`;
      })
      .join('\n');
    const needsTrailingNewline = after.length > 0 && !after.startsWith('\n');
    const trailing = needsTrailingNewline ? '\n' : '';
    const nextValue = `${before}${leading}${formatted}${trailing}${after}`;
    const startOffset = before.length + leading.length;
    return {
      nextValue,
      nextSelectionStart: startOffset,
      nextSelectionEnd: startOffset + formatted.length,
    };
  };

  switch (action) {
    case 'bold': {
      const inner = selected || 'bold text';
      const insertion = `**${inner}**`;
      const start = before.length + 2;
      return {
        nextValue: `${before}${insertion}${after}`,
        nextSelectionStart: start,
        nextSelectionEnd: start + inner.length,
      };
    }
    case 'italic': {
      const inner = selected || 'italic text';
      const insertion = `*${inner}*`;
      const start = before.length + 1;
      return {
        nextValue: `${before}${insertion}${after}`,
        nextSelectionStart: start,
        nextSelectionEnd: start + inner.length,
      };
    }
    case 'code': {
      const inner = selected || 'inline_code';
      const insertion = `\`${inner}\``;
      const start = before.length + 1;
      return {
        nextValue: `${before}${insertion}${after}`,
        nextSelectionStart: start,
        nextSelectionEnd: start + inner.length,
      };
    }
    case 'link': {
      const label = (linkOptions?.label || selected || 'link text').trim() || 'link text';
      const safeUrl = sanitizeBlogLinkUrl(linkOptions?.url || '') || 'https://pressreadyart.com';
      const insertion = `[${label}](${safeUrl})`;
      return {
        nextValue: `${before}${insertion}${after}`,
        nextSelectionStart: before.length,
        nextSelectionEnd: before.length + insertion.length,
      };
    }
    case 'h2':
      return insertBlockLines('## ', 'Section Heading');
    case 'h3':
      return insertBlockLines('### ', 'Subheading');
    case 'ul':
      return insertBlockLines('- ', 'List item');
    case 'ol':
      return insertBlockLines('1. ', 'Ordered item');
    case 'blockquote':
      return insertBlockLines('> ', 'Quoted takeaway');
    default:
      return {
        nextValue: value,
        nextSelectionStart: safeStart,
        nextSelectionEnd: safeEnd,
      };
  }
}
