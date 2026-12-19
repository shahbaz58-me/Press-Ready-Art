import { SITE_ORIGIN } from './data';
import {
  escapeHtml,
  renderLayoutDocument,
  safeJsonLd,
} from './Layout';
import { renderQuickBriefSection } from './QuickBriefEmbed';

interface HomeServiceCard {
  slug: string;
  href: string;
  badge: string;
  title: string;
  summary: string;
  image: string;
  webp?: string;
  avif?: string;
  width: number;
  height: number;
  alt: string;
}

const HOME_SERVICE_SPOKES: HomeServiceCard[] = [
  {
    slug: 'manual-vector-tracing',
    href: '/services/manual-vector-tracing',
    badge: '01 · Vector Studio',
    title: 'Manual Vector Tracing',
    summary:
      'Hand-drawn Bezier vector tracing, logo cleanup, custom vector illustrations & CNC/vinyl cut paths.',
    image: '/assets/vector-engineering.png',
    webp: '/assets/vector-engineering-640.webp',
    avif: '/assets/vector-engineering-640.avif',
    width: 997,
    height: 678,
    alt: 'Hand-drawn Bezier vector tracing and logo reconstruction in Adobe Illustrator',
  },
  {
    slug: 'color-separations',
    href: '/services/color-separations',
    badge: '02 · Press Separations',
    title: 'Color Separations & Prepress',
    summary:
      'Spot Pantone, simulated process, CMYK & halftones engineered for screen printing presses & DTF RIP.',
    image: '/assets/prepress-separations.png',
    webp: '/assets/prepress-separations-768.webp',
    avif: '/assets/prepress-separations-768.avif',
    width: 1470,
    height: 1000,
    alt: 'Commercial screen printing Pantone color separations and press prep loupe verification',
  },
  {
    slug: 'custom-packaging-dieline-design',
    href: '/services/custom-packaging-dieline-design',
    badge: '03 · CAD Dielines',
    title: 'Packaging Design',
    summary:
      'Factory-ready CAD dielines, cut/crease overprint layers, 3mm bleed & print setup across 10 packaging types.',
    image: '/assets/packaging-dielines.webp',
    webp: '/assets/packaging-dielines-768.webp',
    avif: '/assets/packaging-dielines-768.avif',
    width: 1470,
    height: 1000,
    alt: 'Custom folding carton packaging mockups and unfolded structural CAD dieline',
  },
  {
    slug: 'apparel-artwork',
    href: '/services/apparel-artwork',
    badge: '04 · Apparel & AOP',
    title: 'Apparel & Merch Artwork',
    summary:
      'Garment decoration graphics, seamless repeat textile patterns, sublimation AOP layouts & 22" DTF gang sheets.',
    image: '/assets/merchandise-pattern.webp',
    webp: '/assets/merchandise-pattern-768.webp',
    avif: '/assets/merchandise-pattern-768.avif',
    width: 1470,
    height: 1000,
    alt: 'Print-ready apparel graphics, garment merchandise layouts, and seamless textile repeat patterns',
  },
];

interface CalcSubService {
  id: string;
  name: string;
  addMin: number;
  addMax: number;
}

interface CalcPackageTier {
  name: string;
  iconClass: string;
  titleHtml: string;
  baseMin: number;
  baseMax: number;
  minMonthly: number;
  items: CalcSubService[];
}

const CALCULATOR_PACKAGES: CalcPackageTier[] = [
  {
    name: 'Packaging Design',
    iconClass: 'fa-solid fa-box',
    titleHtml: 'Packaging Design',
    baseMin: 290,
    baseMax: 360,
    minMonthly: 350,
    items: [
      { id: 'pkg_box_design', name: 'Retail & Folding Carton Design', addMin: 210, addMax: 340 },
      { id: 'pkg_product_label', name: 'Product, Bottle & Jar Label Design', addMin: 160, addMax: 240 },
      { id: 'pkg_pouch_flexible', name: 'Stand-Up Pouch & Mylar Bag Packaging', addMin: 110, addMax: 160 },
      { id: 'pkg_food_beverage', name: 'Food, Beverage & Specialty Coffee Packaging', addMin: 160, addMax: 240 },
      { id: 'pkg_cosmetic_skincare', name: 'Cosmetic, Skincare & Wellness Packaging', addMin: 160, addMax: 240 },
      { id: 'pkg_supplement_pharma', name: 'Supplement & Pharma Label/Carton Prep', addMin: 160, addMax: 240 },
      { id: 'pkg_bag_carry', name: 'E-Commerce Mailers, Sleeves & Carry Bags', addMin: 140, addMax: 210 },
      { id: 'pkg_custom_dieline', name: 'Custom CAD Dielines & Multi-SKU Rollouts', addMin: 110, addMax: 160 },
    ],
  },
  {
    name: 'Manual Vector Art Creation',
    iconClass: 'fa-solid fa-bezier-curve',
    titleHtml: 'Manual Vector Art Creation',
    baseMin: 190,
    baseMax: 260,
    minMonthly: 250,
    items: [
      { id: 'vec_simple', name: 'Manual Raster-to-Vector Logo Tracing', addMin: 70, addMax: 100 },
      { id: 'vec_standard', name: 'Logo Redesign & Brand Mark Cleanup', addMin: 110, addMax: 150 },
      { id: 'vec_sketch_to_vector', name: 'AI-Generated Art to Clean Vector Redraw', addMin: 90, addMax: 130 },
      { id: 'vec_complex', name: 'Complex Emblem, Crest & Mascot Vectors', addMin: 160, addMax: 220 },
      { id: 'vec_typography', name: 'Typography Reconstruction & Path Welding', addMin: 60, addMax: 90 },
      { id: 'vec_cut_paths', name: 'Vinyl, CNC & Laser Cut-Ready Single Paths', addMin: 95, addMax: 140 },
      { id: 'vec_embroidery_base', name: 'Embroidery Digitizing Vector Base Prep', addMin: 110, addMax: 160 },
      { id: 'vec_signage_wrap', name: 'Large-Format Signage & Vehicle Wrap Vectors', addMin: 160, addMax: 240 },
    ],
  },
  {
    name: 'Color Separation & Print Preparation',
    iconClass: 'fa-solid fa-palette',
    titleHtml: 'Color Separation<br />&amp; Print Preparation',
    baseMin: 140,
    baseMax: 210,
    minMonthly: 200,
    items: [
      { id: 'sep_spot_1_8', name: 'Spot Color Separations (1–8 Pantone Inks)', addMin: 65, addMax: 130 },
      { id: 'sep_simulated', name: 'Simulated Process Halftone Separations', addMin: 160, addMax: 240 },
      { id: 'sep_index', name: 'Index Color Separations (Zero-Moiré Grid)', addMin: 140, addMax: 210 },
      { id: 'sep_cmyk', name: 'CMYK Process & Dark-Garment Underbase Prep', addMin: 95, addMax: 140 },
      { id: 'sep_underbase', name: 'White Underbase Choke (1–2px) & Ink Trapping', addMin: 60, addMax: 90 },
      { id: 'sep_halftone_lpi', name: 'Mesh-Calibrated Halftone LPI & Screen Angles', addMin: 75, addMax: 110 },
      { id: 'sep_film_positives', name: 'RIP-Ready Film Positives & Registration Marks', addMin: 70, addMax: 100 },
      { id: 'sep_dcs_press_files', name: 'Multi-Channel DCS 2.0, PSD & AI Press Files', addMin: 90, addMax: 135 },
    ],
  },
  {
    name: 'Apparel & Merchandise Artwork Preparation',
    iconClass: 'fa-solid fa-shirt',
    titleHtml: 'Apparel &amp; Merchandise<br />Artwork Preparation',
    baseMin: 190,
    baseMax: 260,
    minMonthly: 250,
    items: [
      { id: 'app_dtf_transparent', name: 'DTF & DTG 300 DPI Transparent PNG Prep', addMin: 60, addMax: 90 },
      { id: 'app_halo_cleanup', name: 'DTF White-Halo & Semi-Transparent Edge Cleanup', addMin: 60, addMax: 90 },
      { id: 'app_gang_sheet', name: '22" DTF Gang-Sheet Layout & Tight Nesting', addMin: 85, addMax: 125 },
      { id: 'app_sizing_placement', name: 'POD Garment Placement & Multi-Size Scaling', addMin: 65, addMax: 95 },
      { id: 'app_custom_graphics', name: 'Custom T-Shirt, Hoodie & Streetwear Graphics', addMin: 120, addMax: 180 },
      { id: 'app_seamless_pattern', name: 'Seamless Repeat Textile Patterns (AOP)', addMin: 150, addMax: 220 },
      { id: 'app_sublimation_aop', name: 'Sublimation & Cut-and-Sew Panel Templates', addMin: 120, addMax: 175 },
      { id: 'app_vintage_halftone', name: 'Vintage Halftone & Distressed Merch Textures', addMin: 90, addMax: 135 },
    ],
  },
];

const HOME_FAQS = [
  {
    question: 'What types of businesses and print workflows does Press Ready Art support?',
    answer:
      'Press Ready Art serves commercial screen print shops, Print-on-Demand (POD) and DTF apparel brands, CPG packaging converters, sign/vinyl fabricators, and creative agencies. We support manual Bezier vector tracing, Spot/Simulated Process/Index/CMYK screen separations, custom CAD packaging dielines, and 300 DPI halo-free DTF/DTG and seamless textile prep.',
  },
  {
    question: 'How fast do I receive a quote and final press-ready files?',
    answer:
      'For one-off briefs, you receive a fixed-price project quote and scope confirmation within 4 business hours. Approved briefs and active Monthly Retainer queue requests follow a standard 24-hour turnaround window, with priority 12-hour express queues available on Growth Studio and Agency Scale retainers.',
  },
  {
    question: 'How do payments, invoices, and Monthly Packages work?',
    answer:
      'After reviewing your brief or retainer selection, we send a transparent invoice and secure payment link via Payoneer, Stripe, or PayPal inside Your Order. Monthly Retainer Packages include predictable monthly artwork credits (with 15% savings on quarterly billing), and unused briefs stay organized cleanly in your client portal.',
  },
  {
    question: 'How are our proprietary logos, packaging dielines, and client files kept confidential?',
    answer:
      'All source uploads and press-ready deliverables are stored in private, access-controlled cloud storage enforced by strict per-client isolation so you only access your own orders inside Your Order. Every studio engagement operates under strict NDA and white-label confidentiality—we never resell, redistribute, or reuse client artwork.',
  },
];

export function renderHomePageHtml(): string {
  const seoTitle = 'Print-Ready Artwork & Prepress Services | Press Ready Art';
  const seoDescription =
    'Manual vector tracing, Pantone color separations, apparel artwork and packaging dielines. Quotes in 4 business hours and standard 24-hour turnaround.';

  const headJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${SITE_ORIGIN}/#organization`,
        name: 'Press Ready Art',
        legalName: 'Press Ready Art Studio',
        url: `${SITE_ORIGIN}/`,
        sameAs: ['https://www.trustpilot.com/review/pressreadyart.com'],
        logo: `${SITE_ORIGIN}/assets/Art%20Logo.svg`,
        image: `${SITE_ORIGIN}/assets/vector-engineering.png`,
        description:
          'Specialist art-to-print and commercial prepress studio established in 2022, helping POD sellers, apparel brands, commercial printers, packaging manufacturers, and design agencies with manual vector tracing, CMYK and Pantone color separations, screen and DTF print files, apparel graphics, seamless repeat patterns, and packaging design.',
        foundingDate: '2022',
        areaServed: ['US', 'GB', 'EU', 'Worldwide'],
        knowsAbout: [
          'Manual Vector Tracing and Artwork Engineering',
          'CMYK, Pantone and Spot Color Separations',
          'Screen Printing and DTF Artwork Preparation',
          'Apparel and Merchandise Artwork',
          'Sublimation and All-Over-Print Designs',
          'Seamless Repeat Pattern and Fabric Artwork',
          'Packaging Design, Dielines and Print-Ready Files',
        ],
      },
      {
        '@type': 'ProfessionalService',
        '@id': `${SITE_ORIGIN}/#professional-service`,
        name: 'Press Ready Art Prepress & Vector Studio',
        url: `${SITE_ORIGIN}/`,
        image: `${SITE_ORIGIN}/assets/vector-engineering.png`,
        description:
          'Expert manual vector tracing, color separations, packaging design, and apparel artwork preparation with quotes in 4 business hours and standard 24-hour turnaround.',
        priceRange: '$350–$1,490/mo & per-project quotes in 4 business hours',
        areaServed: ['US', 'GB', 'EU', 'Worldwide'],
        provider: { '@id': `${SITE_ORIGIN}/#organization` },
        offers: [
          {
            '@type': 'Offer',
            name: 'Manual Vector Tracing & Logo Redesign',
            url: `${SITE_ORIGIN}/services/manual-vector-tracing`,
          },
          {
            '@type': 'Offer',
            name: 'Screen Printing & DTF Color Separations',
            url: `${SITE_ORIGIN}/services/color-separations`,
          },
          {
            '@type': 'Offer',
            name: 'Custom Packaging Design and CAD Dielines',
            url: `${SITE_ORIGIN}/services/custom-packaging-dieline-design`,
          },
          {
            '@type': 'Offer',
            name: 'Apparel Artwork & Seamless Pattern Design',
            url: `${SITE_ORIGIN}/services/apparel-artwork`,
          },
          {
            '@type': 'Offer',
            name: 'POD Prepress & Vector Design Service',
            url: `${SITE_ORIGIN}/services/pod-prepress-vector-design`,
          },
          ...CALCULATOR_PACKAGES.map((pkg) => ({
            '@type': 'Offer',
            name: `${pkg.name} Monthly Package`,
            price: String(pkg.minMonthly),
            priceCurrency: 'USD',
            description: `From $${pkg.minMonthly}/mo`,
            url: `${SITE_ORIGIN}/#packages`,
          })),
        ],
      },
      {
        '@type': 'WebSite',
        '@id': `${SITE_ORIGIN}/#website`,
        url: `${SITE_ORIGIN}/`,
        name: 'Press Ready Art',
        publisher: { '@id': `${SITE_ORIGIN}/#organization` },
      },
    ],
  };

  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    '@id': `${SITE_ORIGIN}/#faqs`,
    name: 'Frequently Asked Questions',
    url: `${SITE_ORIGIN}/#faqs`,
    mainEntity: HOME_FAQS.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.answer,
      },
    })),
  };


  const serviceSpokesHtml = HOME_SERVICE_SPOKES.map(
    (card) => `        <a href="${escapeHtml(card.href)}" class="group pra-service-spoke-card rounded-[4px] bg-white border border-[#E6EBE8] overflow-hidden flex flex-col items-stretch text-left h-full transition-colors focus-visible:outline-2 focus-visible:outline-[#1dbf73]">
          <div class="relative aspect-[4/3] w-full overflow-hidden shrink-0 bg-[#F5F7F6] pra-image-placeholder">
            <picture class="block w-full h-full">
              ${card.avif ? `<source srcset="${escapeHtml(card.avif)}" type="image/avif" />` : ''}
              ${card.webp ? `<source srcset="${escapeHtml(card.webp)}" type="image/webp" />` : ''}
              <img src="${escapeHtml(card.image)}" alt="${escapeHtml(card.alt)}" loading="lazy" decoding="async" width="${card.width}" height="${card.height}" class="w-full h-full object-cover object-center block" />
            </picture>
          </div>
          <div class="p-6 sm:p-7 flex-1 flex flex-col items-start text-left justify-between w-full">
            <div>
              <h3 class="font-display text-xl font-bold text-[#111111] tracking-[-0.02em] leading-snug">
                ${escapeHtml(card.title)}
              </h3>
              <p class="mt-3 font-sans text-sm sm:text-[15px] text-[#68736D] leading-relaxed">
                ${escapeHtml(card.summary)}
              </p>
            </div>
            <span class="mt-6 inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.08em] text-[#168C54] transition-colors">
              <span>Explore Service</span>
              <i class="fa-solid fa-arrow-right text-[10px]" aria-hidden="true"></i>
            </span>
          </div>
        </a>`
  ).join('\n');

  const calculatorCardsHtml = CALCULATOR_PACKAGES.map((pkg, pIdx) => {
    const subRowsHtml = pkg.items
      .map(
        (sub) => `            <label class="pra-calc-row select-none">
              <input type="checkbox" data-service-id="${escapeHtml(sub.id)}" data-name="${escapeHtml(sub.name)}" data-add-min="${sub.addMin}" data-add-max="${sub.addMax}" class="pra-calc-checkbox" />
              <span>${escapeHtml(sub.name)}</span>
            </label>`
      )
      .join('\n');

    return `        <article class="pra-calc-card bg-white border border-[#E6EBE8] rounded-[4px] p-6 sm:p-7 flex flex-col justify-between" data-package-name="${escapeHtml(pkg.name)}" data-base-min="${pkg.baseMin}" data-base-max="${pkg.baseMax}" data-min-monthly="${pkg.minMonthly}">
          <div>
            <div class="mb-4 text-left">
              <span class="pra-calc-tag inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] text-[11px] font-bold tracking-[0.06em] uppercase">
                <i class="${escapeHtml(pkg.iconClass)} text-[10px]" aria-hidden="true"></i>
                <span>Package ${pIdx + 1}</span>
              </span>
            </div>

            <h3 class="font-display text-lg font-bold text-[#111111] leading-snug text-left md:min-h-[3.25rem]">
              ${pkg.titleHtml}
            </h3>

            <div class="border-t border-[#E5EFE7] my-4"></div>

            <div class="space-y-0.5">
${subRowsHtml}
            </div>
          </div>

          <div class="mt-5 pt-4 border-t border-[#E5EFE7] text-center">
            <div class="flex flex-col items-center justify-center gap-1">
              <p class="pra-card-price font-display text-xl font-bold text-[#111111] tracking-tight tabular-nums">
                From $${pkg.minMonthly} <span class="font-sans text-xs font-medium text-[#555555] align-middle">/ mo</span>
              </p>
              <span class="pra-card-discount-badge hidden"></span>
            </div>
            <p class="pra-card-price-label mt-1 font-sans text-xs font-bold text-[#111111]">Estimated Monthly Price</p>
            <div class="pra-card-meta hidden mt-1.5 items-center justify-center gap-2 text-xs font-semibold text-[#1dbf73]">
              <span class="pra-card-count">0 selected</span>
            </div>
            <p class="mt-1 font-sans text-[11px] text-[#555555] leading-snug">
              Price confirmed based on workload &amp; requirements
            </p>
          </div>
        </article>`;
  }).join('\n\n');

  const faqsHtml = HOME_FAQS.map(
    (faq, idx) => `        <!-- FAQ 0${idx + 1} -->
        <div class="faq-item border-b border-[#E5E7EB] last:border-b-0 bg-transparent">
          <h3 class="m-0">
            <button type="button" class="faq-trigger w-full py-5 px-2 sm:px-3 rounded-lg flex items-center justify-between gap-4 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1dbf73]" aria-expanded="false" aria-controls="faq-panel-${idx + 1}">
              <span class="font-display text-[15px] sm:text-lg font-bold text-[#111111]">${escapeHtml(faq.question)}</span>
              <span class="faq-icon w-8 h-8 rounded-lg bg-[#B2ED96] text-white flex items-center justify-center shrink-0" aria-hidden="true">
                <i class="fa-solid fa-plus text-xs"></i>
              </span>
            </button>
          </h3>
          <div id="faq-panel-${idx + 1}" class="faq-panel grid grid-rows-[0fr] transition-[grid-template-rows] duration-200 ease-out" aria-hidden="true">
            <div class="overflow-hidden">
              <p class="px-2 sm:px-3 pb-5 font-sans font-normal text-[15px] text-[#333333] leading-relaxed text-left">
                ${escapeHtml(faq.answer)}
              </p>
            </div>
          </div>
        </div>`
  ).join('\n\n');

  const extraHeadHtml = `  <link rel="alternate" hreflang="en-US" href="https://pressreadyart.com/" />
  <link rel="alternate" hreflang="de-DE" href="https://pressreadyart.com/de/" />
  <link rel="alternate" hreflang="x-default" href="https://pressreadyart.com/" />`;

  const mainHtml = `  <!-- ==================== 01. HERO SECTION WITH BEFORE/AFTER SLIDER ==================== -->
  <section id="home" class="relative pt-8 pb-16 sm:pt-10 sm:pb-20 lg:pt-12 lg:pb-24 overflow-hidden z-10 bg-white">
    <div class="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-10 relative z-10">
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-start">

        <!-- Hero Copy (Left 6 Cols) -->
        <div class="lg:col-span-6 order-2 lg:order-1 text-left">
          <h1 class="font-display text-4xl sm:text-5xl lg:text-[62px] tracking-[-0.04em] leading-[1.03] font-bold text-[#111111]">
            Your Outsourced Prepress &amp; Vector Art Department
          </h1>

          <p class="mt-6 font-sans font-normal text-base sm:text-[17px] text-[#68736D] leading-[1.68] max-w-[54ch]">
            We help screen printers, packaging converters, DTF shops, and design agencies eliminate pre-flight errors. Get clean hand-drawn vector redraws, factory CAD dielines, and press-calibrated color separations.
          </p>

          <!-- Action Row -->
          <div class="mt-9 flex flex-wrap items-center gap-4">
            <a href="#submit-brief" data-submit-brief-cta class="px-7 py-3.5 rounded-[4px] font-sans font-semibold text-sm bg-[#1dbf73] hover:bg-[#1EAA68] text-white inline-flex items-center justify-center gap-2.5 transition-colors whitespace-nowrap shrink-0">
              <span>Submit Quick Brief</span>
              <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
            </a>
            <a href="#packages" data-secondary-cta class="px-7 py-3.5 rounded-[4px] font-sans font-semibold text-sm text-[#18221D] bg-transparent border border-[#18221D] inline-flex items-center justify-center gap-2.5 transition-colors whitespace-nowrap shrink-0">
              <span>Start a Monthly Plan</span>
              <i class="fa-solid fa-arrow-down text-xs text-[#1dbf73]" aria-hidden="true"></i>
            </a>
            <a href="#services" class="px-1 py-2 font-sans font-semibold text-xs sm:text-sm text-[#168C54] hover:text-[#18221D] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0">
              <span>Explore Our Services</span>
              <i class="fa-solid fa-arrow-right text-[11px]" aria-hidden="true"></i>
            </a>
          </div>
        </div>

        <!-- Before / After Slider (Right 6 Cols) -->
        <div class="lg:col-span-6 order-1 lg:order-2">
          <div class="pra-before-after" data-before-after-slider style="--pra-compare-position: 50%">
            <picture>
              <source srcset="/assets/after-1.avif" type="image/avif" />
              <source srcset="/assets/after-1.webp" type="image/webp" />
              <img src="/assets/After%201.png" alt="Clean hand-drawn Bezier vector master artwork" width="795" height="488" fetchpriority="high" decoding="async" class="pra-before-after__image pra-before-after__image--after" />
            </picture>
            <div class="pra-before-after__before">
              <picture>
                <source srcset="/assets/before-1.avif" type="image/avif" />
                <source srcset="/assets/before-1.webp" type="image/webp" />
                <img src="/assets/Before%201.png" alt="Pixelated low-resolution raster source artwork" width="795" height="488" fetchpriority="high" decoding="async" class="pra-before-after__image pra-before-after__image--before" />
              </picture>
            </div>
            <button type="button" class="pra-before-after__handle" role="slider" aria-label="Compare before raster and after clean vector artwork" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50" aria-valuetext="50 percent before, 50 percent after">
              <span class="pra-before-after__arrows" aria-hidden="true">
                <i class="fa-solid fa-chevron-left"></i>
                <i class="fa-solid fa-chevron-right"></i>
              </span>
            </button>
          </div>
        </div>

      </div>
    </div>
  </section>

  <!-- ==================== 02. 4 SPECIALIZED SERVICE SPOKES ==================== -->
  <section id="services" class="py-20 sm:py-28 lg:py-32 bg-[#F4F4F4] relative z-20 scroll-mt-20">
    <div class="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-10">

      <div class="max-w-3xl mx-auto text-center mb-16 sm:mb-20 reveal-on-scroll">
        <span class="inline-flex items-center justify-center font-display text-[11px] font-bold tracking-[0.16em] uppercase text-[#168C54]">
          Specialized Service Spokes
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl lg:text-[48px] font-bold tracking-[-0.034em] leading-[1.08] text-[#111111]">
          Our 4 Core Production &amp; Prepress Disciplines
        </h2>
        <p class="mt-5 font-sans font-normal text-base sm:text-[17px] text-[#68736D] leading-[1.65]">
          Explore our dedicated studio departments engineered for print shops, apparel decorators, packaging converters, and merch brands.
        </p>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch reveal-on-scroll">
${serviceSpokesHtml}
      </div>

      <p class="mt-12 text-center font-sans text-xs sm:text-sm text-[#68736D]">
        Also explore:
        <a href="/services/pod-prepress-vector-design" class="font-semibold text-[#111111] underline underline-offset-4 decoration-[#D2DBD6] hover:decoration-[#1dbf73] hover:text-[#168C54] transition-colors">POD Prepress &amp; Vector Design</a>
        <span aria-hidden="true" class="mx-2.5 text-[#D2DBD6]">·</span>
        <a href="/about" class="font-semibold text-[#111111] underline underline-offset-4 decoration-[#D2DBD6] hover:decoration-[#1dbf73] hover:text-[#168C54] transition-colors">About &amp; Studio Standards</a>
        <span aria-hidden="true" class="mx-2.5 text-[#D2DBD6]">·</span>
        <a href="/blog" class="font-semibold text-[#111111] underline underline-offset-4 decoration-[#D2DBD6] hover:decoration-[#1dbf73] hover:text-[#168C54] transition-colors">Prepress Blog</a>
      </p>

    </div>
  </section>

${renderQuickBriefSection()}

  <!-- ==================== 04. HOW IT WORKS ==================== -->
  <section id="how-it-works" class="py-20 sm:py-28 lg:py-32 bg-[#F4F4F4] relative z-20 scroll-mt-20">
    <div class="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-10 reveal-on-scroll">

      <div class="max-w-3xl mx-auto text-center mb-16 sm:mb-20">
        <h2 class="font-display text-3xl sm:text-4xl lg:text-[48px] font-bold tracking-[-0.034em] leading-[1.08] text-[#111111]">
          How It Works
        </h2>
        <p class="mt-4 font-sans font-normal text-base sm:text-[17px] text-[#68736D] leading-[1.65] max-w-2xl mx-auto">
          Quotes in 4 Business Hours · Standard 24-Hour Turnaround. We audit your source artwork and press template first so every quote and deliverable matches factory expectations.
        </p>
      </div>

      <div class="relative grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-8 md:gap-8">
        <!-- Step 01 -->
        <div class="text-left flex flex-col items-start border-t border-[#18221D] pt-6 relative z-10">
          <div class="font-display font-bold text-xs tracking-[0.14em] text-[#168C54] tabular-nums">
            01
          </div>
          <h3 class="mt-4 font-display text-lg font-bold text-[#111111] tracking-[-0.02em] leading-snug">
            Send your brief
          </h3>
          <p class="mt-2.5 font-sans text-sm text-[#68736D] leading-relaxed">
            Attach source files, dimensions, print method, or manufacturer dielines.
          </p>
        </div>

        <!-- Step 02 -->
        <div class="text-left flex flex-col items-start border-t border-[#D2DBD6] pt-6 relative z-10">
          <div class="font-display font-bold text-xs tracking-[0.14em] text-[#168C54] tabular-nums">
            02
          </div>
          <h3 class="mt-4 font-display text-lg font-bold text-[#111111] tracking-[-0.02em] leading-snug">
            Review &amp; quote
          </h3>
          <p class="mt-2.5 font-sans text-sm text-[#68736D] leading-relaxed">
            Receive fixed pricing in 4 business hours plus invoice links (Payoneer / Stripe / PayPal).
          </p>
        </div>

        <!-- Step 03 -->
        <div class="text-left flex flex-col items-start border-t border-[#D2DBD6] pt-6 relative z-10">
          <div class="font-display font-bold text-xs tracking-[0.14em] text-[#168C54] tabular-nums">
            03
          </div>
          <h3 class="mt-4 font-display text-lg font-bold text-[#111111] tracking-[-0.02em] leading-snug">
            Design &amp; prepare
          </h3>
          <p class="mt-2.5 font-sans text-sm text-[#68736D] leading-relaxed">
            Senior artists manually build clean Bezier vectors, separations, or dielines to press specs.
          </p>
        </div>

        <!-- Step 04 -->
        <div class="text-left flex flex-col items-start border-t border-[#D2DBD6] pt-6 relative z-10">
          <div class="font-display font-bold text-xs tracking-[0.14em] text-[#168C54] tabular-nums">
            04
          </div>
          <h3 class="mt-4 font-display text-lg font-bold text-[#111111] tracking-[-0.02em] leading-snug">
            Review &amp; refine
          </h3>
          <p class="mt-2.5 font-sans text-sm text-[#68736D] leading-relaxed">
            Inspect digital proofs inside Your Order and request any spec adjustments.
          </p>
        </div>

        <!-- Step 05 -->
        <div class="text-left flex flex-col items-start border-t border-[#D2DBD6] pt-6 relative z-10">
          <div class="font-display font-bold text-xs tracking-[0.14em] text-[#168C54] tabular-nums">
            05
          </div>
          <h3 class="mt-4 font-display text-lg font-bold text-[#111111] tracking-[-0.02em] leading-snug">
            Receive your files
          </h3>
          <p class="mt-2.5 font-sans text-sm text-[#68736D] leading-relaxed">
            Download all 5 press-ready formats (.AI, .EPS, .SVG, .PDF, .PNG) within 24 hours.
          </p>
        </div>
      </div>

    </div>
  </section>

  <!-- ==================== 05. MONTHLY PACKAGES / SERVICE CALCULATOR ==================== -->
  <section id="packages" class="pra-calc-section py-20 sm:py-28 lg:py-32 bg-[#F4F4F4] relative z-20 scroll-mt-20">
    <div class="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-10">

      <div class="max-w-3xl mx-auto text-center mb-14 reveal-on-scroll">
        <h2 class="font-display text-3xl sm:text-4xl lg:text-[48px] font-bold tracking-[-0.034em] leading-[1.08] text-[#111111]">
          Interactive Monthly Packages
        </h2>
        <p class="mt-4 font-sans font-normal text-base sm:text-[17px] text-[#68736D] leading-[1.65] max-w-2xl mx-auto">
          Select any combination of recurring prepress workflows below to calculate an instant monthly estimate (starting from $200/month by category) and confirm volume on WhatsApp.
        </p>

        <!-- Billing Toggle -->
        <div class="mt-8 flex justify-center">
          <div id="billingCycleToggle" class="pra-billing-toggle inline-flex items-center gap-1 p-1 rounded-[4px] bg-white border border-[#D2DBD6]" role="group" aria-label="Billing cycle">
            <button type="button" class="pra-billing-btn is-active" data-billing-btn="monthly" aria-pressed="true">
              Monthly
            </button>
            <button type="button" class="pra-billing-btn" data-billing-btn="bimonthly" aria-pressed="false">
              <span>2-Month Billing</span>
              <span class="pra-billing-btn-save">20% Off</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Service Price Calculator Component Grid -->
      <div id="serviceCalculatorGrid" class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 items-stretch reveal-on-scroll">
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
      <div class="mt-12 text-center reveal-on-scroll">
        <p id="calcSharedScopeNote" class="hidden font-sans font-normal text-[15px] text-[#68736D] leading-relaxed mb-4"></p>
        <a id="calcSharedWhatsAppBtn" href="https://api.whatsapp.com/send?phone=923100666795" target="_blank" rel="noopener noreferrer" class="pra-calc-cta-btn inline-flex items-center justify-center gap-2.5 px-8 py-4 rounded-[4px] bg-[#1dbf73] hover:bg-[#1EAA68] text-white text-sm font-semibold transition-all">
          <i class="fa-brands fa-whatsapp text-base" aria-hidden="true"></i>
          <span>Discuss Selected Monthly Plan on WhatsApp</span>
        </a>
      </div>

    </div>
  </section>

  <!-- ==================== 07. FAQS ==================== -->
  <section id="faqs" class="py-20 sm:py-28 lg:py-32 bg-[#F4F4F4] relative z-20 scroll-mt-20">
    <div id="faq" class="scroll-mt-24"></div>
    <script id="faqJsonLd" type="application/ld+json">
${safeJsonLd(faqJsonLd)}
    </script>
    <div class="max-w-[920px] mx-auto px-4 sm:px-6 lg:px-10">

      <div class="text-center mb-16 reveal-on-scroll">
        <span class="inline-flex items-center justify-center font-display text-[11px] font-bold tracking-[0.16em] uppercase text-[#168C54]">
          Got Questions?
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl lg:text-[48px] font-bold tracking-[-0.034em] leading-[1.08] text-[#111111]">
          Frequently Asked Questions
        </h2>
      </div>

      <div class="border-t border-b border-[#D2DBD6] reveal-on-scroll" data-faq-accordion>
${faqsHtml}
      </div>

    </div>
  </section>

  <!-- ==================== 08. TRUSTPILOT SECTION ==================== -->
  <section id="trustpilot" class="py-20 sm:py-28 bg-[#F4F4F4] border-t border-[#E6EBE8]">
    <div class="max-w-4xl mx-auto px-4 sm:px-6 text-center">
      <div class="inline-flex items-center gap-2 font-display text-[11px] font-bold tracking-[0.16em] uppercase text-[#168C54] mb-5">
        <i class="fa-solid fa-star text-[#25C079]"></i>
        <span>Verified B2B Client Reviews</span>
      </div>
      <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-[-0.03em] leading-[1.12] text-[#111111]">
        Trusted by Print Shops, Apparel Brands &amp; Agencies Worldwide
      </h2>
      <p class="mt-4 font-sans text-base text-[#68736D] max-w-xl mx-auto leading-relaxed">
        Our prepress specialists maintain rigorous quality standards across thousands of press-ready vector, separation, and packaging deliverables.
      </p>
      <div class="mt-8">
        <a href="https://www.trustpilot.com/review/pressreadyart.com" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-2 text-sm font-semibold text-[#18221D] border-b border-[#18221D] pb-1 hover:text-[#168C54] hover:border-[#25C079] transition-colors">
          <span>Read Trustpilot Reviews</span>
          <i class="fa-solid fa-arrow-up-right-from-square text-xs"></i>
        </a>
      </div>
    </div>
  </section>`;

  return renderLayoutDocument({
    seoTitle,
    seoDescription,
    canonicalPath: '/',
    ogImage: `${SITE_ORIGIN}/assets/vector-engineering.png`,
    ogType: 'website',
    jsonLd: headJsonLd,
    mainHtml,
    hasQuickBriefOnPage: true,
    extraHeadHtml,
  });
}
