import { SITE_ORIGIN } from './data';
import { escapeHtml, renderLayoutDocument, renderPaymentLogosRow } from './Layout';

interface CalcSubService {
  id: string;
  name: string;
  addMin: number;
  addMax: number;
}

interface CalcPackageTier {
  name: string;
  slug: string;
  serviceSlug: string;
  iconClass: string;
  href: string;
  serviceLinkLabel: string;
  baseMin: number;
  baseMax: number;
  minMonthly: number;
  items: CalcSubService[];
}

interface PackageFaqItem {
  question: string;
  answer: string;
}

export const MONTHLY_PACKAGES: CalcPackageTier[] = [
  {
    name: 'Packaging Design',
    slug: 'packaging-design',
    serviceSlug: 'custom-packaging-dieline-design',
    iconClass: 'fa-solid fa-box',
    href: '/services/custom-packaging-dieline-design',
    serviceLinkLabel: 'Packaging Design service',
    baseMin: 240,
    baseMax: 310,
    minMonthly: 350,
    items: [
      { id: 'pkg_box_carton', name: 'Box & Folding Carton Design', addMin: 140, addMax: 220 },
      { id: 'pkg_product_label', name: 'Product Label Design', addMin: 110, addMax: 165 },
      { id: 'pkg_pouch_mylar', name: 'Pouch & Mylar Bag Design', addMin: 110, addMax: 160 },
      { id: 'pkg_custom_dielines', name: 'Custom CAD Dielines', addMin: 110, addMax: 160 },
      { id: 'pkg_preflight_finish', name: 'Preflight & Finish Layers', addMin: 110, addMax: 155 },
    ],
  },
  {
    name: 'Manual Vector Art',
    slug: 'manual-vector-art',
    serviceSlug: 'manual-vector-tracing',
    iconClass: 'fa-solid fa-bezier-curve',
    href: '/services/manual-vector-tracing',
    serviceLinkLabel: 'Manual Vector Art service',
    baseMin: 180,
    baseMax: 240,
    minMonthly: 250,
    items: [
      { id: 'vec_logo_redraw', name: 'Logo Redraw', addMin: 70, addMax: 100 },
      { id: 'vec_ai_to_vector', name: 'AI Art to Vector', addMin: 85, addMax: 125 },
      { id: 'vec_mascot_crest', name: 'Mascot & Crest Vectors', addMin: 130, addMax: 190 },
      { id: 'vec_cut_paths', name: 'Vinyl/CNC/Laser Cut Paths', addMin: 90, addMax: 135 },
      { id: 'vec_embroidery_base', name: 'Embroidery Vector Base', addMin: 95, addMax: 140 },
    ],
  },
  {
    name: 'Color Separations',
    slug: 'color-separations',
    serviceSlug: 'color-separations',
    iconClass: 'fa-solid fa-palette',
    href: '/services/color-separations',
    serviceLinkLabel: 'Color Separations service',
    baseMin: 140,
    baseMax: 190,
    minMonthly: 200,
    items: [
      { id: 'sep_spot_pantone', name: 'Spot Pantone', addMin: 60, addMax: 115 },
      { id: 'sep_simulated', name: 'Simulated Process', addMin: 130, addMax: 195 },
      { id: 'sep_cmyk_index', name: 'CMYK & Index', addMin: 100, addMax: 155 },
      { id: 'sep_underbase_trap', name: 'White Underbase & Trapping', addMin: 60, addMax: 90 },
      { id: 'sep_rip_film', name: 'Film Positives', addMin: 70, addMax: 100 },
    ],
  },
  {
    name: 'Apparel & Merch',
    slug: 'apparel-merch',
    serviceSlug: 'apparel-artwork',
    iconClass: 'fa-solid fa-shirt',
    href: '/services/apparel-artwork',
    serviceLinkLabel: 'Apparel & Merch service',
    baseMin: 180,
    baseMax: 240,
    minMonthly: 250,
    items: [
      { id: 'app_tshirt_hoodie', name: 'T-Shirt & Hoodie Graphics', addMin: 110, addMax: 170 },
      { id: 'app_dtf_dtg_png', name: 'DTF/DTG PNG Prep', addMin: 70, addMax: 105 },
      { id: 'app_gang_sheet', name: 'DTF Gang Sheets', addMin: 80, addMax: 120 },
      { id: 'app_seamless_pattern', name: 'Seamless Patterns', addMin: 120, addMax: 180 },
      { id: 'app_sublimation_aop', name: 'Sublimation Templates', addMin: 110, addMax: 165 },
    ],
  },
  {
    name: 'POD Prepress',
    slug: 'pod-prepress',
    serviceSlug: 'pod-prepress-vector-design',
    iconClass: 'fa-solid fa-cubes',
    href: '/services/pod-prepress-vector-design',
    serviceLinkLabel: 'POD Prepress service',
    baseMin: 180,
    baseMax: 240,
    minMonthly: 250,
    items: [
      { id: 'pod_etsy_shopify', name: 'Etsy/Shopify File Prep', addMin: 70, addMax: 105 },
      { id: 'pod_printify_printful', name: 'Printify/Printful Templates', addMin: 75, addMax: 115 },
      { id: 'pod_mug_case_tote', name: 'Mug/Case/Tote Resizing', addMin: 80, addMax: 120 },
      { id: 'pod_poster_wallart', name: 'Poster Size Sets', addMin: 85, addMax: 125 },
      { id: 'pod_bg_upscale', name: 'Background Removal & Upscaling', addMin: 70, addMax: 100 },
    ],
  },
];

export const PACKAGES_FAQS: PackageFaqItem[] = [
  {
    question: 'How are orders accepted?',
    answer:
      'Submit your order and reference files with Order Now. You receive your fixed price and scope within 1 hour, and once you approve and pay the invoice via Payoneer, Stripe, or PayPal, your order is accepted and enters production.',
  },
  {
    question: 'How does chat work?',
    answer:
      'Every order includes a live message thread inside Your Order where you can ask questions, attach updated artwork, review progress, and send revision notes in one place. You can also reach us on WhatsApp at +92 310 0666795 for quick pre-order questions.',
  },
  {
    question: 'Who is my designer?',
    answer:
      'Every monthly package is assigned one dedicated designer who stays on your account. Over recurring orders, your designer learns your brand guidelines, color specifications, templates, and printer requirements so every handoff stays consistent.',
  },
  {
    question: 'How does 2-month billing work?',
    answer:
      'Switch the calculator toggle to 2-Month Billing to apply a 20% discount across your selected monthly departments. Both months are billed on one invoice after we confirm your workload and scope.',
  },
];

export function renderPackagesPageHtml(): string {
  const seoTitle = 'Outsourced Prepress Monthly Retainer & Packages | Press Ready Art';
  const seoDescription =
    'Outsourced prepress monthly retainer and prepress packages for packaging, vector tracing, color separations, apparel, and POD artwork. Order online.';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${SITE_ORIGIN}/packages#webpage`,
        url: `${SITE_ORIGIN}/packages`,
        name: seoTitle,
        description: seoDescription,
        inLanguage: 'en-US',
        isPartOf: { '@id': `${SITE_ORIGIN}/#website` },
        publisher: { '@id': `${SITE_ORIGIN}/#organization` },
      },
      {
        '@type': 'Service',
        '@id': `${SITE_ORIGIN}/packages#service`,
        name: 'Monthly Prepress & Artwork Packages',
        description: seoDescription,
        url: `${SITE_ORIGIN}/packages`,
        provider: { '@id': `${SITE_ORIGIN}/#organization` },
        hasOfferCatalog: {
          '@type': 'OfferCatalog',
          name: 'Monthly Prepress & Artwork Packages',
          itemListElement: MONTHLY_PACKAGES.map((pkg) => ({
            '@type': 'Offer',
            name: `${pkg.name} Monthly Package`,
            price: String(pkg.minMonthly),
            priceCurrency: 'USD',
            description: `From $${pkg.minMonthly}/mo — includes ${pkg.items.map((item) => item.name).join(', ')}.`,
            url: `${SITE_ORIGIN}/packages`,
            itemOffered: {
              '@type': 'Service',
              name: pkg.name,
              url: `${SITE_ORIGIN}${pkg.href}`,
            },
          })),
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_ORIGIN}/` },
          { '@type': 'ListItem', position: 2, name: 'Monthly Packages', item: `${SITE_ORIGIN}/packages` },
        ],
      },
      {
        '@type': 'FAQPage',
        '@id': `${SITE_ORIGIN}/packages#faq`,
        mainEntity: PACKAGES_FAQS.map((faq) => ({
          '@type': 'Question',
          name: faq.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: faq.answer,
          },
        })),
      },
    ],
  };

  const calculatorCardsHtml = MONTHLY_PACKAGES.map((pkg, pIdx) => {
    const colSpanClass = pIdx === 3 ? 'lg:col-span-2 lg:col-start-2' : 'lg:col-span-2';
    const orderUrl = pkg.href;
    const subRowsHtml = pkg.items
      .map(
        (sub) => `            <label class="pra-calc-row select-none">
              <input type="checkbox" data-service-id="${escapeHtml(sub.id)}" data-name="${escapeHtml(sub.name)}" data-add-min="${sub.addMin}" data-add-max="${sub.addMax}" class="pra-calc-checkbox" />
              <span>${escapeHtml(sub.name)}</span>
            </label>`
      )
      .join('\n');

    return `        <article class="pra-calc-card ${colSpanClass} bg-white border border-[#E6EBE8] rounded-[4px] p-6 sm:p-7 flex flex-col justify-between" data-package-name="${escapeHtml(pkg.name)}" data-package-slug="${escapeHtml(pkg.slug)}" data-service-slug="${escapeHtml(pkg.serviceSlug)}" data-base-min="${pkg.baseMin}" data-base-max="${pkg.baseMax}" data-min-monthly="${pkg.minMonthly}">
          <div>
            <div class="mb-4 flex items-center justify-between gap-3">
              <span class="pra-calc-tag inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] text-[11px] font-bold tracking-[0.06em] uppercase">
                <i class="${escapeHtml(pkg.iconClass)} text-[10px]" aria-hidden="true"></i>
                <span>Plan 0${pIdx + 1}</span>
              </span>
              <a href="${escapeHtml(pkg.href)}" class="text-xs font-semibold text-[#168C54] hover:text-[#18221D] underline underline-offset-4 decoration-[#D2DBD6] hover:decoration-[#25C079] transition-colors whitespace-nowrap">
                Service details &rarr;
              </a>
            </div>

            <h2 class="font-display text-xl font-bold text-[#111111] leading-snug text-left">
              <a href="${escapeHtml(pkg.href)}" class="hover:text-[#168C54] transition-colors">
                ${escapeHtml(pkg.name)}
              </a>
            </h2>

            <div class="border-t border-[#E5EFE7] my-4"></div>

            <div class="space-y-0.5">
${subRowsHtml}
            </div>
          </div>

          <div class="mt-6 pt-4 border-t border-[#E5EFE7] text-center">
            <div class="flex flex-col items-center justify-center gap-1">
              <p class="pra-card-price font-display text-xl font-bold text-[#111111] tracking-tight tabular-nums">
                From $${pkg.minMonthly} <span class="font-sans text-xs font-medium text-[#555555] align-middle">/ mo</span>
              </p>
              <span class="pra-card-discount-badge hidden"></span>
            </div>
            <p class="pra-card-price-label mt-1 font-sans text-xs font-bold text-[#111111]">Estimated Monthly Price</p>
            <div class="pra-card-meta hidden mt-1.5 items-center justify-center gap-2 text-xs font-semibold text-[#1dbf73]">
              <span class="pra-card-count">0 selected</span>
              <button type="button" class="pra-card-clear text-[11px] text-[#68736D] hover:text-[#111111] underline cursor-pointer">Clear</button>
            </div>
            <p class="mt-1 font-sans text-[11px] text-[#555555] leading-snug">
              Price confirmed based on workload &amp; requirements
            </p>
            <a href="${escapeHtml(orderUrl)}" data-package-order-link data-base-order-url="${escapeHtml(orderUrl)}" class="mt-4 w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-[4px] bg-[#1dbf73] hover:bg-[#1EAA68] text-white text-xs font-semibold transition-colors whitespace-nowrap">
              <span>Order Now</span>
              <i class="fa-solid fa-arrow-right text-[11px]" aria-hidden="true"></i>
            </a>
          </div>
        </article>`;
  }).join('\n\n');

  const howToOrderSteps = [
    {
      num: '01',
      title: 'Send your brief and files',
      desc: 'Click Order Now and send your brief and files.',
      mockup: `            <div class="rounded-[4px] border border-[#DCE4DF] bg-[#F8FAF9] p-3 text-left" role="img" aria-label="Order brief form preview showing package selection and file upload">
              <div class="flex items-center justify-between text-[10px] font-semibold text-[#168C54] uppercase tracking-wider mb-2">
                <span>Order Brief</span>
                <span class="text-[#68736D]">Step 1</span>
              </div>
              <div class="h-2.5 w-3/4 rounded-[2px] bg-[#DCE4DF] mb-2"></div>
              <div class="flex items-center gap-1.5 rounded-[2px] border border-dashed border-[#9BBAA8] bg-white px-2 py-1.5 text-[10px] text-[#4B5563]">
                <i class="fa-solid fa-paperclip text-[#168C54]" aria-hidden="true"></i>
                <span class="truncate">artwork-reference.pdf</span>
              </div>
              <div class="mt-2 inline-flex items-center gap-1 rounded-[2px] bg-[#1dbf73] px-2.5 py-1 text-[10px] font-semibold text-white">
                <span>Order Now</span>
                <i class="fa-solid fa-arrow-right text-[9px]" aria-hidden="true"></i>
              </div>
            </div>`,
    },
    {
      num: '02',
      title: 'Track it in Your Order',
      desc: 'Sign in and track it in Your Order.',
      mockup: `            <div class="rounded-[4px] border border-[#DCE4DF] bg-[#F8FAF9] p-3 text-left" role="img" aria-label="Client portal Your Order status tracker preview">
              <div class="flex items-center justify-between text-[10px] font-semibold text-[#111111] mb-2">
                <span>Your Order</span>
                <span class="text-[#168C54] font-bold">Signed in</span>
              </div>
              <div class="space-y-1.5 text-[10px]">
                <div class="flex items-center justify-between rounded-[2px] bg-white border border-[#E6EBE8] px-2 py-1">
                  <span class="text-[#4B5563]">Brief submitted</span>
                  <i class="fa-solid fa-check text-[#168C54]" aria-hidden="true"></i>
                </div>
                <div class="flex items-center justify-between rounded-[2px] bg-white border border-[#E6EBE8] px-2 py-1">
                  <span class="text-[#4B5563]">In review</span>
                  <span class="w-2 h-2 rounded-full bg-[#1dbf73]" aria-hidden="true"></span>
                </div>
              </div>
            </div>`,
    },
    {
      num: '03',
      title: 'Price and scope',
      desc: 'Receive fixed price and scope within 1 hour.',
      mockup: `            <div class="rounded-[4px] border border-[#DCE4DF] bg-[#F8FAF9] p-3 text-left" role="img" aria-label="Quote and scope card showing fixed price and scope within 1 hour">
              <div class="flex items-center justify-between text-[10px] font-semibold text-[#168C54] uppercase tracking-wider mb-1.5">
                <span>Quote Ready</span>
                <span class="text-[#111111] normal-case font-semibold">Within 1 hr</span>
              </div>
              <div class="rounded-[2px] bg-white border border-[#E6EBE8] p-2">
                <p class="font-display text-sm font-bold text-[#111111] leading-none">Fixed Price</p>
                <p class="mt-1 text-[10px] text-[#555555]">Confirmed scope &amp; deliverables</p>
              </div>
            </div>`,
    },
    {
      num: '04',
      title: 'Approve and pay',
      desc: 'Approve and pay the invoice (Payoneer, Stripe or PayPal). Your order is now accepted.',
      mockup: `            <div class="rounded-[4px] border border-[#DCE4DF] bg-[#F8FAF9] p-3 text-left" role="img" aria-label="Invoice approval card showing Payoneer, Stripe, and PayPal options">
              <div class="flex items-center justify-between text-[10px] font-semibold text-[#111111] mb-2">
                <span>Invoice</span>
                <span class="text-[#168C54] font-bold">Accepted</span>
              </div>
              <div class="grid grid-cols-3 gap-1 text-[9px] font-semibold text-center text-[#18221D]">
                <span class="rounded-[2px] bg-white border border-[#DCE4DF] py-1">Payoneer</span>
                <span class="rounded-[2px] bg-white border border-[#DCE4DF] py-1">Stripe</span>
                <span class="rounded-[2px] bg-white border border-[#DCE4DF] py-1">PayPal</span>
              </div>
              <div class="mt-2 flex items-center gap-1.5 text-[10px] font-semibold text-[#168C54]">
                <i class="fa-solid fa-circle-check" aria-hidden="true"></i>
                <span>Order accepted</span>
              </div>
            </div>`,
    },
    {
      num: '05',
      title: 'Proofs and final files',
      desc: 'Review proofs, request changes, download files.',
      mockup: `            <div class="rounded-[4px] border border-[#DCE4DF] bg-[#F8FAF9] p-3 text-left" role="img" aria-label="Proof review and final file download preview">
              <div class="flex items-center justify-between text-[10px] font-semibold text-[#111111] mb-2">
                <span>Proof &amp; Files</span>
                <span class="text-[#168C54]">Ready</span>
              </div>
              <div class="space-y-1.5 text-[10px]">
                <div class="flex items-center justify-between rounded-[2px] bg-white border border-[#E6EBE8] px-2 py-1">
                  <span class="text-[#4B5563] truncate">print-ready-master.pdf</span>
                  <i class="fa-solid fa-download text-[#168C54]" aria-hidden="true"></i>
                </div>
                <div class="flex items-center justify-between rounded-[2px] bg-white border border-[#E6EBE8] px-2 py-1">
                  <span class="text-[#4B5563] truncate">vector-source.ai</span>
                  <i class="fa-solid fa-download text-[#168C54]" aria-hidden="true"></i>
                </div>
              </div>
            </div>`,
    },
  ];

  const howToOrderHtml = howToOrderSteps
    .map(
      (step) => `        <li class="relative flex flex-col justify-between bg-white border border-[#E6EBE8] rounded-[4px] p-5">
          <div>
            <div class="flex items-center gap-2.5 mb-3">
              <span class="inline-flex h-7 w-7 items-center justify-center rounded-[4px] bg-[#e4fef1] text-[#168C54] font-display text-xs font-bold shrink-0">${escapeHtml(step.num)}</span>
              <h3 class="font-display text-base font-bold text-[#111111] leading-snug">${escapeHtml(step.title)}</h3>
            </div>
            <p class="font-sans text-sm text-[#4B5563] leading-relaxed mb-4">
              ${escapeHtml(step.desc)}
            </p>
          </div>
          ${step.mockup}
        </li>`
    )
    .join('\n');

  const faqsHtml = PACKAGES_FAQS.map(
    (faq, idx) => `        <div class="border-b border-[#E6EBE8] last:border-b-0 py-6">
          <h3 class="font-display text-base sm:text-lg font-bold text-[#111111] flex items-start gap-3">
            <span class="font-sans text-xs font-bold text-[#168C54] pt-1 shrink-0 tabular-nums">0${idx + 1}</span>
            <span>${escapeHtml(faq.question)}</span>
          </h3>
          <p class="mt-2.5 pl-7 font-sans text-sm sm:text-[15px] text-[#4B5563] leading-relaxed">
            ${escapeHtml(faq.answer)}
          </p>
        </div>`
  ).join('\n');

  const mainHtml = `  <!-- ==================== 01. PACKAGES HERO & 02. CALCULATOR ==================== -->
  <section id="packages" class="pra-calc-section pt-12 pb-20 sm:pt-16 sm:pb-24 bg-white relative z-20">
    <div class="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-10">

      <div class="max-w-3xl mx-auto text-center mb-12 sm:mb-14">
        <span class="inline-flex items-center justify-center font-display text-[11px] font-bold tracking-[0.16em] uppercase text-[#168C54]">
          Monthly Plans
        </span>
        <h1 class="mt-4 font-display text-3xl sm:text-5xl lg:text-[54px] font-bold tracking-[-0.036em] leading-[1.06] text-[#111111]">
          Outsourced Prepress Monthly Retainer &amp; Packages
        </h1>
        <p class="mt-5 font-sans font-normal text-base sm:text-[17px] text-[#68736D] leading-[1.68] max-w-2xl mx-auto">
          Recurring artwork support with a dedicated designer. Choose a plan and order online.
        </p>

        <!-- Billing Toggle -->
        <div class="mt-8 flex justify-center">
          <div id="billingCycleToggle" class="pra-billing-toggle inline-flex items-center gap-1 p-1 rounded-[4px] bg-[#F5F7F6] border border-[#D2DBD6]" role="group" aria-label="Billing cycle">
            <button type="button" class="pra-billing-btn is-active" data-billing-btn="monthly" aria-pressed="true">
              Monthly
            </button>
            <button type="button" class="pra-billing-btn" data-billing-btn="bimonthly" aria-pressed="false">
              <span>2-Month Billing</span>
              <span class="pra-billing-btn-save">20% Off</span>
            </button>
          </div>
        </div>
        <p class="mt-4 text-xs sm:text-[13px] text-[#4B5563] leading-relaxed max-w-2xl mx-auto">
          Monthly plans on this page are recurring plans billed only after you confirm scope and approve your invoice. For a single project, use the homepage order form for a one-time payment. Questions? <a href="/contact" class="text-[#168C54] font-semibold hover:underline">Contact us</a> or email <!--email_off--><a href="mailto:txrespect6@gmail.com" class="text-[#168C54] font-medium hover:underline">txrespect6@gmail.com</a><!--/email_off-->.
        </p>
      </div>

      <!-- 5-Card Service Price Calculator Grid (3 + 2 on Desktop, 1 Column on Mobile) -->
      <div id="serviceCalculatorGrid" class="grid grid-cols-1 lg:grid-cols-6 gap-6 items-stretch">
${calculatorCardsHtml}
      </div>

      <!-- Floating Bottom Bar for Calculator -->
      <div id="calcFloatingBar" class="pra-calc-floating-bar hidden fixed bottom-6 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-4xl bg-white/95 backdrop-blur-md border border-[#D2DBD6] rounded-[4px] p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div class="text-center sm:text-left">
          <p id="calcFloatingSummary" class="font-display text-base font-bold text-[#111111]"></p>
          <p id="calcFloatingSublabel" class="font-sans text-xs text-[#68736D] mt-0.5"></p>
        </div>
        <div class="flex items-center gap-2.5 w-full sm:w-auto">
          <button type="button" id="calcFloatingClearBtn" class="px-4 py-2.5 rounded-[4px] border border-[#D2DBD6] text-xs font-semibold text-[#111111] transition-colors cursor-pointer">
            Clear
          </button>
          <a id="calcFloatingWhatsAppBtn" href="https://api.whatsapp.com/send?phone=923100666795" target="_blank" rel="noopener noreferrer" class="flex-1 sm:flex-none px-6 py-2.5 rounded-[4px] bg-[#1dbf73] hover:bg-[#1EAA68] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors">
            <i class="fa-brands fa-whatsapp text-sm" aria-hidden="true"></i>
            <span>Discuss on WhatsApp</span>
          </a>
        </div>
      </div>

      <!-- Shared Scope & WhatsApp CTA Below Grid -->
      <div class="mt-12 text-center">
        <p id="calcSharedScopeNote" class="hidden font-sans font-normal text-[15px] text-[#68736D] leading-relaxed mb-4"></p>
        <div class="flex flex-wrap items-center justify-center gap-4">
          <a id="calcSharedWhatsAppBtn" href="https://api.whatsapp.com/send?phone=923100666795" target="_blank" rel="noopener noreferrer" class="pra-calc-cta-btn inline-flex items-center justify-center gap-2.5 px-8 py-4 rounded-[4px] bg-[#1dbf73] hover:bg-[#1EAA68] text-white text-sm font-semibold transition-all">
            <i class="fa-brands fa-whatsapp text-base" aria-hidden="true"></i>
            <span>Discuss Selected Monthly Plan on WhatsApp</span>
          </a>
          <a href="/#order-form" data-secondary-cta class="inline-flex items-center justify-center gap-2 px-7 py-4 rounded-[4px] border border-[#18221D] text-[#18221D] text-sm font-semibold transition-colors">
            <span>Order Now</span>
            <i class="fa-solid fa-arrow-right text-xs text-[#1dbf73]" aria-hidden="true"></i>
          </a>
        </div>
      </div>

    </div>
  </section>

  <!-- ==================== 03. HOW TO ORDER ==================== -->
  <section id="how-to-order" class="py-16 sm:py-24 bg-[#F5F7F6] border-t border-[#E6EBE8]">
    <div class="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-10">
      <div class="max-w-3xl mx-auto text-center mb-12">
        <span class="inline-flex items-center justify-center font-display text-[11px] font-bold tracking-[0.16em] uppercase text-[#168C54]">
          Order Workflow
        </span>
        <h2 class="mt-3 font-display text-2xl sm:text-4xl font-bold tracking-[-0.025em] text-[#111111]">
          How Monthly Prepress Plans Work
        </h2>
        <p class="mt-3 font-sans text-sm sm:text-base text-[#4B5563] leading-relaxed">
          From initial brief to final download, every monthly plan follows five clear steps.
        </p>
      </div>

      <ol class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
${howToOrderHtml}
      </ol>
    </div>
  </section>

  <!-- ==================== 04. CHAT WITH US ABOUT YOUR ORDER ==================== -->
  <section id="order-chat" class="py-16 sm:py-24 bg-white border-t border-[#E6EBE8]">
    <div class="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-10">
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">

        <div class="lg:col-span-5 text-left">
          <span class="inline-flex items-center justify-center font-display text-[11px] font-bold tracking-[0.16em] uppercase text-[#168C54]">
            Live Order Thread
          </span>
          <h2 class="mt-3 font-display text-2xl sm:text-4xl font-bold tracking-[-0.025em] text-[#111111]">
            Chat With Us About Your Order
          </h2>
          <p class="mt-4 font-sans text-base text-[#4B5563] leading-relaxed">
            Ask questions, share files and follow progress in one place.
          </p>
          <p class="mt-3 font-sans text-sm text-[#555555] leading-relaxed">
            Every brief opens a message thread inside <strong class="font-semibold text-[#111111]">Your Order</strong> so artwork notes, proofs, and revisions stay attached to the job.
          </p>

          <div class="mt-7 flex flex-wrap items-center gap-3">
            <a href="https://api.whatsapp.com/send?phone=923100666795" target="_blank" rel="noopener noreferrer" class="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-[4px] bg-[#1dbf73] hover:bg-[#1EAA68] text-white text-sm font-semibold transition-colors whitespace-nowrap">
              <i class="fa-brands fa-whatsapp text-base" aria-hidden="true"></i>
              <span>WhatsApp +92 310 0666795</span>
            </a>
          </div>
        </div>

        <div class="lg:col-span-7">
          <div class="rounded-[4px] border border-[#D2DBD6] bg-[#F8FAF9] overflow-hidden" role="img" aria-label="Mockup of the live chat window inside Your Order showing client and assigned designer messages">
            <div class="flex items-center justify-between gap-3 px-5 py-3.5 bg-white border-b border-[#E6EBE8]">
              <div class="flex items-center gap-2.5">
                <i class="fa-regular fa-comments text-[#168C54]" aria-hidden="true"></i>
                <span class="font-display text-sm font-bold text-[#111111]">Your Order &mdash; Live Messages</span>
              </div>
              <span class="text-[11px] font-semibold text-[#168C54]">Order thread</span>
            </div>

            <div class="p-5 sm:p-6 space-y-4">
              <div class="flex flex-col items-end">
                <span class="text-[11px] font-semibold text-[#555555] mb-1">You</span>
                <div class="max-w-[85%] rounded-[4px] bg-[#18221D] text-white px-4 py-3 text-sm leading-relaxed">
                  Uploaded the updated box dieline PDF and Pantone references for this month&rsquo;s run.
                </div>
                <span class="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-[#555555]">
                  <i class="fa-solid fa-paperclip text-[#168C54]" aria-hidden="true"></i>
                  <span>carton-specs-v2.pdf</span>
                </span>
              </div>

              <div class="flex flex-col items-start">
                <span class="text-[11px] font-semibold text-[#555555] mb-1">Your Assigned Designer</span>
                <div class="max-w-[85%] rounded-[4px] bg-white border border-[#DCE4DF] text-[#111111] px-4 py-3 text-sm leading-relaxed">
                  Received. Checking bleed, fold marks, and finish layers now &mdash; I will upload the proof here for your review.
                </div>
              </div>

              <div class="flex flex-col items-end">
                <span class="text-[11px] font-semibold text-[#555555] mb-1">You</span>
                <div class="max-w-[85%] rounded-[4px] bg-[#e4fef1] border border-[#1dbf73] text-[#111111] px-4 py-3 text-sm leading-relaxed">
                  Great, keep the spot varnish on its own named layer.
                </div>
              </div>
            </div>

            <div class="px-5 py-3 bg-white border-t border-[#E6EBE8] flex items-center justify-between gap-3 text-xs text-[#68736D]">
              <span class="inline-flex items-center gap-2">
                <i class="fa-solid fa-paperclip" aria-hidden="true"></i>
                <span>Write a message or attach artwork files&hellip;</span>
              </span>
              <span class="rounded-[4px] bg-[#1dbf73] px-3 py-1.5 text-[11px] font-semibold text-white">Send</span>
            </div>
          </div>
        </div>

      </div>
    </div>
  </section>

  <!-- ==================== 05. YOUR DEDICATED DESIGNER ==================== -->
  <section id="dedicated-designer" class="py-16 sm:py-24 bg-[#F5F7F6] border-t border-[#E6EBE8]">
    <div class="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-10">
      <div class="max-w-3xl mx-auto text-center mb-12">
        <span class="inline-flex items-center justify-center font-display text-[11px] font-bold tracking-[0.16em] uppercase text-[#168C54]">
          Consistent Account Ownership
        </span>
        <h2 class="mt-3 font-display text-2xl sm:text-4xl font-bold tracking-[-0.025em] text-[#111111]">
          Your Dedicated Designer
        </h2>
        <p class="mt-4 font-sans text-base text-[#4B5563] leading-relaxed">
          Every monthly package gets one assigned designer who learns your brand, specs, and printer requirements so each recurring order stays accurate and ready for production.
        </p>
      </div>

      <div class="bg-white border border-[#E6EBE8] rounded-[4px] p-6 sm:p-10" role="img" aria-label="Workflow diagram showing You, Your Designer, Proofs, and Final Files">
        <div class="grid grid-cols-1 md:grid-cols-7 gap-4 items-center text-center">
          <div class="md:col-span-1 rounded-[4px] border border-[#DCE4DF] bg-[#F8FAF9] px-4 py-5">
            <i class="fa-regular fa-user text-lg text-[#168C54]" aria-hidden="true"></i>
            <p class="mt-2.5 font-display text-base font-bold text-[#111111]">You</p>
            <p class="mt-1 font-sans text-xs text-[#555555]">Brief &amp; specs</p>
          </div>

          <div class="flex items-center justify-center text-[#168C54]" aria-hidden="true">
            <i class="fa-solid fa-arrow-right hidden md:inline text-lg"></i>
            <i class="fa-solid fa-arrow-down md:hidden text-base"></i>
          </div>

          <div class="md:col-span-1 rounded-[4px] border border-[#1dbf73] bg-[#e4fef1] px-4 py-5">
            <i class="fa-solid fa-pen-nib text-lg text-[#168C54]" aria-hidden="true"></i>
            <p class="mt-2.5 font-display text-base font-bold text-[#111111]">Your Designer</p>
            <p class="mt-1 font-sans text-xs text-[#18221D]">One assigned contact</p>
          </div>

          <div class="flex items-center justify-center text-[#168C54]" aria-hidden="true">
            <i class="fa-solid fa-arrow-right hidden md:inline text-lg"></i>
            <i class="fa-solid fa-arrow-down md:hidden text-base"></i>
          </div>

          <div class="md:col-span-1 rounded-[4px] border border-[#DCE4DF] bg-[#F8FAF9] px-4 py-5">
            <i class="fa-regular fa-eye text-lg text-[#168C54]" aria-hidden="true"></i>
            <p class="mt-2.5 font-display text-base font-bold text-[#111111]">Proofs</p>
            <p class="mt-1 font-sans text-xs text-[#555555]">Review &amp; notes</p>
          </div>

          <div class="flex items-center justify-center text-[#168C54]" aria-hidden="true">
            <i class="fa-solid fa-arrow-right hidden md:inline text-lg"></i>
            <i class="fa-solid fa-arrow-down md:hidden text-base"></i>
          </div>

          <div class="md:col-span-1 rounded-[4px] border border-[#DCE4DF] bg-[#F8FAF9] px-4 py-5">
            <i class="fa-regular fa-circle-check text-lg text-[#168C54]" aria-hidden="true"></i>
            <p class="mt-2.5 font-display text-base font-bold text-[#111111]">Final Files</p>
            <p class="mt-1 font-sans text-xs text-[#555555]">Press-ready download</p>
          </div>
        </div>
      </div>

      <div class="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6 text-left">
        <div class="border-t-2 border-[#1dbf73] pt-4">
          <h3 class="font-display text-base font-bold text-[#111111]">Brand Consistency</h3>
          <p class="mt-1.5 font-sans text-sm text-[#4B5563] leading-relaxed">
            Your fonts, color palettes, logo rules, and layout preferences carry forward from one order to the next.
          </p>
        </div>
        <div class="border-t-2 border-[#1dbf73] pt-4">
          <h3 class="font-display text-base font-bold text-[#111111]">File Specifications</h3>
          <p class="mt-1.5 font-sans text-sm text-[#4B5563] leading-relaxed">
            Naming conventions, bleed settings, spot channels, and export formats stay matched to your templates.
          </p>
        </div>
        <div class="border-t-2 border-[#1dbf73] pt-4">
          <h3 class="font-display text-base font-bold text-[#111111]">Printer Requirements</h3>
          <p class="mt-1.5 font-sans text-sm text-[#4B5563] leading-relaxed">
            Files are prepared to match the dielines, color profiles, and production specs required by your print partners.
          </p>
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== 06. FAQ ==================== -->
  <section id="faq" class="py-16 sm:py-24 bg-white border-t border-[#E6EBE8]">
    <div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-10">
      <div class="text-center mb-10 sm:mb-12">
        <span class="inline-flex items-center justify-center font-display text-[11px] font-bold tracking-[0.16em] uppercase text-[#168C54]">
          Package FAQ
        </span>
        <h2 class="mt-3 font-display text-2xl sm:text-4xl font-bold tracking-[-0.025em] text-[#111111]">
          Frequently Asked Questions
        </h2>
      </div>

      <div class="border-t border-b border-[#E6EBE8]">
${faqsHtml}
      </div>
    </div>
  </section>

  <!-- ==================== 07. FINAL ORDER BANNER ==================== -->
  <section class="py-16 sm:py-20 bg-[#18221D] text-white">
    <div class="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-10 text-center">
      <h2 class="font-display text-2xl sm:text-4xl font-bold tracking-[-0.025em] text-white">
        Ready to Start Your Monthly Plan?
      </h2>
      <p class="mt-3 font-sans text-sm sm:text-base text-[#D2DBD6] max-w-2xl mx-auto leading-relaxed">
        Send your order and files now. Receive your fixed price and scope within 1 hour. Standard turnaround: 12 hours (complex timelines confirmed with quote).
      </p>
      <div class="mt-8 flex flex-wrap items-center justify-center gap-4">
        <a href="/#order-form" class="inline-flex items-center justify-center gap-2.5 px-8 py-4 rounded-[4px] bg-[#1dbf73] hover:bg-[#1EAA68] text-white text-sm font-semibold transition-colors whitespace-nowrap">
          <span>Order Now</span>
          <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
        </a>
        <a href="https://api.whatsapp.com/send?phone=923100666795" target="_blank" rel="noopener noreferrer" class="inline-flex items-center justify-center gap-2 px-7 py-4 rounded-[4px] border border-[#4D5E55] hover:border-white text-white text-sm font-semibold transition-colors whitespace-nowrap">
          <i class="fa-brands fa-whatsapp text-base" aria-hidden="true"></i>
          <span>WhatsApp +92 310 0666795</span>
        </a>
      </div>
      <p class="mt-5 text-xs text-[#D2DBD6]">
        Revisions within original scope included before acceptance (<a href="/terms-of-service" class="text-white underline hover:text-[#25C079]">Terms</a>) · Support: <!--email_off--><a href="mailto:txrespect6@gmail.com" class="text-white underline hover:text-[#25C079]">txrespect6@gmail.com</a><!--/email_off-->
      </p>
      ${renderPaymentLogosRow('dark')}
    </div>
  </section>`;

  return renderLayoutDocument({
    seoTitle,
    seoDescription,
    canonicalPath: '/packages',
    ogImage: `${SITE_ORIGIN}/assets/brand/vector-engineering.webp`,
    ogType: 'website',
    jsonLd,
    mainHtml,
    hasQuickBriefOnPage: false,
    deAlternatePath: '/de/pakete',
    extraHeadHtml: `  <link rel="alternate" hreflang="en" href="${SITE_ORIGIN}/packages" />
  <link rel="alternate" hreflang="de" href="${SITE_ORIGIN}/de/pakete" />
  <link rel="alternate" hreflang="x-default" href="${SITE_ORIGIN}/packages" />`,
  });
}
