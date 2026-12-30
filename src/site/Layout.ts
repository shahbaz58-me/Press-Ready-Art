import {
  SERVICE_DROPDOWN_ITEMS,
  SITE_ORIGIN,
  TRUST_PAYMENT_LINE,
  TRUST_TURNAROUND_LINE,
} from './data';

export function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data, null, 2).replace(/</g, '\\u003c');
}

export function renderPaymentLogosRow(variant: 'light' | 'dark' = 'light'): string {
  const isDark = variant === 'dark';
  const itemClass = isDark
    ? 'inline-flex items-center justify-center rounded-md bg-white px-4 py-2 border border-white/20'
    : 'inline-flex items-center justify-center rounded-md bg-white px-4 py-2 border border-[#E6EBE8] shadow-[0_1px_2px_rgba(17,17,17,0.03)]';

  return `<div class="mt-4 flex flex-wrap items-center justify-center gap-3 sm:gap-3.5" role="group" aria-label="Accepted payment methods: Stripe, PayPal, and Payoneer">
        <span class="${itemClass}">
          <img src="/assets/payments/stripe.svg" alt="Stripe" loading="lazy" decoding="async" width="118" height="40" class="pra-payment-logo h-7 sm:h-8 w-auto object-contain block" />
        </span>
        <span class="${itemClass}">
          <img src="/assets/payments/paypal.svg" alt="PayPal" loading="lazy" decoding="async" width="148" height="40" class="pra-payment-logo h-7 sm:h-8 w-auto object-contain block" />
        </span>
        <span class="${itemClass}">
          <img src="/assets/payments/payoneer.svg" alt="Payoneer" loading="lazy" decoding="async" width="166" height="40" class="pra-payment-logo h-7 sm:h-8 w-auto object-contain block" />
        </span>
      </div>`;
}

export interface LayoutHeaderFooterOptions {
  currentPath: string;
  hasQuickBriefOnPage?: boolean;
  isPortalPage?: boolean;
}

export function renderSiteHeader(opts: LayoutHeaderFooterOptions): string {
  const { currentPath, hasQuickBriefOnPage = false, isPortalPage = false } = opts;
  const briefCtaHref = hasQuickBriefOnPage ? '#order-form' : '/#order-form';
  const isHome = currentPath === '/' || currentPath === '' || currentPath === '/index.html';
  const isPackages = currentPath === '/packages';
  const isAbout = currentPath === '/about';
  const isContact = currentPath === '/contact';
  const isBlog = currentPath.startsWith('/blog');
  const isService = currentPath.startsWith('/services');
  const isOrder = currentPath === '/your-order' || currentPath.startsWith('/brief');

  const linkCls = (active: boolean) =>
    active
      ? 'text-[#168C54] font-semibold transition-colors py-2 whitespace-nowrap shrink-0'
      : 'text-[#18221D] hover:text-[#168C54] transition-colors py-2 whitespace-nowrap shrink-0';

  const dropdownLinksDesktop = SERVICE_DROPDOWN_ITEMS.map((item) => {
    const active = currentPath === item.href;
    return `<a role="menuitem" href="${escapeHtml(item.href)}"${
      active ? ' aria-current="page"' : ''
    } class="flex items-start gap-3 px-4 py-2.5 text-sm transition-colors ${
      active
        ? 'bg-[#EAF8F0] text-[#168C54] font-semibold'
        : 'text-[#18221D] hover:bg-[#EAF8F0] hover:text-[#168C54]'
    }">
      <span class="w-8 h-8 rounded-lg bg-[#EAF8F0] border border-[#E6EBE8] text-[#25C079] flex items-center justify-center shrink-0 mt-0.5" aria-hidden="true">
        <i class="${escapeHtml(item.iconClass)} text-xs text-[#25C079]"></i>
      </span>
      <span class="min-w-0">
        <span class="block font-semibold text-[13px] leading-snug text-[#18221D]">${escapeHtml(item.label)}</span>
        <span class="block text-[11px] font-normal text-[#68736D] leading-snug mt-0.5">${escapeHtml(item.description)}</span>
      </span>
    </a>`;
  }).join('\n              ');

  const dropdownLinksMobile = SERVICE_DROPDOWN_ITEMS.map((item) => {
    const active = currentPath === item.href;
    return `<a href="${escapeHtml(item.href)}"${
      active ? ' aria-current="page"' : ''
    } class="mobile-nav-item block py-2 text-xs font-medium ${
      active ? 'text-[#168C54] font-semibold' : 'text-[#18221D] hover:text-[#168C54]'
    }">${escapeHtml(item.label)}</a>`;
  }).join('\n            ');

  const primaryCtaDesktop = isPortalPage
    ? `<button type="button" data-open-brief-modal class="inline-flex items-center justify-center gap-2 px-5 h-10 rounded-[5px] font-sans font-semibold text-[12.5px] bg-[#25C079] hover:bg-[#1EAA68] text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#25C079]">
        <i class="fa-solid fa-plus text-[10px]" aria-hidden="true"></i>
        <span>Order Now</span>
      </button>`
    : `<a href="${escapeHtml(briefCtaHref)}" data-submit-brief-cta class="inline-flex items-center justify-center px-5 h-10 rounded-[5px] font-sans font-semibold text-[12.5px] bg-[#25C079] hover:bg-[#1EAA68] text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#25C079]">
        Order Now
      </a>`;

  const primaryCtaMobile = isPortalPage
    ? `<button type="button" data-open-brief-modal class="mobile-nav-item mt-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[5px] bg-[#25C079] hover:bg-[#1EAA68] text-white font-semibold text-[12.5px] cursor-pointer">
        <i class="fa-solid fa-plus text-[10px]" aria-hidden="true"></i>
        <span>Order Now</span>
      </button>`
    : `<a href="${escapeHtml(briefCtaHref)}" data-submit-brief-cta class="mobile-nav-item mt-1 inline-flex items-center justify-center px-5 py-2.5 rounded-[5px] bg-[#25C079] hover:bg-[#1EAA68] text-white font-semibold text-[12.5px]">Order Now</a>`;

  return `  <!-- ==================== HEADER & NAVIGATION ==================== -->
  <header class="site-header sticky top-0 left-0 right-0 z-50 transition-all duration-300 backdrop-blur-xl bg-white/95 border-b border-[#E6EBE8]">
    <div class="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-10">
      <div class="flex items-center justify-between gap-3 sm:gap-6 h-16 lg:h-[78px]">

        <!-- Left: Brand Logo -->
        <a href="/" class="brand flex items-center gap-2.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#25C079] rounded-[2px] whitespace-nowrap shrink-0" aria-label="Press Ready Art Home">
          <img src="/assets/brand/Art%20Logo.svg" alt="Press Ready Art logo — B2B prepress and vector artwork studio" loading="eager" decoding="async" width="196" height="52" class="pra-site-logo w-[156px] lg:w-[196px] h-auto object-contain" />
        </a>

        <!-- Center: Navigation Items -->
        <nav class="hidden lg:flex items-center gap-7 xl:gap-8 text-[14px] font-medium text-[#18221D]" aria-label="Primary Navigation">
          <a href="/"${isHome ? ' aria-current="page"' : ''} class="${linkCls(isHome)}">Home</a>
          <div class="relative" data-header-services-dropdown>
            <button
              type="button"
              id="headerServicesBtn"
              data-nav-dropdown-trigger
              aria-haspopup="true"
              aria-expanded="false"
              aria-controls="headerServicesMenu"
              class="inline-flex items-center gap-1.5 py-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#25C079] ${
                isService ? 'text-[#168C54] font-semibold' : 'text-[#18221D] hover:text-[#168C54]'
              }"
            >
              <span>Services</span>
              <i data-nav-dropdown-chevron class="fa-solid fa-chevron-down text-[10px] transition-transform duration-150" aria-hidden="true"></i>
            </button>
            <div
              id="headerServicesMenu"
              role="menu"
              aria-labelledby="headerServicesBtn"
              class="hidden pra-nav-dropdown-menu absolute left-0 top-full mt-2 w-80 rounded-[4px] bg-white border border-[#E6EBE8] shadow-lg py-2 z-50"
            >
              <a role="menuitem" href="/services/"${currentPath === '/services/' ? ' aria-current="page"' : ''} class="flex items-center justify-between gap-2 px-4 py-2.5 text-xs font-bold uppercase tracking-[0.06em] border-b border-[#E6EBE8] mb-1 transition-colors ${currentPath === '/services/' ? 'bg-[#EAF8F0] text-[#168C54]' : 'text-[#168C54] hover:bg-[#EAF8F0]'}">
                <span>All Services</span>
                <i class="fa-solid fa-arrow-right text-[10px]" aria-hidden="true"></i>
              </a>
              ${dropdownLinksDesktop}
            </div>
          </div>
          <a href="/packages"${isPackages ? ' aria-current="page"' : ''} class="${linkCls(isPackages)}">Packages</a>
          <a href="/about"${isAbout ? ' aria-current="page"' : ''} class="${linkCls(isAbout)}">About</a>
          <a href="/blog"${isBlog ? ' aria-current="page"' : ''} class="${linkCls(isBlog)}">Blog</a>
          <a href="/contact"${isContact ? ' aria-current="page"' : ''} class="${linkCls(isContact)}">Contact</a>
        </nav>

        <!-- Right: Your Order, Auth Status & Primary Order Now CTA -->
        <div class="flex items-center gap-2.5 sm:gap-3.5 shrink-0">
          <a href="/your-order"${isOrder ? ' aria-current="page"' : ''} class="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-[14px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
            isOrder ? 'text-[#168C54]' : 'text-[#18221D] hover:text-[#168C54]'
          }">
            <i class="fa-regular fa-folder-open text-xs text-[#25C079]" aria-hidden="true"></i>
            <span>Your Order</span>
          </a>
          <div data-portal-notif-slot class="relative flex items-center"></div>
          <div class="hidden sm:flex items-center gap-3 shrink-0">
            <div data-portal-auth-slot class="flex items-center"></div>
            ${primaryCtaDesktop}
          </div>
          <div class="flex lg:hidden items-center shrink-0">
            <button id="mobileMenuBtn" type="button" class="w-11 h-11 rounded-[5px] bg-white hover:bg-[#F5F7F6] border border-[#E6EBE8] text-[#18221D] hover:text-[#168C54] flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-[#25C079]" aria-label="Toggle navigation menu" aria-expanded="false" aria-controls="mobileMenu">
              <i id="menuIcon" class="fa-solid fa-bars text-base"></i>
            </button>
          </div>
        </div>

      </div>
    </div>

    <!-- Mobile Navigation Drawer -->
    <div id="mobileMenu" class="hidden lg:hidden bg-white border-t border-[#E6EBE8] overflow-hidden shadow-lg">
      <nav class="flex flex-col space-y-1.5 font-sans text-sm font-medium p-5 sm:p-6" aria-label="Mobile Navigation">
        <a href="/" class="mobile-nav-item py-2.5 px-3 rounded-[5px] ${isHome ? 'bg-[#EAF8F0] text-[#168C54] font-semibold' : 'text-[#18221D] hover:bg-[#F5F7F6] hover:text-[#168C54]'} transition-colors"${isHome ? ' aria-current="page"' : ''}>Home</a>
        <div>
          <button type="button" id="mobileServicesBtn" aria-expanded="false" aria-controls="mobileServicesSubmenu" class="w-full py-2.5 px-3 rounded-[5px] flex items-center justify-between text-[#18221D] hover:bg-[#F5F7F6] hover:text-[#168C54] transition-colors cursor-pointer">
            <span class="font-semibold">Services</span>
            <i id="mobileServicesChevron" class="fa-solid fa-chevron-down text-[10px] transition-transform duration-150" aria-hidden="true"></i>
          </button>
          <div id="mobileServicesSubmenu" class="hidden pl-3 pt-1.5 pb-2.5 space-y-1.5 border-l-2 border-[#E6EBE8] ml-3 mt-1">
            <a href="/services/"${currentPath === '/services/' ? ' aria-current="page"' : ''} class="mobile-nav-item block py-2 text-xs font-bold text-[#168C54] hover:text-[#168C54]">All Services</a>
            ${dropdownLinksMobile}
          </div>
        </div>
        <a href="/packages" class="mobile-nav-item py-2.5 px-3 rounded-[5px] ${isPackages ? 'bg-[#EAF8F0] text-[#168C54] font-semibold' : 'text-[#18221D] hover:bg-[#F5F7F6] hover:text-[#168C54]'} transition-colors"${isPackages ? ' aria-current="page"' : ''}>Packages</a>
        <a href="/about" class="mobile-nav-item py-2.5 px-3 rounded-[5px] ${isAbout ? 'bg-[#EAF8F0] text-[#168C54] font-semibold' : 'text-[#18221D] hover:bg-[#F5F7F6] hover:text-[#168C54]'} transition-colors">About</a>
        <a href="/blog" class="mobile-nav-item py-2.5 px-3 rounded-[5px] ${isBlog ? 'bg-[#EAF8F0] text-[#168C54] font-semibold' : 'text-[#18221D] hover:bg-[#F5F7F6] hover:text-[#168C54]'} transition-colors">Blog</a>
        <a href="/contact" class="mobile-nav-item py-2.5 px-3 rounded-[5px] ${isContact ? 'bg-[#EAF8F0] text-[#168C54] font-semibold' : 'text-[#18221D] hover:bg-[#F5F7F6] hover:text-[#168C54]'} transition-colors"${isContact ? ' aria-current="page"' : ''}>Contact</a>
        <a href="/your-order" class="mobile-nav-item py-2.5 px-3 rounded-[5px] ${isOrder ? 'bg-[#EAF8F0] text-[#168C54] font-semibold' : 'text-[#18221D] hover:bg-[#F5F7F6] hover:text-[#168C54]'} transition-colors">Your Order</a>
        <div class="pt-2">
          ${primaryCtaMobile}
        </div>
        <div class="pt-4 mt-2 border-t border-[#E6EBE8] flex flex-wrap items-center justify-between gap-4">
          <div class="flex items-center gap-3">
            <div data-portal-auth-slot class="flex items-center"></div>
          </div>
          <div class="flex items-center gap-3">
            <a href="/privacy-policy" class="text-xs text-[#68736D] hover:text-[#25C079]">Privacy Policy</a>
            <span class="text-[#DDE4E0]">&middot;</span>
            <a href="/terms-of-service" class="text-xs text-[#68736D] hover:text-[#25C079]">Terms</a>
          </div>
        </div>
      </nav>
    </div>
  </header>`;
}

export function renderSiteFooter(opts: { hasQuickBriefOnPage?: boolean; deAlternatePath?: string; footerSummary?: string } = {}): string {
  const footerSummary = opts.footerSummary || 'Specialist B2B prepress & vector art department · Est. 2022.';
  const briefCtaHref = opts.hasQuickBriefOnPage ? '#order-form' : '/#order-form';
  const deSwitcherHtml = opts.deAlternatePath
    ? `\n          <a href="${escapeHtml(opts.deAlternatePath)}" lang="de" hreflang="de" aria-label="Switch language to German" class="text-[#25C079] hover:underline font-semibold transition-colors">Deutsch (DE)</a>`
    : '';
  const serviceLinks = SERVICE_DROPDOWN_ITEMS.map(
    (item) =>
      `<li><a href="${escapeHtml(item.href)}" class="text-[#68736D] hover:text-[#25C079] transition-colors">${escapeHtml(item.label)}</a></li>`
  ).join('\n            ');

  return `  <!-- ==================== GLOBAL FOOTER (#FFFFFF) ==================== -->
  <footer class="site-footer bg-white border-t border-[#E6EBE8] py-16 lg:py-20 relative z-20 text-sm sm:text-[15px] text-[#68736D]">
    <div class="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-10">

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-10 pb-12 border-b border-[#E6EBE8]">
        <!-- Brand Column -->
        <div class="space-y-3 lg:col-span-1">
          <div class="flex items-center gap-2.5">
            <a href="/" aria-label="Press Ready Art Home" class="inline-flex items-center">
              <img src="/assets/brand/Art%20Logo.svg" alt="Press Ready Art — B2B prepress and print-ready artwork studio" loading="lazy" decoding="async" width="196" height="52" class="pra-site-logo w-[156px] lg:w-[196px] h-auto object-contain" />
            </a>
          </div>
          <p class="text-[#18221D] leading-relaxed font-medium text-sm">
            ${escapeHtml(footerSummary)}
          </p>
          <p class="text-[#68736D] text-xs leading-relaxed">
            Global Remote Studio · Overlapping EST / PST business hours.
          </p>
        </div>

        <!-- Core Services Column -->
        <div>
          <h2 class="font-display text-base font-semibold text-[#18221D] mb-3.5">Services</h2>
          <ul class="space-y-2 text-xs sm:text-sm">
            <li><a href="/services/" class="text-[#168C54] font-semibold hover:text-[#25C079] transition-colors">All Services</a></li>
            ${serviceLinks}
          </ul>
        </div>

        <!-- Studio & Navigation Column -->
        <div>
          <h2 class="font-display text-base font-semibold text-[#18221D] mb-3.5">Studio</h2>
          <ul class="space-y-2 text-xs sm:text-sm">
            <li><a href="/about" class="text-[#68736D] hover:text-[#25C079] transition-colors">About &amp; Standards</a></li>
            <li><a href="/#how-it-works" class="text-[#68736D] hover:text-[#25C079] transition-colors">How It Works</a></li>
            <li><a href="/packages" class="text-[#68736D] hover:text-[#25C079] transition-colors">Monthly Packages</a></li>
            <li><a href="/blog" class="text-[#68736D] hover:text-[#25C079] transition-colors">Prepress Blog</a></li>
            <li><a href="/contact" class="text-[#68736D] hover:text-[#25C079] transition-colors">Contact</a></li>
            <li><a href="/#faqs" class="text-[#68736D] hover:text-[#25C079] transition-colors">FAQs</a></li>
          </ul>
        </div>

        <!-- Turnaround & Trust Column -->
        <div>
          <h2 class="font-display text-base font-semibold text-[#18221D] mb-3.5">Turnaround &amp; Billing</h2>
          <ul class="space-y-2.5 text-xs sm:text-sm text-[#68736D]">
            <li class="flex items-start gap-2"><i class="fa-solid fa-clock text-[#25C079] mt-1 shrink-0" aria-hidden="true"></i><span>${escapeHtml(TRUST_TURNAROUND_LINE)}</span></li>
            <li class="flex items-start gap-2"><i class="fa-solid fa-file-invoice-dollar text-[#25C079] mt-1 shrink-0" aria-hidden="true"></i><span>${escapeHtml(TRUST_PAYMENT_LINE)}</span></li>
            <li class="flex items-start gap-2"><i class="fa-solid fa-shield-halved text-[#25C079] mt-1 shrink-0" aria-hidden="true"></i><span>Strict NDA &amp; White-Label Confidentiality</span></li>
            <li class="flex items-start gap-2"><i class="fa-solid fa-check-double text-[#25C079] mt-1 shrink-0" aria-hidden="true"></i><span>5 Production Formats Included</span></li>
          </ul>
        </div>

        <!-- Client Portal Column -->
        <div class="space-y-3.5">
          <h2 class="font-display text-base font-semibold text-[#18221D]">Client Portal</h2>
          <p class="text-[#68736D] text-xs sm:text-sm leading-relaxed">
            Submit specs, approve proofs, and download deliverables inside <a href="/your-order" class="text-[#25C079] hover:underline font-semibold">Your Order</a>.
          </p>
          <a href="${escapeHtml(briefCtaHref)}" data-submit-brief-cta class="footer-action inline-flex items-center justify-center px-6 py-2.5 rounded-[4px] bg-[#25C079] hover:bg-[#1EAA68] text-white text-xs font-semibold transition-colors">
            Order Now
          </a>
        </div>
      </div>

      <div class="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs sm:text-sm text-[#68736D]">
        <p>&copy; 2026 Press Ready Art. All rights reserved.</p>
        <div class="flex flex-wrap items-center gap-5">
          <a href="/your-order" class="text-[#68736D] hover:text-[#25C079] transition-colors">Your Order</a>
          <a href="/privacy-policy" class="text-[#68736D] hover:text-[#25C079] transition-colors">Privacy Policy</a>
          <a href="/terms-of-service" class="text-[#68736D] hover:text-[#25C079] transition-colors">Terms of Service</a>${deSwitcherHtml}
          <a href="#top" class="text-[#68736D] hover:text-[#25C079] inline-flex items-center gap-1.5 transition-colors">
            <span>Back to top</span>
            <i class="fa-solid fa-arrow-up text-[10px]" aria-hidden="true"></i>
          </a>
        </div>
      </div>

    </div>
  </footer>`;
}

export interface LayoutPageProps {
  seoTitle: string;
  seoDescription: string;
  canonicalPath: string;
  ogImage?: string;
  ogType?: 'website' | 'article';
  robots?: string;
  jsonLd?: unknown;
  mainHtml: string;
  hasQuickBriefOnPage?: boolean;
  isPortalPage?: boolean;
  extraHeadHtml?: string;
  scriptsHtml?: string;
  deAlternatePath?: string;
  footerSummary?: string;
}

export function renderLayoutDocument(props: LayoutPageProps): string {
  const canonicalUrl = `${SITE_ORIGIN}${props.canonicalPath}`;
  const ogImage = props.ogImage || `${SITE_ORIGIN}/assets/brand/vector-engineering.webp`;
  const robots = props.robots || 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
  const jsonLdScript = props.jsonLd
    ? `<script data-page-jsonld type="application/ld+json">\n${safeJsonLd(props.jsonLd)}\n  </script>`
    : '';
  const defaultScripts = `  <script src="/agency-animations.js" defer></script>
  <script type="module" src="/src/publicEntry.ts"></script>`;

  return `<!DOCTYPE html>
<html lang="en" class="scroll-smooth" data-pra-client="true" data-pra-public="true">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <title>${escapeHtml(props.seoTitle)}</title>
  <meta name="description" content="${escapeHtml(props.seoDescription)}" />
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
  <meta name="robots" content="${escapeHtml(robots)}" />
  <meta property="og:site_name" content="Press Ready Art" />
  <meta property="og:title" content="${escapeHtml(props.seoTitle)}" />
  <meta property="og:description" content="${escapeHtml(props.seoDescription)}" />
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
  <meta property="og:image" content="${escapeHtml(ogImage)}" />
  <meta property="og:image:alt" content="Press Ready Art — B2B Prepress, Vector Tracing, Color Separations, and Packaging Design" />
  <meta property="og:type" content="${escapeHtml(props.ogType || 'website')}" />
  <meta property="og:locale" content="en_US" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:url" content="${escapeHtml(canonicalUrl)}" />
  <meta name="twitter:title" content="${escapeHtml(props.seoTitle)}" />
  <meta name="twitter:description" content="${escapeHtml(props.seoDescription)}" />
  <meta name="twitter:image" content="${escapeHtml(ogImage)}" />
  <meta name="theme-color" content="#FFFFFF" />
  <link rel="icon" type="image/png" sizes="48x48" href="/favicon-48x48.png" />
  <link rel="icon" type="image/png" sizes="192x192" href="/favicon.png" />
  <link rel="shortcut icon" href="/favicon.ico" />
  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />

  ${jsonLdScript}

  <!-- Google Fonts: Plus Jakarta Sans (non-blocking) -->
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:ital,wght@0,400;0,500;0,600;0,700;0,800&display=swap" rel="stylesheet" media="print" onload="this.media='all'" />
  <noscript><link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:ital,wght@0,400;0,500;0,600;0,700;0,800&display=swap" rel="stylesheet" /></noscript>

  <!-- FontAwesome 6 Icons (non-blocking) -->
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css" media="print" onload="this.media='all'" />
  <noscript><link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css" /></noscript>

  <link rel="stylesheet" href="/src/index.css" />
  <link rel="stylesheet" href="/agency-styles.css" />
  <link rel="stylesheet" href="/brand-system.css" />
  ${props.extraHeadHtml || ''}
</head>
<body id="top" class="bg-[#F5F7F6] text-[#18221D] font-sans antialiased selection:bg-[#25C079] selection:text-white overflow-x-clip min-h-screen flex flex-col">

  <!-- Slim Top Scroll Progress Indicator Bar -->
  <div id="scrollProgressBar" class="fixed top-0 left-0 h-[3px] w-0 z-[999999] pointer-events-none bg-[#25C079]" aria-hidden="true"></div>
  <a href="#main-content" class="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[999999] focus:px-4 focus:py-2 focus:rounded-[5px] focus:bg-[#25C079] focus:text-white focus:text-xs focus:font-semibold focus:shadow-lg">Skip to main content</a>

${renderSiteHeader({
  currentPath: props.canonicalPath,
  hasQuickBriefOnPage: props.hasQuickBriefOnPage,
  isPortalPage: props.isPortalPage,
})}

  <main id="main-content" class="flex-1">
${props.mainHtml}
  </main>

${renderSiteFooter({ hasQuickBriefOnPage: props.hasQuickBriefOnPage, deAlternatePath: props.deAlternatePath, footerSummary: props.footerSummary })}

${props.scriptsHtml || defaultScripts}
</body>
</html>
`;
}
