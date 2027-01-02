import { animate } from 'motion';
import {
  applyMarkdownToolbarAction,
  buildSafeBlogMediaPath,
  buildSerpPreviewData,
  computeBlogDashboardStats,
  filterAndPaginateBlogPosts,
  formatTagsInput,
  isFeaturedPost,
  isValidSafeBlogUrl,
  parseTagsInput,
  renderSafeBlogMarkdown,
  slugifyBlogTitle,
  syncFeaturedTag,
  validateBlogImageFile,
  validateBlogPostForAction,
  type MarkdownToolbarAction,
} from './blogCms';
import {
  removePublicBlogImage,
  uploadPublicBlogImage,
} from './supabaseStorage';
import {
  createBlogPost,
  deleteBlogPost,
  isBlogSlugAvailable,
  listAdminBlogPosts,
  updateBlogPost,
  type SupabaseBlogPost,
} from './supabaseWorkflow';

interface BlogAdminIdentity {
  uid: string;
  email: string | null;
}

type AdminSection = 'orders' | 'blog' | 'seo';
type EditorMarkdownMode = 'write' | 'split' | 'preview';

const BLOG_PAGE_SIZE = 10;

export function initAdminBlogCms(): {
  setAuthorizedUser: (user: BlogAdminIdentity | null) => void;
  switchSection: (section: AdminSection) => void;
} {
  // Navigation & Top-Level Section Containers
  const adminSectionNav = document.getElementById('adminSectionNav');
  const adminNavOrdersBtn = document.getElementById('adminNavOrdersBtn') as HTMLButtonElement | null;
  const adminNavBlogBtn = document.getElementById('adminNavBlogBtn') as HTMLButtonElement | null;
  const adminNavSeoBtn = document.getElementById('adminNavSeoBtn') as HTMLButtonElement | null;
  const adminMobileOrdersBtn = document.getElementById('adminMobileOrdersBtn') as HTMLButtonElement | null;
  const adminMobileBlogBtn = document.getElementById('adminMobileBlogBtn') as HTMLButtonElement | null;
  const adminMobileSeoBtn = document.getElementById('adminMobileSeoBtn') as HTMLButtonElement | null;
  const adminOrdersSection = document.getElementById('adminOrdersSection');
  const adminBlogSection = document.getElementById('adminBlogSection');
  const adminSeoSection = document.getElementById('adminSeoSection');

  // Blog Views & Feedback
  const blogDashboardView = document.getElementById('blogDashboardView');
  const blogEditorView = document.getElementById('blogEditorView');
  const blogFeedbackBanner = document.getElementById('blogFeedbackBanner');
  const blogFeedbackIcon = document.getElementById('blogFeedbackIcon');
  const blogFeedbackText = document.getElementById('blogFeedbackText');
  const blogFeedbackCloseBtn = document.getElementById('blogFeedbackCloseBtn') as HTMLButtonElement | null;

  // Dashboard KPIs & Controls
  const blogKpiTotal = document.getElementById('blogKpiTotal');
  const blogKpiPublished = document.getElementById('blogKpiPublished');
  const blogKpiDraft = document.getElementById('blogKpiDraft');
  const blogKpiFeatured = document.getElementById('blogKpiFeatured');
  const blogSearchInput = document.getElementById('blogSearchInput') as HTMLInputElement | null;
  const blogStatusFilter = document.getElementById('blogStatusFilter') as HTMLSelectElement | null;
  const blogCategoryFilter = document.getElementById('blogCategoryFilter') as HTMLSelectElement | null;
  const blogRefreshBtn = document.getElementById('blogRefreshBtn') as HTMLButtonElement | null;
  const blogNewArticleBtn = document.getElementById('blogNewArticleBtn') as HTMLButtonElement | null;
  const blogEmptyCreateBtn = document.getElementById('blogEmptyCreateBtn') as HTMLButtonElement | null;

  // Table & Pagination
  const blogTableLoading = document.getElementById('blogTableLoading');
  const blogTableBody = document.getElementById('blogTableBody');
  const blogTableEmpty = document.getElementById('blogTableEmpty');
  const blogTableEmptyTitle = document.getElementById('blogTableEmptyTitle');
  const blogTableEmptySub = document.getElementById('blogTableEmptySub');
  const blogPaginationWrap = document.getElementById('blogPaginationWrap');
  const blogPaginationSummary = document.getElementById('blogPaginationSummary');
  const blogPrevPageBtn = document.getElementById('blogPrevPageBtn') as HTMLButtonElement | null;
  const blogPageIndicator = document.getElementById('blogPageIndicator');
  const blogNextPageBtn = document.getElementById('blogNextPageBtn') as HTMLButtonElement | null;

  // Editor Header & Action Buttons
  const blogBackToListBtn = document.getElementById('blogBackToListBtn') as HTMLButtonElement | null;
  const blogEditorHeading = document.getElementById('blogEditorHeading');
  const blogEditorStatusBadge = document.getElementById('blogEditorStatusBadge');
  const blogEditorPreviewBtn = document.getElementById('blogEditorPreviewBtn') as HTMLButtonElement | null;
  const blogSaveDraftBtn = document.getElementById('blogSaveDraftBtn') as HTMLButtonElement | null;
  const blogUnpublishBtn = document.getElementById('blogUnpublishBtn') as HTMLButtonElement | null;
  const blogPublishBtn = document.getElementById('blogPublishBtn') as HTMLButtonElement | null;
  const blogPublishBtnLabel = document.getElementById('blogPublishBtnLabel');
  const blogEditorDeleteBtn = document.getElementById('blogEditorDeleteBtn') as HTMLButtonElement | null;

  // Editor Form Fields
  const blogEditorForm = document.getElementById('blogEditorForm') as HTMLFormElement | null;
  const blogTitleInput = document.getElementById('blogTitleInput') as HTMLInputElement | null;
  const blogSlugInput = document.getElementById('blogSlugInput') as HTMLInputElement | null;
  const blogSlugResetBtn = document.getElementById('blogSlugResetBtn') as HTMLButtonElement | null;
  const blogSlugPreviewUrl = document.getElementById('blogSlugPreviewUrl');
  const blogExcerptInput = document.getElementById('blogExcerptInput') as HTMLTextAreaElement | null;
  const blogCategoryInput = document.getElementById('blogCategoryInput') as HTMLInputElement | null;
  const blogTagsInput = document.getElementById('blogTagsInput') as HTMLInputElement | null;
  const blogFeaturedCheckbox = document.getElementById('blogFeaturedCheckbox') as HTMLInputElement | null;

  // Markdown Editor & Popover
  const blogModeWriteBtn = document.getElementById('blogModeWriteBtn') as HTMLButtonElement | null;
  const blogModeSplitBtn = document.getElementById('blogModeSplitBtn') as HTMLButtonElement | null;
  const blogModePreviewBtn = document.getElementById('blogModePreviewBtn') as HTMLButtonElement | null;
  const blogEditorSplitWrap = document.getElementById('blogEditorSplitWrap');
  const blogWritePane = document.getElementById('blogWritePane');
  const blogPreviewPane = document.getElementById('blogPreviewPane');
  const blogContentInput = document.getElementById('blogContentInput') as HTMLTextAreaElement | null;
  const blogMarkdownPreview = document.getElementById('blogMarkdownPreview');
  const blogLinkPopover = document.getElementById('blogLinkPopover');
  const blogLinkLabelInput = document.getElementById('blogLinkLabelInput') as HTMLInputElement | null;
  const blogLinkUrlInput = document.getElementById('blogLinkUrlInput') as HTMLInputElement | null;
  const blogLinkInsertConfirmBtn = document.getElementById('blogLinkInsertConfirmBtn') as HTMLButtonElement | null;
  const blogLinkInsertCancelBtn = document.getElementById('blogLinkInsertCancelBtn') as HTMLButtonElement | null;

  // Featured Image Elements
  const blogImagePreviewImg = document.getElementById('blogImagePreviewImg') as HTMLImageElement | null;
  const blogImageEmptyState = document.getElementById('blogImageEmptyState');
  const blogImageFileInput = document.getElementById('blogImageFileInput') as HTMLInputElement | null;
  const blogImageProgressWrap = document.getElementById('blogImageProgressWrap');
  const blogImageProgressLabel = document.getElementById('blogImageProgressLabel');
  const blogImageProgressPercent = document.getElementById('blogImageProgressPercent');
  const blogImageProgressBar = document.getElementById('blogImageProgressBar');
  const blogImageUploadBtn = document.getElementById('blogImageUploadBtn') as HTMLButtonElement | null;
  const blogImageUploadBtnLabel = document.getElementById('blogImageUploadBtnLabel');
  const blogImageRemoveBtn = document.getElementById('blogImageRemoveBtn') as HTMLButtonElement | null;
  const blogImageFeedback = document.getElementById('blogImageFeedback');

  // SEO & SERP Preview Elements
  const blogSeoTitleInput = document.getElementById('blogSeoTitleInput') as HTMLInputElement | null;
  const blogSeoTitleCount = document.getElementById('blogSeoTitleCount');
  const blogSeoDescInput = document.getElementById('blogSeoDescInput') as HTMLTextAreaElement | null;
  const blogSeoDescCount = document.getElementById('blogSeoDescCount');
  const blogSerpUrl = document.getElementById('blogSerpUrl');
  const blogSerpTitle = document.getElementById('blogSerpTitle');
  const blogSerpDesc = document.getElementById('blogSerpDesc');
  const blogSeoValidationBadge = document.getElementById('blogSeoValidationBadge');
  const blogSeoValidationIcon = document.getElementById('blogSeoValidationIcon');
  const blogSeoValidationLabel = document.getElementById('blogSeoValidationLabel');
  const blogSeoRobotsStatus = document.getElementById('blogSeoRobotsStatus');
  const blogSeoPageTitleStatus = document.getElementById('blogSeoPageTitleStatus');
  const blogSeoPageDescStatus = document.getElementById('blogSeoPageDescStatus');
  const blogSeoPageCanonicalStatus = document.getElementById('blogSeoPageCanonicalStatus');
  const blogSeoTitleStatus = document.getElementById('blogSeoTitleStatus');
  const blogSeoDescStatus = document.getElementById('blogSeoDescStatus');
  const blogSeoSlugStatus = document.getElementById('blogSeoSlugStatus');
  const headerRobotsStatusPill = document.getElementById('headerRobotsStatusPill') as HTMLButtonElement | null;
  const headerRobotsPopover = document.getElementById('headerRobotsPopover');
  const pageRobotsStatusPill = document.getElementById('pageRobotsStatusPill') as HTMLButtonElement | null;
  const pageRobotsStatusDot = document.getElementById('pageRobotsStatusDot');
  const pageRobotsStatusText = document.getElementById('pageRobotsStatusText');
  const pageRobotsStatusIcon = document.getElementById('pageRobotsStatusIcon');
  const footerRobotsPopover = document.getElementById('footerRobotsPopover');

  // Preview Modal Elements
  const blogArticlePreviewModal = document.getElementById('blogArticlePreviewModal');
  const blogPreviewModalCategory = document.getElementById('blogPreviewModalCategory');
  const blogPreviewModalStatus = document.getElementById('blogPreviewModalStatus');
  const blogPreviewModalSlug = document.getElementById('blogPreviewModalSlug');
  const blogPreviewOpenLiveLink = document.getElementById('blogPreviewOpenLiveLink') as HTMLAnchorElement | null;
  const blogPreviewCloseBtn = document.getElementById('blogPreviewCloseBtn') as HTMLButtonElement | null;
  const blogPreviewModalImgWrap = document.getElementById('blogPreviewModalImgWrap');
  const blogPreviewModalImg = document.getElementById('blogPreviewModalImg') as HTMLImageElement | null;
  const blogPreviewModalTitle = document.getElementById('blogPreviewModalTitle');
  const blogPreviewModalExcerpt = document.getElementById('blogPreviewModalExcerpt');
  const blogPreviewModalTags = document.getElementById('blogPreviewModalTags');
  const blogPreviewModalBody = document.getElementById('blogPreviewModalBody');

  // Delete Modal Elements
  const blogDeleteModal = document.getElementById('blogDeleteModal');
  const blogDeleteTargetTitle = document.getElementById('blogDeleteTargetTitle');
  const blogDeleteCancelBtn = document.getElementById('blogDeleteCancelBtn') as HTMLButtonElement | null;
  const blogDeleteConfirmBtn = document.getElementById('blogDeleteConfirmBtn') as HTMLButtonElement | null;

  // Internal Controller State
  let currentAdmin: BlogAdminIdentity | null = null;
  let activeSection: AdminSection = 'orders';
  let hasLoadedPosts = false;
  let isLoadingPosts = false;
  let isSaving = false;
  let isUploadingImage = false;
  let allPosts: SupabaseBlogPost[] = [];
  let searchQuery = '';
  let statusFilter: 'all' | 'published' | 'draft' = 'all';
  let categoryFilter = 'all';
  // SEO Diagnostics Dashboard Elements
  const seoDiagStatusBadge = document.getElementById('seoDiagStatusBadge');
  const seoDiagStatusIcon = document.getElementById('seoDiagStatusIcon');
  const seoDiagStatusLabel = document.getElementById('seoDiagStatusLabel');
  const seoDiagLastChecked = document.getElementById('seoDiagLastChecked');
  const seoDiagRefreshBtn = document.getElementById('seoDiagRefreshBtn') as HTMLButtonElement | null;
  const seoDiagKpiRobots = document.getElementById('seoDiagKpiRobots');
  const seoDiagKpiRobotsHint = document.getElementById('seoDiagKpiRobotsHint');
  const seoDiagKpiCanonical = document.getElementById('seoDiagKpiCanonical');
  const seoDiagKpiCanonicalHint = document.getElementById('seoDiagKpiCanonicalHint');
  const seoDiagKpiTotal = document.getElementById('seoDiagKpiTotal');
  const seoDiagKpiScore = document.getElementById('seoDiagKpiScore');
  const seoDiagKpiScoreHint = document.getElementById('seoDiagKpiScoreHint');
  const seoDiagCurrentUrl = document.getElementById('seoDiagCurrentUrl');
  const seoDiagRobotsState = document.getElementById('seoDiagRobotsState');
  const seoDiagRobotsTokens = document.getElementById('seoDiagRobotsTokens');
  const seoDiagCanonicalBadge = document.getElementById('seoDiagCanonicalBadge');
  const seoDiagCanonicalHref = document.getElementById('seoDiagCanonicalHref');
  const seoDiagGooglebotState = document.getElementById('seoDiagGooglebotState');
  const seoDiagGooglebotDetail = document.getElementById('seoDiagGooglebotDetail');
  const seoDiagProbeBtn = document.getElementById('seoDiagProbeBtn') as HTMLButtonElement | null;
  const seoDiagHttpStatus = document.getElementById('seoDiagHttpStatus');
  const seoDiagXRobotsHeader = document.getElementById('seoDiagXRobotsHeader');
  const seoDiagRobotsTxtStatus = document.getElementById('seoDiagRobotsTxtStatus');
  const seoDiagRobotsTxtType = document.getElementById('seoDiagRobotsTxtType');
  const seoDiagRobotsTxtPreview = document.getElementById('seoDiagRobotsTxtPreview');
  const seoDiagSearchInput = document.getElementById('seoDiagSearchInput') as HTMLInputElement | null;
  const seoDiagMetaTableBody = document.getElementById('seoDiagMetaTableBody');
  const seoDiagMetaEmpty = document.getElementById('seoDiagMetaEmpty');
  const seoDiagFaqSchema = document.getElementById('seoDiagFaqSchema') as HTMLScriptElement | null;
  const seoDiagFaqBadge = document.getElementById('seoDiagFaqBadge');
  const seoDiagFaqCount = document.getElementById('seoDiagFaqCount');
  const seoDiagFaqCopyBtn = document.getElementById('seoDiagFaqCopyBtn') as HTMLButtonElement | null;
  const seoDiagFaqCopyLabel = document.getElementById('seoDiagFaqCopyLabel');
  const seoDiagFaqList = document.getElementById('seoDiagFaqList');
  const seoDiagFaqPreview = document.getElementById('seoDiagFaqPreview');

  let currentPage = 1;
  let lastSeoBadgeStateKey: string | null = null;
  let lastDiagBadgeStateKey: string | null = null;
  let lastRobotsComplianceKey: string | null = null;
  let badgeAnimationHandle: { stop: () => void } | null = null;
  let badgeIconAnimationHandle: { stop: () => void } | null = null;
  let badgeLabelAnimationHandle: { stop: () => void } | null = null;
  let badgeGlowAnimationHandle: { stop: () => void } | null = null;
  let badgeTransitionSeq = 0;
  let diagBadgeAnimationHandle: { stop: () => void } | null = null;
  let diagBadgeIconAnimationHandle: { stop: () => void } | null = null;
  let diagBadgeLabelAnimationHandle: { stop: () => void } | null = null;
  let diagBadgeGlowAnimationHandle: { stop: () => void } | null = null;
  let diagBadgeTransitionSeq = 0;
  let pillAnimationHandles: Array<{ stop: () => void }> = [];
  let hasRunHttpProbe = false;
  let isRunningHttpProbe = false;
  let lastXRobotsHeader: string | null = null;
  let lastXRobotsChecked = false;
  let activeRobotsPopover: 'header' | 'footer' | null = null;
  let lastFaqSchemaKey: string | null = null;
  let faqCopyTimer: number | null = null;
  let seoDiagSearchQuery = '';

  // Editor State
  let editingPostId: string | null = null;
  let currentEditorFeaturedImageUrl = '';
  let originalPostImageUrl = '';
  let sessionUploadedImages = new Set<string>();
  let slugManuallyEdited = false;
  let markdownMode: EditorMarkdownMode = 'write';
  let pendingDeletePost: SupabaseBlogPost | null = null;
  let pendingLinkSelection: { start: number; end: number } | null = null;

  function formatBlogDate(iso: string | null | undefined): string {
    if (!iso) return '—';
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return '—';
    return new Date(ms).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }

  function describeBlogError(error: unknown, actionLabel: string): string {
    if (error && typeof error === 'object') {
      const e = error as { code?: string; message?: string; status?: number };
      if (e.code === '23505') {
        return 'Another article already uses this URL slug. Choose a unique slug before saving.';
      }
      if (e.code === '42501' || e.status === 403) {
        return `Admin permission denied while attempting to ${actionLabel}. Verify RLS policies for blog_posts and blog-media.`;
      }
      if (typeof e.message === 'string' && e.message.trim()) {
        return e.message.trim();
      }
    }
    if (error instanceof Error && error.message) return error.message;
    return `Could not ${actionLabel}. Please try again.`;
  }

  function showBlogBanner(message: string, variant: 'success' | 'error' | 'info' = 'info'): void {
    if (!blogFeedbackBanner || !blogFeedbackText || !blogFeedbackIcon) return;
    blogFeedbackText.textContent = message;
    blogFeedbackBanner.classList.remove(
      'hidden',
      'bg-[#e4fef1]',
      'border-[#a7dfc0]',
      'text-[#095d39]',
      'bg-[#fff5f5]',
      'border-[#fecaca]',
      'text-[#991b1b]',
      'bg-[#f0f9ff]',
      'border-[#bae6fd]',
      'text-[#0369a1]'
    );
    if (variant === 'success') {
      blogFeedbackBanner.classList.add('bg-[#e4fef1]', 'border-[#a7dfc0]', 'text-[#095d39]');
      blogFeedbackIcon.className = 'fa-solid fa-circle-check shrink-0';
    } else if (variant === 'error') {
      blogFeedbackBanner.classList.add('bg-[#fff5f5]', 'border-[#fecaca]', 'text-[#991b1b]');
      blogFeedbackIcon.className = 'fa-solid fa-triangle-exclamation shrink-0';
    } else {
      blogFeedbackBanner.classList.add('bg-[#f0f9ff]', 'border-[#bae6fd]', 'text-[#0369a1]');
      blogFeedbackIcon.className = 'fa-solid fa-circle-info shrink-0';
    }
  }

  function hideBlogBanner(): void {
    blogFeedbackBanner?.classList.add('hidden');
  }

  function showImageFeedback(message: string, isError: boolean): void {
    if (!blogImageFeedback) return;
    if (!message) {
      blogImageFeedback.textContent = '';
      blogImageFeedback.classList.add('hidden');
      return;
    }
    blogImageFeedback.textContent = message;
    blogImageFeedback.className = isError
      ? 'text-[11px] font-medium leading-relaxed text-[#dc2626]'
      : 'text-[11px] font-medium leading-relaxed text-[#095d39]';
    blogImageFeedback.classList.remove('hidden');
  }

  function setUploadProgress(percent: number | null, label = 'Uploading image...'): void {
    if (!blogImageProgressWrap || !blogImageProgressBar || !blogImageProgressPercent || !blogImageProgressLabel) {
      return;
    }
    if (percent === null) {
      blogImageProgressWrap.classList.add('hidden');
      blogImageProgressBar.style.width = '0%';
      blogImageProgressPercent.textContent = '0%';
      return;
    }
    const clamped = Math.max(0, Math.min(100, Math.round(percent)));
    blogImageProgressWrap.classList.remove('hidden');
    blogImageProgressLabel.textContent = label;
    blogImageProgressBar.style.width = `${clamped}%`;
    blogImageProgressPercent.textContent = `${clamped}%`;
  }

  function updateSectionNavButtons(): void {
    const isOrders = activeSection === 'orders';
    const isBlog = activeSection === 'blog';
    const isSeo = activeSection === 'seo';
    const pairs: Array<[HTMLButtonElement | null, boolean]> = [
      [adminNavOrdersBtn, isOrders],
      [adminNavBlogBtn, isBlog],
      [adminNavSeoBtn, isSeo],
      [adminMobileOrdersBtn, isOrders],
      [adminMobileBlogBtn, isBlog],
      [adminMobileSeoBtn, isSeo],
    ];
    pairs.forEach(([btn, active]) => {
      if (!btn) return;
      const isDesktop = btn.closest('#adminSectionNav') !== null;
      btn.setAttribute('aria-selected', String(active));
      btn.classList.toggle('bg-[#168C54]', active && isDesktop);
      btn.classList.toggle('bg-[#095d39]', active && !isDesktop);
      btn.classList.toggle('text-white', active);
      btn.classList.toggle('shadow-xs', active);
      btn.classList.toggle('font-semibold', active);
      btn.classList.toggle('text-[#3d5a4c]', !active);
      btn.classList.toggle('font-medium', !active);
    });
  }

  function switchSection(section: AdminSection): void {
    activeSection = section;
    updateSectionNavButtons();
    adminOrdersSection?.classList.toggle('hidden', section !== 'orders');
    adminBlogSection?.classList.toggle('hidden', section !== 'blog');
    adminSeoSection?.classList.toggle('hidden', section !== 'seo');

    if (section === 'blog' && currentAdmin && !hasLoadedPosts && !isLoadingPosts) {
      void refreshPosts();
    }
    if (section === 'seo') {
      // Replay the diagnostics badge Framer Motion entrance whenever the panel becomes visible.
      lastDiagBadgeStateKey = null;
      updateSeoAndSerpPreview();
      if (!hasRunHttpProbe && !isRunningHttpProbe) {
        void runSeoHttpProbe();
      }
    }

    try {
      const nextUrl = new URL(window.location.href);
      if (section === 'blog') {
        nextUrl.searchParams.set('view', 'blog');
      } else if (section === 'seo') {
        nextUrl.searchParams.set('view', 'seo');
      } else {
        nextUrl.searchParams.delete('view');
      }
      window.history.replaceState({}, '', `${nextUrl.pathname}${nextUrl.search}`);
    } catch {
      // Ignore history errors in restricted contexts
    }
  }

  function renderBlogStats(): void {
    const stats = computeBlogDashboardStats(allPosts);
    if (blogKpiTotal) blogKpiTotal.textContent = String(stats.total);
    if (blogKpiPublished) blogKpiPublished.textContent = String(stats.published);
    if (blogKpiDraft) blogKpiDraft.textContent = String(stats.draft);
    if (blogKpiFeatured) blogKpiFeatured.textContent = String(stats.featured);
  }

  function syncCategoryFilterOptions(categories: string[]): void {
    if (!blogCategoryFilter) return;
    const previous = categoryFilter;
    blogCategoryFilter.replaceChildren();
    const allOpt = document.createElement('option');
    allOpt.value = 'all';
    allOpt.textContent = 'All Categories';
    blogCategoryFilter.appendChild(allOpt);
    categories.forEach((cat) => {
      const opt = document.createElement('option');
      opt.value = cat;
      opt.textContent = cat;
      blogCategoryFilter.appendChild(opt);
    });
    if (previous === 'all' || categories.includes(previous)) {
      blogCategoryFilter.value = previous;
    } else {
      categoryFilter = 'all';
      blogCategoryFilter.value = 'all';
    }
  }

  function renderBlogDashboard(): void {
    renderBlogStats();
    const pageResult = filterAndPaginateBlogPosts(allPosts, {
      search: searchQuery,
      status: statusFilter,
      category: categoryFilter,
      page: currentPage,
      pageSize: BLOG_PAGE_SIZE,
    });
    currentPage = pageResult.page;
    syncCategoryFilterOptions(pageResult.categories);

    if (!blogTableBody) return;
    blogTableBody.replaceChildren();

    if (pageResult.totalFiltered === 0) {
      blogTableEmpty?.classList.remove('hidden');
      blogPaginationWrap?.classList.add('hidden');
      if (blogTableEmptyTitle) {
        blogTableEmptyTitle.textContent =
          allPosts.length === 0 ? 'No articles created yet' : 'No matching articles';
      }
      if (blogTableEmptySub) {
        blogTableEmptySub.textContent =
          allPosts.length === 0
            ? 'Create your first prepress or print production guide to publish on pressreadyart.com/blog.'
            : 'Try adjusting your search query, status filter, or category filter.';
      }
      return;
    }

    blogTableEmpty?.classList.add('hidden');

    pageResult.items.forEach((post) => {
      const tr = document.createElement('tr');
      tr.className = 'hover:bg-[#e4fef1] transition-colors align-middle';

      // 1. Thumbnail
      const thumbTd = document.createElement('td');
      thumbTd.className = 'py-3 px-4';
      const thumbBox = document.createElement('div');
      thumbBox.className =
        'w-14 h-10 rounded-lg border border-[#d4e6dc] bg-[#e4fef1] overflow-hidden flex items-center justify-center shrink-0';
      if (post.featured_image_url && isValidSafeBlogUrl(post.featured_image_url)) {
        const img = document.createElement('img');
        img.src = post.featured_image_url;
        img.alt = post.title || 'Article thumbnail';
        img.loading = 'lazy';
        img.className = 'w-full h-full object-cover';
        img.addEventListener('error', () => {
          thumbBox.replaceChildren();
          const icon = document.createElement('i');
          icon.className = 'fa-regular fa-image text-xs text-[#8ccaa9]';
          thumbBox.appendChild(icon);
        });
        thumbBox.appendChild(img);
      } else {
        const icon = document.createElement('i');
        icon.className = 'fa-regular fa-image text-xs text-[#8ccaa9]';
        thumbBox.appendChild(icon);
      }
      thumbTd.appendChild(thumbBox);

      // 2. Title + Excerpt
      const titleTd = document.createElement('td');
      titleTd.className = 'py-3 px-4 max-w-[300px]';
      const titleWrap = document.createElement('div');
      titleWrap.className = 'flex items-center gap-1.5';
      const titleBtn = document.createElement('button');
      titleBtn.type = 'button';
      titleBtn.className =
        'text-left font-bold text-[#0f3325] hover:text-[#095d39] hover:underline truncate cursor-pointer';
      titleBtn.textContent = post.title || 'Untitled Article';
      titleBtn.addEventListener('click', () => openEditorForPost(post));
      titleWrap.appendChild(titleBtn);
      if (isFeaturedPost(post)) {
        const starBadge = document.createElement('span');
        starBadge.className =
          'inline-flex items-center px-1.5 py-0.5 rounded bg-[#dbeafe] text-[#1e40af] text-[10px] font-semibold shrink-0';
        starBadge.textContent = 'Featured';
        titleWrap.appendChild(starBadge);
      }
      const excerptEl = document.createElement('p');
      excerptEl.className = 'text-[11px] text-[#719280] truncate mt-0.5';
      excerptEl.textContent = post.excerpt || 'No excerpt yet';
      titleTd.append(titleWrap, excerptEl);

      // 3. Slug
      const slugTd = document.createElement('td');
      slugTd.className = 'py-3 px-4';
      const slugCode = document.createElement('code');
      slugCode.className = 'font-mono text-[11px] text-[#3d5a4c] bg-[#e4fef1] px-2 py-0.5 rounded border border-[#e2eee7]';
      slugCode.textContent = `/${post.slug}`;
      slugTd.appendChild(slugCode);

      // 4. Category
      const catTd = document.createElement('td');
      catTd.className = 'py-3 px-4 text-[#3d5a4c] font-medium';
      catTd.textContent = post.category || 'Uncategorized';

      // 5. Status
      const statusTd = document.createElement('td');
      statusTd.className = 'py-3 px-4';
      const isPublished = post.status === 'published';
      const statusBadge = document.createElement('span');
      statusBadge.className = isPublished
        ? 'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#e4fef1] text-[#095d39] border border-[#a7dfc0] text-[11px] font-semibold'
        : 'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#fef3c7] text-[#92400e] border border-[#fde68a] text-[11px] font-semibold';
      statusBadge.textContent = isPublished ? 'Published' : 'Draft';
      statusTd.appendChild(statusBadge);

      // 6. Updated Date
      const dateTd = document.createElement('td');
      dateTd.className = 'py-3 px-4 text-[#567365] whitespace-nowrap';
      dateTd.textContent = formatBlogDate(post.updated_at || post.created_at);

      // 7. Actions
      const actionsTd = document.createElement('td');
      actionsTd.className = 'py-3 px-4 text-right';
      const actionsWrap = document.createElement('div');
      actionsWrap.className = 'inline-flex items-center justify-end gap-1.5 flex-wrap';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className =
        'px-2.5 py-1 rounded-lg border border-[#d4e6dc] bg-white hover:bg-[#e4fef1] text-[11px] font-semibold text-[#0f3325] cursor-pointer transition-colors';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', () => openEditorForPost(post));

      const statusToggleBtn = document.createElement('button');
      statusToggleBtn.type = 'button';
      statusToggleBtn.className = isPublished
        ? 'px-2.5 py-1 rounded-lg border border-[#fde68a] bg-[#fef3c7] hover:bg-[#fde68a] text-[11px] font-semibold text-[#92400e] cursor-pointer transition-colors'
        : 'px-2.5 py-1 rounded-lg border border-[#a7dfc0] bg-[#e4fef1] text-[11px] font-semibold text-[#095d39] cursor-pointer transition-colors';
      statusToggleBtn.textContent = isPublished ? 'Unpublish' : 'Publish';
      statusToggleBtn.addEventListener('click', () => {
        void handleQuickRowStatusToggle(post);
      });

      const previewBtn = document.createElement('button');
      previewBtn.type = 'button';
      previewBtn.className =
        'px-2.5 py-1 rounded-lg border border-[#d4e6dc] bg-white hover:bg-[#e4fef1] text-[11px] font-semibold text-[#3d5a4c] cursor-pointer transition-colors';
      previewBtn.textContent = 'Preview';
      previewBtn.addEventListener('click', () => openArticlePreviewModalFromPost(post));

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className =
        'px-2.5 py-1 rounded-lg border border-[#fecaca] bg-[#fff5f5] hover:bg-[#fee2e2] text-[11px] font-semibold text-[#991b1b] cursor-pointer transition-colors';
      deleteBtn.textContent = 'Delete';
      deleteBtn.addEventListener('click', () => openDeleteModal(post));

      actionsWrap.append(editBtn, statusToggleBtn, previewBtn, deleteBtn);
      actionsTd.appendChild(actionsWrap);

      tr.append(thumbTd, titleTd, slugTd, catTd, statusTd, dateTd, actionsTd);
      blogTableBody.appendChild(tr);
    });

    // Pagination UI
    if (blogPaginationWrap && blogPaginationSummary && blogPageIndicator && blogPrevPageBtn && blogNextPageBtn) {
      blogPaginationWrap.classList.remove('hidden');
      blogPaginationSummary.textContent = `Showing ${pageResult.startIndex + 1}–${pageResult.endIndex} of ${pageResult.totalFiltered} articles`;
      blogPageIndicator.textContent = `${pageResult.page} / ${pageResult.totalPages}`;
      blogPrevPageBtn.disabled = pageResult.page <= 1;
      blogNextPageBtn.disabled = pageResult.page >= pageResult.totalPages;
    }
  }

  async function refreshPosts(): Promise<void> {
    if (!currentAdmin) return;
    isLoadingPosts = true;
    blogTableLoading?.classList.remove('hidden');
    try {
      allPosts = await listAdminBlogPosts();
      hasLoadedPosts = true;
      renderBlogDashboard();
    } catch (error) {
      showBlogBanner(describeBlogError(error, 'load articles'), 'error');
    } finally {
      isLoadingPosts = false;
      blogTableLoading?.classList.add('hidden');
    }
  }

  function showDashboardView(): void {
    blogEditorView?.classList.add('hidden');
    blogDashboardView?.classList.remove('hidden');
    closeLinkPopover();
  }

  function showEditorView(): void {
    blogDashboardView?.classList.add('hidden');
    blogEditorView?.classList.remove('hidden');
  }

  function updateSlugPreviewUrl(): void {
    if (!blogSlugPreviewUrl) return;
    const rawSlug = blogSlugInput?.value.trim() || 'article-slug';
    blogSlugPreviewUrl.textContent = `https://pressreadyart.com/blog/${rawSlug}`;
  }

  function updateFeaturedImagePreview(url: string): void {
    currentEditorFeaturedImageUrl = url.trim();
    if (!blogImagePreviewImg || !blogImageEmptyState || !blogImageRemoveBtn || !blogImageUploadBtnLabel) {
      return;
    }
    if (currentEditorFeaturedImageUrl && isValidSafeBlogUrl(currentEditorFeaturedImageUrl)) {
      blogImagePreviewImg.src = currentEditorFeaturedImageUrl;
      blogImagePreviewImg.classList.remove('hidden');
      blogImageEmptyState.classList.add('hidden');
      blogImageRemoveBtn.classList.remove('hidden');
      blogImageUploadBtnLabel.textContent = 'Replace Image';
    } else {
      blogImagePreviewImg.src = '';
      blogImagePreviewImg.classList.add('hidden');
      blogImageEmptyState.classList.remove('hidden');
      blogImageRemoveBtn.classList.add('hidden');
      blogImageUploadBtnLabel.textContent = 'Upload Image';
    }
  }

  interface RobotsCheckItem {
    label: string;
    value: string;
    status: 'ok' | 'warn' | 'error' | 'info';
  }

  interface LiveRobotsCompliance {
    raw: string;
    state: 'protected' | 'warning' | 'missing';
    summary: string;
    details: string;
    tokens: string[];
    duplicateCount: number;
    conflicts: string[];
    googlebotRaw: string;
    verifiedAt: string;
    passed: boolean;
    checks: RobotsCheckItem[];
  }

  function parseDirectiveTokens(rawValues: string[]): string[] {
    const seen = new Set<string>();
    const ordered: string[] = [];
    rawValues.forEach((raw) => {
      raw
        .toLowerCase()
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean)
        .forEach((token) => {
          if (!seen.has(token)) {
            seen.add(token);
            ordered.push(token);
          }
        });
    });
    return ordered;
  }

  function readLiveRobotsMeta(): LiveRobotsCompliance {
    const robotsEls = Array.from(document.querySelectorAll('meta[name="robots" i]'));
    const rawValues = robotsEls.map((el) => (el.getAttribute('content') || '').trim());
    const nonEmptyRaw = rawValues.filter(Boolean);
    const raw = nonEmptyRaw.join(' | ');
    const tokens = parseDirectiveTokens(nonEmptyRaw);
    const duplicateCount = robotsEls.length;
    const verifiedAt = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    const hasNone = tokens.includes('none');
    const hasAll = tokens.includes('all');
    const hasNoindex = tokens.includes('noindex') || hasNone;
    const hasNofollow = tokens.includes('nofollow') || hasNone;
    const hasIndex = tokens.includes('index') || hasAll;
    const hasFollow = tokens.includes('follow') || hasAll;

    const conflicts: string[] = [];
    if (duplicateCount > 1) {
      conflicts.push(`${duplicateCount} duplicate meta[name="robots"] tags`);
    }
    if (hasIndex && hasNoindex) {
      conflicts.push('conflicting index + noindex');
    }
    if (hasFollow && hasNofollow) {
      conflicts.push('conflicting follow + nofollow');
    }

    const googlebotEls = Array.from(document.querySelectorAll('meta[name="googlebot" i]'));
    const googlebotRawValues = googlebotEls
      .map((el) => (el.getAttribute('content') || '').trim())
      .filter(Boolean);
    const googlebotRaw = googlebotRawValues.join(' | ');
    const googlebotTokens = parseDirectiveTokens(googlebotRawValues);
    const googlebotHasSafe =
      googlebotTokens.includes('none') ||
      (googlebotTokens.includes('noindex') && googlebotTokens.includes('nofollow'));
    const googlebotConflicts =
      googlebotRawValues.length > 0 &&
      (googlebotTokens.includes('index') || googlebotTokens.includes('all') || !googlebotHasSafe);

    if (googlebotConflicts) {
      conflicts.push(`googlebot override (${googlebotRaw})`);
    }

    const xRobotsLower = (lastXRobotsHeader || '').toLowerCase();
    const xRobotsHasNoindex = xRobotsLower.includes('noindex') || xRobotsLower.includes('none');
    const xRobotsHasIndexConflict =
      lastXRobotsChecked &&
      Boolean(lastXRobotsHeader) &&
      (xRobotsLower.includes('all') || (xRobotsLower.includes('index') && !xRobotsLower.includes('noindex')));

    const checks: RobotsCheckItem[] = [];
    checks.push({
      label: 'meta[name="robots"] count',
      value: duplicateCount === 0 ? '0 (missing)' : `${duplicateCount} tag${duplicateCount === 1 ? '' : 's'}`,
      status: duplicateCount === 1 ? 'ok' : duplicateCount === 0 ? 'error' : 'warn',
    });
    checks.push({
      label: 'Effective directives',
      value: tokens.length > 0 ? tokens.join(', ') : 'none found',
      status: hasNoindex && hasNofollow ? 'ok' : tokens.length === 0 ? 'error' : 'warn',
    });
    checks.push({
      label: 'Directive conflicts',
      value: conflicts.length === 0 ? 'None detected' : `${conflicts.length} issue${conflicts.length === 1 ? '' : 's'}`,
      status: conflicts.length === 0 ? 'ok' : 'warn',
    });
    checks.push({
      label: 'googlebot override',
      value:
        googlebotRawValues.length === 0
          ? 'None (inherits robots)'
          : googlebotConflicts
            ? `${googlebotRaw} (review)`
            : `${googlebotRaw} (ok)`,
      status: googlebotRawValues.length === 0 ? 'info' : googlebotConflicts ? 'warn' : 'ok',
    });
    checks.push({
      label: 'HTTP X-Robots-Tag',
      value: !lastXRobotsChecked
        ? 'Not probed yet'
        : lastXRobotsHeader
          ? lastXRobotsHeader
          : 'Not set on response',
      status: !lastXRobotsChecked
        ? 'info'
        : xRobotsHasNoindex
          ? 'ok'
          : xRobotsHasIndexConflict
            ? 'warn'
            : 'info',
    });

    let state: LiveRobotsCompliance['state'] = 'protected';
    let summary = 'noindex, nofollow';

    if (duplicateCount === 0 || !raw) {
      state = 'missing';
      summary = 'missing';
    } else if (conflicts.length > 0) {
      state = 'warning';
      summary = duplicateCount > 1 ? `duplicate (${duplicateCount})` : 'conflict';
    } else if (hasNoindex && hasNofollow) {
      state = 'protected';
      summary = tokens.includes('none') && !tokens.includes('noindex') ? 'none' : tokens.join(', ');
    } else {
      state = 'warning';
      summary = tokens.join(', ');
    }

    const passed = state === 'protected' && conflicts.length === 0;
    const detailParts = [
      passed
        ? `Verified compliant at ${verifiedAt}: ${raw}`
        : state === 'missing'
          ? `Non-compliant at ${verifiedAt}: no <meta name="robots"> tag detected`
          : `Review required at ${verifiedAt}: ${raw || 'empty'}${conflicts.length ? ` (${conflicts.join('; ')})` : ''}`,
      'Click to inspect or re-verify.',
    ];

    return {
      raw,
      state,
      summary,
      details: detailParts.join(' · '),
      tokens,
      duplicateCount,
      conflicts,
      googlebotRaw,
      verifiedAt,
      passed,
      checks,
    };
  }

  function readLivePageMetaConfig(): {
    titleLen: number;
    descLen: number;
    canonicalHref: string;
  } {
    const titleLen = (document.title || '').trim().length;
    const descEl = document.querySelector('meta[name="description"]');
    const descLen = (descEl?.getAttribute('content') || '').trim().length;
    const canonicalEl = document.querySelector('link[rel="canonical"]');
    const canonicalHref = (canonicalEl?.getAttribute('href') || '').trim();
    return { titleLen, descLen, canonicalHref };
  }

  function renderRobotsPopoverContent(popover: HTMLElement | null, robots: LiveRobotsCompliance): void {
    if (!popover) return;
    popover.textContent = '';

    const header = document.createElement('div');
    header.className = 'flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[#e2eee7]';

    const title = document.createElement('span');
    title.className = 'text-[11px] font-bold text-[#0f3325]';
    title.textContent = 'Live Robots Verification';

    const statusBadge = document.createElement('span');
    statusBadge.className =
      robots.state === 'protected'
        ? 'inline-flex items-center px-2 py-0.5 rounded-full border border-[#a7dfc0] bg-[#e4fef1] text-[10px] font-semibold text-[#095d39]'
        : robots.state === 'warning'
          ? 'inline-flex items-center px-2 py-0.5 rounded-full border border-[#fde68a] bg-[#fffbeb] text-[10px] font-semibold text-[#92400e]'
          : 'inline-flex items-center px-2 py-0.5 rounded-full border border-[#fecaca] bg-[#fff5f5] text-[10px] font-semibold text-[#991b1b]';
    statusBadge.textContent =
      robots.state === 'protected' ? 'Verified' : robots.state === 'warning' ? 'Review' : 'Missing';

    header.append(title, statusBadge);
    popover.appendChild(header);

    const list = document.createElement('div');
    list.className = 'space-y-1.5 text-[11px]';
    robots.checks.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'flex items-start justify-between gap-2';

      const labelEl = document.createElement('span');
      labelEl.className = 'text-[#567365] font-medium shrink-0';
      labelEl.textContent = item.label;

      const valueEl = document.createElement('span');
      valueEl.className = `font-mono font-semibold text-right break-all ${
        item.status === 'ok'
          ? 'text-[#095d39]'
          : item.status === 'warn'
            ? 'text-[#b45309]'
            : item.status === 'error'
              ? 'text-[#dc2626]'
              : 'text-[#567365]'
      }`;
      valueEl.textContent = item.value;

      row.append(labelEl, valueEl);
      list.appendChild(row);
    });
    popover.appendChild(list);

    if (robots.conflicts.length > 0) {
      const conflictBox = document.createElement('p');
      conflictBox.className =
        'mt-2 rounded-lg border border-[#fde68a] bg-[#fffbeb] px-2.5 py-1.5 text-[10px] font-medium text-[#92400e]';
      conflictBox.textContent = robots.conflicts.join(' · ');
      popover.appendChild(conflictBox);
    }

    const footer = document.createElement('div');
    footer.className = 'mt-2.5 pt-2 border-t border-[#e2eee7] flex items-center justify-between gap-2';

    const stamp = document.createElement('span');
    stamp.className = 'font-mono text-[10px] text-[#719280]';
    stamp.textContent = `Verified ${robots.verifiedAt}`;

    const recheckBtn = document.createElement('button');
    recheckBtn.type = 'button';
    recheckBtn.className = 'text-[11px] font-semibold text-[#095d39] hover:underline cursor-pointer';
    recheckBtn.textContent = 'Re-verify now';
    recheckBtn.addEventListener('click', (evt) => {
      evt.stopPropagation();
      lastRobotsComplianceKey = null;
      updateSeoAndSerpPreview();
    });

    footer.append(stamp, recheckBtn);
    popover.appendChild(footer);
  }

  function applyRobotsPillState(
    pill: HTMLElement | null,
    dot: HTMLElement | null,
    textEl: HTMLElement | null,
    iconEl: HTMLElement | null,
    robots: LiveRobotsCompliance,
    baseDisplayClass: string
  ): void {
    if (!pill || !dot || !textEl) return;
    if (robots.state === 'protected') {
      pill.className = `${baseDisplayClass} items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[#a7dfc0] bg-[#e4fef1] text-[11px] font-mono font-semibold text-[#095d39] whitespace-nowrap cursor-pointer transition-colors hover:brightness-95 focus:outline-none focus:ring-2 focus:ring-[#17b978]/30`;
      dot.className = 'w-1.5 h-1.5 rounded-full bg-[#17b978] shrink-0';
      textEl.textContent = `robots: ${robots.summary}`;
      if (iconEl) iconEl.className = 'fa-solid fa-circle-check text-[9px] text-[#17b978] shrink-0';
    } else if (robots.state === 'warning') {
      pill.className = `${baseDisplayClass} items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[#fde68a] bg-[#fffbeb] text-[11px] font-mono font-semibold text-[#92400e] whitespace-nowrap cursor-pointer transition-colors hover:brightness-95 focus:outline-none focus:ring-2 focus:ring-[#f59e0b]/30`;
      dot.className = 'w-1.5 h-1.5 rounded-full bg-[#f59e0b] shrink-0';
      textEl.textContent = `robots: ${robots.summary}`;
      if (iconEl) iconEl.className = 'fa-solid fa-circle-exclamation text-[9px] text-[#f59e0b] shrink-0';
    } else {
      pill.className = `${baseDisplayClass} items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[#fecaca] bg-[#fff5f5] text-[11px] font-mono font-semibold text-[#991b1b] whitespace-nowrap cursor-pointer transition-colors hover:brightness-95 focus:outline-none focus:ring-2 focus:ring-[#dc2626]/30`;
      dot.className = 'w-1.5 h-1.5 rounded-full bg-[#dc2626] shrink-0';
      textEl.textContent = 'robots: missing';
      if (iconEl) iconEl.className = 'fa-solid fa-triangle-exclamation text-[9px] text-[#dc2626] shrink-0';
    }
    pill.dataset.robotsState = robots.state;
    pill.dataset.robotsVerified = String(robots.passed);
    pill.title = robots.details;
    pill.setAttribute('aria-label', robots.details);
  }

  function prefersReducedMotion(): boolean {
    try {
      return Boolean(
        typeof window !== 'undefined' &&
          typeof window.matchMedia === 'function' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches
      );
    } catch {
      return false;
    }
  }

  function animateComplianceElement(
    element: HTMLElement | null,
    keyframes: { opacity: number[]; scale: number[]; y?: number[] },
    duration = 0.3
  ): { stop: () => void } | null {
    if (!element || prefersReducedMotion()) return null;
    try {
      return animate(element, keyframes, {
        duration,
        ease: [0.16, 1, 0.3, 1],
      });
    } catch {
      return null;
    }
  }

  function transitionValidationBadge(options: {
    badge: HTMLElement | null;
    icon: HTMLElement | null;
    label: HTMLElement | null;
    tone: 'compliant' | 'warning' | 'error';
    text: string;
    stateKey: string;
    isFirst: boolean;
    onStart: (handles: {
      badge: { stop: () => void } | null;
      icon: { stop: () => void } | null;
      label: { stop: () => void } | null;
      glow: { stop: () => void } | null;
    }) => void;
    getCurrentSeq: () => number;
    bumpSeq: () => number;
    stopPrevious: () => void;
  }): void {
    const { badge, icon, label, tone, text, stateKey, isFirst, onStart, getCurrentSeq, bumpSeq, stopPrevious } = options;
    if (!badge || !icon || !label) return;

    const resetStyles = (): void => {
      badge.style.opacity = '1';
      badge.style.transform = '';
      badge.style.filter = '';
      badge.style.boxShadow = '';
      icon.style.opacity = '1';
      icon.style.transform = '';
      label.style.opacity = '1';
      label.style.transform = '';
    };

    const getToneGlow = (): string => {
      if (tone === 'error') return 'rgba(220, 38, 38, 0.34)';
      if (tone === 'warning') return 'rgba(245, 158, 11, 0.36)';
      return 'rgba(23, 185, 120, 0.36)';
    };

    const applyVisualState = (): void => {
      if (tone === 'error') {
        badge.className =
          'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[#fecaca] bg-[#fff5f5] text-[11px] font-semibold text-[#991b1b] whitespace-nowrap will-change-transform';
        icon.className = 'fa-solid fa-triangle-exclamation text-[10px] text-[#dc2626]';
      } else if (tone === 'warning') {
        badge.className =
          'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[#fde68a] bg-[#fffbeb] text-[11px] font-semibold text-[#92400e] whitespace-nowrap will-change-transform';
        icon.className = 'fa-solid fa-circle-exclamation text-[10px] text-[#f59e0b]';
      } else {
        badge.className =
          'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[#a7dfc0] bg-[#e4fef1] text-[11px] font-semibold text-[#095d39] whitespace-nowrap will-change-transform';
        icon.className = 'fa-solid fa-circle-check text-[10px] text-[#17b978]';
      }
      label.textContent = text;
      badge.dataset.seoBadgeState = tone;
      badge.dataset.seoBadgeKey = stateKey;
    };

    const runSpringEntry = (seq: number): void => {
      if (seq !== getCurrentSeq()) return;
      try {
        const glowColor = getToneGlow();
        const badgeHandle = animate(
          badge,
          {
            opacity: [0, 1],
            scale: [0.8, 1],
            y: [8, 0],
            filter: ['blur(3px)', 'blur(0px)'],
          },
          { type: 'spring', stiffness: 460, damping: 22, mass: 0.72 }
        );
        const iconHandle = animate(
          icon,
          {
            opacity: [0, 1],
            scale: [0.35, 1.12, 1],
            rotate: tone === 'compliant' ? [-28, 6, 0] : [-18, 12, 0],
          },
          { duration: 0.42, ease: [0.16, 1, 0.3, 1] }
        );
        const labelHandle = animate(
          label,
          { opacity: [0, 1], x: [5, 0] },
          { duration: 0.24, delay: 0.04, ease: [0.16, 1, 0.3, 1] }
        );
        const glowHandle = animate(
          badge,
          {
            boxShadow: [
              `0 0 0 0px ${glowColor}`,
              `0 0 0 6px rgba(255, 255, 255, 0)`,
            ],
          },
          { duration: 0.65, ease: [0.16, 1, 0.3, 1] }
        );
        onStart({ badge: badgeHandle, icon: iconHandle, label: labelHandle, glow: glowHandle });
        void badgeHandle.finished
          .then(() => {
            if (seq !== getCurrentSeq()) return;
            badge.style.filter = '';
          })
          .catch(() => {});
      } catch {
        resetStyles();
      }
    };

    stopPrevious();
    const seq = bumpSeq();

    if (prefersReducedMotion()) {
      applyVisualState();
      resetStyles();
      return;
    }

    if (isFirst) {
      applyVisualState();
      runSpringEntry(seq);
      return;
    }

    // Smooth blurred exit transition before swapping status visual and springing back in with a tone pulse.
    try {
      const exitHandle = animate(
        badge,
        { opacity: 0, scale: 0.86, y: -6, filter: 'blur(3px)' },
        { duration: 0.14, ease: [0.4, 0, 1, 1] }
      );
      onStart({ badge: exitHandle, icon: null, label: null, glow: null });
      void exitHandle.finished
        .then(() => {
          if (seq !== getCurrentSeq()) return;
          applyVisualState();
          runSpringEntry(seq);
        })
        .catch(() => {
          if (seq !== getCurrentSeq()) return;
          applyVisualState();
          resetStyles();
        });
    } catch {
      applyVisualState();
      resetStyles();
    }
  }

  interface InspectedHeadTag {
    key: string;
    value: string;
    status: 'ok' | 'review' | 'info' | 'missing';
    statusLabel: string;
  }

  interface ParsedFaqItem {
    question: string;
    answer: string;
  }

  interface FaqSchemaValidation {
    valid: boolean;
    error: string | null;
    items: ParsedFaqItem[];
    prettyJson: string;
    schemaType: string;
  }

  function validateFaqSchemaMarkup(): FaqSchemaValidation {
    if (!seoDiagFaqSchema) {
      return {
        valid: false,
        error: 'No #seoDiagFaqSchema JSON-LD script found.',
        items: [],
        prettyJson: '',
        schemaType: 'missing',
      };
    }

    const raw = (seoDiagFaqSchema.textContent || '').trim();
    if (!raw) {
      return {
        valid: false,
        error: 'FAQ JSON-LD script is empty.',
        items: [],
        prettyJson: '',
        schemaType: 'empty',
      };
    }

    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const contextStr = String(parsed?.['@context'] || '');
      const schemaType = String(parsed?.['@type'] || '');
      const mainEntity = Array.isArray(parsed?.mainEntity) ? parsed.mainEntity : [];
      const items: ParsedFaqItem[] = [];

      mainEntity.forEach((entry) => {
        if (!entry || typeof entry !== 'object') return;
        const q = entry as Record<string, unknown>;
        const question = typeof q.name === 'string' ? q.name.trim() : '';
        const ansObj = q.acceptedAnswer && typeof q.acceptedAnswer === 'object'
          ? (q.acceptedAnswer as Record<string, unknown>)
          : null;
        const answer = ansObj && typeof ansObj.text === 'string' ? ansObj.text.trim() : '';
        if (question && answer) {
          items.push({ question, answer });
        }
      });

      const hasSchemaContext = contextStr.toLowerCase().includes('schema.org');
      const isFaqType = schemaType === 'FAQPage';
      const valid = hasSchemaContext && isFaqType && items.length > 0;
      let error: string | null = null;
      if (!hasSchemaContext) error = 'Missing @context "https://schema.org".';
      else if (!isFaqType) error = `Expected @type "FAQPage", got "${schemaType || 'none'}".`;
      else if (items.length === 0) error = 'mainEntity must contain at least one Question with acceptedAnswer.';

      return {
        valid,
        error,
        items,
        prettyJson: JSON.stringify(parsed, null, 2),
        schemaType: schemaType || 'unknown',
      };
    } catch {
      return {
        valid: false,
        error: 'Invalid JSON syntax inside FAQ schema script.',
        items: [],
        prettyJson: raw,
        schemaType: 'invalid',
      };
    }
  }

  function renderFaqSchemaInspector(): FaqSchemaValidation {
    const result = validateFaqSchemaMarkup();
    const faqKey = `${result.valid}|${result.items.length}|${result.error || ''}|${result.prettyJson.length}`;

    if (seoDiagFaqBadge) {
      seoDiagFaqBadge.textContent = result.valid
        ? 'Valid FAQPage'
        : result.schemaType === 'missing'
          ? 'Missing'
          : 'Invalid Schema';
      seoDiagFaqBadge.className = result.valid
        ? 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[#a7dfc0] bg-[#e4fef1] text-[11px] font-semibold text-[#095d39] whitespace-nowrap'
        : 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[#fecaca] bg-[#fff5f5] text-[11px] font-semibold text-[#991b1b] whitespace-nowrap';
    }
    if (seoDiagFaqCount) {
      seoDiagFaqCount.textContent = result.valid
        ? `${result.items.length} FAQ${result.items.length === 1 ? '' : 's'} indexed`
        : result.error || 'Validation failed';
    }
    if (seoDiagFaqPreview) {
      seoDiagFaqPreview.textContent = result.prettyJson || '(empty JSON-LD)';
    }
    if (seoDiagFaqList && faqKey !== lastFaqSchemaKey) {
      lastFaqSchemaKey = faqKey;
      seoDiagFaqList.textContent = '';
      if (result.items.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'text-xs text-[#991b1b] bg-[#fff5f5] border border-[#fecaca] rounded-xl p-3';
        empty.textContent = result.error || 'No valid FAQ entries found in structured data.';
        seoDiagFaqList.appendChild(empty);
      } else {
        result.items.forEach((item, index) => {
          const details = document.createElement('details');
          details.className = 'group rounded-xl border border-[#d4e6dc] bg-[#f4fbf7] px-3.5 py-2.5 open:bg-white transition-colors';
          if (index === 0) details.open = true;

          const summary = document.createElement('summary');
          summary.className = 'cursor-pointer list-none flex items-center justify-between gap-2 text-xs font-semibold text-[#0f3325]';

          const qText = document.createElement('span');
          qText.textContent = item.question;

          const chevron = document.createElement('i');
          chevron.className = 'fa-solid fa-chevron-down text-[10px] text-[#567365] transition-transform group-open:rotate-180 shrink-0';
          chevron.setAttribute('aria-hidden', 'true');

          summary.append(qText, chevron);

          const answerEl = document.createElement('p');
          answerEl.className = 'mt-2 pt-2 border-t border-[#e2eee7] text-xs text-[#3d5a4c] leading-relaxed';
          answerEl.textContent = item.answer;

          details.append(summary, answerEl);
          seoDiagFaqList.appendChild(details);
        });
      }
    }
    return result;
  }

  function collectLiveHeadTags(
    robots: LiveRobotsCompliance,
    pageMeta: { titleLen: number; descLen: number; canonicalHref: string },
    faqSchema: FaqSchemaValidation
  ): InspectedHeadTag[] {
    const rows: InspectedHeadTag[] = [];
    const titleText = (document.title || '').trim();
    rows.push({
      key: '<title>',
      value: titleText || '(empty)',
      status: pageMeta.titleLen > 0 ? 'ok' : 'missing',
      statusLabel: pageMeta.titleLen > 0 ? `${pageMeta.titleLen} chars` : 'Missing',
    });

    const canonicalEl = document.querySelector('link[rel="canonical"]');
    rows.push({
      key: 'link[rel="canonical"]',
      value: canonicalEl?.getAttribute('href')?.trim() || '(omitted — expected for admin console)',
      status: pageMeta.canonicalHref ? 'review' : 'ok',
      statusLabel: pageMeta.canonicalHref ? 'Review' : 'Omitted · OK',
    });

    let foundRobotsMeta = false;
    document.head?.querySelectorAll('meta').forEach((meta) => {
      const nameAttr = meta.getAttribute('name');
      const propAttr = meta.getAttribute('property');
      const httpEquiv = meta.getAttribute('http-equiv');
      const charset = meta.getAttribute('charset');
      const content = (meta.getAttribute('content') || '').trim();

      let key = 'meta';
      if (nameAttr) key = `meta[name="${nameAttr}"]`;
      else if (propAttr) key = `meta[property="${propAttr}"]`;
      else if (httpEquiv) key = `meta[http-equiv="${httpEquiv}"]`;
      else if (charset) key = 'meta[charset]';

      const displayValue = charset ? charset : content || '(empty)';
      let status: InspectedHeadTag['status'] = 'info';
      let statusLabel = 'Detected';

      if (nameAttr?.toLowerCase() === 'robots') {
        foundRobotsMeta = true;
        status = robots.state === 'protected' ? 'ok' : robots.state === 'warning' ? 'review' : 'missing';
        statusLabel =
          robots.state === 'protected'
            ? 'Protected'
            : robots.duplicateCount > 1
              ? `Duplicate (${robots.duplicateCount})`
              : robots.state === 'warning'
                ? 'Review'
                : 'Missing';
      } else if (nameAttr?.toLowerCase() === 'description') {
        status = content.length > 0 ? (content.length <= 160 ? 'ok' : 'review') : 'missing';
        statusLabel = content.length > 0 ? `${content.length} chars` : 'Missing';
      } else if (nameAttr?.toLowerCase() === 'googlebot') {
        const lower = content.toLowerCase();
        status = lower.includes('noindex') || lower.includes('none') ? 'ok' : 'review';
        statusLabel = lower.includes('noindex') || lower.includes('none') ? 'Restricted' : 'Review';
      }

      rows.push({ key, value: displayValue, status, statusLabel });
    });

    if (!foundRobotsMeta) {
      rows.splice(1, 0, {
        key: 'meta[name="robots"]',
        value: '(not present in <head>)',
        status: 'missing',
        statusLabel: 'Missing',
      });
    }

    document.head?.querySelectorAll('link[rel="alternate"]').forEach((link) => {
      const hreflang = link.getAttribute('hreflang') || 'default';
      const href = link.getAttribute('href') || '(empty)';
      rows.push({
        key: `link[rel="alternate"][${hreflang}]`,
        value: href,
        status: 'info',
        statusLabel: 'Alternate',
      });
    });

    rows.push({
      key: 'script[type="application/ld+json"]#seoDiagFaqSchema',
      value: faqSchema.valid
        ? `schema.org/FAQPage (${faqSchema.items.length} questions)`
        : faqSchema.error || 'Invalid FAQ schema',
      status: faqSchema.valid ? 'ok' : 'missing',
      statusLabel: faqSchema.valid ? 'Valid JSON-LD' : 'Invalid',
    });

    return rows;
  }

  function renderSeoDiagnosticsDashboard(
    robots: LiveRobotsCompliance,
    pageMeta: { titleLen: number; descLen: number; canonicalHref: string }
  ): void {
    if (!adminSeoSection) return;

    const faqSchema = renderFaqSchemaInspector();
    const tags = collectLiveHeadTags(robots, pageMeta, faqSchema);
    const totalChecks = 5;
    let passedChecks = 0;
    let diagWarnings = 0;
    let diagErrors = 0;

    if (robots.state === 'protected') passedChecks += 1;
    else if (robots.state === 'warning') diagWarnings += 1;
    else diagErrors += 1;

    if (!pageMeta.canonicalHref) passedChecks += 1;
    else diagWarnings += 1;

    if (pageMeta.titleLen > 0) passedChecks += 1;
    else diagErrors += 1;

    if (pageMeta.descLen > 0) passedChecks += 1;
    else diagWarnings += 1;

    if (faqSchema.valid) passedChecks += 1;
    else diagWarnings += 1;

    const googlebotEl = document.querySelector('meta[name="googlebot"]');
    const googlebotContent = (googlebotEl?.getAttribute('content') || '').trim();
    const scorePercent = Math.round((passedChecks / totalChecks) * 100);

    if (seoDiagKpiRobots) {
      seoDiagKpiRobots.textContent = robots.state === 'missing' ? 'Missing' : robots.summary;
      seoDiagKpiRobots.className = `text-base font-bold font-mono truncate ${
        robots.state === 'protected'
          ? 'text-[#095d39]'
          : robots.state === 'warning'
            ? 'text-[#b45309]'
            : 'text-[#dc2626]'
      }`;
    }
    if (seoDiagKpiRobotsHint) {
      seoDiagKpiRobotsHint.textContent =
        robots.state === 'protected'
          ? 'Admin route blocked from indexing'
          : robots.state === 'warning'
            ? 'Expected noindex, nofollow'
            : 'No meta[name="robots"] found';
    }
    if (seoDiagKpiCanonical) {
      seoDiagKpiCanonical.textContent = pageMeta.canonicalHref ? 'Present' : 'Omitted';
      seoDiagKpiCanonical.className = `text-base font-bold font-mono truncate ${
        pageMeta.canonicalHref ? 'text-[#b45309]' : 'text-[#095d39]'
      }`;
    }
    if (seoDiagKpiCanonicalHint) {
      seoDiagKpiCanonicalHint.textContent = pageMeta.canonicalHref || 'Admin page omits canonical link';
    }
    if (seoDiagKpiTotal) seoDiagKpiTotal.textContent = String(tags.length);
    if (seoDiagKpiScore) {
      seoDiagKpiScore.textContent = `${scorePercent}%`;
      seoDiagKpiScore.className = `text-2xl font-bold font-mono tabular-nums ${
        diagErrors > 0 ? 'text-[#dc2626]' : diagWarnings > 0 ? 'text-[#b45309]' : 'text-[#095d39]'
      }`;
    }
    if (seoDiagKpiScoreHint) {
      seoDiagKpiScoreHint.textContent = `${passedChecks} of ${totalChecks} core checks passed`;
    }
    if (seoDiagCurrentUrl) seoDiagCurrentUrl.textContent = window.location.href;
    if (seoDiagLastChecked) {
      seoDiagLastChecked.textContent = `Scanned ${new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })}`;
    }

    if (seoDiagRobotsState) {
      seoDiagRobotsState.textContent =
        robots.state === 'protected' ? 'Protected' : robots.state === 'warning' ? 'Review' : 'Missing';
      seoDiagRobotsState.className = `text-[11px] font-mono font-semibold ${
        robots.state === 'protected'
          ? 'text-[#095d39]'
          : robots.state === 'warning'
            ? 'text-[#b45309]'
            : 'text-[#dc2626]'
      }`;
    }
    if (seoDiagRobotsTokens) {
      seoDiagRobotsTokens.textContent = '';
      const tokens = robots.raw
        ? robots.raw
            .toLowerCase()
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean)
        : [];
      if (tokens.length === 0) {
        const emptyChip = document.createElement('span');
        emptyChip.className =
          'inline-flex items-center px-2 py-0.5 rounded-full bg-[#fff5f5] border border-[#fecaca] font-mono text-[11px] font-semibold text-[#991b1b]';
        emptyChip.textContent = 'no directives';
        seoDiagRobotsTokens.appendChild(emptyChip);
      } else {
        tokens.forEach((token) => {
          const isSafe = token === 'noindex' || token === 'nofollow';
          const chip = document.createElement('span');
          chip.className = isSafe
            ? 'inline-flex items-center px-2 py-0.5 rounded-full bg-[#e4fef1] border border-[#a7dfc0] font-mono text-[11px] font-semibold text-[#095d39]'
            : 'inline-flex items-center px-2 py-0.5 rounded-full bg-[#fffbeb] border border-[#fde68a] font-mono text-[11px] font-semibold text-[#92400e]';
          chip.textContent = token;
          seoDiagRobotsTokens.appendChild(chip);
        });
      }
    }

    if (seoDiagCanonicalBadge) {
      seoDiagCanonicalBadge.textContent = pageMeta.canonicalHref ? 'Present · Review' : 'Omitted · OK';
      seoDiagCanonicalBadge.className = `text-[11px] font-mono font-semibold ${
        pageMeta.canonicalHref ? 'text-[#b45309]' : 'text-[#095d39]'
      }`;
    }
    if (seoDiagCanonicalHref) {
      seoDiagCanonicalHref.textContent =
        pageMeta.canonicalHref || 'No <link rel="canonical"> tag detected (expected for admin routes).';
    }
    if (seoDiagGooglebotState) {
      seoDiagGooglebotState.textContent = robots.googlebotRaw || 'None';
      seoDiagGooglebotState.className = `text-[11px] font-mono font-semibold ${
        robots.googlebotRaw ? 'text-[#095d39]' : 'text-[#567365]'
      }`;
    }
    if (seoDiagGooglebotDetail) {
      seoDiagGooglebotDetail.textContent = robots.conflicts.length > 0
        ? `Compliance check flagged: ${robots.conflicts.join('; ')}.`
        : robots.googlebotRaw
          ? `Explicit googlebot directive detected: ${robots.googlebotRaw}`
          : googlebotContent
            ? `Explicit googlebot directive detected: ${googlebotContent}`
            : 'No separate googlebot meta override detected; falls back to robots meta.';
    }

    if (seoDiagMetaTableBody) {
      const q = seoDiagSearchQuery.trim().toLowerCase();
      const filtered = q
        ? tags.filter(
            (row) =>
              row.key.toLowerCase().includes(q) ||
              row.value.toLowerCase().includes(q) ||
              row.statusLabel.toLowerCase().includes(q)
          )
        : tags;

      seoDiagMetaTableBody.textContent = '';
      if (seoDiagMetaEmpty) {
        seoDiagMetaEmpty.classList.toggle('hidden', filtered.length > 0);
      }

      filtered.forEach((row) => {
        const tr = document.createElement('tr');
        tr.className = 'hover:bg-[#f4fbf7] transition-colors';

        const tdKey = document.createElement('td');
        tdKey.className = 'py-2.5 px-4 font-mono text-[11px] font-semibold text-[#0f3325] align-top break-all';
        tdKey.textContent = row.key;

        const tdValue = document.createElement('td');
        tdValue.className = 'py-2.5 px-4 font-mono text-[11px] text-[#3d5a4c] align-top break-words';
        tdValue.textContent = row.value;

        const tdStatus = document.createElement('td');
        tdStatus.className = 'py-2.5 px-4 align-top text-right whitespace-nowrap';
        const pill = document.createElement('span');
        pill.className =
          row.status === 'ok'
            ? 'inline-flex items-center px-2 py-0.5 rounded-full bg-[#e4fef1] border border-[#a7dfc0] text-[10px] font-semibold text-[#095d39]'
            : row.status === 'review'
              ? 'inline-flex items-center px-2 py-0.5 rounded-full bg-[#fffbeb] border border-[#fde68a] text-[10px] font-semibold text-[#92400e]'
              : row.status === 'missing'
                ? 'inline-flex items-center px-2 py-0.5 rounded-full bg-[#fff5f5] border border-[#fecaca] text-[10px] font-semibold text-[#991b1b]'
                : 'inline-flex items-center px-2 py-0.5 rounded-full bg-[#f5f7f6] border border-[#d4e6dc] text-[10px] font-semibold text-[#567365]';
        pill.textContent = row.statusLabel;
        tdStatus.appendChild(pill);

        tr.append(tdKey, tdValue, tdStatus);
        seoDiagMetaTableBody.appendChild(tr);
      });
    }

    const diagTone = diagErrors > 0 ? 'error' : diagWarnings > 0 ? 'warning' : 'compliant';
    const diagText =
      diagErrors > 0
        ? 'Action Needed'
        : diagWarnings > 0
          ? `${diagWarnings} Review Item${diagWarnings === 1 ? '' : 's'}`
          : 'Compliant';
    const diagKey = `${robots.state}|${robots.summary}|${robots.duplicateCount}|${robots.conflicts.join(',')}|${lastXRobotsHeader || ''}|${diagTone}|${diagText}`;

    if (seoDiagStatusBadge) {
      seoDiagStatusBadge.dataset.seoBadgeRobots = robots.state;
      seoDiagStatusBadge.title = robots.details;
    }

    if (diagKey !== lastDiagBadgeStateKey) {
      const isFirst = lastDiagBadgeStateKey === null;
      lastDiagBadgeStateKey = diagKey;
      transitionValidationBadge({
        badge: seoDiagStatusBadge,
        icon: seoDiagStatusIcon,
        label: seoDiagStatusLabel,
        tone: diagTone,
        text: diagText,
        stateKey: diagKey,
        isFirst,
        onStart: ({ badge, icon, label, glow }) => {
          diagBadgeAnimationHandle = badge;
          diagBadgeIconAnimationHandle = icon;
          diagBadgeLabelAnimationHandle = label;
          diagBadgeGlowAnimationHandle = glow;
        },
        getCurrentSeq: () => diagBadgeTransitionSeq,
        bumpSeq: () => {
          diagBadgeTransitionSeq += 1;
          return diagBadgeTransitionSeq;
        },
        stopPrevious: () => {
          diagBadgeAnimationHandle?.stop();
          diagBadgeIconAnimationHandle?.stop();
          diagBadgeLabelAnimationHandle?.stop();
          diagBadgeGlowAnimationHandle?.stop();
        },
      });
    }
  }

  async function runSeoHttpProbe(): Promise<void> {
    if (isRunningHttpProbe) return;
    isRunningHttpProbe = true;
    hasRunHttpProbe = true;
    if (seoDiagProbeBtn) seoDiagProbeBtn.disabled = true;
    if (seoDiagHttpStatus) seoDiagHttpStatus.textContent = 'Checking…';
    if (seoDiagXRobotsHeader) seoDiagXRobotsHeader.textContent = 'Checking…';
    if (seoDiagRobotsTxtStatus) seoDiagRobotsTxtStatus.textContent = 'Checking…';
    if (seoDiagRobotsTxtType) seoDiagRobotsTxtType.textContent = 'Checking…';

    try {
      const pageRes = await fetch(window.location.href, {
        method: 'HEAD',
        cache: 'no-store',
      });
      if (seoDiagHttpStatus) {
        seoDiagHttpStatus.textContent = `${pageRes.status} ${pageRes.statusText || ''}`.trim();
        seoDiagHttpStatus.className = `font-mono text-[11px] font-semibold ${
          pageRes.ok ? 'text-[#095d39]' : 'text-[#b45309]'
        }`;
      }
      const xRobots = pageRes.headers.get('x-robots-tag');
      lastXRobotsHeader = xRobots;
      lastXRobotsChecked = true;
      if (seoDiagXRobotsHeader) {
        seoDiagXRobotsHeader.textContent = xRobots || 'Not set on response';
        seoDiagXRobotsHeader.className = `font-mono text-[11px] font-semibold ${
          xRobots?.toLowerCase().includes('noindex') ? 'text-[#095d39]' : 'text-[#b45309]'
        }`;
      }
      updateSeoAndSerpPreview();
    } catch {
      lastXRobotsHeader = null;
      lastXRobotsChecked = false;
      if (seoDiagHttpStatus) {
        seoDiagHttpStatus.textContent = 'Unavailable';
        seoDiagHttpStatus.className = 'font-mono text-[11px] font-semibold text-[#b45309]';
      }
      if (seoDiagXRobotsHeader) {
        seoDiagXRobotsHeader.textContent = 'Unavailable';
        seoDiagXRobotsHeader.className = 'font-mono text-[11px] font-semibold text-[#b45309]';
      }
    }

    try {
      const robotsRes = await fetch('/robots.txt', {
        method: 'GET',
        cache: 'no-store',
      });
      const contentType = robotsRes.headers.get('content-type') || 'unknown';
      const isPlainText = contentType.toLowerCase().includes('text/plain');
      if (seoDiagRobotsTxtStatus) {
        seoDiagRobotsTxtStatus.textContent = `${robotsRes.status} ${robotsRes.statusText || ''}`.trim();
        seoDiagRobotsTxtStatus.className = `font-mono text-[11px] font-semibold ${
          robotsRes.ok ? 'text-[#095d39]' : 'text-[#b45309]'
        }`;
      }
      if (seoDiagRobotsTxtType) {
        seoDiagRobotsTxtType.textContent = contentType;
        seoDiagRobotsTxtType.className = `font-mono text-[11px] font-semibold ${
          isPlainText ? 'text-[#095d39]' : 'text-[#dc2626]'
        }`;
      }
      if (seoDiagRobotsTxtPreview) {
        const bodyText = await robotsRes.text();
        seoDiagRobotsTxtPreview.textContent = bodyText.slice(0, 600);
        seoDiagRobotsTxtPreview.classList.remove('hidden');
      }
    } catch {
      if (seoDiagRobotsTxtStatus) {
        seoDiagRobotsTxtStatus.textContent = 'Unavailable';
        seoDiagRobotsTxtStatus.className = 'font-mono text-[11px] font-semibold text-[#b45309]';
      }
      if (seoDiagRobotsTxtType) {
        seoDiagRobotsTxtType.textContent = 'Unavailable';
        seoDiagRobotsTxtType.className = 'font-mono text-[11px] font-semibold text-[#b45309]';
      }
      seoDiagRobotsTxtPreview?.classList.add('hidden');
    } finally {
      isRunningHttpProbe = false;
      if (seoDiagProbeBtn) seoDiagProbeBtn.disabled = false;
    }
  }

  function setRobotsPopoverOpen(target: 'header' | 'footer' | null): void {
    activeRobotsPopover = target;
    const showHeader = target === 'header';
    const showFooter = target === 'footer';
    headerRobotsPopover?.classList.toggle('hidden', !showHeader);
    footerRobotsPopover?.classList.toggle('hidden', !showFooter);
    headerRobotsStatusPill?.setAttribute('aria-expanded', String(showHeader));
    pageRobotsStatusPill?.setAttribute('aria-expanded', String(showFooter));
  }

  function updateRobotsStatusPill(): LiveRobotsCompliance {
    const robots = readLiveRobotsMeta();

    applyRobotsPillState(
      pageRobotsStatusPill,
      pageRobotsStatusDot,
      pageRobotsStatusText,
      pageRobotsStatusIcon,
      robots,
      'inline-flex'
    );

    if (headerRobotsStatusPill) {
      const headerDot = headerRobotsStatusPill.querySelector<HTMLElement>('[data-robots-status-dot]');
      const headerText = headerRobotsStatusPill.querySelector<HTMLElement>('[data-robots-status-text]');
      const headerIcon = headerRobotsStatusPill.querySelector<HTMLElement>('[data-robots-status-icon]');
      applyRobotsPillState(
        headerRobotsStatusPill,
        headerDot,
        headerText,
        headerIcon,
        robots,
        'inline-flex'
      );
    }

    renderRobotsPopoverContent(headerRobotsPopover, robots);
    renderRobotsPopoverContent(footerRobotsPopover, robots);

    const robotsKey = `${robots.state}|${robots.summary}|${robots.duplicateCount}|${robots.conflicts.join(',')}|${lastXRobotsHeader || ''}`;
    if (robotsKey !== lastRobotsComplianceKey) {
      lastRobotsComplianceKey = robotsKey;
      pillAnimationHandles.forEach((handle) => handle.stop());
      pillAnimationHandles = [];
      const footerHandle = animateComplianceElement(
        pageRobotsStatusPill,
        { opacity: [0.45, 1], scale: [0.88, 1] },
        0.32
      );
      if (footerHandle) pillAnimationHandles.push(footerHandle);
      const headerHandle = animateComplianceElement(
        headerRobotsStatusPill,
        { opacity: [0.45, 1], scale: [0.88, 1] },
        0.32
      );
      if (headerHandle) pillAnimationHandles.push(headerHandle);
    }

    return robots;
  }

  function updateSeoAndSerpPreview(): void {
    const title = blogTitleInput?.value || '';
    const slug = blogSlugInput?.value || '';
    const excerpt = blogExcerptInput?.value || '';
    const seoTitle = blogSeoTitleInput?.value || '';
    const seoDescription = blogSeoDescInput?.value || '';

    const serp = buildSerpPreviewData({
      title,
      slug,
      excerpt,
      seoTitle,
      seoDescription,
    });

    if (blogSeoTitleCount) {
      blogSeoTitleCount.textContent = `${serp.seoTitleLength} / 60`;
      blogSeoTitleCount.classList.toggle('text-[#b45309]', serp.seoTitleLength > 60);
    }
    if (blogSeoDescCount) {
      blogSeoDescCount.textContent = `${serp.seoDescriptionLength} / 160`;
      blogSeoDescCount.classList.toggle('text-[#b45309]', serp.seoDescriptionLength > 160);
    }
    if (blogSerpUrl) blogSerpUrl.textContent = serp.displayUrl;
    if (blogSerpTitle) blogSerpTitle.textContent = serp.displayTitle;
    if (blogSerpDesc) blogSerpDesc.textContent = serp.displayDescription;
    updateSlugPreviewUrl();

    const robots = updateRobotsStatusPill();
    const pageMeta = readLivePageMetaConfig();
    const effectiveTitleLen = (seoTitle.trim() || title.trim()).length;
    const effectiveDescLen = (seoDescription.trim() || excerpt.trim()).length;
    const normalizedSlug = slug.trim();
    const hasValidSlug = Boolean(normalizedSlug) && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalizedSlug);

    let warnings = 0;
    let errors = 0;

    if (blogSeoRobotsStatus) {
      if (robots.state === 'protected') {
        blogSeoRobotsStatus.textContent = robots.summary;
        blogSeoRobotsStatus.className = 'font-mono font-semibold text-[#095d39]';
      } else if (robots.state === 'warning') {
        blogSeoRobotsStatus.textContent = `${robots.summary} (review)`;
        blogSeoRobotsStatus.className = 'font-mono font-semibold text-[#b45309]';
        warnings += 1;
      } else {
        blogSeoRobotsStatus.textContent = 'missing';
        blogSeoRobotsStatus.className = 'font-mono font-semibold text-[#dc2626]';
        errors += 1;
      }
    }

    if (blogSeoPageTitleStatus) {
      if (pageMeta.titleLen > 0) {
        blogSeoPageTitleStatus.textContent = `${pageMeta.titleLen} chars · ok`;
        blogSeoPageTitleStatus.className = 'font-mono font-semibold text-[#095d39]';
      } else {
        blogSeoPageTitleStatus.textContent = 'missing';
        blogSeoPageTitleStatus.className = 'font-mono font-semibold text-[#dc2626]';
        errors += 1;
      }
    }

    if (blogSeoPageDescStatus) {
      if (pageMeta.descLen > 0) {
        blogSeoPageDescStatus.textContent = `${pageMeta.descLen} chars · ok`;
        blogSeoPageDescStatus.className = 'font-mono font-semibold text-[#095d39]';
      } else {
        blogSeoPageDescStatus.textContent = 'missing';
        blogSeoPageDescStatus.className = 'font-mono font-semibold text-[#b45309]';
        warnings += 1;
      }
    }

    if (blogSeoPageCanonicalStatus) {
      if (pageMeta.canonicalHref) {
        blogSeoPageCanonicalStatus.textContent = 'present (review)';
        blogSeoPageCanonicalStatus.className = 'font-mono font-semibold text-[#b45309]';
        blogSeoPageCanonicalStatus.title = pageMeta.canonicalHref;
        warnings += 1;
      } else {
        blogSeoPageCanonicalStatus.textContent = 'omitted · ok';
        blogSeoPageCanonicalStatus.className = 'font-mono font-semibold text-[#095d39]';
        blogSeoPageCanonicalStatus.title = 'Admin pages intentionally omit a canonical link tag';
      }
    }

    if (blogSeoTitleStatus) {
      if (effectiveTitleLen === 0) {
        blogSeoTitleStatus.textContent = 'missing';
        blogSeoTitleStatus.className = 'font-mono font-semibold text-[#b45309]';
        warnings += 1;
      } else if (serp.seoTitleLength > 60) {
        blogSeoTitleStatus.textContent = `${serp.seoTitleLength} chars (long)`;
        blogSeoTitleStatus.className = 'font-mono font-semibold text-[#b45309]';
        warnings += 1;
      } else {
        blogSeoTitleStatus.textContent = seoTitle.trim() ? 'custom · ok' : 'auto · ok';
        blogSeoTitleStatus.className = 'font-mono font-semibold text-[#095d39]';
      }
    }

    if (blogSeoDescStatus) {
      if (effectiveDescLen === 0) {
        blogSeoDescStatus.textContent = 'missing';
        blogSeoDescStatus.className = 'font-mono font-semibold text-[#b45309]';
        warnings += 1;
      } else if (serp.seoDescriptionLength > 160) {
        blogSeoDescStatus.textContent = `${serp.seoDescriptionLength} chars (long)`;
        blogSeoDescStatus.className = 'font-mono font-semibold text-[#b45309]';
        warnings += 1;
      } else {
        blogSeoDescStatus.textContent = seoDescription.trim() ? 'custom · ok' : 'excerpt · ok';
        blogSeoDescStatus.className = 'font-mono font-semibold text-[#095d39]';
      }
    }

    if (blogSeoSlugStatus) {
      if (hasValidSlug) {
        blogSeoSlugStatus.textContent = 'valid';
        blogSeoSlugStatus.className = 'font-mono font-semibold text-[#095d39]';
      } else {
        blogSeoSlugStatus.textContent = normalizedSlug ? 'invalid' : 'missing';
        blogSeoSlugStatus.className = 'font-mono font-semibold text-[#b45309]';
        warnings += 1;
      }
    }

    if (blogSeoValidationBadge && blogSeoValidationIcon && blogSeoValidationLabel) {
      const badgeTone = errors > 0 ? 'error' : warnings > 0 ? 'warning' : 'compliant';
      const badgeText =
        errors > 0
          ? 'Action Needed'
          : warnings > 0
            ? `${warnings} Check${warnings === 1 ? '' : 's'} Pending`
            : 'Compliant';
      const nextBadgeStateKey = `${robots.state}|${robots.summary}|${robots.duplicateCount}|${robots.conflicts.join(',')}|${lastXRobotsHeader || ''}|${badgeTone}|${badgeText}`;

      if (nextBadgeStateKey !== lastSeoBadgeStateKey) {
        const isFirst = lastSeoBadgeStateKey === null;
        lastSeoBadgeStateKey = nextBadgeStateKey;
        transitionValidationBadge({
          badge: blogSeoValidationBadge,
          icon: blogSeoValidationIcon,
          label: blogSeoValidationLabel,
          tone: badgeTone,
          text: badgeText,
          stateKey: nextBadgeStateKey,
          isFirst,
          onStart: ({ badge, icon, label, glow }) => {
            badgeAnimationHandle = badge;
            badgeIconAnimationHandle = icon;
            badgeLabelAnimationHandle = label;
            badgeGlowAnimationHandle = glow;
          },
          getCurrentSeq: () => badgeTransitionSeq,
          bumpSeq: () => {
            badgeTransitionSeq += 1;
            return badgeTransitionSeq;
          },
          stopPrevious: () => {
            badgeAnimationHandle?.stop();
            badgeIconAnimationHandle?.stop();
            badgeLabelAnimationHandle?.stop();
            badgeGlowAnimationHandle?.stop();
          },
        });
      }
    }

    renderSeoDiagnosticsDashboard(robots, pageMeta);
  }

  function updateMarkdownPreview(): void {
    if (!blogMarkdownPreview || !blogContentInput) return;
    const raw = blogContentInput.value;
    if (!raw.trim()) {
      blogMarkdownPreview.innerHTML =
        '<p class="text-xs italic text-[#719280]">Start typing Markdown to see a live sanitized article preview...</p>';
      return;
    }
    blogMarkdownPreview.innerHTML = renderSafeBlogMarkdown(raw);
  }

  function setMarkdownMode(mode: EditorMarkdownMode): void {
    markdownMode = mode;
    const modeButtons: Array<[HTMLButtonElement | null, EditorMarkdownMode]> = [
      [blogModeWriteBtn, 'write'],
      [blogModeSplitBtn, 'split'],
      [blogModePreviewBtn, 'preview'],
    ];
    modeButtons.forEach(([btn, value]) => {
      if (!btn) return;
      const active = value === mode;
      btn.classList.toggle('bg-[#095d39]', active);
      btn.classList.toggle('text-white', active);
      btn.classList.toggle('font-semibold', active);
      btn.classList.toggle('text-[#3d5a4c]', !active);
      btn.classList.toggle('font-medium', !active);
    });

    if (blogEditorSplitWrap) {
      blogEditorSplitWrap.className =
        mode === 'split' ? 'grid grid-cols-1 xl:grid-cols-2 gap-4' : 'grid grid-cols-1 gap-4';
    }
    blogWritePane?.classList.toggle('hidden', mode === 'preview');
    blogPreviewPane?.classList.toggle('hidden', mode === 'write');

    if (mode !== 'write') {
      updateMarkdownPreview();
    }
  }

  function syncEditorStatusControls(status: 'draft' | 'published' | null): void {
    const isEditing = Boolean(editingPostId);
    const isPublished = status === 'published';

    if (blogEditorHeading) {
      blogEditorHeading.textContent = isEditing ? 'Edit Article' : 'New Article';
    }
    if (blogEditorStatusBadge) {
      blogEditorStatusBadge.textContent = isPublished ? 'Published' : 'Draft';
      blogEditorStatusBadge.className = isPublished
        ? 'text-[11px] font-semibold px-2.5 py-0.5 rounded-md bg-[#e4fef1] text-[#095d39] border border-[#a7dfc0]'
        : 'text-[11px] font-semibold px-2.5 py-0.5 rounded-md bg-[#fef3c7] text-[#92400e] border border-[#fde68a]';
    }
    if (blogPublishBtnLabel) {
      blogPublishBtnLabel.textContent = isPublished ? 'Update Published' : 'Publish Article';
    }
    blogUnpublishBtn?.classList.toggle('hidden', !isEditing || !isPublished);
    blogEditorDeleteBtn?.classList.toggle('hidden', !isEditing);
  }

  function openNewArticleEditor(): void {
    hideBlogBanner();
    showImageFeedback('', false);
    setUploadProgress(null);
    editingPostId = null;
    originalPostImageUrl = '';
    sessionUploadedImages = new Set<string>();
    slugManuallyEdited = false;

    if (blogTitleInput) blogTitleInput.value = '';
    if (blogSlugInput) blogSlugInput.value = '';
    if (blogExcerptInput) blogExcerptInput.value = '';
    if (blogCategoryInput) blogCategoryInput.value = 'Prepress';
    if (blogTagsInput) blogTagsInput.value = '';
    if (blogFeaturedCheckbox) blogFeaturedCheckbox.checked = false;
    if (blogContentInput) blogContentInput.value = '';
    if (blogSeoTitleInput) blogSeoTitleInput.value = '';
    if (blogSeoDescInput) blogSeoDescInput.value = '';

    updateFeaturedImagePreview('');
    syncEditorStatusControls(null);
    setMarkdownMode('write');
    updateSeoAndSerpPreview();
    updateMarkdownPreview();
    showEditorView();
    blogTitleInput?.focus();
  }

  function openEditorForPost(post: SupabaseBlogPost): void {
    hideBlogBanner();
    showImageFeedback('', false);
    setUploadProgress(null);
    editingPostId = post.id;
    originalPostImageUrl = post.featured_image_url || '';
    sessionUploadedImages = new Set<string>();
    slugManuallyEdited = true;

    if (blogTitleInput) blogTitleInput.value = post.title || '';
    if (blogSlugInput) blogSlugInput.value = post.slug || '';
    if (blogExcerptInput) blogExcerptInput.value = post.excerpt || '';
    if (blogCategoryInput) blogCategoryInput.value = post.category || '';
    if (blogTagsInput) blogTagsInput.value = formatTagsInput(post.tags);
    if (blogFeaturedCheckbox) blogFeaturedCheckbox.checked = isFeaturedPost(post);
    if (blogContentInput) blogContentInput.value = post.content_markdown || '';
    if (blogSeoTitleInput) blogSeoTitleInput.value = post.seo_title || '';
    if (blogSeoDescInput) blogSeoDescInput.value = post.seo_description || '';

    updateFeaturedImagePreview(post.featured_image_url || '');
    syncEditorStatusControls(post.status === 'published' ? 'published' : 'draft');
    setMarkdownMode('write');
    updateSeoAndSerpPreview();
    updateMarkdownPreview();
    showEditorView();
  }

  function readEditorFormValues() {
    const rawTags = parseTagsInput(blogTagsInput?.value || '');
    const tags = syncFeaturedTag(rawTags, Boolean(blogFeaturedCheckbox?.checked));
    return {
      title: blogTitleInput?.value.trim() || '',
      slug: slugifyBlogTitle(blogSlugInput?.value || '') || blogSlugInput?.value.trim() || '',
      excerpt: blogExcerptInput?.value.trim() || '',
      contentMarkdown: blogContentInput?.value || '',
      featuredImageUrl: currentEditorFeaturedImageUrl,
      category: blogCategoryInput?.value.trim() || '',
      tags,
      seoTitle: blogSeoTitleInput?.value.trim() || '',
      seoDescription: blogSeoDescInput?.value.trim() || '',
    };
  }

  function setSaveButtonsDisabled(disabled: boolean): void {
    isSaving = disabled;
    if (blogSaveDraftBtn) blogSaveDraftBtn.disabled = disabled;
    if (blogPublishBtn) blogPublishBtn.disabled = disabled;
    if (blogUnpublishBtn) blogUnpublishBtn.disabled = disabled;
  }

  async function saveArticle(targetStatus: 'draft' | 'published'): Promise<void> {
    if (!currentAdmin || isSaving) return;
    if (isUploadingImage) {
      showBlogBanner('Wait for the featured image upload to finish before saving.', 'error');
      return;
    }

    const values = readEditorFormValues();
    if (blogSlugInput && values.slug !== blogSlugInput.value.trim()) {
      blogSlugInput.value = values.slug;
      updateSlugPreviewUrl();
    }

    const validation = validateBlogPostForAction(
      values,
      targetStatus === 'published' ? 'publish' : 'draft'
    );
    if (!validation.valid) {
      showBlogBanner(validation.errors[0], 'error');
      return;
    }

    setSaveButtonsDisabled(true);
    try {
      const slugAvailable = await isBlogSlugAvailable(values.slug, editingPostId || undefined);
      if (!slugAvailable) {
        showBlogBanner(
          `The slug "${values.slug}" is already used by another article. Please choose a unique slug.`,
          'error'
        );
        blogSlugInput?.focus();
        return;
      }

      const existingPost = editingPostId ? allPosts.find((p) => p.id === editingPostId) : null;
      const nowIso = new Date().toISOString();
      const publishedAt =
        targetStatus === 'published'
          ? existingPost?.published_at || nowIso
          : null;

      let savedPost: SupabaseBlogPost;
      if (editingPostId) {
        savedPost = await updateBlogPost(editingPostId, {
          title: values.title,
          slug: values.slug,
          excerpt: values.excerpt || null,
          content_markdown: values.contentMarkdown,
          featured_image_url: values.featuredImageUrl || null,
          category: values.category || null,
          tags: values.tags,
          seo_title: values.seoTitle || null,
          seo_description: values.seoDescription || null,
          status: targetStatus,
          published_at: publishedAt,
          updated_at: nowIso,
        });
      } else {
        savedPost = await createBlogPost({
          title: values.title,
          slug: values.slug,
          excerpt: values.excerpt || null,
          content_markdown: values.contentMarkdown,
          featured_image_url: values.featuredImageUrl || null,
          category: values.category || null,
          tags: values.tags,
          seo_title: values.seoTitle || null,
          seo_description: values.seoDescription || null,
          status: targetStatus,
          published_at: publishedAt,
          author_id: currentAdmin.uid,
        });
        editingPostId = savedPost.id;
      }

      // Clean up replaced previous image from blog-media if changed
      if (
        originalPostImageUrl &&
        originalPostImageUrl !== (savedPost.featured_image_url || '')
      ) {
        void removePublicBlogImage(originalPostImageUrl).catch((cleanupErr) => {
          console.warn('Could not delete old blog image:', cleanupErr);
        });
      }

      originalPostImageUrl = savedPost.featured_image_url || '';
      sessionUploadedImages.delete(originalPostImageUrl);

      allPosts = await listAdminBlogPosts();
      renderBlogDashboard();
      syncEditorStatusControls(savedPost.status === 'published' ? 'published' : 'draft');

      showBlogBanner(
        targetStatus === 'published'
          ? `Article "${savedPost.title}" published successfully.`
          : `Draft "${savedPost.title}" saved successfully.`,
        'success'
      );
    } catch (error) {
      showBlogBanner(describeBlogError(error, 'save article'), 'error');
    } finally {
      setSaveButtonsDisabled(false);
    }
  }

  async function handleQuickRowStatusToggle(post: SupabaseBlogPost): Promise<void> {
    if (!currentAdmin || isSaving) return;
    const publishing = post.status !== 'published';

    if (publishing) {
      const check = validateBlogPostForAction(
        {
          title: post.title || '',
          slug: post.slug || '',
          excerpt: post.excerpt || '',
          contentMarkdown: post.content_markdown || '',
          featuredImageUrl: post.featured_image_url || '',
          category: post.category || '',
          tags: Array.isArray(post.tags) ? post.tags : [],
          seoTitle: post.seo_title || '',
          seoDescription: post.seo_description || '',
        },
        'publish'
      );
      if (!check.valid) {
        openEditorForPost(post);
        showBlogBanner(`Complete required fields before publishing: ${check.errors[0]}`, 'error');
        return;
      }
    }

    isSaving = true;
    try {
      const nowIso = new Date().toISOString();
      await updateBlogPost(post.id, {
        status: publishing ? 'published' : 'draft',
        published_at: publishing ? post.published_at || nowIso : null,
        updated_at: nowIso,
      });
      allPosts = await listAdminBlogPosts();
      renderBlogDashboard();
      showBlogBanner(
        publishing
          ? `Article "${post.title}" is now published.`
          : `Article "${post.title}" has been unpublished and moved to drafts.`,
        'success'
      );
    } catch (error) {
      showBlogBanner(
        describeBlogError(error, publishing ? 'publish article' : 'unpublish article'),
        'error'
      );
    } finally {
      isSaving = false;
    }
  }

  function openArticlePreviewModal(data: {
    title: string;
    slug: string;
    excerpt: string;
    category: string;
    status: 'draft' | 'published';
    tags: string[];
    featuredImageUrl: string;
    contentMarkdown: string;
  }): void {
    if (
      !blogArticlePreviewModal ||
      !blogPreviewModalTitle ||
      !blogPreviewModalBody ||
      !blogPreviewModalCategory ||
      !blogPreviewModalStatus
    ) {
      return;
    }

    blogPreviewModalTitle.textContent = data.title || 'Untitled Article';
    blogPreviewModalCategory.textContent = data.category || 'Uncategorized';
    const isPublished = data.status === 'published';
    blogPreviewModalStatus.textContent = isPublished ? 'Published' : 'Draft';
    blogPreviewModalStatus.className = isPublished
      ? 'px-2 py-0.5 rounded bg-[#e4fef1] text-[#095d39] border border-[#a7dfc0] text-[11px] font-semibold'
      : 'px-2 py-0.5 rounded bg-[#fef3c7] text-[#92400e] border border-[#fde68a] text-[11px] font-semibold';

    if (blogPreviewModalSlug) {
      blogPreviewModalSlug.textContent = `/blog/${data.slug || 'article-slug'}`;
    }

    if (blogPreviewOpenLiveLink) {
      if (isPublished && data.slug) {
        blogPreviewOpenLiveLink.href = `/blog/${encodeURIComponent(data.slug)}`;
        blogPreviewOpenLiveLink.classList.remove('hidden');
      } else {
        blogPreviewOpenLiveLink.href = '#';
        blogPreviewOpenLiveLink.classList.add('hidden');
      }
    }

    if (blogPreviewModalImgWrap && blogPreviewModalImg) {
      if (data.featuredImageUrl && isValidSafeBlogUrl(data.featuredImageUrl)) {
        blogPreviewModalImg.src = data.featuredImageUrl;
        blogPreviewModalImg.alt = data.title || 'Featured image';
        blogPreviewModalImgWrap.classList.remove('hidden');
      } else {
        blogPreviewModalImg.src = '';
        blogPreviewModalImgWrap.classList.add('hidden');
      }
    }

    if (blogPreviewModalExcerpt) {
      blogPreviewModalExcerpt.textContent = data.excerpt || '';
      blogPreviewModalExcerpt.classList.toggle('hidden', !data.excerpt);
    }

    if (blogPreviewModalTags) {
      blogPreviewModalTags.replaceChildren();
      data.tags.forEach((tag) => {
        const chip = document.createElement('span');
        chip.className =
          'px-2 py-0.5 rounded-md bg-[#e4fef1] border border-[#d4e6dc] text-[11px] font-medium text-[#3d5a4c]';
        chip.textContent = `#${tag}`;
        blogPreviewModalTags.appendChild(chip);
      });
    }

    blogPreviewModalBody.innerHTML = data.contentMarkdown.trim()
      ? renderSafeBlogMarkdown(data.contentMarkdown)
      : '<p class="text-xs italic text-[#719280]">No Markdown content yet.</p>';

    blogArticlePreviewModal.classList.remove('hidden');
    blogArticlePreviewModal.classList.add('flex');
  }

  function openArticlePreviewModalFromPost(post: SupabaseBlogPost): void {
    openArticlePreviewModal({
      title: post.title || '',
      slug: post.slug || '',
      excerpt: post.excerpt || '',
      category: post.category || '',
      status: post.status === 'published' ? 'published' : 'draft',
      tags: Array.isArray(post.tags) ? post.tags : [],
      featuredImageUrl: post.featured_image_url || '',
      contentMarkdown: post.content_markdown || '',
    });
  }

  function closeArticlePreviewModal(): void {
    if (!blogArticlePreviewModal) return;
    blogArticlePreviewModal.classList.add('hidden');
    blogArticlePreviewModal.classList.remove('flex');
  }

  function openDeleteModal(post: SupabaseBlogPost): void {
    pendingDeletePost = post;
    if (blogDeleteTargetTitle) {
      blogDeleteTargetTitle.textContent = `"${post.title || 'Untitled Article'}"`;
    }
    blogDeleteModal?.classList.remove('hidden');
    blogDeleteModal?.classList.add('flex');
  }

  function closeDeleteModal(): void {
    pendingDeletePost = null;
    blogDeleteModal?.classList.add('hidden');
    blogDeleteModal?.classList.remove('flex');
  }

  async function confirmDeleteArticle(): Promise<void> {
    if (!currentAdmin || !pendingDeletePost) return;
    const target = pendingDeletePost;
    if (blogDeleteConfirmBtn) blogDeleteConfirmBtn.disabled = true;

    try {
      await deleteBlogPost(target.id);
      if (target.featured_image_url) {
        void removePublicBlogImage(target.featured_image_url).catch((err) => {
          console.warn('Could not delete featured image on article removal:', err);
        });
      }
      if (editingPostId === target.id) {
        editingPostId = null;
        showDashboardView();
      }
      closeDeleteModal();
      allPosts = await listAdminBlogPosts();
      renderBlogDashboard();
      showBlogBanner(`Article "${target.title}" deleted.`, 'success');
    } catch (error) {
      closeDeleteModal();
      showBlogBanner(describeBlogError(error, 'delete article'), 'error');
    } finally {
      if (blogDeleteConfirmBtn) blogDeleteConfirmBtn.disabled = false;
    }
  }

  function openLinkPopover(): void {
    if (!blogLinkPopover || !blogContentInput) return;
    const start = blogContentInput.selectionStart ?? blogContentInput.value.length;
    const end = blogContentInput.selectionEnd ?? start;
    pendingLinkSelection = { start, end };
    const selectedText = blogContentInput.value.slice(start, end);
    if (blogLinkLabelInput) blogLinkLabelInput.value = selectedText;
    if (blogLinkUrlInput) blogLinkUrlInput.value = '';
    blogLinkPopover.classList.remove('hidden');
    (selectedText ? blogLinkUrlInput : blogLinkLabelInput)?.focus();
  }

  function closeLinkPopover(): void {
    pendingLinkSelection = null;
    blogLinkPopover?.classList.add('hidden');
  }

  function applyToolbarFormat(action: MarkdownToolbarAction, linkOptions?: { url?: string; label?: string }): void {
    if (!blogContentInput) return;
    const start = pendingLinkSelection?.start ?? blogContentInput.selectionStart ?? blogContentInput.value.length;
    const end = pendingLinkSelection?.end ?? blogContentInput.selectionEnd ?? start;
    const result = applyMarkdownToolbarAction(
      blogContentInput.value,
      start,
      end,
      action,
      linkOptions
    );
    blogContentInput.value = result.nextValue;
    blogContentInput.focus();
    blogContentInput.setSelectionRange(result.nextSelectionStart, result.nextSelectionEnd);
    if (markdownMode !== 'write') {
      updateMarkdownPreview();
    }
  }

  async function handleFeaturedImageSelected(file: File): Promise<void> {
    if (!currentAdmin || isUploadingImage) return;
    const check = validateBlogImageFile(file);
    if (check.valid === false) {
      showImageFeedback(check.error, true);
      if (blogImageFileInput) blogImageFileInput.value = '';
      return;
    }

    isUploadingImage = true;
    if (blogImageUploadBtn) blogImageUploadBtn.disabled = true;
    showImageFeedback('', false);
    setUploadProgress(15, 'Preparing image upload...');

    try {
      const objectPath = buildSafeBlogMediaPath(
        file.name,
        blogSlugInput?.value || blogTitleInput?.value
      );
      const uploaded = await uploadPublicBlogImage(objectPath, file, (pct) => {
        setUploadProgress(pct, pct >= 100 ? 'Upload complete' : 'Uploading to blog-media...');
      });

      const previousUrl = currentEditorFeaturedImageUrl;
      if (previousUrl && previousUrl !== originalPostImageUrl && sessionUploadedImages.has(previousUrl)) {
        void removePublicBlogImage(previousUrl).catch(() => {});
        sessionUploadedImages.delete(previousUrl);
      }

      sessionUploadedImages.add(uploaded.publicUrl);
      updateFeaturedImagePreview(uploaded.publicUrl);
      showImageFeedback('Image uploaded to blog-media.', false);
      window.setTimeout(() => setUploadProgress(null), 900);
    } catch (error) {
      setUploadProgress(null);
      showImageFeedback(describeBlogError(error, 'upload featured image'), true);
    } finally {
      isUploadingImage = false;
      if (blogImageUploadBtn) blogImageUploadBtn.disabled = false;
      if (blogImageFileInput) blogImageFileInput.value = '';
    }
  }

  // ==================== EVENT WIRING ====================
  [adminNavOrdersBtn, adminMobileOrdersBtn].forEach((btn) => {
    btn?.addEventListener('click', () => switchSection('orders'));
  });
  [adminNavBlogBtn, adminMobileBlogBtn].forEach((btn) => {
    btn?.addEventListener('click', () => switchSection('blog'));
  });
  [adminNavSeoBtn, adminMobileSeoBtn].forEach((btn) => {
    btn?.addEventListener('click', () => switchSection('seo'));
  });
  seoDiagRefreshBtn?.addEventListener('click', () => {
    updateSeoAndSerpPreview();
    void runSeoHttpProbe();
  });
  seoDiagProbeBtn?.addEventListener('click', () => {
    void runSeoHttpProbe();
  });
  seoDiagSearchInput?.addEventListener('input', () => {
    seoDiagSearchQuery = seoDiagSearchInput.value || '';
    updateSeoAndSerpPreview();
  });
  seoDiagFaqCopyBtn?.addEventListener('click', () => {
    const payload = (seoDiagFaqPreview?.textContent || seoDiagFaqSchema?.textContent || '').trim();
    if (!payload) return;
    const setCopiedLabel = (label: string) => {
      if (seoDiagFaqCopyLabel) seoDiagFaqCopyLabel.textContent = label;
      if (faqCopyTimer !== null) window.clearTimeout(faqCopyTimer);
      faqCopyTimer = window.setTimeout(() => {
        if (seoDiagFaqCopyLabel) seoDiagFaqCopyLabel.textContent = 'Copy JSON-LD';
        faqCopyTimer = null;
      }, 1800);
    };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      void navigator.clipboard
        .writeText(payload)
        .then(() => setCopiedLabel('Copied!'))
        .catch(() => setCopiedLabel('Select preview'));
    } else {
      setCopiedLabel('Select preview');
    }
  });
  headerRobotsStatusPill?.addEventListener('click', (evt) => {
    evt.stopPropagation();
    const next = activeRobotsPopover === 'header' ? null : 'header';
    updateRobotsStatusPill();
    setRobotsPopoverOpen(next);
  });
  pageRobotsStatusPill?.addEventListener('click', (evt) => {
    evt.stopPropagation();
    const next = activeRobotsPopover === 'footer' ? null : 'footer';
    updateRobotsStatusPill();
    setRobotsPopoverOpen(next);
  });
  document.addEventListener('click', (evt) => {
    if (!activeRobotsPopover) return;
    const target = evt.target as Node | null;
    if (!target) return;
    const insideHeader = headerRobotsPopover?.contains(target) || headerRobotsStatusPill?.contains(target);
    const insideFooter = footerRobotsPopover?.contains(target) || pageRobotsStatusPill?.contains(target);
    if (!insideHeader && !insideFooter) {
      setRobotsPopoverOpen(null);
    }
  });

  blogFeedbackCloseBtn?.addEventListener('click', hideBlogBanner);
  blogRefreshBtn?.addEventListener('click', () => void refreshPosts());
  blogNewArticleBtn?.addEventListener('click', openNewArticleEditor);
  blogEmptyCreateBtn?.addEventListener('click', openNewArticleEditor);
  blogBackToListBtn?.addEventListener('click', showDashboardView);

  blogSearchInput?.addEventListener('input', () => {
    searchQuery = blogSearchInput.value;
    currentPage = 1;
    renderBlogDashboard();
  });
  blogStatusFilter?.addEventListener('change', () => {
    const val = blogStatusFilter.value;
    statusFilter = val === 'published' || val === 'draft' ? val : 'all';
    currentPage = 1;
    renderBlogDashboard();
  });
  blogCategoryFilter?.addEventListener('change', () => {
    categoryFilter = blogCategoryFilter.value || 'all';
    currentPage = 1;
    renderBlogDashboard();
  });
  blogPrevPageBtn?.addEventListener('click', () => {
    if (currentPage > 1) {
      currentPage -= 1;
      renderBlogDashboard();
    }
  });
  blogNextPageBtn?.addEventListener('click', () => {
    currentPage += 1;
    renderBlogDashboard();
  });

  blogEditorForm?.addEventListener('submit', (e) => e.preventDefault());

  blogTitleInput?.addEventListener('input', () => {
    if (!editingPostId && !slugManuallyEdited && blogSlugInput) {
      blogSlugInput.value = slugifyBlogTitle(blogTitleInput.value);
    }
    updateSeoAndSerpPreview();
  });
  blogSlugInput?.addEventListener('input', () => {
    slugManuallyEdited = true;
    updateSeoAndSerpPreview();
  });
  blogSlugResetBtn?.addEventListener('click', () => {
    if (!blogTitleInput || !blogSlugInput) return;
    slugManuallyEdited = false;
    blogSlugInput.value = slugifyBlogTitle(blogTitleInput.value);
    updateSeoAndSerpPreview();
  });
  blogExcerptInput?.addEventListener('input', updateSeoAndSerpPreview);
  blogSeoTitleInput?.addEventListener('input', updateSeoAndSerpPreview);
  blogSeoDescInput?.addEventListener('input', updateSeoAndSerpPreview);

  blogTagsInput?.addEventListener('input', () => {
    if (!blogFeaturedCheckbox) return;
    const parsed = parseTagsInput(blogTagsInput.value);
    blogFeaturedCheckbox.checked = parsed.some((t) => t.toLowerCase() === 'featured');
  });
  blogFeaturedCheckbox?.addEventListener('change', () => {
    if (!blogTagsInput) return;
    const parsed = parseTagsInput(blogTagsInput.value);
    const updated = syncFeaturedTag(parsed, blogFeaturedCheckbox.checked);
    blogTagsInput.value = formatTagsInput(updated);
  });

  blogContentInput?.addEventListener('input', () => {
    if (markdownMode !== 'write') {
      updateMarkdownPreview();
    }
  });

  document.querySelectorAll<HTMLButtonElement>('[data-md-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.mdMode as EditorMarkdownMode | undefined;
      if (mode === 'write' || mode === 'split' || mode === 'preview') {
        setMarkdownMode(mode);
      }
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-md-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const action = btn.dataset.mdAction as MarkdownToolbarAction | undefined;
      if (!action) return;
      if (action === 'link') {
        openLinkPopover();
        return;
      }
      applyToolbarFormat(action);
    });
  });

  blogLinkInsertConfirmBtn?.addEventListener('click', () => {
    const url = blogLinkUrlInput?.value.trim() || '';
    const label = blogLinkLabelInput?.value.trim() || '';
    if (url && !/^(\/|https?:\/\/)/i.test(url)) {
      showBlogBanner('Link URL must start with https://, http://, or /', 'error');
      return;
    }
    applyToolbarFormat('link', { url, label });
    closeLinkPopover();
  });
  blogLinkInsertCancelBtn?.addEventListener('click', closeLinkPopover);

  blogImageUploadBtn?.addEventListener('click', () => {
    blogImageFileInput?.click();
  });
  blogImageFileInput?.addEventListener('change', () => {
    const file = blogImageFileInput.files?.[0];
    if (file) {
      void handleFeaturedImageSelected(file);
    }
  });
  blogImageRemoveBtn?.addEventListener('click', () => {
    const removedUrl = currentEditorFeaturedImageUrl;
    if (removedUrl && removedUrl !== originalPostImageUrl && sessionUploadedImages.has(removedUrl)) {
      void removePublicBlogImage(removedUrl).catch(() => {});
      sessionUploadedImages.delete(removedUrl);
    }
    updateFeaturedImagePreview('');
    showImageFeedback('Featured image removed. Save or publish to apply this change.', false);
  });

  blogSaveDraftBtn?.addEventListener('click', () => void saveArticle('draft'));
  blogPublishBtn?.addEventListener('click', () => void saveArticle('published'));
  blogUnpublishBtn?.addEventListener('click', () => void saveArticle('draft'));

  blogEditorPreviewBtn?.addEventListener('click', () => {
    const values = readEditorFormValues();
    const existingPost = editingPostId ? allPosts.find((p) => p.id === editingPostId) : null;
    openArticlePreviewModal({
      title: values.title,
      slug: values.slug,
      excerpt: values.excerpt,
      category: values.category,
      status: existingPost?.status === 'published' ? 'published' : 'draft',
      tags: values.tags,
      featuredImageUrl: values.featuredImageUrl,
      contentMarkdown: values.contentMarkdown,
    });
  });

  blogEditorDeleteBtn?.addEventListener('click', () => {
    if (!editingPostId) return;
    const post = allPosts.find((p) => p.id === editingPostId);
    if (post) openDeleteModal(post);
  });

  blogPreviewCloseBtn?.addEventListener('click', closeArticlePreviewModal);
  blogArticlePreviewModal?.addEventListener('click', (evt) => {
    if (evt.target === blogArticlePreviewModal) closeArticlePreviewModal();
  });

  blogDeleteCancelBtn?.addEventListener('click', closeDeleteModal);
  blogDeleteConfirmBtn?.addEventListener('click', () => void confirmDeleteArticle());
  blogDeleteModal?.addEventListener('click', (evt) => {
    if (evt.target === blogDeleteModal) closeDeleteModal();
  });

  window.addEventListener('keydown', (evt) => {
    if (evt.key === 'Escape') {
      if (activeRobotsPopover) {
        setRobotsPopoverOpen(null);
      }
      if (blogArticlePreviewModal && !blogArticlePreviewModal.classList.contains('hidden')) {
        closeArticlePreviewModal();
      }
      if (blogDeleteModal && !blogDeleteModal.classList.contains('hidden')) {
        closeDeleteModal();
      }
    }
  });

  function setAuthorizedUser(user: BlogAdminIdentity | null): void {
    currentAdmin = user;
    if (!user) {
      hasLoadedPosts = false;
      allPosts = [];
      editingPostId = null;
      adminSectionNav?.classList.add('hidden');
      adminSectionNav?.classList.remove('flex');
      closeArticlePreviewModal();
      closeDeleteModal();
      showDashboardView();
      switchSection('orders');
      return;
    }

    adminSectionNav?.classList.remove('hidden');
    adminSectionNav?.classList.add('flex');

    let requestedView: AdminSection = 'orders';
    try {
      const params = new URLSearchParams(window.location.search);
      const view = params.get('view');
      if (view === 'blog') requestedView = 'blog';
      else if (view === 'seo') requestedView = 'seo';
    } catch {
      requestedView = 'orders';
    }
    switchSection(requestedView);
  }

  // Run initial live robots tag, FAQ schema, & SEO metadata compliance check and observe mutations.
  updateSeoAndSerpPreview();
  if (typeof MutationObserver !== 'undefined') {
    if (document.head) {
      const headObserver = new MutationObserver(() => {
        updateSeoAndSerpPreview();
      });
      headObserver.observe(document.head, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['content', 'href', 'rel', 'name', 'http-equiv', 'property'],
      });
    }
    if (seoDiagFaqSchema) {
      const faqObserver = new MutationObserver(() => {
        updateSeoAndSerpPreview();
      });
      faqObserver.observe(seoDiagFaqSchema, {
        childList: true,
        characterData: true,
        subtree: true,
      });
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      updateSeoAndSerpPreview();
    }
  });
  window.addEventListener('focus', () => {
    updateSeoAndSerpPreview();
  });

  return {
    setAuthorizedUser,
    switchSection,
  };
}
