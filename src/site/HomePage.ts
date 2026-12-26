import {
  ORGANIZATION_EMAIL,
  ORGANIZATION_ID,
  ORGANIZATION_LOGO_URL,
  ORGANIZATION_SAME_AS,
  SITE_ORIGIN,
} from './data';
import {
  escapeHtml,
  renderLayoutDocument,
  safeJsonLd,
} from './Layout';
import { renderQuickBriefSection } from './QuickBriefEmbed';
import { renderOrderChatSection } from './OrderChatSection';

interface HomeServiceCard {
  slug: string;
  href: string;
  badge: string;
  title: string;
  summary: string;
  image: string;
  srcset?: string;
  sizes?: string;
  width: number;
  height: number;
  alt: string;
  ctaLabel: string;
}

const HOME_SERVICE_SPOKES: HomeServiceCard[] = [
  {
    slug: 'manual-vector-tracing',
    href: '/services/manual-vector-tracing',
    badge: '01 · Vector Studio',
    title: 'Manual Vector Tracing',
    summary:
      'AI-generated logo to vector redraws, hand-drawn Bezier tracing, logo cleanup & CNC/vinyl cut paths.',
    image: '/assets/vector/trace.webp',
    width: 1200,
    height: 896,
    alt: 'Hand-drawn Bezier vector tracing and logo reconstruction in Adobe Illustrator',
    ctaLabel: 'Manual Vector Tracing',
  },
  {
    slug: 'color-separations',
    href: '/services/color-separations',
    badge: '02 · Press Separations',
    title: 'Color Separations & Prepress',
    summary:
      'Simulated process, spot Pantone, index & CMYK color separations engineered for screen printing presses & RIP film.',
    image: '/assets/separations/cmyk-film-plates.webp',
    width: 1200,
    height: 896,
    alt: 'CMYK halftone film separation plates arranged on a light table beside a Pantone formula guide',
    ctaLabel: 'Color Separations',
  },
  {
    slug: 'custom-packaging-dieline-design',
    href: '/services/custom-packaging-dieline-design',
    badge: '03 · CAD Dielines',
    title: 'Packaging Design',
    summary:
      'AI mockups to factory-ready CAD dielines, cut/crease overprint layers, 3mm bleed & print setup across 10 packaging types.',
    image: '/assets/packaging/box-design.webp',
    srcset: '/assets/packaging/box-design-600.webp 600w, /assets/packaging/box-design.webp 1200w',
    sizes: '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw',
    width: 1200,
    height: 896,
    alt: 'Custom folding carton packaging box designs arranged on a clean studio table',
    ctaLabel: 'Packaging Dieline Prep',
  },
  {
    slug: 'apparel-artwork',
    href: '/services/apparel-artwork',
    badge: '04 · Apparel & AOP',
    title: 'Apparel & Merch Artwork',
    summary:
      'Cut-and-sew garment graphics, seamless repeat textile patterns & graded sublimation AOP panel layouts.',
    image: '/assets/apparel/pod-multi-sku-collection.webp',
    width: 1200,
    height: 896,
    alt: 'Matching botanical crest graphic printed across a folded sage cotton tee, ceramic mug, framed wall art, and matte phone case',
    ctaLabel: 'Apparel & AOP Prep',
  },
  {
    slug: 'pod-prepress-vector-design',
    href: '/services/pod-prepress-vector-design',
    badge: '05 · POD Prepress',
    title: 'POD Prepress & Vector Design',
    summary:
      'DTF white halo removal, 22" DTF gang sheet layouts, 300 DPI transparent PNGs & sizing for Etsy, Shopify, Printify & Printful.',
    image: '/assets/apparel/merchandise-pattern-768.webp',
    width: 768,
    height: 512,
    alt: 'Print-on-demand apparel, drinkware, tote bags, and hats prepared for storefront fulfillment',
    ctaLabel: 'POD & DTF Prepress',
  },
];

const HOME_FAQS = [
  {
    question: 'What types of businesses and print workflows does Press Ready Art support?',
    answer:
      'Press Ready Art serves commercial screen print shops, Print-on-Demand (POD) and DTF apparel brands, CPG packaging converters, sign/vinyl fabricators, and creative agencies. We support manual Bezier vector tracing, Spot/Simulated Process/Index/CMYK screen separations, custom CAD packaging dielines, garment/DTF prep, and multi-SKU POD template compliance.',
  },
  {
    question: 'How fast do I receive a quote and final press-ready files?',
    answer:
      'For one-off orders, you receive a fixed-price quote and scope confirmation within 1 hour. 12-hour turnaround applies to standard jobs; complex timelines are confirmed with the price. Priority Express (6 hours) is available on request.',
  },
  {
    question: 'How do payments, invoices, and Monthly Packages work?',
    answer:
      'After reviewing your brief or retainer selection, we send a transparent invoice and secure payment link via Payoneer, Stripe, or PayPal inside Your Order. Monthly Packages include recurring artwork capacity with 20% off with 2-month billing, and all briefs stay organized in your client portal.',
  },
  {
    question: 'How are our proprietary logos, packaging dielines, and client files kept confidential?',
    answer:
      'All source uploads and press-ready deliverables are stored in private, access-controlled cloud storage enforced by strict per-client isolation so you only access your own orders inside Your Order. Every studio engagement operates under strict NDA and white-label confidentiality—we never resell, redistribute, or reuse client artwork.',
  },
  {
    question: 'How does manual Bezier vector tracing differ from auto-trace, and which file formats are delivered?',
    answer:
      'Every logo, crest, and raster graphic is hand-drawn point-by-point using precision Bezier paths—never automated Image Trace—eliminating jagged edges, stray nodes, and overlapping shapes. Final deliverables include editable layered .AI, .EPS, .SVG, print-ready .PDF, and 300 DPI transparent .PNG files calibrated in CMYK and Pantone Spot colors.',
  },
  {
    question: 'What prepress specifications do your color separations, CAD dielines, and POD print files include?',
    answer:
      'Color separation orders ship with press-calibrated Spot, Simulated Process, Index, or CMYK halftone channels featuring 1–2px choked white underbases, staggered 45–55 LPI elliptical dot angles, and pin registration crosshairs. Packaging dielines and POD/DTF files ship with verified trim, bleed, and fold layers ready for first-pass pre-flight approval.',
  },
];

export function renderHomePageHtml(): string {
  const seoTitle = 'B2B Prepress & Print-Ready Artwork Studio | Press Ready Art';
  const seoDescription =
    'B2B prepress studio for POD brands, DTF/screen print shops, packaging creators & agencies. Vector redraws, separations, dielines & AOP prep in 12 hrs.';

  const coreServiceNodes = [
    {
      '@type': 'Service',
      '@id': `${SITE_ORIGIN}/services/manual-vector-tracing#service`,
      name: 'Manual Vector Tracing',
      serviceType: 'Manual Vector Tracing',
      url: `${SITE_ORIGIN}/services/manual-vector-tracing`,
      areaServed: 'Worldwide',
      provider: { '@id': ORGANIZATION_ID },
    },
    {
      '@type': 'Service',
      '@id': `${SITE_ORIGIN}/services/color-separations#service`,
      name: 'Color Separations & Prepress',
      serviceType: 'Color Separations & Prepress',
      url: `${SITE_ORIGIN}/services/color-separations`,
      areaServed: 'Worldwide',
      provider: { '@id': ORGANIZATION_ID },
    },
    {
      '@type': 'Service',
      '@id': `${SITE_ORIGIN}/services/custom-packaging-dieline-design#service`,
      name: 'Packaging Design & Dieline Prep',
      serviceType: 'Packaging Design & Dieline Prep',
      url: `${SITE_ORIGIN}/services/custom-packaging-dieline-design`,
      areaServed: 'Worldwide',
      provider: { '@id': ORGANIZATION_ID },
    },
    {
      '@type': 'Service',
      '@id': `${SITE_ORIGIN}/services/apparel-artwork#service`,
      name: 'Apparel & Merch Artwork',
      serviceType: 'Apparel & Merch Artwork',
      url: `${SITE_ORIGIN}/services/apparel-artwork`,
      areaServed: 'Worldwide',
      provider: { '@id': ORGANIZATION_ID },
    },
    {
      '@type': 'Service',
      '@id': `${SITE_ORIGIN}/services/pod-prepress-vector-design#service`,
      name: 'POD Prepress & Vector Design',
      serviceType: 'POD Prepress & Vector Design',
      url: `${SITE_ORIGIN}/services/pod-prepress-vector-design`,
      areaServed: 'Worldwide',
      provider: { '@id': ORGANIZATION_ID },
    },
  ];

  const offerCatalogId = `${SITE_ORIGIN}/#offer-catalog`;

  const headJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': ORGANIZATION_ID,
        name: 'Press Ready Art',
        legalName: 'Press Ready Art Studio',
        url: `${SITE_ORIGIN}/`,
        email: ORGANIZATION_EMAIL,
        sameAs: [...ORGANIZATION_SAME_AS],
        logo: {
          '@type': 'ImageObject',
          '@id': `${SITE_ORIGIN}/#logo`,
          url: ORGANIZATION_LOGO_URL,
          contentUrl: ORGANIZATION_LOGO_URL,
          width: 192,
          height: 192,
          caption: 'Press Ready Art',
        },
        image: `${SITE_ORIGIN}/assets/brand/vector-engineering.webp`,
        description:
          'Specialist art-to-print and commercial prepress studio established in 2022, helping POD sellers, apparel brands, commercial printers, packaging manufacturers, and design agencies with manual vector tracing, CMYK and Pantone color separations, screen and DTF print files, apparel graphics, seamless repeat patterns, and packaging design.',
        foundingDate: '2022',
        areaServed: 'Worldwide',
        hasOfferCatalog: { '@id': offerCatalogId },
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
        '@type': 'OfferCatalog',
        '@id': offerCatalogId,
        name: 'Prepress & Artwork Services',
        itemListElement: coreServiceNodes.map((service) => ({
          '@type': 'Offer',
          itemOffered: { '@id': service['@id'] },
        })),
      },
      ...coreServiceNodes,
      {
        '@type': 'ProfessionalService',
        '@id': `${SITE_ORIGIN}/#professional-service`,
        name: 'Press Ready Art Prepress & Vector Studio',
        url: `${SITE_ORIGIN}/`,
        image: `${SITE_ORIGIN}/assets/brand/vector-engineering.webp`,
        description:
          'Expert manual vector tracing, color separations, packaging design, and apparel artwork preparation with quotes in 1 hour and standard 12-hour turnaround.',
        priceRange: 'From $200/mo & per-project quotes',
        areaServed: 'Worldwide',
        provider: { '@id': ORGANIZATION_ID },
        hasOfferCatalog: { '@id': offerCatalogId },
        offers: {
          '@type': 'Offer',
          name: 'Monthly Prepress & Artwork Packages',
          price: '200',
          priceCurrency: 'USD',
          description: 'Recurring monthly plans starting from $200/mo with 20% off 2-month billing.',
          url: `${SITE_ORIGIN}/packages`,
        },
      },
      {
        '@type': 'WebSite',
        '@id': `${SITE_ORIGIN}/#website`,
        url: `${SITE_ORIGIN}/`,
        name: 'Press Ready Art',
        publisher: { '@id': ORGANIZATION_ID },
      },
      {
        '@type': 'WebPage',
        '@id': `${SITE_ORIGIN}/#webpage`,
        url: `${SITE_ORIGIN}/`,
        name: seoTitle,
        description: seoDescription,
        inLanguage: 'en-US',
        isPartOf: { '@id': `${SITE_ORIGIN}/#website` },
        about: { '@id': ORGANIZATION_ID },
        hasPart: { '@id': `${SITE_ORIGIN}/#faqs` },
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
    (card, idx) => `        <a href="${escapeHtml(card.href)}" class="group pra-service-spoke-card lg:col-span-2${idx === 3 ? ' lg:col-start-2' : ''} rounded-[4px] bg-white border border-[#E6EBE8] overflow-hidden flex flex-col items-stretch text-left h-full transition-colors focus-visible:outline-2 focus-visible:outline-[#1dbf73]">
          <div class="relative aspect-[4/3] w-full overflow-hidden shrink-0 bg-[#F5F7F6] pra-image-placeholder">
            <img src="${escapeHtml(card.image)}"${card.srcset ? ` srcset="${escapeHtml(card.srcset)}"` : ''}${card.sizes ? ` sizes="${escapeHtml(card.sizes)}"` : ''} alt="${escapeHtml(card.alt)}" loading="lazy" decoding="async" width="${card.width}" height="${card.height}" class="w-full h-full object-cover object-center block" />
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
              <span>${escapeHtml(card.ctaLabel)}</span>
              <i class="fa-solid fa-arrow-right text-[10px]" aria-hidden="true"></i>
            </span>
          </div>
        </a>`
  ).join('\n');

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

  const extraHeadHtml = `  <link rel="preload" as="image" href="/assets/hero/after-1.webp" type="image/webp" fetchpriority="high" />
  <script>if(window.location.hash==='#packages'){window.location.replace('/packages');}</script>
  <link rel="alternate" hreflang="en" href="https://pressreadyart.com/" />
  <link rel="alternate" hreflang="de" href="https://pressreadyart.com/de/" />
  <link rel="alternate" hreflang="x-default" href="https://pressreadyart.com/" />
  <script id="faqJsonLd" type="application/ld+json">
${safeJsonLd(faqJsonLd)}
  </script>`;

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
            Built for POD brands, DTF and screen print shops, packaging creators, and agencies to eliminate pre-flight rejections. Get hand-drawn vector redraws, press-calibrated color separations, factory CAD dielines, seamless AOP prep, and gang-sheet files.
          </p>

          <!-- Action Row -->
          <div class="mt-9 flex flex-wrap items-center gap-4">
            <a href="#order-form" data-submit-brief-cta class="px-7 py-3.5 rounded-[4px] font-sans font-semibold text-sm bg-[#1dbf73] hover:bg-[#1EAA68] text-white inline-flex items-center justify-center gap-2.5 transition-colors whitespace-nowrap shrink-0">
              <span>Order Now</span>
              <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
            </a>
            <a href="/packages" data-secondary-cta class="px-7 py-3.5 rounded-[4px] font-sans font-semibold text-sm text-[#18221D] bg-transparent border border-[#18221D] inline-flex items-center justify-center gap-2.5 transition-colors whitespace-nowrap shrink-0">
              <span>Start a Monthly Plan</span>
              <i class="fa-solid fa-arrow-right text-xs text-[#1dbf73]" aria-hidden="true"></i>
            </a>
            <a href="#services" class="px-1 py-2 font-sans font-semibold text-xs sm:text-sm text-[#168C54] hover:text-[#18221D] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0">
              <span>Explore Our Services</span>
              <i class="fa-solid fa-arrow-right text-[11px]" aria-hidden="true"></i>
            </a>
          </div>
          <p class="mt-4 font-sans text-xs sm:text-sm text-[#4B5563] leading-relaxed">
            Fixed quote &amp; scope within 1 hour. Standard turnaround: 12 hours (complex timelines confirmed with quote).
            <a href="/terms-of-service" class="text-[#168C54] underline underline-offset-2 font-medium ml-1">Revisions &amp; Terms</a>
            <span aria-hidden="true" class="mx-1.5 text-[#D2DBD6]">·</span>
            <!--email_off--><a href="mailto:shahbaz@PressReadyArt.com" class="text-[#168C54] underline underline-offset-2 font-medium">shahbaz@PressReadyArt.com</a><!--/email_off-->
          </p>
        </div>

        <!-- Before / After Slider (Right 6 Cols) -->
        <div class="lg:col-span-6 order-1 lg:order-2">
          <div class="pra-before-after" data-before-after-slider data-slider-start="60" data-slider-min="5" data-slider-max="60" data-slider-dir="-1" data-slider-duration="2200" style="--pra-compare-position: 60%">
            <img src="/assets/hero/after-1.webp" alt="Clean hand-drawn Bezier vector master artwork" width="795" height="488" fetchpriority="high" decoding="async" class="pra-before-after__image pra-before-after__image--after" />
            <div class="pra-before-after__before">
              <img src="/assets/hero/before-1.webp" alt="Pixelated low-resolution raster source artwork" width="795" height="488" fetchpriority="high" decoding="async" class="pra-before-after__image pra-before-after__image--before" />
            </div>
            <button type="button" class="pra-before-after__handle" role="slider" aria-label="Compare before raster and after clean vector artwork" aria-valuemin="0" aria-valuemax="100" aria-valuenow="60" aria-valuetext="60 percent before, 40 percent after">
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

  <!-- ==================== 02. 5 SPECIALIZED SERVICE SPOKES ==================== -->
  <section id="services" class="py-20 sm:py-28 lg:py-32 bg-[#F4F4F4] relative z-20 scroll-mt-20">
    <div class="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-10">

      <div class="max-w-3xl mx-auto text-center mb-16 sm:mb-20 reveal-on-scroll">
        <span class="inline-flex items-center justify-center font-display text-[11px] font-bold tracking-[0.16em] uppercase text-[#168C54]">
          Specialized Service Spokes
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl lg:text-[48px] font-bold tracking-[-0.034em] leading-[1.08] text-[#111111]">
          Our 5 Core Production &amp; Prepress Disciplines
        </h2>
        <p class="mt-5 font-sans font-normal text-base sm:text-[17px] text-[#68736D] leading-[1.65]">
          Explore our dedicated studio departments engineered for print shops, apparel decorators, packaging converters, and merch brands.
        </p>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-6 items-stretch reveal-on-scroll">
${serviceSpokesHtml}
      </div>

      <p class="mt-12 text-center font-sans text-xs sm:text-sm text-[#68736D]">
        Explore more:
        <a href="/packages" class="font-semibold text-[#111111] underline underline-offset-4 decoration-[#D2DBD6] hover:decoration-[#1dbf73] hover:text-[#168C54] transition-colors">View prepress packages</a>
        <span aria-hidden="true" class="mx-2.5 text-[#D2DBD6]">·</span>
        <a href="/about" class="font-semibold text-[#111111] underline underline-offset-4 decoration-[#D2DBD6] hover:decoration-[#1dbf73] hover:text-[#168C54] transition-colors">About &amp; Studio Standards</a>
        <span aria-hidden="true" class="mx-2.5 text-[#D2DBD6]">·</span>
        <a href="/blog" class="font-semibold text-[#111111] underline underline-offset-4 decoration-[#D2DBD6] hover:decoration-[#1dbf73] hover:text-[#168C54] transition-colors">Prepress Blog</a>
      </p>

    </div>
  </section>

${renderQuickBriefSection()}

${renderOrderChatSection()}

  <!-- ==================== 04. HOW IT WORKS ==================== -->
  <section id="how-it-works" class="py-20 sm:py-28 lg:py-32 bg-[#1EAA68] text-white relative z-20 scroll-mt-20">
    <div class="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-10 reveal-on-scroll">

      <div class="max-w-3xl mx-auto text-center mb-16 sm:mb-20">
        <h2 class="font-display text-3xl sm:text-4xl lg:text-[48px] font-bold tracking-[-0.034em] leading-[1.08] text-white">
          How It Works
        </h2>
        <p class="mt-4 font-sans font-normal text-base sm:text-[17px] text-white/90 leading-[1.65] max-w-2xl mx-auto">
          We audit your source artwork and press template first so every quote and deliverable matches factory expectations.
        </p>
      </div>

      <div class="relative grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-8 md:gap-8">
        <!-- Step 01 -->
        <div class="text-left flex flex-col items-start border-t border-white pt-6 relative z-10">
          <div class="font-display font-bold text-xs tracking-[0.14em] text-white tabular-nums">
            01
          </div>
          <h3 class="mt-4 font-display text-lg font-bold text-white tracking-[-0.02em] leading-snug">
            Send your brief
          </h3>
          <p class="mt-2.5 font-sans text-sm text-white/90 leading-relaxed">
            Attach source files, dimensions, print method, or manufacturer dielines.
          </p>
        </div>

        <!-- Step 02 -->
        <div class="text-left flex flex-col items-start border-t border-white/60 pt-6 relative z-10">
          <div class="font-display font-bold text-xs tracking-[0.14em] text-white tabular-nums">
            02
          </div>
          <h3 class="mt-4 font-display text-lg font-bold text-white tracking-[-0.02em] leading-snug">
            Review &amp; quote
          </h3>
          <p class="mt-2.5 font-sans text-sm text-white/90 leading-relaxed">
            Receive fixed price &amp; scope in 1 hour plus invoice links (Payoneer / Stripe / PayPal).
          </p>
        </div>

        <!-- Step 03 -->
        <div class="text-left flex flex-col items-start border-t border-white/60 pt-6 relative z-10">
          <div class="font-display font-bold text-xs tracking-[0.14em] text-white tabular-nums">
            03
          </div>
          <h3 class="mt-4 font-display text-lg font-bold text-white tracking-[-0.02em] leading-snug">
            Design &amp; prepare
          </h3>
          <p class="mt-2.5 font-sans text-sm text-white/90 leading-relaxed">
            Senior artists manually build clean Bezier vectors, separations, or dielines to press specs.
          </p>
        </div>

        <!-- Step 04 -->
        <div class="text-left flex flex-col items-start border-t border-white/60 pt-6 relative z-10">
          <div class="font-display font-bold text-xs tracking-[0.14em] text-white tabular-nums">
            04
          </div>
          <h3 class="mt-4 font-display text-lg font-bold text-white tracking-[-0.02em] leading-snug">
            Review &amp; refine
          </h3>
          <p class="mt-2.5 font-sans text-sm text-white/90 leading-relaxed">
            Inspect digital proofs inside Your Order and request any spec adjustments.
          </p>
        </div>

        <!-- Step 05 -->
        <div class="text-left flex flex-col items-start border-t border-white/60 pt-6 relative z-10">
          <div class="font-display font-bold text-xs tracking-[0.14em] text-white tabular-nums">
            05
          </div>
          <h3 class="mt-4 font-display text-lg font-bold text-white tracking-[-0.02em] leading-snug">
            Receive your files
          </h3>
          <p class="mt-2.5 font-sans text-sm text-white/90 leading-relaxed">
            Download all 5 press-ready formats (.AI, .EPS, .SVG, .PDF, .PNG) once approved.
          </p>
        </div>
      </div>

    </div>
  </section>

  <!-- ==================== 05. FAQS ==================== -->
  <section id="faqs" class="py-20 sm:py-28 lg:py-32 bg-white relative z-20 scroll-mt-20">
    <div id="faq" class="scroll-mt-24"></div>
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
    ogImage: `${SITE_ORIGIN}/assets/brand/vector-engineering.webp`,
    ogType: 'website',
    jsonLd: headJsonLd,
    mainHtml,
    hasQuickBriefOnPage: true,
    deAlternatePath: '/de/',
    extraHeadHtml,
  });
}
