import {
  SERVICE_DROPDOWN_ITEMS,
  SITE_ORIGIN,
  TRUST_PAYMENT_LINE,
  TRUST_TURNAROUND_LINE,
} from './data';
import { escapeHtml, renderLayoutDocument } from './Layout';

export function renderContactPageHtml(): string {
  const seoTitle = 'Contact Press Ready Art | Get a Quote in 1 Hour';
  const seoDescription =
    'Contact Press Ready Art for manual vector tracing, color separations, packaging dielines, or order support. Quotes in 1 hour, 12-hour standard turnaround.';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'ContactPage',
        '@id': `${SITE_ORIGIN}/contact#webpage`,
        url: `${SITE_ORIGIN}/contact`,
        name: seoTitle,
        description: seoDescription,
        inLanguage: 'en-US',
        mainEntity: { '@id': `${SITE_ORIGIN}/#organization` },
      },
      {
        '@type': 'Organization',
        '@id': `${SITE_ORIGIN}/#organization`,
        name: 'Press Ready Art',
        url: `${SITE_ORIGIN}/`,
        logo: `${SITE_ORIGIN}/assets/Art%20Logo.svg`,
        foundingDate: '2022',
        email: 'txrespect6@gmail.com',
        contactPoint: [
          {
            '@type': 'ContactPoint',
            contactType: 'customer support',
            email: 'txrespect6@gmail.com',
            telephone: '+92-310-0666795',
            availableLanguage: ['English', 'German'],
            areaServed: 'Worldwide',
          },
        ],
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_ORIGIN}/` },
          { '@type': 'ListItem', position: 2, name: 'Contact', item: `${SITE_ORIGIN}/contact` },
        ],
      },
    ],
  };

  const serviceLinksHtml = SERVICE_DROPDOWN_ITEMS.map(
    (item) => `        <a href="${escapeHtml(item.href)}" class="group p-5 rounded-[4px] bg-white border border-[#E6EBE8] hover:border-[#25C079] transition-colors flex items-start gap-3.5">
          <span class="w-9 h-9 rounded-[3px] bg-[#EAF8F0] border border-[#E6EBE8] text-[#168C54] flex items-center justify-center shrink-0 mt-0.5" aria-hidden="true">
            <i class="${escapeHtml(item.iconClass)} text-sm"></i>
          </span>
          <span class="min-w-0">
            <span class="block font-display text-sm font-bold text-[#18221D] group-hover:text-[#168C54] transition-colors">${escapeHtml(item.label)}</span>
            <span class="block mt-1 text-xs text-[#68736D] leading-relaxed">${escapeHtml(item.description)}</span>
          </span>
        </a>`
  ).join('\n');

  const mainHtml = `  <!-- ==================== CONTACT HERO ==================== -->
  <section class="bg-white border-b border-[#E6EBE8] py-14 sm:py-20">
    <div class="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-10">
      <nav aria-label="Breadcrumb" class="mb-6 flex items-center gap-2 text-xs text-[#68736D]">
        <a href="/" class="hover:text-[#25C079] transition-colors">Home</a>
        <span aria-hidden="true">/</span>
        <span class="text-[#18221D] font-semibold">Contact</span>
      </nav>
      <div class="max-w-3xl space-y-5">
        <span class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#EAF8F0] border border-[#E6EBE8] text-[#168C54] font-display text-xs font-bold tracking-[0.08em] uppercase">
          <i class="fa-solid fa-headset text-[11px]" aria-hidden="true"></i>
          <span>Direct Prepress Desk</span>
        </span>
        <h1 class="font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#18221D] leading-[1.12]">
          Contact Press Ready Art
        </h1>
        <p class="font-sans text-base sm:text-lg text-[#4B5563] leading-relaxed">
          Reach our production specialists directly for fixed-price quotes, file-readiness questions, NDA requests, or active order support. Expect a reply and fixed quote &amp; scope within 1 hour [SLA TO CONFIRM: business-hour vs. 24/7 clock].
        </p>
        <div class="flex flex-wrap items-center gap-3 pt-1">
          <a href="/#order-form" class="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-[4px] bg-[#25C079] hover:bg-[#1EAA68] text-white font-semibold text-sm transition-colors">
            <span>Submit an Order</span>
            <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
          </a>
          <a href="/your-order" class="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-[4px] bg-white hover:bg-[#F5F7F6] border border-[#D2DBD6] text-[#18221D] font-semibold text-sm transition-colors">
            <i class="fa-regular fa-folder-open text-xs text-[#25C079]" aria-hidden="true"></i>
            <span>Open Your Order Portal</span>
          </a>
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== CONTACT CHANNELS ==================== -->
  <section class="py-14 sm:py-20 bg-[#F5F7F6]">
    <div class="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-10 space-y-12">
      <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div class="p-6 sm:p-7 rounded-[4px] bg-white border border-[#E6EBE8] space-y-3">
          <div class="w-10 h-10 rounded-[3px] bg-[#EAF8F0] border border-[#E6EBE8] flex items-center justify-center text-[#168C54]">
            <i class="fa-solid fa-envelope text-sm" aria-hidden="true"></i>
          </div>
          <h2 class="font-display text-lg font-bold text-[#18221D]">Email Support</h2>
          <p class="text-sm text-[#4B5563] leading-relaxed">
            For project specs, bulk print catalogs, privacy requests, or general B2B inquiries.
          </p>
          <p class="pt-1">
            <!--email_off--><a href="mailto:txrespect6@gmail.com" class="font-semibold text-sm text-[#168C54] hover:underline break-all">txrespect6@gmail.com</a><!--/email_off-->
          </p>
        </div>

        <div class="p-6 sm:p-7 rounded-[4px] bg-white border border-[#E6EBE8] space-y-3">
          <div class="w-10 h-10 rounded-[3px] bg-[#EAF8F0] border border-[#E6EBE8] flex items-center justify-center text-[#168C54]">
            <i class="fa-brands fa-whatsapp text-base" aria-hidden="true"></i>
          </div>
          <h2 class="font-display text-lg font-bold text-[#18221D]">WhatsApp Direct</h2>
          <p class="text-sm text-[#4B5563] leading-relaxed">
            Message our production desk directly for quick feasibility checks or rush 6-hour Express questions.
          </p>
          <p class="pt-1">
            <a href="https://api.whatsapp.com/send?phone=923100666795&text=Hi%20Press%20Ready%20Art%2C%20I%20have%20a%20prepress%20question." target="_blank" rel="noopener noreferrer" class="font-semibold text-sm text-[#168C54] hover:underline">+92 310 0666795</a>
          </p>
        </div>

        <div class="p-6 sm:p-7 rounded-[4px] bg-white border border-[#E6EBE8] space-y-3">
          <div class="w-10 h-10 rounded-[3px] bg-[#EAF8F0] border border-[#E6EBE8] flex items-center justify-center text-[#168C54]">
            <i class="fa-solid fa-file-arrow-up text-sm" aria-hidden="true"></i>
          </div>
          <h2 class="font-display text-lg font-bold text-[#18221D]">Order &amp; File Upload</h2>
          <p class="text-sm text-[#4B5563] leading-relaxed">
            Upload artwork files securely, receive a fixed quote &amp; scope within 1 hour [SLA TO CONFIRM], and track live proofs inside Your Order.
          </p>
          <p class="pt-1">
            <a href="/#order-form" class="font-semibold text-sm text-[#168C54] hover:underline">Go to Order Form &rarr;</a>
          </p>
        </div>
      </div>

      <!-- Studio Hours & SLA Details -->
      <div class="p-6 sm:p-8 lg:p-10 rounded-[4px] bg-white border border-[#E6EBE8] grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div class="lg:col-span-5 space-y-3">
          <h2 class="font-display text-2xl font-bold text-[#18221D]">Studio Hours &amp; Response Standards</h2>
          <p class="text-sm sm:text-[15px] text-[#4B5563] leading-relaxed">
            Press Ready Art operates as a global remote B2B prepress studio established in 2022, supporting print shops, agencies, and brands across North America, Europe, and worldwide.
          </p>
        </div>
        <dl class="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5 text-sm">
          <div class="border-t border-[#E6EBE8] pt-3">
            <dt class="text-xs font-bold uppercase tracking-wider text-[#68736D]">Quote Response</dt>
            <dd class="mt-1 font-semibold text-[#18221D]">Within 1 hour (fixed price &amp; scope) [SLA TO CONFIRM]</dd>
          </div>
          <div class="border-t border-[#E6EBE8] pt-3">
            <dt class="text-xs font-bold uppercase tracking-wider text-[#68736D]">Standard Turnaround</dt>
            <dd class="mt-1 font-semibold text-[#18221D]">${escapeHtml(TRUST_TURNAROUND_LINE)}</dd>
          </div>
          <div class="border-t border-[#E6EBE8] pt-3">
            <dt class="text-xs font-bold uppercase tracking-wider text-[#68736D]">Operating Coverage</dt>
            <dd class="mt-1 font-semibold text-[#18221D]">Overlapping EST / PST &amp; CET hours</dd>
          </div>
          <div class="border-t border-[#E6EBE8] pt-3">
            <dt class="text-xs font-bold uppercase tracking-wider text-[#68736D]">Billing &amp; Confidentiality</dt>
            <dd class="mt-1 font-semibold text-[#18221D]">${escapeHtml(TRUST_PAYMENT_LINE)}</dd>
          </div>
        </dl>
      </div>

      <!-- Helpful Links -->
      <div class="space-y-5">
        <div class="flex flex-wrap items-baseline justify-between gap-3">
          <h2 class="font-display text-2xl font-bold text-[#18221D]">Explore Prepress Services</h2>
          <a href="/packages" class="text-sm font-semibold text-[#168C54] hover:underline">View Monthly Packages &rarr;</a>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
${serviceLinksHtml}
          <a href="/about" class="group p-5 rounded-[4px] bg-white border border-[#E6EBE8] hover:border-[#25C079] transition-colors flex items-start gap-3.5">
            <span class="w-9 h-9 rounded-[3px] bg-[#EAF8F0] border border-[#E6EBE8] text-[#168C54] flex items-center justify-center shrink-0 mt-0.5" aria-hidden="true">
              <i class="fa-solid fa-shield-halved text-sm"></i>
            </span>
            <span class="min-w-0">
              <span class="block font-display text-sm font-bold text-[#18221D] group-hover:text-[#168C54] transition-colors">About &amp; Production Standards</span>
              <span class="block mt-1 text-xs text-[#68736D] leading-relaxed">NDA policy, QC checklist, and delivery standards</span>
            </span>
          </a>
        </div>
      </div>

      <!-- German Notice -->
      <div class="p-6 rounded-[4px] bg-[#EAF8F0] border border-[#CFE3D4] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div class="space-y-1">
          <p class="font-display text-base font-bold text-[#18221D]">Deutschsprachige Anfragen (DACH)</p>
          <p class="text-sm text-[#4B5563]">Sie können Ihre Druckvorgaben und Rückfragen gerne auf Deutsch per E-Mail oder im Auftragsformular senden.</p>
        </div>
        <a href="/de/" lang="de" hreflang="de" class="shrink-0 inline-flex items-center justify-center px-5 py-2.5 rounded-[4px] bg-white hover:bg-[#F5F7F6] border border-[#CFE3D4] text-sm font-semibold text-[#18221D] transition-colors">
          Zur deutschen Übersicht &rarr;
        </a>
      </div>
    </div>
  </section>`;

  return renderLayoutDocument({
    seoTitle,
    seoDescription,
    canonicalPath: '/contact',
    jsonLd,
    mainHtml,
  });
}
