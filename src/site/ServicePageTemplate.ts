import {
  PACKAGING_DESIGN_SERVICES,
  PackagingServiceCatalogItem,
  ServiceEditorialBlock,
  ServicePageConfig,
  SITE_ORIGIN,
  TRUST_PAYMENT_LINE,
  TRUST_TURNAROUND_LINE,
} from './data';
import { escapeHtml, renderLayoutDocument, renderPaymentLogosRow } from './Layout';

function buildHreflangHeadHtml(
  config: ServicePageConfig,
  heroPreload?: { href: string; type?: string }
): string {
  const tags: string[] = [];
  if (heroPreload) {
    tags.push(
      `  <link rel="preload" as="image" href="${escapeHtml(heroPreload.href)}"${
        heroPreload.type ? ` type="${escapeHtml(heroPreload.type)}"` : ''
      } fetchpriority="high" />`
    );
  }
  if (config.deAlternatePath) {
    const enUrl = `${SITE_ORIGIN}${config.path}`;
    tags.push(`  <link rel="alternate" hreflang="en" href="${escapeHtml(enUrl)}" />`);
    tags.push(`  <link rel="alternate" hreflang="de" href="${escapeHtml(`${SITE_ORIGIN}${config.deAlternatePath}`)}" />`);
    tags.push(`  <link rel="alternate" hreflang="x-default" href="${escapeHtml(enUrl)}" />`);
  }
  return tags.join('\n');
}

function buildServiceJsonLd(config: ServicePageConfig) {
  const canonicalUrl = `${SITE_ORIGIN}${config.path}`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${canonicalUrl}#webpage`,
        url: canonicalUrl,
        name: config.seoTitle,
        description: config.seoDescription,
        inLanguage: 'en-US',
        isPartOf: { '@id': `${SITE_ORIGIN}/#website` },
        publisher: { '@id': `${SITE_ORIGIN}/#organization` },
        mainEntity: { '@id': `${canonicalUrl}#service` },
      },
      {
        '@type': 'Service',
        '@id': `${canonicalUrl}#service`,
        name: config.schemaServiceName,
        serviceType: config.schemaServiceType,
        description: config.seoDescription,
        url: canonicalUrl,
        image: config.ogImage,
        areaServed: 'Worldwide',
        provider: {
          '@id': `${SITE_ORIGIN}/#organization`,
        },
      },
      {
        '@type': 'FAQPage',
        '@id': `${canonicalUrl}#faq`,
        mainEntity: config.faqs.map((faq) => ({
          '@type': 'Question',
          name: faq.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: faq.answer,
          },
        })),
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${canonicalUrl}#breadcrumb`,
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Home',
            item: `${SITE_ORIGIN}/`,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Services',
            item: `${SITE_ORIGIN}/services/`,
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: config.breadcrumbLabel,
            item: canonicalUrl,
          },
        ],
      },
    ],
  };
}

function renderServiceBreadcrumb(config: ServicePageConfig): string {
  return `        <nav aria-label="Breadcrumb" class="mb-2 flex flex-wrap items-center gap-2 text-xs text-[#4B5563]">
          <a href="/" class="font-semibold text-[#168C54] hover:underline">Home</a>
          <span aria-hidden="true">/</span>
          <a href="/services/" class="font-semibold text-[#168C54] hover:underline">Services</a>
          <span aria-hidden="true">/</span>
          <span aria-current="page" class="text-[#18221D] font-medium">${escapeHtml(config.breadcrumbLabel)}</span>
        </nav>`;
}

const SERVICE_DELIVERABLE_SUMMARIES: Record<ServicePageConfig['slug'], { audience: string; items: string[] }> = {
  'manual-vector-tracing': {
    audience: 'Built for US sign shops, promo printers & apparel brands',
    items: [
      'Print-ready AI, EPS, SVG, PDF & 300 DPI PNG files',
      'Hand-drawn Bezier paths & welded cut contours',
      '12-hr standard turnaround (6-hr priority express)',
    ],
  },
  'color-separations': {
    audience: 'Built for US screen printers & commercial apparel shops',
    items: [
      'Press-ready DCS 2.0 PSD, AI/EPS & PDF film positives',
      'Spot Pantone, simulated process & CMYK halftone plates',
      '12-hr standard turnaround (6-hr priority express)',
    ],
  },
  'custom-packaging-dieline-design': {
    audience: 'Built for US CPG brands, carton converters & packaging teams',
    items: [
      'Converter-ready AI, EPS, PDF/X-1a & 3D approval proof',
      '3mm bleed, CAD cut/crease layers & Pantone/CMYK prep',
      '12-hr standard turnaround (6-hr priority express)',
    ],
  },
  'apparel-artwork': {
    audience: 'Built for US apparel brands, cut-and-sew mills & merch teams',
    items: [
      'Production-ready AI, EPS, SVG, PDF & 300 DPI repeat tiles',
      'Verified 3x3 seamless repeats & graded XS–3XL AOP panels',
      '12-hr standard turnaround (6-hr priority express)',
    ],
  },
  'pod-prepress-vector-design': {
    audience: 'Built for US POD sellers, Etsy brands & transfer print shops',
    items: [
      '300 DPI transparent PNG + editable AI, EPS, SVG & PDF',
      'DTF white halo cleanup, 22" gang sheets & multi-SKU sizing',
      '12-hr standard turnaround (6-hr priority express)',
    ],
  },
};

function renderServiceDeliverablesQuoteStrip(config: ServicePageConfig): string {
  const summary = SERVICE_DELIVERABLE_SUMMARIES[config.slug];
  const itemsHtml = summary.items
    .map(
      (item) => `          <li class="flex items-start gap-2 text-xs sm:text-[13px] font-medium text-[#18221D]">
            <i class="fa-solid fa-check text-[#25C079] mt-0.5 shrink-0" aria-hidden="true"></i>
            <span>${escapeHtml(item)}</span>
          </li>`
    )
    .join('\n');

  return `  <!-- ==================== B2B DELIVERABLES & QUOTE CTA STRIP ==================== -->
  <section aria-label="Deliverables checklist and B2B quote" class="bg-white border-y border-[#E6EBE8] py-5 sm:py-6">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
      <div class="space-y-2">
        <p class="font-display text-xs font-bold tracking-[0.08em] uppercase text-[#168C54]">
          ${escapeHtml(summary.audience)}
        </p>
        <ul class="flex flex-col sm:flex-row sm:flex-wrap gap-y-2 gap-x-6 list-none m-0 p-0">
${itemsHtml}
        </ul>
      </div>
      <div class="shrink-0">
        <a href="/contact" class="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#18221D] hover:bg-[#168C54] text-white font-semibold text-sm transition-colors whitespace-nowrap">
          <span>Request a B2B Quote</span>
          <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
        </a>
      </div>
    </div>
  </section>`;
}

function renderFaqsMarkup(config: ServicePageConfig): string {
  return config.faqs
    .map(
      (faq, idx) => `        <div class="faq-item border-b border-[#E5E7EB] last:border-b-0 bg-transparent transition-colors" itemscope itemprop="mainEntity" itemtype="https://schema.org/Question">
          <h3 class="m-0">
            <button type="button" class="faq-trigger w-full py-5 px-2 text-left flex items-center justify-between gap-4 font-display font-semibold text-base sm:text-[17px] text-[#18221D] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1dbf73]" aria-expanded="false" aria-controls="service-faq-panel-${idx + 1}">
              <span itemprop="name">${escapeHtml(faq.question)}</span>
              <span class="faq-icon w-8 h-8 rounded-lg bg-[#EAF8F0] border border-[#E6EBE8] text-[#25C079] flex items-center justify-center shrink-0" aria-hidden="true">
                <i class="fa-solid fa-plus text-xs"></i>
              </span>
            </button>
          </h3>
          <div id="service-faq-panel-${idx + 1}" class="faq-panel grid grid-rows-[0fr] transition-[grid-template-rows] duration-200 ease-out" aria-hidden="true" itemscope itemprop="acceptedAnswer" itemtype="https://schema.org/Answer">
            <div class="overflow-hidden">
              <p class="px-2 pb-5 text-sm sm:text-[15px] text-[#18221D] leading-relaxed text-left" itemprop="text">
                ${escapeHtml(faq.answer)}
              </p>
            </div>
          </div>
        </div>`
    )
    .join('\n');
}

function renderEditorialProseBlock(
  block: ServiceEditorialBlock,
  _eyebrow: string,
  _bgClass = 'bg-[#F5F7F6]'
): string {
  const paragraphsHtml = block.paragraphs
    .map(
      (p) =>
        `        <p class="font-sans text-[15px] sm:text-base text-[#333333] leading-relaxed">${escapeHtml(p)}</p>`
    )
    .join('\n');

  const bulletsHtml =
    block.bullets && block.bullets.length > 0
      ? `      <ul class="mt-6 space-y-3 border-l-2 border-[#D2DBD6] pl-5">
${block.bullets
  .map(
    (item) =>
      `        <li class="flex items-start gap-2.5 text-sm sm:text-[15px] text-[#18221D] leading-relaxed"><i class="fa-solid fa-check text-[#25C079] mt-1 shrink-0" aria-hidden="true"></i><span>${escapeHtml(item)}</span></li>`
  )
  .join('\n')}
      </ul>`
      : '';

  return `  <section class="py-12 sm:py-16 bg-[#F5F7F6]">
    <div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-left">
      <h2 class="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#18221D] leading-[1.2]">
        ${escapeHtml(block.heading)}
      </h2>
      <div class="mt-5 space-y-4">
${paragraphsHtml}
      </div>
${bulletsHtml}
    </div>
  </section>`;
}

function renderProblemsAndWorkflowSection(config: ServicePageConfig): string {
  const problemsListHtml = config.problems
    .map(
      (prob) => `        <div class="border-l-2 border-[#E5E7EB] pl-5 py-1">
          <h3 class="font-display text-lg font-bold text-[#18221D] flex items-center gap-2.5">
            <i class="${escapeHtml(prob.iconClass)} text-[#DB5461] text-sm shrink-0" aria-hidden="true"></i>
            <span>${escapeHtml(prob.title)}</span>
          </h3>
          <p class="mt-2 font-sans text-sm sm:text-[15px] text-[#333333] leading-relaxed">
            ${escapeHtml(prob.detail)}
          </p>
        </div>`
    )
    .join('\n');

  const mechanismsListHtml = config.mechanisms
    .map(
      (mech) => `        <div class="border-l-2 border-[#D2DBD6] pl-5 py-1">
          <h3 class="font-display text-lg font-bold text-[#18221D]">${escapeHtml(mech.title)}</h3>
          <p class="mt-2 font-sans text-sm sm:text-[15px] text-[#333333] leading-relaxed">${escapeHtml(mech.detail)}</p>
        </div>`
    )
    .join('\n');

  return `  <section class="py-12 sm:py-16 bg-[#F5F7F6]">
    <div class="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-14 text-left">
      <div>
        <h2 class="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#18221D] leading-[1.2]">
          ${escapeHtml(config.problemHeading)}
        </h2>
        <p class="mt-3 font-sans text-[15px] text-[#333333] leading-relaxed">
          ${escapeHtml(config.problemIntro)}
        </p>
        <div class="mt-6 space-y-5">
${problemsListHtml}
        </div>
      </div>

      <div>
        <h2 class="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#18221D] leading-[1.2]">
          ${escapeHtml(config.mechanismHeading)}
        </h2>
        <p class="mt-3 font-sans text-[15px] text-[#333333] leading-relaxed">
          ${escapeHtml(config.mechanismIntro)}
        </p>
        <div class="mt-6 space-y-5">
${mechanismsListHtml}
        </div>
      </div>
    </div>
  </section>`;
}

function renderApplicationsDeliverablesAndLinks(config: ServicePageConfig): string {
  const useCasesHtml = config.useCases
    .map(
      (uc) => `        <div class="py-3 border-b border-[#E5E7EB] last:border-b-0">
          <h3 class="font-display text-base sm:text-lg font-bold text-[#18221D]">${escapeHtml(uc.title)}</h3>
          <p class="mt-1.5 font-sans text-sm sm:text-[15px] text-[#333333] leading-relaxed">${escapeHtml(uc.detail)}</p>
        </div>`
    )
    .join('\n');

  const deliverablesHtml = config.deliverables
    .map(
      (del) => `        <div class="py-3.5 border-b border-[#E5E7EB] last:border-b-0 flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4">
          <dt class="sm:w-64 shrink-0 font-display text-sm sm:text-[15px] font-bold text-[#18221D]">
            <i class="fa-solid fa-file-circle-check text-[#25C079] mr-2 text-xs" aria-hidden="true"></i>${escapeHtml(del.format)}
          </dt>
          <dd class="font-sans text-sm sm:text-[15px] text-[#333333] leading-relaxed">${escapeHtml(del.description)}</dd>
        </div>`
    )
    .join('\n');

  const relatedLinksListHtml = config.relatedLinks
    .map(
      (link) => `        <li class="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-2">
          <a href="${escapeHtml(link.href)}" class="font-semibold text-[#18221D] hover:text-[#25C079] underline underline-offset-2 shrink-0">${escapeHtml(link.label)}</a>
          <span class="text-[#333333]">— ${escapeHtml(link.description)}</span>
        </li>`
    )
    .join('\n');

  return `  <section class="py-12 sm:py-16 bg-[#F5F7F6]">
    <div class="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12 text-left">
      <div>
        <h2 class="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#18221D]">
          ${escapeHtml(config.useCasesHeading)}
        </h2>
        <div class="mt-5 grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-2">
${useCasesHtml}
        </div>
      </div>

      <div class="pt-8 border-t border-[#E5E7EB]">
        <h2 class="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#18221D]">
          ${escapeHtml(config.deliverablesHeading)}
        </h2>
        <p class="mt-2.5 font-sans text-sm sm:text-[15px] text-[#333333] leading-relaxed max-w-3xl">
          ${escapeHtml(config.deliverablesIntro)}
        </p>
        <dl class="mt-5 border-t border-[#E5E7EB]">
${deliverablesHtml}
        </dl>
      </div>

      <div class="pt-8 border-t border-[#E5E7EB]">
        <h2 class="font-display text-xl sm:text-2xl font-bold text-[#18221D]">
          ${escapeHtml(config.relatedHeading)}
        </h2>
        <ul class="mt-4 space-y-2.5 text-sm sm:text-[15px] leading-relaxed">
${relatedLinksListHtml}
        </ul>
      </div>
    </div>
  </section>`;
}

function renderManualVectorTracingPage(config: ServicePageConfig): string {
  const briefHref = `/#order-form?service=${encodeURIComponent(config.slug)}`;
  const packagesHref = '/packages';
  const jsonLd = buildServiceJsonLd(config);
  const faqsHtml = renderFaqsMarkup(config);

  const vectorServices = [
    {
      image: '/assets/vector/bezier-studio.webp',
      alt: 'Designer monitor showing a clean geometric fox icon traced with smooth green Bezier curve anchor handles beside a pen tablet',
      width: 1200,
      height: 900,
      title: 'Manual Vector Tracing (Raster-to-Vector)',
      description: 'Hand-drawn Bezier curves converting low-res scans and photos into infinite-scale vector masters.',
    },
    {
      image: '/assets/vector/logo-redesign.webp',
      alt: 'Precision logo redesign with geometric grid lines and custom kerning on digital artboard',
      width: 1200,
      height: 896,
      title: 'Logo Redesign & Brand Cleanup',
      description: 'Reconstructing blurry or AI-generated logos into balanced, geometric vector brand marks.',
    },
    {
      image: '/assets/vector/mascot.webp',
      alt: 'Custom vector illustration and esports mascot emblem with multi-layer color shading',
      width: 1200,
      height: 896,
      title: 'Custom Vector Illustration & Mascots',
      description: 'Original emblems, badges, and multi-layer vector illustrations with clean closed paths.',
    },
    {
      image: '/assets/vector/cut-paths.webp',
      alt: 'Clean closed contour cut paths for vinyl plotters and CNC laser cutters',
      width: 1448,
      height: 1086,
      title: 'Vinyl, CNC & Laser Cut-Ready Paths',
      description: 'Welded single-line contour paths engineered for vinyl plotters, CNC routers, and laser engravers.',
    },
    {
      image: '/assets/vector/embroidery.webp',
      alt: 'High density satin stitch embroidery patch created from clean vector base art',
      width: 1200,
      height: 896,
      title: 'Embroidery Digitizing Base Art',
      description: 'Simplified vector geometry with controlled line weights tailored for crisp stitch digitizing.',
    },
    {
      image: '/assets/vector/large-format.webp',
      alt: 'Commercial vehicle delivery van wrap and outdoor billboard vector graphics',
      width: 1200,
      height: 896,
      title: 'Large-Format & Vehicle Wrap Vectors',
      description: 'Infinite-resolution vectors built for commercial fleet wraps, trade shows, and outdoor signage.',
    },
  ];

  // Single card-based section allowed on this page (1 of 1)
  const vectorServicesHtml = vectorServices
    .map(
      (item) => `        <article class="rounded-2xl bg-white border border-[#E6EBE8] overflow-hidden flex flex-col items-center text-center h-full">
          <div class="aspect-[4/3] w-full overflow-hidden shrink-0 bg-white pra-image-placeholder">
            <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.alt)}" loading="lazy" decoding="async" width="${item.width}" height="${item.height}" class="w-full h-full object-cover object-center block" referrerPolicy="no-referrer" />
          </div>
          <div class="p-5 flex-1 flex flex-col items-center justify-start text-center">
            <h3 class="font-display text-base font-bold text-[#18221D] leading-snug">
              ${escapeHtml(item.title)}
            </h3>
            <p class="mt-2 font-sans text-xs sm:text-sm text-[#333333] leading-relaxed">
              ${escapeHtml(item.description)}
            </p>
          </div>
        </article>`
    )
    .join('\n');

  const mainHtml = `  <!-- ==================== HERO (1600x500 Background Banner) ==================== -->
  <section class="relative w-full max-w-[1600px] mx-auto h-[500px] overflow-hidden flex items-center">
    <div class="absolute inset-0 w-full h-full z-0 overflow-hidden bg-[#F5F7F6]">
      <picture class="block w-full h-full">
        <img src="/assets/vector/Vector%20Tracing.webp" alt="Manual vector tracing, Bezier pen-tool logo redraw, and cut-path artwork preparation studio banner" loading="eager" fetchpriority="high" decoding="async" width="1600" height="500" class="w-full h-full object-cover object-right block" />
      </picture>
      <div class="absolute inset-0 bg-gradient-to-r from-[#F5F7F6]/90 via-[#F5F7F6]/65 to-transparent lg:hidden pointer-events-none" aria-hidden="true"></div>
    </div>

    <div class="relative z-10 max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 w-full text-left">
      <div class="max-w-2xl space-y-4">
${renderServiceBreadcrumb(config)}
        <span class="inline-flex items-center justify-center px-4 py-1.5 rounded-full bg-[#EAF8F0] border border-[#E6EBE8] text-[#18221D] font-display text-xs font-bold tracking-[0.12em] uppercase">
          ${escapeHtml(config.eyebrow)}
        </span>
        <h1 class="font-display text-3xl sm:text-4xl lg:text-[44px] font-bold tracking-tight leading-[1.12] text-[#18221D]">
          ${escapeHtml(config.h1)}
        </h1>
        <p class="font-sans text-base sm:text-lg text-[#333333] leading-relaxed">
          ${escapeHtml(config.heroSummary)}
        </p>
        <div class="flex flex-wrap items-center gap-3.5 pt-2">
          <a href="${escapeHtml(briefHref)}" class="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-full bg-[#25C079] hover:bg-[#1EAA68] text-white font-semibold text-sm transition-colors">
            <span>Order Now</span>
            <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
          </a>
          <a href="${escapeHtml(packagesHref)}" data-secondary-cta class="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-full bg-white hover:bg-[#F5F7F6] border border-[#D2DBD6] hover:border-[#E6EBE8] text-[#18221D] font-semibold text-sm transition-colors">
            <span>Start a Monthly Plan</span>
            <i class="fa-solid fa-box-archive text-xs text-[#25C079]" aria-hidden="true"></i>
          </a>
        </div>
      </div>
    </div>
  </section>

${renderServiceDeliverablesQuoteStrip(config)}

  <!-- ==================== SECTION 1 — VISUAL PROOF: AUTOMATED TRACE VS. MANUAL PEN-TOOL PRECISION ==================== -->
  <section class="py-16 sm:py-20 bg-[#F5F7F6] text-center">
    <div class="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-10 text-center">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18221D] leading-[1.15]">
          Visual Proof: Automated Trace vs. Manual Pen-Tool Precision
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333] leading-relaxed">
          Manual Bezier pen-tool redrawing eliminates jagged node clusters, warped letterforms, and double cut paths.
        </p>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
        <figure class="rounded-2xl bg-white border border-[#E6EBE8] overflow-hidden flex flex-col items-center text-center">
          <div class="aspect-[4/3] w-full overflow-hidden bg-white pra-image-placeholder">
            <img src="/assets/vector/Manual%20Bezier%20Redraw%20%E2%80%94%20Outline%20View.webp" alt="Automated image-trace comparison showing jagged staircase nodes, crowded anchor points, overlapping tangled paths, and plotter cut outlines on a vintage logo" loading="eager" decoding="async" width="1448" height="1086" class="w-full h-full object-cover object-center block" />
          </div>
          <figcaption class="p-5 sm:p-6 text-center">
            <h3 class="font-display text-lg font-bold text-[#18221D]">Automated Image-Trace Limitations</h3>
            <p class="mt-1.5 font-sans text-sm text-[#333333]">Jagged node clusters, warped letters, and overlapping paths that jam plotters.</p>
          </figcaption>
        </figure>

        <figure class="rounded-2xl bg-white border border-[#E6EBE8] overflow-hidden flex flex-col items-center text-center">
          <div class="aspect-[4/3] w-full overflow-hidden bg-white pra-image-placeholder">
            <img src="/assets/vector/Vintage%20Logo%20B%C3%A9zier%20Curve%20Showcase.webp" alt="Clean manually traced vintage logo showing minimal anchor nodes and smooth Bezier curve tangent handles in zoomed close-up callouts" loading="eager" decoding="async" width="1448" height="1086" class="w-full h-full object-cover object-center block" />
          </div>
          <figcaption class="p-5 sm:p-6 text-center">
            <h3 class="font-display text-lg font-bold text-[#18221D]">Manual Bezier Redraw — Outline View (Ctrl+Y)</h3>
            <p class="mt-1.5 font-sans text-sm text-[#333333]">Smooth Bezier curves at tangent extrema with welded closed compound geometry.</p>
          </figcaption>
        </figure>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 2 — BEFORE & AFTER ARTWORK COMPARISON ==================== -->
  <section id="proof" class="py-14 sm:py-16 bg-[#F5F7F6] text-center scroll-mt-20">
    <div class="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-12 text-center">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18221D] leading-[1.15]">
          Before &amp; After: Pixelated Source to Crisp Vector
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333] leading-relaxed">
          Low-resolution raster source recreated by hand into clean vector curves and Ctrl+Y wireframe geometry.
        </p>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
        <figure class="text-center space-y-3">
          <div class="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white pra-image-placeholder">
            <img src="/assets/vector/Original%20Pixelated%20Artwork.webp" alt="Original pixelated low-resolution eagle landscape artwork with zoomed callouts showing blocky raster edges and compression artifacts" loading="eager" decoding="async" width="1448" height="1086" class="w-full h-full object-cover object-center block" />
          </div>
          <figcaption>
            <h3 class="font-display text-base font-bold text-[#18221D]">Original Pixelated Artwork</h3>
            <p class="mt-0.5 font-sans text-xs text-[#333333]">Low-resolution raster graphic with jagged edges and artifacts.</p>
          </figcaption>
        </figure>

        <figure class="text-center space-y-3">
          <div class="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white pra-image-placeholder">
            <img src="/assets/vector/Professionally%20Recreated%20Vector%20Artwork.webp" alt="Professionally recreated eagle landscape vector artwork with zoomed callouts showing crisp lines, clean anchor points, and smooth Bezier curves" loading="eager" decoding="async" width="1448" height="1086" class="w-full h-full object-cover object-center block" />
          </div>
          <figcaption>
            <h3 class="font-display text-base font-bold text-[#18221D]">Professionally Recreated Vector Artwork</h3>
            <p class="mt-0.5 font-sans text-xs text-[#333333]">Clean manual Bezier redraw verified in Outline View (Ctrl+Y).</p>
          </figcaption>
        </figure>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 3 — WHAT WE CREATE & REBUILD ==================== -->
  <section class="py-14 sm:py-16 bg-[#F5F7F6] text-center">
    <div class="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-10 text-center">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18221D] leading-[1.15]">
          Manual Vector Redraw &amp; Cut-Path Services
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333] leading-relaxed">
          Hand-drawn Bezier vector redrawing, brand mark reconstruction, and cut-ready artwork for commercial production.
        </p>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
${vectorServicesHtml}
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 4 — VECTOR QUALITY & PRODUCTION STANDARDS ==================== -->
  <section class="py-14 sm:py-16 bg-[#F5F7F6] text-center">
    <div class="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-10 text-center">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18221D] leading-[1.15]">
          Vector Quality &amp; Production Standards
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333] leading-relaxed">
          Strict fabrication geometry, node-count control, and dual-monitor prepress QC for seamless cutting and printing.
        </p>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
        <div class="rounded-2xl bg-white border border-[#E6EBE8] p-6 text-center flex flex-col items-center">
          <div class="w-12 h-12 rounded-xl bg-[#EAF8F0] border border-[#E6EBE8] text-[#25C079] flex items-center justify-center mb-4 shrink-0">
            <i class="fa-solid fa-file-import text-lg" aria-hidden="true"></i>
          </div>
          <h3 class="font-display text-base font-bold text-[#18221D]">Source File Intake</h3>
          <p class="mt-2 font-sans text-xs sm:text-sm text-[#333333] leading-relaxed">
            Any legible reference accepted: low-res PNG, JPG, scanned cards, photos, or hand-drawn sketches.
          </p>
        </div>

        <div class="rounded-2xl bg-white border border-[#E6EBE8] p-6 text-center flex flex-col items-center">
          <div class="w-12 h-12 rounded-xl bg-[#EAF8F0] border border-[#E6EBE8] text-[#25C079] flex items-center justify-center mb-4 shrink-0">
            <i class="fa-solid fa-bezier-curve text-lg" aria-hidden="true"></i>
          </div>
          <h3 class="font-display text-base font-bold text-[#18221D]">Fabrication Tolerances</h3>
          <p class="mt-2 font-sans text-xs sm:text-sm text-[#333333] leading-relaxed">
            Pathfinder-welded closed shapes, expanded strokes, 0.5pt minimum hairline clearances, and zero double cuts.
          </p>
        </div>

        <div class="rounded-2xl bg-white border border-[#E6EBE8] p-6 text-center flex flex-col items-center">
          <div class="w-12 h-12 rounded-xl bg-[#EAF8F0] border border-[#E6EBE8] text-[#25C079] flex items-center justify-center mb-4 shrink-0">
            <i class="fa-solid fa-circle-check text-lg" aria-hidden="true"></i>
          </div>
          <h3 class="font-display text-base font-bold text-[#18221D]">Outline-View (Ctrl+Y) QC</h3>
          <p class="mt-2 font-sans text-xs sm:text-sm text-[#333333] leading-relaxed">
            Dual-monitor wireframe inspection purges unpainted paths, confirms smooth tangent extrema, and outlines fonts.
          </p>
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 5 — WHERE MANUAL VECTORIZATION MATTERS ==================== -->
  <section class="py-14 sm:py-16 bg-[#F5F7F6]">
    <div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-left">
      <div class="max-w-2xl mb-10">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18221D] leading-[1.15]">
          Where Manual Vectorization Matters
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333] leading-relaxed">
          Automated trace tools leave behind jagged curves, stray nodes, and broken cut paths that cause costly production rejections. Hand-drawn Bezier construction matters wherever precision geometry drives real-world output:
        </p>
      </div>

      <div class="divide-y divide-[#DCE3DF] border-t border-b border-[#DCE3DF]">
        <div class="py-6 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-8 items-baseline">
          <h3 class="md:col-span-4 font-display text-base sm:text-lg font-bold text-[#18221D]">
            <span class="font-mono text-xs font-semibold text-[#168C54] mr-2.5">01</span>Brand Logos &amp; Corporate Identity
          </h3>
          <p class="md:col-span-8 font-sans text-sm sm:text-[15px] text-[#333333] leading-relaxed">
            Low-resolution web thumbnails, scanned stationery, and AI-generated brand concepts often suffer from warped lettering and uneven stroke weights. Manual reconstruction restores crisp symmetry, balanced typography, and sharp geometric consistency across print, packaging, and digital master files.
          </p>
        </div>

        <div class="py-6 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-8 items-baseline">
          <h3 class="md:col-span-4 font-display text-base sm:text-lg font-bold text-[#18221D]">
            <span class="font-mono text-xs font-semibold text-[#168C54] mr-2.5">02</span>Apparel &amp; Merch Graphics
          </h3>
          <p class="md:col-span-8 font-sans text-sm sm:text-[15px] text-[#333333] leading-relaxed">
            Garment decoration demands solid closed shapes and crisp edges without blurry anti-aliasing or muddy overlaps. Cleanly traced vector curves separate effortlessly into spot colors for team uniforms, promotional apparel, hats, and multi-SKU merchandise lines.
          </p>
        </div>

        <div class="py-6 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-8 items-baseline">
          <h3 class="md:col-span-4 font-display text-base sm:text-lg font-bold text-[#18221D]">
            <span class="font-mono text-xs font-semibold text-[#168C54] mr-2.5">03</span>Vinyl Plotters, CNC &amp; Laser Cutting
          </h3>
          <p class="md:col-span-8 font-sans text-sm sm:text-[15px] text-[#333333] leading-relaxed">
            Cutting hardware follows every anchor node directly—meaning stacked strokes or double lines jam blades, tear vinyl, and scorch wood or acrylic. We deliver welded, single-line closed cut paths and proper stencil bridges engineered specifically for Roland, Graphtec, CNC routers, and CO2 laser cutters.
          </p>
        </div>

        <div class="py-6 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-8 items-baseline">
          <h3 class="md:col-span-4 font-display text-base sm:text-lg font-bold text-[#18221D]">
            <span class="font-mono text-xs font-semibold text-[#168C54] mr-2.5">04</span>Signage, Vehicle Wraps &amp; Embroidery Base
          </h3>
          <p class="md:col-span-8 font-sans text-sm sm:text-[15px] text-[#333333] leading-relaxed">
            When artwork scales up to storefront billboards or full commercial fleet wraps, even minor curve flaws become glaring defects. Mathematically smooth Bezier paths scale infinitely without distortion and also provide a clean, simplified foundation for accurate embroidery stitch digitizing.
          </p>
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 6 — WHAT YOU RECEIVE ==================== -->
  <section id="vector-deliverables" class="py-14 sm:py-16 bg-[#1EAA68] opacity-100 text-white text-center">
    <div class="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-10 text-center">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white leading-[1.15]">
          What You Receive With Every Vector Order
        </h2>
        <p class="mt-3 font-sans text-base text-white leading-relaxed">
          All five master formats packaged together with named layers, outlined typography, and zero licensing restrictions.
        </p>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 items-stretch">
        <div class="rounded-2xl bg-white border border-white/30 shadow-sm p-5 text-center flex flex-col items-center">
          <span class="font-display text-xl font-extrabold text-[#18221D]">.AI</span>
          <h3 class="mt-2 font-display text-xs font-bold text-[#18221D]">Adobe Illustrator</h3>
          <p class="mt-1 font-sans text-[11px] text-[#333333] leading-relaxed">Layered native vector master with expanded live geometry.</p>
        </div>

        <div class="rounded-2xl bg-white border border-white/30 shadow-sm p-5 text-center flex flex-col items-center">
          <span class="font-display text-xl font-extrabold text-[#18221D]">.EPS</span>
          <h3 class="mt-2 font-display text-xs font-bold text-[#18221D]">Commercial EPS</h3>
          <p class="mt-1 font-sans text-[11px] text-[#333333] leading-relaxed">Universal legacy vector standard for plotters and RIPs.</p>
        </div>

        <div class="rounded-2xl bg-white border border-white/30 shadow-sm p-5 text-center flex flex-col items-center">
          <span class="font-display text-xl font-extrabold text-[#18221D]">.SVG</span>
          <h3 class="mt-2 font-display text-xs font-bold text-[#18221D]">Scalable Vector</h3>
          <p class="mt-1 font-sans text-[11px] text-[#333333] leading-relaxed">Precision XML paths for laser cutters, CNC, and web.</p>
        </div>

        <div class="rounded-2xl bg-white border border-white/30 shadow-sm p-5 text-center flex flex-col items-center">
          <span class="font-display text-xl font-extrabold text-[#18221D]">.PDF</span>
          <h3 class="mt-2 font-display text-xs font-bold text-[#18221D]">Vector Master PDF</h3>
          <p class="mt-1 font-sans text-[11px] text-[#333333] leading-relaxed">Print-ready press vector master for commercial production.</p>
        </div>

        <div class="rounded-2xl bg-white border border-white/30 shadow-sm p-5 text-center flex flex-col items-center">
          <span class="font-display text-xl font-extrabold text-[#18221D]">.PNG</span>
          <h3 class="mt-2 font-display text-xs font-bold text-[#18221D]">300 DPI Transparent</h3>
          <p class="mt-1 font-sans text-[11px] text-[#333333] leading-relaxed">Ultra high-resolution transparent preview for client review.</p>
        </div>
      </div>

      <div class="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-white">
        <span class="font-semibold text-white">Related Workflows:</span>
        <a href="/services/color-separations" class="underline text-white hover:opacity-80 transition-opacity">Color Separations</a>
        <a href="/services/apparel-artwork" class="underline text-white hover:opacity-80 transition-opacity">Apparel Artwork</a>
        <a href="/services/custom-packaging-dieline-design" class="underline text-white hover:opacity-80 transition-opacity">Packaging Prepress</a>
        <a href="/services/pod-prepress-vector-design" class="underline text-white hover:opacity-80 transition-opacity">POD Vector Prep</a>
        <a href="/about" class="underline text-white hover:opacity-80 transition-opacity">Studio Standards</a>
        <span class="text-white opacity-60" aria-hidden="true">|</span>
        <a href="https://www.w3.org/TR/SVG2/" target="_blank" rel="noopener noreferrer" class="underline text-white hover:opacity-80 transition-opacity">W3C SVG 2 Spec</a>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 6B — NODE AUDIT COMPARISON ==================== -->
  <section class="py-10 sm:py-14 bg-[#F5F7F6] text-center">
    <div class="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8">
      <figure class="max-w-4xl mx-auto aspect-[4/3] rounded-2xl bg-white border border-[#E6EBE8] overflow-hidden flex flex-col text-center">
        <div class="flex-1 min-h-0 w-full overflow-hidden bg-white pra-image-placeholder">
          <img src="/assets/vector/vector-ctrl-y-comparison.webp" alt="Side-by-side comparison showing a pixelated low-resolution shield logo with close-up zoom versus a crisp manually rebuilt vector-ready shield logo artwork" loading="eager" decoding="async" width="1448" height="1086" class="w-full h-full object-contain object-center block" />
        </div>
        <figcaption class="shrink-0 px-4 py-3 sm:p-5 text-center">
          <h3 class="font-display text-base font-bold text-[#18221D]">AI Raster Logo vs. Clean Bezier Ctrl+Y Wireframe Outline</h3>
          <p class="mt-1 font-sans text-xs text-[#333333]">Side-by-side node audit verifying minimal extrema anchor points, balanced tangent handles, and zero overlapping double-cut paths.</p>
        </figcaption>
      </figure>
    </div>
  </section>

  <!-- ==================== SECTION 7 — FAQS ==================== -->
  <section id="service-faqs" class="py-14 sm:py-16 bg-[#F5F7F6] scroll-mt-20">
    <div class="max-w-[780px] mx-auto px-4 sm:px-6">
      <div class="text-center mb-10">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18221D]">
          Manual Vector Art Creation FAQs
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333] leading-relaxed">
          Essential answers on pen-tool redraws, logo cleanups, cut-path engineering, and turnaround times.
        </p>
      </div>

      <div class="border-t border-b border-[#E5E7EB]" data-faq-accordion>
${faqsHtml}
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 8 — FINAL CTA ==================== -->
  <section class="py-14 sm:py-16 bg-[#F5F7F6] text-center">
    <div class="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8">
      <h2 class="font-display text-3xl sm:text-4xl font-bold text-[#18221D] tracking-tight">
        Ready to Rebuild Your Logo or Artwork in Clean Vector?
      </h2>
      <p class="mt-3.5 font-sans text-base text-[#333333] max-w-xl mx-auto leading-relaxed">
        Fixed quote &amp; scope within 1 hour. 12-hour turnaround applies to standard jobs; complex timelines are confirmed with the price.
      </p>
      <div class="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3.5">
        <a href="${escapeHtml(briefHref)}" class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-full bg-[#25C079] hover:bg-[#1EAA68] text-white font-semibold text-sm transition-colors">
          <span>Order Now</span>
          <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
        </a>
        <a href="${escapeHtml(packagesHref)}" data-secondary-cta class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-full bg-white hover:bg-[#F5F7F6] border border-[#D2DBD6] hover:border-[#E6EBE8] text-[#18221D] font-semibold text-sm transition-colors">
          <span>Start a Monthly Plan</span>
          <i class="fa-solid fa-box-archive text-xs text-[#25C079]" aria-hidden="true"></i>
        </a>
      </div>
      <p class="text-xs text-[#333333] mt-5">
        Strict NDA &amp; White-Label Confidentiality · ${escapeHtml(TRUST_PAYMENT_LINE)} · Revisions within original scope included before acceptance (<a href="/terms-of-service" class="text-[#168C54] underline hover:text-[#18221D]">Terms</a>) · <!--email_off--><a href="mailto:shahbaz@PressReadyArt.com" class="text-[#168C54] underline hover:text-[#18221D]">shahbaz@PressReadyArt.com</a><!--/email_off-->
      </p>
      ${renderPaymentLogosRow('light')}
    </div>
  </section>`;

  return renderLayoutDocument({
    seoTitle: config.seoTitle,
    seoDescription: config.seoDescription,
    canonicalPath: config.path,
    ogImage: config.ogImage,
    ogType: 'website',
    jsonLd,
    mainHtml,
    hasQuickBriefOnPage: false,
    deAlternatePath: config.deAlternatePath,
    extraHeadHtml: buildHreflangHeadHtml(config, { href: '/assets/vector/Vector%20Tracing.webp', type: 'image/webp' }),
  });
}

function renderColorSeparationsPage(config: ServicePageConfig): string {
  const briefHref = `/#order-form?service=${encodeURIComponent(config.slug)}`;
  const packagesHref = '/packages';
  const jsonLd = buildServiceJsonLd(config);
  const faqsHtml = renderFaqsMarkup(config);

  const separationMethods = [
    {
      image: '/assets/proof/sep-spot-pantone.svg',
      alt: 'Pantone spot color solid ink separation plates with trapped channels and registration crosshairs',
      title: 'Spot Color Separations (1–8 Inks)',
      description: 'Solid Pantone (PMS) ink plates for bold logos and graphics.',
    },
    {
      image: '/assets/proof/sep-simprocess-channels.svg',
      alt: 'Simulated process halftone channel breakdown calibrated for dark garments at 55 LPI',
      title: 'Simulated Process Separations',
      description: 'Halftone channels for photorealistic artwork on dark garments.',
    },
    {
      image: '/assets/separations/index.webp',
      alt: 'Screen printing aluminum frame pulling crisp pink ink through mesh press bed',
      title: 'Index Color Separations',
      description: 'Square-dot grids for smooth shading with zero moiré.',
    },
    {
      image: '/assets/proof/sep-cmyk-underbase.svg',
      alt: 'CMYK halftone rosette screen angle diagram showing 15, 75, 0, and 45 degree angles plus choked white underbase',
      title: 'CMYK Process & Underbase Channels',
      description: 'Four-color process plates and choked white underbase layers.',
    },
  ];

  // Single card-based section allowed on this page (1 of 1)
  const separationMethodsHtml = separationMethods
    .map(
      (method) => `        <article class="rounded-2xl bg-white border border-[#E6EBE8] overflow-hidden flex flex-col items-center text-center h-full">
          <div class="aspect-[4/3] w-full overflow-hidden shrink-0 bg-white pra-image-placeholder">
            <img src="${escapeHtml(method.image)}" alt="${escapeHtml(method.alt)}" loading="lazy" decoding="async" width="800" height="600" class="w-full h-full object-cover object-center block" referrerPolicy="no-referrer" />
          </div>
          <div class="p-5 flex-1 flex flex-col items-center justify-start">
            <h3 class="font-display text-base font-bold text-[#18221D] leading-snug">
              ${escapeHtml(method.title)}
            </h3>
            <p class="mt-2 font-sans text-sm text-[#333333] leading-relaxed">
              ${escapeHtml(method.description)}
            </p>
          </div>
        </article>`
    )
    .join('\n');

  const mainHtml = `  <!-- ==================== HERO (1600x500 Background Banner) ==================== -->
  <section class="relative w-full max-w-[1600px] mx-auto h-[500px] overflow-hidden flex items-center">
    <div class="absolute inset-0 w-full h-full z-0 overflow-hidden bg-[#F5F7F6]">
      <picture class="block w-full h-full">
        <img src="/assets/separations/color-separations-hero.webp" alt="Aluminum silkscreen frames, CMYK halftone film positive sheets with registration crosshairs, green squeegee, and Pantone swatch fan" loading="eager" fetchpriority="high" decoding="async" width="1600" height="500" class="w-full h-full object-cover object-right block" />
      </picture>
      <div class="absolute inset-0 bg-gradient-to-r from-[#F5F7F6]/90 via-[#F5F7F6]/65 to-transparent lg:hidden pointer-events-none" aria-hidden="true"></div>
    </div>

    <div class="relative z-10 max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 w-full text-left">
      <div class="max-w-2xl space-y-4">
${renderServiceBreadcrumb(config)}
        <span class="inline-flex items-center justify-center px-4 py-1.5 rounded-full bg-[#EAF8F0] border border-[#E6EBE8] text-[#18221D] font-display text-xs font-bold tracking-[0.12em] uppercase">
          ${escapeHtml(config.eyebrow)}
        </span>
        <h1 class="font-display text-3xl sm:text-4xl lg:text-[44px] font-bold tracking-tight leading-[1.12] text-[#18221D]">
          ${escapeHtml(config.h1)}
        </h1>
        <p class="font-sans text-base sm:text-lg text-[#333333] leading-relaxed">
          ${escapeHtml(config.heroSummary)}
        </p>
        <div class="flex flex-wrap items-center gap-3.5 pt-2">
          <a href="${escapeHtml(briefHref)}" class="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-full bg-[#25C079] hover:bg-[#1EAA68] text-white font-semibold text-sm transition-colors">
            <span>Order Now</span>
            <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
          </a>
          <a href="${escapeHtml(packagesHref)}" data-secondary-cta class="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-full bg-white hover:bg-[#F5F7F6] border border-[#D2DBD6] hover:border-[#E6EBE8] text-[#18221D] font-semibold text-sm transition-colors">
            <span>Start a Monthly Plan</span>
            <i class="fa-solid fa-box-archive text-xs text-[#25C079]" aria-hidden="true"></i>
          </a>
        </div>
      </div>
    </div>
  </section>

${renderServiceDeliverablesQuoteStrip(config)}

  <!-- ==================== SECTION 1 — BEFORE & AFTER COLOR SEPARATION (MOVED ABOVE THE FOLD) ==================== -->
  <section id="proof" class="py-16 sm:py-20 bg-[#F5F7F6] text-center scroll-mt-20">
    <div class="max-w-[1060px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-2xl mx-auto mb-12 text-center">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18221D] leading-[1.15]">
          Before &amp; After Color Separation
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333] leading-relaxed">
          Macro garment and film-positive comparisons verifying underbase choke control and clean ink separation plates.
        </p>
      </div>

      <div class="space-y-12">
        <!-- Comparison A -->
        <figure class="text-center">
          <figcaption class="font-display text-xl sm:text-2xl font-bold text-[#18221D] mb-4">
            Comparison A: Underbase &amp; White Ink Treatment
          </figcaption>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            <div class="space-y-3">
              <div class="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white pra-image-placeholder">
                <img src="/assets/separations/dtf-halo-before.webp" alt="Before comparison on dark cotton showing unchoked white underbase halo bleeding outside graphic perimeter with zoomed edge close-up" loading="eager" decoding="async" width="1451" height="1084" class="w-full h-full object-cover object-center block" referrerPolicy="no-referrer" />
              </div>
              <div class="rounded-xl bg-white border border-[#E6EBE8] px-5 py-3">
                <p class="font-display text-sm font-bold text-[#18221D]">Before: Unchoked White Underbase</p>
                <p class="mt-0.5 font-sans text-xs text-[#333333]">Unchoked white flash bleeds outside colored ink edges on dark cotton garments.</p>
              </div>
            </div>
            <div class="space-y-3">
              <div class="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white pra-image-placeholder">
                <img src="/assets/separations/clean-dark-print.webp" alt="After comparison on dark cotton showing 1 to 2 pixel choked white underbase and bright highlight white ink" loading="eager" decoding="async" width="1200" height="896" class="w-full h-full object-cover object-center block" referrerPolicy="no-referrer" />
              </div>
              <div class="rounded-xl bg-white border border-[#E6EBE8] px-5 py-3">
                <p class="font-display text-sm font-bold text-[#18221D]">After: 1–2px Choked Base &amp; Highlight White</p>
                <p class="mt-0.5 font-sans text-xs text-[#333333]">Choked white base tucks cleanly beneath top colors with crisp white highlights.</p>
              </div>
            </div>
          </div>
        </figure>

        <!-- Comparison B -->
        <figure class="text-center">
          <figcaption class="font-display text-xl sm:text-2xl font-bold text-[#18221D] mb-4">
            Comparison B: Before &amp; After: Composite Artwork to Separated Ink Plates
          </figcaption>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            <div class="space-y-3">
              <div class="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white pra-image-placeholder">
                <img src="/assets/separations/fox-composite-before.webp" alt="Before full-color composite geometric fox artwork prior to press channel separation" loading="lazy" decoding="async" width="1200" height="896" class="w-full h-full object-cover object-center block" referrerPolicy="no-referrer" />
              </div>
              <div class="rounded-xl bg-white border border-[#E6EBE8] px-5 py-3">
                <p class="font-display text-sm font-bold text-[#18221D]">Before: Composite Artwork</p>
                <p class="mt-0.5 font-sans text-xs text-[#333333]">Unseparated RGB/AI illustration cannot expose individual silkscreen press plates.</p>
              </div>
            </div>
            <div class="space-y-3">
              <div class="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white pra-image-placeholder">
                <img src="/assets/separations/fox-plates-after.webp" alt="After separated C, M, Y, and K film positive plates of the exact same geometric fox graphic with corner registration crosshairs" loading="lazy" decoding="async" width="1200" height="896" class="w-full h-full object-cover object-center block" referrerPolicy="no-referrer" />
              </div>
              <div class="rounded-xl bg-white border border-[#E6EBE8] px-5 py-3">
                <p class="font-display text-sm font-bold text-[#18221D]">After: Separated Ink Plates</p>
                <p class="mt-0.5 font-sans text-xs text-[#333333]">Individual halftone film positives with corner registration crosshairs and Pantone color labels.</p>
              </div>
            </div>
          </div>
        </figure>

        <!-- Comparison C -->
        <figure class="text-center">
          <figcaption class="font-display text-xl sm:text-2xl font-bold text-[#18221D] mb-4">
            Comparison C: Grayscale Film Channels, Halftone Dot Macro &amp; Pin Registration
          </figcaption>
          <div class="w-full mx-auto rounded-2xl bg-white border border-[#E6EBE8] overflow-hidden text-left">
            <div class="aspect-video aspect-[16/9] pra-aspect-16-9 w-full overflow-hidden bg-white">
              <img src="/assets/separations/color-separations-plates-halftone.webp" alt="Prepress visual showing four separated CMYK film positive plates on a light table, halftone dot macro close-up, pin registration crosshair mark, and final printed garment result" loading="eager" decoding="async" width="1920" height="1080" class="w-full h-full object-contain object-center block" />
            </div>
            <div class="px-5 py-4 bg-white border-t border-[#E6EBE8]">
              <p class="font-display text-sm font-bold text-[#18221D]">Press-Calibrated Film Positives, 45–55 LPI Elliptical Dots &amp; Registration Marks</p>
              <p class="mt-0.5 font-sans text-xs text-[#333333]">Discrete underbase, Pantone spot, and highlight white plates with staggered screen angles (15°/45°/75°) for zero moiré.</p>
            </div>
          </div>
        </figure>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 2 — SEPARATION METHODS ==================== -->
  <section class="py-14 sm:py-16 bg-[#F5F7F6] text-center">
    <div class="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-10 text-center">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18221D] leading-[1.15]">
          Separation Methods Calibrated to Your Press &amp; Ink System
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333] leading-relaxed">
          Four press-calibrated separation methods matched to your garment color, mesh count, and ink system.
        </p>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
${separationMethodsHtml}
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 3 — PRECISION SEPARATION FOR PRODUCTION ==================== -->
  <section class="py-14 sm:py-16 bg-[#F5F7F6] text-center">
    <div class="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-10 text-center">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18221D] leading-[1.15]">
          Preventing Ink Bleed, Moiré &amp; Halo Errors on Screen Presses
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333] leading-relaxed">
          Engineered to Prevent Ink Bleed, Moiré &amp; White Halos on Press.
        </p>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
        <figure class="rounded-2xl bg-white border border-[#E6EBE8] overflow-hidden flex flex-col items-center text-center">
          <div class="aspect-[4/3] w-full overflow-hidden shrink-0 bg-white pra-image-placeholder">
            <img src="/assets/separations/compass-halo-before.webp" alt="Flawed mountain compass screen print on black cotton showing unchoked white underbase halo bleeding outside the gold border" loading="lazy" decoding="async" width="1200" height="896" class="w-full h-full object-cover object-center block" referrerPolicy="no-referrer" />
          </div>
          <figcaption class="p-5 sm:p-6 text-center">
            <h3 class="font-display text-lg font-bold text-[#18221D]">Auto-Separation Problems</h3>
            <p class="mt-1.5 font-sans text-sm text-[#333333]">Unchoked white halos, halftone moiré clashes, heavy ink buildup, and excess screens slow down press setup.</p>
          </figcaption>
        </figure>

        <figure class="rounded-2xl bg-white border border-[#E6EBE8] overflow-hidden flex flex-col items-center text-center">
          <div class="aspect-[4/3] w-full overflow-hidden shrink-0 bg-white pra-image-placeholder">
            <img src="/assets/separations/compass-clean-dark.webp" alt="Clean mountain compass screen print on the same black cotton fabric with choked white underbase and crisp razor-sharp ink edges" loading="lazy" decoding="async" width="1200" height="896" class="w-full h-full object-cover object-center block" referrerPolicy="no-referrer" />
          </div>
          <figcaption class="p-5 sm:p-6 text-center">
            <h3 class="font-display text-lg font-bold text-[#18221D]">Engineered Ink Channels</h3>
            <p class="mt-1.5 font-sans text-sm text-[#333333]">1–2px choked underbase, staggered 45–55 LPI elliptical halftones, and pin registration marks ensure clean output.</p>
          </figcaption>
        </figure>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 4 — PRINT-READY FILES & QUALITY CONTROL ==================== -->
  <section class="py-14 sm:py-16 bg-[#F5F7F6] text-center">
    <div class="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-2xl mx-auto mb-10 text-center">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18221D] leading-[1.15]">
          Screen Printing RIP Deliverables &amp; Prepress QC
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333] leading-relaxed">
          Every separation passes garment-proof QC and ships ready for automatic presses, manual shops, and RIP queues.
        </p>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
        <div class="rounded-2xl bg-white border border-[#E6EBE8] overflow-hidden flex flex-col items-center text-center">
          <div class="aspect-[4/3] w-full overflow-hidden bg-white pra-image-placeholder">
            <picture class="block w-full h-full">
              <source srcset="/assets/separations/prepress-separations.webp" type="image/webp" />
              <img src="/assets/separations/prepress-separations.webp" alt="CMYK and emerald spot-color halftone film positive separation sheets on a light table beside a printer's loupe and Pantone formula guide" loading="lazy" decoding="async" width="1200" height="900" class="w-full h-full object-cover object-center block" />
            </picture>
          </div>
          <div class="p-5 sm:p-6 text-left w-full">
            <h3 class="font-display text-lg font-bold text-[#18221D] text-center">Source Requirements &amp; Prepress QC</h3>
            <ul class="mt-3 space-y-1.5 font-sans text-sm text-[#333333] leading-relaxed list-disc pl-5 max-w-md mx-auto">
              <li>Layered .PSD, .AI, .PDF, or 300 DPI .PNG artwork</li>
              <li>Target garment colors &amp; press station limits (4–10 screens)</li>
              <li>Mesh count specifications (110–305 TPI)</li>
            </ul>
            <p class="mt-3 text-center text-sm">
              <a href="/services/manual-vector-tracing" class="text-[#18221D] font-semibold underline underline-offset-2 hover:text-[#25C079]">Need vector cleanup?</a>
            </p>
          </div>
        </div>

        <div class="rounded-2xl bg-white border border-[#E6EBE8] overflow-hidden flex flex-col items-center text-center">
          <div class="aspect-[4/3] w-full overflow-hidden bg-white pra-image-placeholder">
            <img src="/assets/proof/sep-rip-checklist.svg" alt="Named DCS 2.0 and AccuRIP channel palette showing underbase, Pantone spot, black, and highlight white mesh specifications" loading="lazy" decoding="async" width="800" height="600" class="w-full h-full object-cover object-center block" />
          </div>
          <div class="p-5 sm:p-6 text-left w-full">
            <h3 class="font-display text-lg font-bold text-[#18221D] text-center">RIP &amp; Pressroom Deliverables</h3>
            <ul class="mt-3 space-y-1.5 font-sans text-sm text-[#333333] leading-relaxed list-disc pl-5 max-w-md mx-auto">
              <li>Channel-named plates (01_White_Base, 02_Pantone_185C, 03_Black)</li>
              <li>Ready for AccuRIP, Separation Studio &amp; FilmMaker</li>
              <li>.PSD DCS 2.0 channels &amp; .PDF film positive plates</li>
              <li>.AI/.EPS spot vector masters &amp; 300 DPI .PNG press proofs</li>
            </ul>
          </div>
        </div>
      </div>

      <ul class="mt-8 max-w-3xl mx-auto grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2 text-left font-sans text-sm text-[#333333] leading-relaxed list-disc pl-5">
        <li>Documented screen mesh counts (110–305 mesh)</li>
        <li>Halftone LPI and angle tables</li>
        <li>Flash-cure sequence notes</li>
        <li>Trapped underbase tolerances for plastisol, water-based &amp; discharge ink systems</li>
      </ul>

      <div class="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-[#333333]">
        <span class="font-semibold text-[#18221D]">Related Workflows:</span>
        <a href="/services/manual-vector-tracing" class="underline hover:text-[#25C079]">Manual Vector Tracing</a>
        <a href="/services/apparel-artwork" class="underline hover:text-[#25C079]">Apparel Artwork</a>
        <a href="/services/pod-prepress-vector-design" class="underline hover:text-[#25C079]">POD Prepress</a>
        <a href="/blog/prepress-and-vector-design-service-for-pod-sellers" class="underline hover:text-[#25C079]">POD Prepress Checklist</a>
        <a href="/about" class="underline hover:text-[#25C079]">Studio Standards</a>
        <span class="text-[#D2DBD6]" aria-hidden="true">|</span>
        <a href="https://www.pantone.com/" target="_blank" rel="noopener noreferrer" class="underline hover:text-[#25C079]">Pantone Color Systems</a>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 5 — FAQS ==================== -->
  <section id="service-faqs" class="py-14 sm:py-16 bg-[#F5F7F6] scroll-mt-20">
    <div class="max-w-[780px] mx-auto px-4 sm:px-6">
      <div class="text-center mb-10">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18221D]">
          Screen Printing Color Separation FAQs
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333] leading-relaxed">
          Essential answers on separation methods, station limits, choke tolerances, and file formats.
        </p>
      </div>

      <div class="border-t border-b border-[#E5E7EB]" data-faq-accordion>
${faqsHtml}
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 6 — FINAL CTA ==================== -->
  <section class="py-14 sm:py-16 bg-[#F5F7F6] text-center">
    <div class="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8">
      <h2 class="font-display text-3xl sm:text-4xl font-bold text-[#18221D] tracking-tight">
        Ready to Optimize Your Next Screen Print Press Run?
      </h2>
      <p class="mt-3.5 font-sans text-base text-[#333333] max-w-xl mx-auto leading-relaxed">
        Fixed quote &amp; scope within 1 hour. 12-hour turnaround applies to standard jobs; complex timelines are confirmed with the price.
      </p>
      <div class="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3.5">
        <a href="${escapeHtml(briefHref)}" class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-full bg-[#25C079] hover:bg-[#1EAA68] text-white font-semibold text-sm transition-colors">
          <span>Order Now</span>
          <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
        </a>
        <a href="${escapeHtml(packagesHref)}" data-secondary-cta class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-full bg-white hover:bg-[#F5F7F6] border border-[#D2DBD6] hover:border-[#E6EBE8] text-[#18221D] font-semibold text-sm transition-colors">
          <span>View Packages</span>
          <i class="fa-solid fa-box-archive text-xs text-[#25C079]" aria-hidden="true"></i>
        </a>
      </div>
      <p class="text-xs text-[#333333] mt-5">
        Strict NDA &amp; White-Label Confidentiality · ${escapeHtml(TRUST_PAYMENT_LINE)} · Revisions within original scope included before acceptance (<a href="/terms-of-service" class="text-[#168C54] underline hover:text-[#18221D]">Terms</a>) · <!--email_off--><a href="mailto:shahbaz@PressReadyArt.com" class="text-[#168C54] underline hover:text-[#18221D]">shahbaz@PressReadyArt.com</a><!--/email_off-->
      </p>
      ${renderPaymentLogosRow('light')}
    </div>
  </section>`;

  return renderLayoutDocument({
    seoTitle: config.seoTitle,
    seoDescription: config.seoDescription,
    canonicalPath: config.path,
    ogImage: config.ogImage,
    ogType: 'website',
    jsonLd,
    mainHtml,
    hasQuickBriefOnPage: false,
    deAlternatePath: config.deAlternatePath,
    extraHeadHtml: buildHreflangHeadHtml(config, { href: '/assets/separations/color-separations-hero.webp', type: 'image/webp' }),
  });
}

const PACKAGING_RESPONSIVE_BASES = new Set([
  '/assets/packaging/box-design',
  '/assets/packaging/product-label-design',
  '/assets/packaging/pouch-flexible-packaging',
  '/assets/packaging/food-beverage-packaging',
  '/assets/packaging/cosmetic-skincare-packaging',
  '/assets/packaging/supplement-pharma-packaging',
]);

const PACKAGING_INTRINSIC_DIMS: Record<string, { width: number; height: number }> = {
  '/assets/packaging/folding-cartons-studio.webp': { width: 1200, height: 900 },
  '/assets/packaging/sleeve-belly-band.webp': { width: 640, height: 480 },
  '/assets/proof/packaging-dieline-grid-card.svg': { width: 800, height: 600 },
};

function renderPackagingItemPicture(item: PackagingServiceCatalogItem): string {
  if (item.image.endsWith('.webp')) {
    const base = item.image.slice(0, -5);
    if (PACKAGING_RESPONSIVE_BASES.has(base)) {
      return `            <img src="${escapeHtml(base)}-600.webp" srcset="${escapeHtml(base)}-600.webp 600w, ${escapeHtml(base)}.webp 1200w" sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 20vw" alt="${escapeHtml(item.imageAlt)}" loading="lazy" decoding="async" width="1200" height="896" class="w-full h-full object-cover object-center block" />`;
    }
  }
  const dims = PACKAGING_INTRINSIC_DIMS[item.image] || { width: 1000, height: 750 };
  return `            <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.imageAlt)}" loading="lazy" decoding="async" width="${dims.width}" height="${dims.height}" class="w-full h-full object-cover object-center block" />`;
}

function renderPackagingDielinesPage(config: ServicePageConfig): string {
  const briefHref = '/#order-form?service=packaging-dielines';
  const packagesHref = '/packages';
  const jsonLd = buildServiceJsonLd(config);
  const faqsHtml = renderFaqsMarkup(config);

  const packagingServicesHtml = PACKAGING_DESIGN_SERVICES.map(
    (item) => `        <article class="group rounded-2xl bg-white border border-[#E6EBE8] overflow-hidden flex flex-col items-center text-center h-full">
          <div class="relative aspect-[4/3] w-full overflow-hidden shrink-0 bg-white pra-image-placeholder">
${renderPackagingItemPicture(item)}
            <div class="absolute inset-0 bg-transparent opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto transition-opacity duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] flex flex-col items-center justify-end p-3.5 gap-2">
              <a href="${escapeHtml(briefHref)}" aria-label="Order Now for ${escapeHtml(item.title)}" class="w-full max-w-[196px] inline-flex items-center justify-center gap-1.5 py-2 px-3.5 rounded-full bg-[#25C079] hover:bg-[#1EAA68] text-white font-sans font-semibold text-xs tracking-tight whitespace-nowrap focus-visible:outline-2 focus-visible:outline-white">
                <span>Order Now</span>
                <i class="fa-solid fa-arrow-right text-[10px]" aria-hidden="true"></i>
              </a>
            </div>
          </div>
          <div class="p-5 flex-1 flex flex-col items-center text-center justify-start">
            <h3 class="font-display text-base font-bold text-[#18221D] leading-snug">
              ${escapeHtml(item.title)}
            </h3>
            <p class="mt-1.5 font-sans font-normal text-[13px] text-[#333333] leading-relaxed">
              ${escapeHtml(item.description)}
            </p>
          </div>
        </article>`
  ).join('\n');

  const mainHtml = `  <!-- ==================== HERO (1600x500 Background Banner) ==================== -->
  <section class="relative w-full max-w-[1600px] mx-auto h-[500px] overflow-hidden flex items-center">
    <div class="absolute inset-0 w-full h-full z-0 overflow-hidden bg-[#F5F7F6]">
      <picture class="block w-full h-full">
        <img src="/assets/packaging/packing-design.webp" alt="Custom packaging CAD dielines, folding cartons, and print-ready box mockup suite with bleed and crease layers" loading="eager" fetchpriority="high" decoding="async" width="1200" height="375" class="w-full h-full object-cover object-right block" />
      </picture>
      <div class="absolute inset-0 bg-gradient-to-r from-[#F5F7F6]/90 via-[#F5F7F6]/65 to-transparent lg:hidden pointer-events-none" aria-hidden="true"></div>
    </div>

    <div class="relative z-10 max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 w-full text-left">
      <div class="max-w-2xl space-y-4">
${renderServiceBreadcrumb(config)}
        <span class="inline-flex items-center justify-center px-4 py-1.5 rounded-full bg-[#EAF8F0] border border-[#E6EBE8] text-[#18221D] font-display text-xs font-bold tracking-[0.12em] uppercase">
          ${escapeHtml(config.eyebrow)}
        </span>
        <h1 class="font-display text-3xl sm:text-4xl lg:text-[44px] font-bold tracking-tight leading-[1.12] text-[#18221D]">
          ${escapeHtml(config.h1)}
        </h1>
        <p class="font-sans text-base sm:text-lg text-[#333333] leading-relaxed">
          ${escapeHtml(config.heroSummary)}
        </p>
        <div class="flex flex-wrap items-center gap-3.5 pt-2">
          <a href="${escapeHtml(briefHref)}" class="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-full bg-[#25C079] hover:bg-[#1EAA68] text-white font-semibold text-sm transition-colors">
            <span>Order Now</span>
            <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
          </a>
          <a href="${escapeHtml(packagesHref)}" data-secondary-cta class="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-full bg-white hover:bg-[#F5F7F6] border border-[#D2DBD6] hover:border-[#E6EBE8] text-[#18221D] font-semibold text-sm transition-colors">
            <span>View Packages</span>
            <i class="fa-solid fa-box-archive text-xs text-[#25C079]" aria-hidden="true"></i>
          </a>
        </div>
      </div>
    </div>
  </section>

${renderServiceDeliverablesQuoteStrip(config)}

  <!-- ==================== SECTION 1 — CONCEPT TO PRODUCTION (MOVED ABOVE THE FOLD) ==================== -->
  <section id="proof" class="py-16 sm:py-24 bg-[#F5F7F6] text-center scroll-mt-20">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-12">
        <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#EAF8F0] border border-[#E6EBE8] text-[#18221D] font-display text-[11px] font-bold tracking-[0.12em] uppercase">
          Visual Proof
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18221D]">
          Concept Mockup to Unfolded Factory Dieline
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333]">
          See how rough visual concepts transform into precision converter-ready mechanicals.
        </p>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-10 items-start text-left">
        <figure class="space-y-3">
          <div class="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white pra-image-placeholder">
            <img src="${escapeHtml(config.proof.beforeImage)}" alt="${escapeHtml(config.proof.beforeImageAlt)}" loading="eager" decoding="async" width="900" height="500" class="w-full h-full object-contain object-center block bg-white" />
          </div>
          <figcaption>
            <h3 class="font-display text-lg font-bold text-[#18221D]">Raw 3D Concept Mockup</h3>
          </figcaption>
        </figure>

        <figure class="space-y-3">
          <div class="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white pra-image-placeholder">
            <img src="${escapeHtml(config.proof.afterImage)}" alt="${escapeHtml(config.proof.afterImageAlt)}" loading="eager" decoding="async" width="900" height="500" class="w-full h-full object-cover object-center block" />
          </div>
          <figcaption>
            <h3 class="font-display text-lg font-bold text-[#18221D]">Converter-Ready CAD Dieline</h3>
          </figcaption>
        </figure>
      </div>

      <figure class="mt-10 max-w-4xl mx-auto rounded-2xl bg-white border border-[#E6EBE8] overflow-hidden text-left">
        <div class="aspect-[4/3] w-full overflow-hidden bg-[#F8FAF9] pra-image-placeholder">
          <img src="/assets/proof/packaging-cad-layers-closeup.svg" alt="Annotated unfolded packaging CAD dieline schematic displaying Cut solid overprint path, dashed Crease fold lines, 3mm full perimeter bleed, Glue-Flap ink knockout zone, and 100% K barcode quiet zone" loading="eager" decoding="async" width="800" height="600" class="w-full h-full object-contain object-center block" />
        </div>
        <figcaption class="p-5 sm:p-6">
          <h3 class="font-display text-lg font-bold text-[#18221D]">Unfolded CAD Layer Stack: Cut, Crease, 3mm Bleed &amp; Glue-Flap Knockout</h3>
          <p class="mt-1 font-sans text-xs text-[#333333]">Non-printing technical CAD layers separated cleanly from CMYK artwork with 3mm full perimeter bleed and adhesive flap ink knockouts.</p>
        </figcaption>
      </figure>
    </div>
  </section>

  <!-- ==================== SECTION 2 — PACKAGING DIELINE DESIGN ==================== -->
  <section class="py-16 sm:py-24 bg-[#F5F7F6] text-center border-t border-[#E5E7EB]">
    <div class="max-w-4xl mx-auto px-4 sm:px-6">
      <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#EAF8F0] border border-[#E6EBE8] text-[#18221D] font-display text-[11px] font-bold tracking-[0.12em] uppercase">
        Structural Engineering
      </span>
      <h2 class="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18221D]">
        Precision CAD Dielines Built for Commercial Die-Cutters
      </h2>
      <p class="mt-3 font-sans text-base text-[#333333] max-w-2xl mx-auto leading-relaxed">
        Accurate panel folding, crisp crease lines, and verified bleed tolerances for zero converter jams.
      </p>
      <div class="mt-10 rounded-2xl overflow-hidden bg-white aspect-[4/3] max-w-3xl mx-auto pra-image-placeholder">
        <img src="/assets/proof/packaging-fold-sequence.svg" alt="Structural fold sequence schematic showing 1:1 flat CAD master, 3mm bleed safe zone, and folded carton assembly" loading="lazy" decoding="async" width="900" height="500" class="w-full h-full object-contain object-center block" />
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 3 — PACKAGING STRUCTURES ==================== -->
  <section class="py-16 sm:py-24 bg-[#F5F7F6] text-center border-t border-b border-[#E5E7EB]">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-12">
        <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#EAF8F0] border border-[#E6EBE8] text-[#18221D] font-display text-[11px] font-bold tracking-[0.12em] uppercase">
          Supported Box Styles
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18221D]">
          Custom Packaging Structures We Engineer
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333] max-w-xl mx-auto">
          From retail folding cartons to luxury magnetic rigid boxes and mailers.
        </p>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5 items-stretch">
${packagingServicesHtml}
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 4 — OUR PRODUCTION SOLUTIONS ==================== -->
  <section class="py-16 sm:py-24 bg-[#F5F7F6] text-center">
    <div class="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-12">
        <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#EAF8F0] border border-[#E6EBE8] text-[#18221D] font-display text-[11px] font-bold tracking-[0.12em] uppercase">
          Problem Solved
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18221D]">
          Eliminating Common Prepress Packaging Errors
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333]">
          Zero unglued flaps, unaligned bleed, or unreadable barcodes on press.
        </p>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-8 text-left">
        <div class="p-6 rounded-2xl bg-white border border-[#E6EBE8]">
          <div class="w-10 h-10 rounded-xl bg-[#EAF8F0] border border-[#E6EBE8] text-[#25C079] flex items-center justify-center mb-4">
            <i class="fa-solid fa-cube text-sm"></i>
          </div>
          <h3 class="font-display text-lg font-bold text-[#18221D]">Unfolded AI Mockups</h3>
          <p class="mt-2 font-sans text-sm text-[#333333] leading-relaxed">
            Flat 3D visual mockups lack mechanical cut/crease paths and converter bleed.
          </p>
        </div>

        <div class="p-6 rounded-2xl bg-white border border-[#E6EBE8]">
          <div class="w-10 h-10 rounded-xl bg-[#EAF8F0] border border-[#E6EBE8] text-[#25C079] flex items-center justify-center mb-4">
            <i class="fa-solid fa-scissors text-sm"></i>
          </div>
          <h3 class="font-display text-lg font-bold text-[#18221D]">Incorrect Glue Knockouts</h3>
          <p class="mt-2 font-sans text-sm text-[#333333] leading-relaxed">
            Ink printed on adhesive tabs causes cartons to split open on high-speed glue lines.
          </p>
        </div>

        <div class="p-6 rounded-2xl bg-white border border-[#E6EBE8]">
          <div class="w-10 h-10 rounded-xl bg-[#EAF8F0] border border-[#E6EBE8] text-[#25C079] flex items-center justify-center mb-4">
            <i class="fa-solid fa-check text-sm"></i>
          </div>
          <h3 class="font-display text-lg font-bold text-[#18221D]">Press-Ready CAD Master</h3>
          <p class="mt-2 font-sans text-sm text-[#333333] leading-relaxed">
            Locked vector layers, 3mm bleed, and clean glue flaps ready for immediate converter output.
          </p>
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 5 — OUR PREPRESS PROCESS ==================== -->
  <section class="py-16 sm:py-24 bg-[#F5F7F6] text-center border-t border-[#E5E7EB]">
    <div class="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-14">
        <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#EAF8F0] border border-[#E6EBE8] text-[#18221D] font-display text-[11px] font-bold tracking-[0.12em] uppercase">
          Workflow
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18221D]">
          How We Deliver CAD Dielines
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333]">
          Fast, precise, and verified against your factory specifications.
        </p>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6 text-left">
        <div class="p-6 rounded-2xl bg-white border border-[#E6EBE8]">
          <h3 class="font-display text-base font-bold text-[#18221D]">Upload Brief</h3>
          <p class="mt-1 font-sans text-xs sm:text-sm text-[#333333]">Submit your dimensions, dieline template, or artwork files.</p>
        </div>

        <div class="p-6 rounded-2xl bg-white border border-[#E6EBE8]">
          <h3 class="font-display text-base font-bold text-[#18221D]">Structural Audit</h3>
          <p class="mt-1 font-sans text-xs sm:text-sm text-[#333333]">Our prepress engineers check folds, bleeds, and panel geometry.</p>
        </div>

        <div class="p-6 rounded-2xl bg-white border border-[#E6EBE8]">
          <h3 class="font-display text-base font-bold text-[#18221D]">CAD Assembly</h3>
          <p class="mt-1 font-sans text-xs sm:text-sm text-[#333333]">Build locked spot layers, glue knockouts, and 3mm bleeds.</p>
        </div>

        <div class="p-6 rounded-2xl bg-white border border-[#E6EBE8]">
          <h3 class="font-display text-base font-bold text-[#18221D]">Standard Delivery</h3>
          <p class="mt-1 font-sans text-xs sm:text-sm text-[#333333]">Receive verified AI, PDF/X-1a, and EPS press files within 12 hours for standard jobs (complex timelines confirmed with quote).</p>
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 6 — WHAT YOU RECEIVE ==================== -->
  <section id="packaging-deliverables" class="py-16 sm:py-24 bg-[#1EAA68] opacity-100 text-white text-center">
    <div class="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-12">
        <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-white/15 border border-white/30 text-white font-display text-[11px] font-bold tracking-[0.12em] uppercase">
          Deliverables
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
          CAD Dieline Deliverables &amp; File Formats
        </h2>
        <p class="mt-3 font-sans text-base text-white">
          Complete production-ready file package formatted for your converter.
        </p>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6 text-left">
        <div class="p-6 rounded-2xl bg-white border border-[#E6EBE8]">
          <div class="w-10 h-10 rounded-xl bg-[#EAF8F0] border border-[#E6EBE8] text-[#25C079] flex items-center justify-center mb-3">
            <i class="fa-solid fa-file-code text-sm"></i>
          </div>
          <h3 class="font-display text-base font-bold text-[#18221D]">.AI / .EPS Master</h3>
          <p class="mt-1 font-sans text-xs sm:text-sm text-[#333333]">Editable vector file with isolated cut and crease layers.</p>
        </div>

        <div class="p-6 rounded-2xl bg-white border border-[#E6EBE8]">
          <div class="w-10 h-10 rounded-xl bg-[#EAF8F0] border border-[#E6EBE8] text-[#25C079] flex items-center justify-center mb-3">
            <i class="fa-solid fa-file-pdf text-sm"></i>
          </div>
          <h3 class="font-display text-base font-bold text-[#18221D]">PDF/X-1a Mechanical</h3>
          <p class="mt-1 font-sans text-xs sm:text-sm text-[#333333]">Standardized print-ready mechanical with crop and bleed marks.</p>
        </div>

        <div class="p-6 rounded-2xl bg-white border border-[#E6EBE8]">
          <div class="w-10 h-10 rounded-xl bg-[#EAF8F0] border border-[#E6EBE8] text-[#25C079] flex items-center justify-center mb-3">
            <i class="fa-solid fa-cube text-sm"></i>
          </div>
          <h3 class="font-display text-base font-bold text-[#18221D]">3D Box Mockup</h3>
          <p class="mt-1 font-sans text-xs sm:text-sm text-[#333333]">High-resolution rendered visual preview for client sign-off.</p>
        </div>

        <div class="p-6 rounded-2xl bg-white border border-[#E6EBE8]">
          <div class="w-10 h-10 rounded-xl bg-[#EAF8F0] border border-[#E6EBE8] text-[#25C079] flex items-center justify-center mb-3">
            <i class="fa-solid fa-shield-halved text-sm"></i>
          </div>
          <h3 class="font-display text-base font-bold text-[#18221D]">Preflight Audit Report</h3>
          <p class="mt-1 font-sans text-xs sm:text-sm text-[#333333]">Detailed checklist confirming bleed, resolution, and color profiles.</p>
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 7 — RELATED PACKAGING GUIDES ==================== -->
  <section class="py-16 sm:py-24 bg-[#F5F7F6] text-center border-t border-[#E5E7EB]">
    <div class="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-12">
        <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#EAF8F0] border border-[#E6EBE8] text-[#18221D] font-display text-[11px] font-bold tracking-[0.12em] uppercase">
          Resources
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18221D]">
          Related Packaging Guides
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333]">
          Explore expert tips on box dielines, bleed setups, and carton preflight.
        </p>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-8 text-left">
        <a href="/blog/paper-bag-dieline-setup-print-ready-guide" class="group rounded-2xl bg-white border border-[#E6EBE8] overflow-hidden flex flex-col justify-between">
          <div class="aspect-[4/3] w-full overflow-hidden shrink-0 bg-white pra-image-placeholder">
            <img src="/assets/proof/packaging-guide-dieline.svg" alt="Packaging dieline layers technical guide showing cut, crease, bleed, and glue flap rules" loading="lazy" decoding="async" width="800" height="500" class="w-full h-full object-cover object-center block" />
          </div>
          <div class="p-6 flex-1 flex flex-col justify-between">
            <div>
              <h3 class="font-display text-lg font-bold text-[#18221D]">How to Prepare CAD Dielines for Folding Cartons</h3>
              <p class="mt-2 font-sans text-sm text-[#333333]">Essential rules for bleed, folding scores, and glue-flap knockouts.</p>
            </div>
            <span class="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#18221D]">Read Guide <i class="fa-solid fa-arrow-right text-[10px]"></i></span>
          </div>
        </a>

        <a href="/blog/ai-packaging-design-print-ready-files" class="group rounded-2xl bg-white border border-[#E6EBE8] overflow-hidden flex flex-col justify-between">
          <div class="aspect-[4/3] w-full overflow-hidden shrink-0 bg-white pra-image-placeholder">
            <img src="/assets/proof/packaging-guide-rigid.svg" alt="Rigid box wrap and foil stamping prepress specification guide" loading="lazy" decoding="async" width="800" height="500" class="w-full h-full object-cover object-center block" />
          </div>
          <div class="p-6 flex-1 flex flex-col justify-between">
            <div>
              <h3 class="font-display text-lg font-bold text-[#18221D]">Rigid Box &amp; Pouch Prepress Specifications</h3>
              <p class="mt-2 font-sans text-sm text-[#333333]">Avoiding common foil stamping and lamination misregistrations.</p>
            </div>
            <span class="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#18221D]">Read Guide <i class="fa-solid fa-arrow-right text-[10px]"></i></span>
          </div>
        </a>
      </div>

      <div class="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-[#333333]">
        <span class="font-semibold text-[#18221D]">Related Workflows:</span>
        <a href="/services/manual-vector-tracing" class="underline hover:text-[#25C079]">Manual Vector Tracing</a>
        <a href="/services/color-separations" class="underline hover:text-[#25C079]">Color Separations</a>
        <a href="/about" class="underline hover:text-[#25C079]">Studio Standards</a>
        <span class="text-[#D2DBD6]" aria-hidden="true">|</span>
        <a href="https://gwg.org/" target="_blank" rel="noopener noreferrer" class="underline hover:text-[#25C079]">Ghent Workgroup PDF/X Standards</a>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 8 — FAQS ==================== -->
  <section id="service-faqs" class="py-16 sm:py-24 bg-[#F5F7F6] border-t border-[#E5E7EB] scroll-mt-20">
    <div class="max-w-[780px] mx-auto px-4 sm:px-6">
      <div class="text-center mb-12">
        <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#EAF8F0] border border-[#E6EBE8] text-[#18221D] font-display text-[11px] font-bold tracking-[0.12em] uppercase">
          FAQ
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18221D]">
          Packaging Dieline FAQs
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333]">Quick answers to common structural packaging questions.</p>
      </div>

      <div class="border border-[#E6EBE8] bg-white rounded-2xl p-4 sm:p-6" data-faq-accordion>
${faqsHtml}
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 9 — FINAL CTA ==================== -->
  <section class="py-16 sm:py-24 bg-[#F5F7F6] text-center border-t border-[#E5E7EB]">
    <div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
      <span class="inline-flex items-center justify-center px-4 py-1.5 rounded-full bg-[#EAF8F0] border border-[#E6EBE8] text-[#18221D] font-display text-xs font-bold tracking-[0.12em] uppercase">
        Get Started Today
      </span>
      <h2 class="mt-5 font-display text-3xl sm:text-4xl font-bold text-[#18221D] tracking-tight">
        Ready to Prepare Your Packaging for Production?
      </h2>
      <p class="mt-4 text-base text-[#333333] max-w-xl mx-auto leading-relaxed">
        Upload your dieline or artwork for a fixed quote &amp; scope within 1 hour. 12-hour turnaround applies to standard jobs; complex timelines are confirmed with the price.
      </p>
      <div class="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3.5">
        <a href="${escapeHtml(briefHref)}" class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-full bg-[#25C079] hover:bg-[#1EAA68] text-white font-semibold text-sm transition-colors">
          <span>Order Now</span>
          <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
        </a>
        <a href="${escapeHtml(packagesHref)}" data-secondary-cta class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-full bg-white hover:bg-[#F5F7F6] border border-[#D2DBD6] hover:border-[#E6EBE8] text-[#18221D] font-semibold text-sm transition-colors">
          <span>View Packages</span>
          <i class="fa-solid fa-box-archive text-xs text-[#25C079]" aria-hidden="true"></i>
        </a>
      </div>
      <p class="text-xs text-[#64748B] mt-5">
        Strict NDA &amp; White-Label Confidentiality · ${escapeHtml(TRUST_PAYMENT_LINE)} · Revisions within original scope included before acceptance (<a href="/terms-of-service" class="text-[#168C54] underline hover:text-[#18221D]">Terms</a>) · <!--email_off--><a href="mailto:shahbaz@PressReadyArt.com" class="text-[#168C54] underline hover:text-[#18221D]">shahbaz@PressReadyArt.com</a><!--/email_off-->
      </p>
      ${renderPaymentLogosRow('light')}
    </div>
  </section>`;

  return renderLayoutDocument({
    seoTitle: config.seoTitle,
    seoDescription: config.seoDescription,
    canonicalPath: config.path,
    ogImage: config.ogImage,
    ogType: 'website',
    jsonLd,
    mainHtml,
    hasQuickBriefOnPage: false,
    deAlternatePath: config.deAlternatePath,
    extraHeadHtml: buildHreflangHeadHtml(config, { href: '/assets/packaging/packing-design.webp', type: 'image/webp' }),
  });
}

function renderApparelArtworkPage(config: ServicePageConfig): string {
  const briefHref = `/#order-form?service=${encodeURIComponent(config.slug)}`;
  const packagesHref = '/packages';
  const jsonLd = buildServiceJsonLd(config);
  const faqsHtml = renderFaqsMarkup(config);

  const apparelServices = [
    {
      icon: 'fa-solid fa-shirt',
      title: 'Apparel Graphics & Merch Artwork',
      description:
        'Placement-ready front, back, chest, and sleeve graphics calibrated for apparel blanks and fashion collections.',
    },
    {
      icon: 'fa-solid fa-scissors',
      title: 'Sublimation & Cut-and-Sew AOP Panels',
      description:
        'Full-bleed panel artwork engineered across graded tech-pack dielines for hoodies, jerseys, and activewear.',
    },
    {
      icon: 'fa-solid fa-repeat',
      title: 'Seamless Repeat Textile Patterns',
      description:
        'Mathematically aligned straight and half-drop repeat tiles in vector and 300 DPI PSD for yardage rolls.',
    },
    {
      icon: 'fa-solid fa-table-cells-large',
      title: 'Graded Panel & Tech-Pack Alignment',
      description:
        'Consistent motif density across XS–3XL size grades with seam-allowance bleed and stitch notch verification.',
    },
    {
      icon: 'fa-solid fa-ruler-combined',
      title: 'Garment Print Zones & Sizing Setup',
      description:
        'Exact-dimension sizing for chest crests, full backs, sleeve hits, and custom printed neck labels.',
    },
    {
      icon: 'fa-solid fa-wand-magic-sparkles',
      title: 'Apparel Vector & Vintage Halftone Prep',
      description:
        'Vector streetwear graphics, hand-drawn typography, and breathable distressed halftones engineered for garment decorators.',
    },
  ];

  // Single card-based section allowed on this page (1 of 1)
  const apparelServicesHtml = apparelServices
    .map(
      (item) => `        <article class="rounded-2xl bg-white border border-[#E6EBE8] p-6 text-center flex flex-col items-center">
          <span class="w-12 h-12 rounded-xl bg-[#EAF8F0] border border-[#E6EBE8] text-[#25C079] flex items-center justify-center mb-4 shrink-0" aria-hidden="true">
            <i class="${escapeHtml(item.icon)} text-base"></i>
          </span>
          <h3 class="font-display text-lg font-bold text-[#18221D] leading-snug">
            ${escapeHtml(item.title)}
          </h3>
          <p class="mt-2.5 font-sans text-sm text-[#333333] leading-relaxed">
            ${escapeHtml(item.description)}
          </p>
        </article>`
    )
    .join('\n');

  const mainHtml = `  <!-- ==================== HERO (1600x500 Background Banner) — 100% LOCKED ==================== -->
  <section class="relative w-full max-w-[1600px] mx-auto h-[500px] overflow-hidden flex items-center">
    <div class="absolute inset-0 w-full h-full z-0 overflow-hidden bg-[#F5F7F6]">
      <picture class="block w-full h-full">
        <img src="/assets/apparel/POD%20Press.webp" alt="Production-ready apparel graphics, seamless repeat textile patterns, and graded cut-and-sew AOP garment panel artwork" loading="eager" fetchpriority="high" decoding="async" width="1600" height="500" class="w-full h-full object-cover object-right block" />
      </picture>
      <div class="absolute inset-0 bg-gradient-to-r from-[#F5F7F6]/90 via-[#F5F7F6]/65 to-transparent lg:hidden pointer-events-none" aria-hidden="true"></div>
    </div>

    <div class="relative z-10 max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 w-full text-left">
      <div class="max-w-2xl space-y-4">
${renderServiceBreadcrumb(config)}
        <span class="inline-flex items-center justify-center px-4 py-1.5 rounded-full bg-[#EAF8F0] border border-[#E6EBE8] text-[#18221D] font-display text-xs font-bold tracking-[0.12em] uppercase">
          ${escapeHtml(config.eyebrow)}
        </span>
        <h1 class="font-display text-3xl sm:text-4xl lg:text-[44px] font-bold tracking-tight leading-[1.12] text-[#18221D]">
          ${escapeHtml(config.h1)}
        </h1>
        <p class="font-sans text-base sm:text-lg text-[#333333] leading-relaxed">
          ${escapeHtml(config.heroSummary)}
        </p>
        <div class="flex flex-wrap items-center gap-3.5 pt-2">
          <a href="${escapeHtml(briefHref)}" class="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-full bg-[#25C079] hover:bg-[#1EAA68] text-white font-semibold text-sm transition-colors">
            <span>Order Now</span>
            <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
          </a>
          <a href="${escapeHtml(packagesHref)}" data-secondary-cta class="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-full bg-white hover:bg-[#F5F7F6] border border-[#D2DBD6] hover:border-[#E6EBE8] text-[#18221D] font-semibold text-sm transition-colors">
            <span>Start a Monthly Plan</span>
            <i class="fa-solid fa-box-archive text-xs text-[#25C079]" aria-hidden="true"></i>
          </a>
        </div>
      </div>
    </div>
  </section>

${renderServiceDeliverablesQuoteStrip(config)}

  <!-- ==================== SECTION 1 — BEFORE & AFTER TILE SEAM PROOF (MOVED ABOVE THE FOLD) ==================== -->
  <section id="proof" class="py-14 sm:py-20 bg-[#F5F7F6] text-center border-t border-[#E5E7EB] scroll-mt-20">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-10 text-center">
        <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#EAF8F0] border border-[#E6EBE8] text-[#18221D] font-display text-[11px] font-bold tracking-[0.12em] uppercase">
          3×3 Repeat &amp; Panel Inspection
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18221D] leading-[1.15]">
          Before &amp; After: Tile Seam &amp; Garment Panel Alignment
        </h2>
        <p class="mt-3.5 font-sans text-base text-[#68736D] leading-relaxed max-w-2xl mx-auto">
          See the difference between an unaligned repeat tile with visible seam lines and a mathematically verified seamless AOP master.
        </p>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start text-left">
        <figure class="space-y-3">
          <figcaption class="font-display text-lg font-bold text-[#18221D]">
            Unaligned Repeat Tile (Before Prep)
          </figcaption>
          <div class="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white pra-image-placeholder">
            <img src="/assets/proof/apparel-tile-seam-before.svg" alt="Before prepress comparison showing an unaligned textile repeat tile with 1 to 2 pixel visible seam striping and clipped motifs across a 3x3 grid" loading="eager" decoding="async" width="800" height="600" class="w-full h-full object-cover object-center block" />
          </div>
          <ul class="space-y-2 text-sm text-[#68736D]">
            <li class="flex items-start gap-2.5"><i class="fa-solid fa-circle-minus text-[#68736D] mt-1 shrink-0" aria-hidden="true"></i><span>1–2px tile edge mismatches create visible striping across fabric yardage</span></li>
            <li class="flex items-start gap-2.5"><i class="fa-solid fa-circle-minus text-[#68736D] mt-1 shrink-0" aria-hidden="true"></i><span>Scale drift across graded sleeves, collars, and torso seams clips key motifs</span></li>
          </ul>
        </figure>

        <figure class="space-y-3">
          <figcaption class="font-display text-lg font-bold text-[#18221D]">
            Seamless 3×3 Verified AOP Master (After Prep)
          </figcaption>
          <div class="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white pra-image-placeholder">
            <img src="/assets/proof/apparel-3x3-seam-and-aop-panels.svg" alt="After prepress proof showing a mathematically verified 3x3 seamless repeat textile pattern grid with zero seam drift and matched garment panel alignment" loading="eager" decoding="async" width="800" height="600" class="w-full h-full object-cover object-center block" />
          </div>
          <ul class="space-y-2 text-sm text-[#18221D]">
            <li class="flex items-start gap-2.5"><i class="fa-solid fa-check text-[#25C079] mt-1 shrink-0" aria-hidden="true"></i><span>Mathematically wrapped straight-block and half-drop tiles verified across 3×3 grids</span></li>
            <li class="flex items-start gap-2.5"><i class="fa-solid fa-check text-[#25C079] mt-1 shrink-0" aria-hidden="true"></i><span>Graded XS–3XL cut-and-sew PDFs with full seam-allowance bleed and vector swatches</span></li>
          </ul>
        </figure>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 2 — APPAREL ARTWORK CAPABILITIES ==================== -->
  <section class="py-14 sm:py-20 bg-[#F5F7F6] text-center border-t border-[#E5E7EB]">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-12 text-center">
        <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#EAF8F0] border border-[#E6EBE8] text-[#18221D] font-display text-[11px] font-bold tracking-[0.12em] uppercase">
          Production Capabilities
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18221D] leading-[1.15]">
          Apparel Artwork &amp; Textile Capabilities
        </h2>
        <p class="mt-3.5 font-sans text-base text-[#333333] leading-relaxed max-w-2xl mx-auto">
          Engineered garment graphics, seamless repeat patterns, and graded cut-and-sew AOP panels built for commercial apparel production.
        </p>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
${apparelServicesHtml}
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 3 — GARMENT LAYOUTS & ARTWORK COMPARISONS ==================== -->
  <section class="py-14 sm:py-20 bg-[#F5F7F6] text-center border-t border-[#E6EBE8]">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-12 text-center">
        <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#EAF8F0] border border-[#E6EBE8] text-[#18221D] font-display text-[11px] font-bold tracking-[0.12em] uppercase">
          Print Zones &amp; Proof Inspection
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18221D] leading-[1.15]">
          Engineered for Seamless Repeats &amp; Exact Garment Panel Alignment
        </h2>
        <p class="mt-3.5 font-sans text-base text-[#68736D] leading-relaxed max-w-2xl mx-auto">
          Mathematically verified 3×3 repeat tiles and graded cut-and-sew seam allowances keep every garment batch consistent across yardage and panel joins.
        </p>
      </div>

      <!-- Garment Print Zones & Seamless Pattern Continuity -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch text-left">
        <figure class="rounded-2xl bg-white border border-[#E6EBE8] overflow-hidden flex flex-col text-left">
          <div class="aspect-[4/3] w-full overflow-hidden shrink-0 bg-white pra-image-placeholder">
            <img src="/assets/proof/apparel-garment-placement.svg" alt="Garment print placement specification sheet showing chest, full front, sleeve, and neck label 300 DPI zones" loading="lazy" decoding="async" width="1200" height="896" class="w-full h-full object-cover object-center block" />
          </div>
          <figcaption class="p-5 sm:p-6">
            <h3 class="font-display text-xl font-bold text-[#18221D]">
              Calibrated Garment Placement &amp; Line Specs
            </h3>
            <p class="mt-2 font-sans text-sm text-[#68736D] leading-relaxed">
              Exact 300 DPI sRGB dimensions across chest (3.5"–4"), full back (12"×16"), sleeve, and 2.5" neck labels with 0.5mm minimum line weight.
            </p>
          </figcaption>
        </figure>

        <figure class="rounded-2xl bg-white border border-[#E6EBE8] overflow-hidden flex flex-col text-left">
          <div class="aspect-[4/3] w-full overflow-hidden shrink-0 bg-[#F5F7F6] pra-image-placeholder">
            <img src="/assets/proof/apparel-aop-panel-alignment.svg" alt="Graded XS to 3XL cut-and-sew all-over-print garment panel alignment schematic showing front torso, back torso, left and right sleeve templates, collar band, stitch notches, and 10mm seam-allowance bleed" loading="lazy" decoding="async" width="800" height="600" class="w-full h-full object-cover object-center block" />
          </div>
          <figcaption class="p-5 sm:p-6">
            <h3 class="font-display text-xl font-bold text-[#18221D]">
              Graded Cut-and-Sew AOP Panel Continuity
            </h3>
            <p class="mt-2 font-sans text-sm text-[#68736D] leading-relaxed">
              Pattern motifs mapped cleanly across front, back, collar, and sleeve templates with full seam-allowance bleed.
            </p>
          </figcaption>
        </figure>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 4 — APPAREL PRODUCTION SOLUTIONS ==================== -->
  <section class="py-14 sm:py-20 bg-white text-center border-t border-[#E6EBE8]">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-12 text-center">
        <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#EAF8F0] border border-[#E6EBE8] text-[#18221D] font-display text-[11px] font-bold tracking-[0.12em] uppercase">
          Built-In Quality Checks
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18221D] leading-[1.15]">
          Apparel Repeat, Seam &amp; Size-Grade Quality Checks
        </h2>
        <p class="mt-3.5 font-sans text-base text-[#68736D] leading-relaxed max-w-2xl mx-auto">
          Four simple pre-press checks included on every order so your files print smoothly the first time.
        </p>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
        <div class="rounded-2xl bg-[#F5F7F6] border border-[#E6EBE8] p-6 text-left flex flex-col justify-between">
          <div>
            <div class="flex items-center gap-4 mb-5">
              <div class="w-16 h-16 rounded-xl bg-white border border-[#E6EBE8] p-2 grid grid-cols-3 gap-1 shrink-0" aria-hidden="true">
                <span class="rounded-[3px] bg-[#EAF8F0] border border-[#25C079]/40"></span>
                <span class="rounded-[3px] bg-[#25C079]/25"></span>
                <span class="rounded-[3px] bg-[#EAF8F0] border border-[#25C079]/40"></span>
                <span class="rounded-[3px] bg-[#25C079]/25"></span>
                <span class="rounded-[3px] bg-[#25C079]"></span>
                <span class="rounded-[3px] bg-[#25C079]/25"></span>
                <span class="rounded-[3px] bg-[#EAF8F0] border border-[#25C079]/40"></span>
                <span class="rounded-[3px] bg-[#25C079]/25"></span>
                <span class="rounded-[3px] bg-[#EAF8F0] border border-[#25C079]/40"></span>
              </div>
              <div>
                <span class="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#25C079]">
                  <i class="fa-solid fa-table-cells text-[11px]" aria-hidden="true"></i> Pattern Check
                </span>
                <h3 class="mt-1 font-display text-lg font-bold text-[#18221D]">Seamless 3×3 Repeat Tiles</h3>
              </div>
            </div>
            <p class="font-sans text-sm text-[#68736D] leading-relaxed">
              Every textile pattern is previewed on a 3×3 offset grid so prints flow smoothly edge-to-edge across fabric rolls.
            </p>
          </div>
          <div class="mt-5 pt-4 border-t border-[#E6EBE8] flex items-center justify-between gap-3">
            <span class="inline-flex items-center gap-1.5 text-xs font-semibold text-[#18221D]">
              <i class="fa-solid fa-circle-check text-[#25C079]" aria-hidden="true"></i> Smooth Yardage Alignment
            </span>
            <span class="px-2.5 py-1 rounded-md bg-white border border-[#E6EBE8] text-[11px] font-semibold text-[#68736D]">3×3 Grid</span>
          </div>
        </div>

        <div class="rounded-2xl bg-[#F5F7F6] border border-[#E6EBE8] p-6 text-left flex flex-col justify-between">
          <div>
            <div class="flex items-center gap-4 mb-5">
              <div class="w-16 h-16 rounded-xl bg-[#18221D] border border-[#E6EBE8] p-2 flex items-center justify-center shrink-0" aria-hidden="true">
                <span class="w-9 h-9 rounded-lg border-2 border-[#25C079] bg-white/10 flex items-center justify-center">
                  <i class="fa-solid fa-wand-magic-sparkles text-sm text-[#25C079]"></i>
                </span>
              </div>
              <div>
                <span class="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#25C079]">
                  <i class="fa-solid fa-magnifying-glass text-[11px]" aria-hidden="true"></i> Seam Check
                </span>
                <h3 class="mt-1 font-display text-lg font-bold text-[#18221D]">Motif Continuity Across Seams</h3>
              </div>
            </div>
            <p class="font-sans text-sm text-[#68736D] leading-relaxed">
              Pattern repeats are matched visually across front, back, collar, and sleeve stitch joins so stripes and motifs flow cleanly across garments.
            </p>
          </div>
          <div class="mt-5 pt-4 border-t border-[#E6EBE8] flex items-center justify-between gap-3">
            <span class="inline-flex items-center gap-1.5 text-xs font-semibold text-[#18221D]">
              <i class="fa-solid fa-circle-check text-[#25C079]" aria-hidden="true"></i> Aligned Stitch Joins
            </span>
            <span class="px-2.5 py-1 rounded-md bg-white border border-[#E6EBE8] text-[11px] font-semibold text-[#68736D]">Panel Match</span>
          </div>
        </div>

        <div class="rounded-2xl bg-[#F5F7F6] border border-[#E6EBE8] p-6 text-left flex flex-col justify-between">
          <div>
            <div class="flex items-center gap-4 mb-5">
              <div class="w-16 h-16 rounded-xl bg-white border border-[#E6EBE8] p-2 flex items-center justify-center shrink-0" aria-hidden="true">
                <span class="w-full h-full rounded-md border border-dashed border-[#68736D]/60 p-1.5 flex items-center justify-center">
                  <span class="w-full h-full rounded-[3px] bg-[#EAF8F0] border border-[#25C079] flex items-center justify-center">
                    <i class="fa-solid fa-scissors text-[11px] text-[#25C079]"></i>
                  </span>
                </span>
              </div>
              <div>
                <span class="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#25C079]">
                  <i class="fa-solid fa-ruler-combined text-[11px]" aria-hidden="true"></i> Fit Check
                </span>
                <h3 class="mt-1 font-display text-lg font-bold text-[#18221D]">Accurate Cut-and-Sew Bleed</h3>
              </div>
            </div>
            <p class="font-sans text-sm text-[#68736D] leading-relaxed">
              Full-bleed designs extend cleanly past collar, sleeve, and stitch lines to match your factory tech pack across every size.
            </p>
          </div>
          <div class="mt-5 pt-4 border-t border-[#E6EBE8] flex items-center justify-between gap-3">
            <span class="inline-flex items-center gap-1.5 text-xs font-semibold text-[#18221D]">
              <i class="fa-solid fa-circle-check text-[#25C079]" aria-hidden="true"></i> Graded Seam Allowance
            </span>
            <span class="px-2.5 py-1 rounded-md bg-white border border-[#E6EBE8] text-[11px] font-semibold text-[#68736D]">Tech-Pack Fit</span>
          </div>
        </div>

        <div class="rounded-2xl bg-[#F5F7F6] border border-[#E6EBE8] p-6 text-left flex flex-col justify-between">
          <div>
            <div class="flex items-center gap-4 mb-5">
              <div class="w-16 h-16 rounded-xl bg-white border border-[#E6EBE8] p-2 flex flex-col gap-1 justify-center shrink-0" aria-hidden="true">
                <div class="flex gap-1 h-5">
                  <span class="flex-[2] rounded-[3px] bg-[#25C079]"></span>
                  <span class="flex-1 rounded-[3px] bg-[#EAF8F0] border border-[#25C079]/50"></span>
                </div>
                <div class="flex gap-1 h-4">
                  <span class="flex-1 rounded-[3px] bg-[#25C079]/30"></span>
                  <span class="flex-1 rounded-[3px] bg-[#EAF8F0] border border-[#25C079]/50"></span>
                  <span class="flex-1 rounded-[3px] bg-[#25C079]/60"></span>
                </div>
              </div>
              <div>
                <span class="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#25C079]">
                  <i class="fa-solid fa-layer-group text-[11px]" aria-hidden="true"></i> Scale Check
                </span>
                <h3 class="mt-1 font-display text-lg font-bold text-[#18221D]">Graded Size Scale Locking</h3>
              </div>
            </div>
            <p class="font-sans text-sm text-[#68736D] leading-relaxed">
              Artwork density and proportions are locked independently across XS–3XL size grades to eliminate unwanted stretching or scale drift.
            </p>
          </div>
          <div class="mt-5 pt-4 border-t border-[#E6EBE8] flex items-center justify-between gap-3">
            <span class="inline-flex items-center gap-1.5 text-xs font-semibold text-[#18221D]">
              <i class="fa-solid fa-circle-check text-[#25C079]" aria-hidden="true"></i> Zero Scale Drift
            </span>
            <span class="px-2.5 py-1 rounded-md bg-white border border-[#E6EBE8] text-[11px] font-semibold text-[#68736D]">XS–3XL Grades</span>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 4 — PRODUCTION-READY FILES & DELIVERABLES ==================== -->
  <section class="py-14 sm:py-20 bg-[#F5F7F6] text-center border-t border-[#E5E7EB]">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-12 text-center">
        <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#EAF8F0] border border-[#E6EBE8] text-[#18221D] font-display text-[11px] font-bold tracking-[0.12em] uppercase">
          Factory Deliverables
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18221D] leading-[1.15]">
          Production-Ready Files &amp; Prepress Deliverables
        </h2>
        <p class="mt-3.5 font-sans text-base text-[#333333] leading-relaxed max-w-2xl mx-auto">
          Layered vector masters, high-resolution tiles, and press-verified outputs formatted for apparel mills and print shops.
        </p>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch text-left">
        <!-- Tile & Fabric Yardage Repeat Visual Preview -->
        <div class="rounded-2xl bg-white border border-[#E6EBE8] overflow-hidden flex flex-col items-center text-center">
          <div class="aspect-[4/3] w-full overflow-hidden bg-white pra-image-placeholder">
            <img src="/assets/proof/apparel-colorway-repeat.svg" alt="Seamless textile repeat colorway proofing sheet across pine, terracotta, and slate blue palettes" loading="lazy" decoding="async" width="1200" height="800" class="w-full h-full object-cover object-center block" />
          </div>
          <div class="p-5 sm:p-6 text-center">
            <h3 class="font-display text-lg font-bold text-[#18221D]">Seamless Repeat &amp; Fabric Yardage</h3>
            <p class="mt-2 font-sans text-sm text-[#333333] leading-relaxed max-w-md mx-auto">
              Full-bleed straight-block and half-drop repeat swatches calibrated for fabric rolls and AOP cut-and-sew panels.
            </p>
          </div>
        </div>

        <!-- Master Formats & Prepress QC Checklist -->
        <div class="rounded-2xl bg-white border border-[#E6EBE8] p-6 sm:p-8 flex flex-col justify-between text-left">
          <div>
            <h3 class="font-display text-lg font-bold text-[#18221D] mb-4 text-center sm:text-left">
              Production File Formats
            </h3>
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
              <div class="rounded-xl bg-[#F5F7F6] border border-[#E6EBE8] p-3 text-center">
                <span class="font-display text-sm font-bold text-[#18221D] block">.AI</span>
                <span class="text-[11px] text-[#333333] block mt-0.5">Vector &amp; Live Swatches</span>
              </div>
              <div class="rounded-xl bg-[#F5F7F6] border border-[#E6EBE8] p-3 text-center">
                <span class="font-display text-sm font-bold text-[#18221D] block">.EPS</span>
                <span class="text-[11px] text-[#333333] block mt-0.5">Commercial Master</span>
              </div>
              <div class="rounded-xl bg-[#F5F7F6] border border-[#E6EBE8] p-3 text-center">
                <span class="font-display text-sm font-bold text-[#18221D] block">.SVG</span>
                <span class="text-[11px] text-[#333333] block mt-0.5">Scalable Asset</span>
              </div>
              <div class="rounded-xl bg-[#F5F7F6] border border-[#E6EBE8] p-3 text-center">
                <span class="font-display text-sm font-bold text-[#18221D] block">.PDF</span>
                <span class="text-[11px] text-[#333333] block mt-0.5">Graded AOP Panels</span>
              </div>
              <div class="rounded-xl bg-[#F5F7F6] border border-[#E6EBE8] p-3 text-center">
                <span class="font-display text-sm font-bold text-[#18221D] block">.PNG</span>
                <span class="text-[11px] text-[#333333] block mt-0.5">300 DPI Repeat Tile</span>
              </div>
            </div>

            <h3 class="font-display text-lg font-bold text-[#18221D] mb-3 text-center sm:text-left">
              Prepress Quality Checklist
            </h3>
            <ul class="space-y-2.5 text-xs sm:text-sm text-[#333333]">
              <li class="flex items-start gap-2.5">
                <i class="fa-solid fa-circle-check text-[#25C079] mt-0.5 shrink-0" aria-hidden="true"></i>
                <span>Exact print zones scaled to target garment blanks (chest, back, sleeve, neck).</span>
              </li>
              <li class="flex items-start gap-2.5">
                <i class="fa-solid fa-circle-check text-[#25C079] mt-0.5 shrink-0" aria-hidden="true"></i>
                <span>Seamless repeat integrity verified across live 3×3 offset tiling grids.</span>
              </li>
              <li class="flex items-start gap-2.5">
                <i class="fa-solid fa-circle-check text-[#25C079] mt-0.5 shrink-0" aria-hidden="true"></i>
                <span>Consistent motif scale and directional flow verified across XS–3XL garment panels.</span>
              </li>
              <li class="flex items-start gap-2.5">
                <i class="fa-solid fa-circle-check text-[#25C079] mt-0.5 shrink-0" aria-hidden="true"></i>
                <span>Color calibrated for dye-sublimation profiles and rotary textile yardage production.</span>
              </li>
            </ul>
          </div>

          <div class="mt-6 pt-5 border-t border-[#E6EBE8] flex flex-wrap items-center justify-between gap-3 text-xs text-[#18221D]">
            <span class="font-semibold">Related Workflows:</span>
            <div class="flex flex-wrap items-center gap-3">
              <a href="/services/manual-vector-tracing" class="underline hover:text-[#25C079]">Manual Vector Tracing</a>
              <a href="/services/color-separations" class="underline hover:text-[#25C079]">Color Separations</a>
              <a href="/services/pod-prepress-vector-design" class="underline hover:text-[#25C079]">POD Prepress</a>
              <a href="/blog/prepress-and-vector-design-service-for-pod-sellers" class="underline hover:text-[#25C079]">POD Prepress Checklist</a>
              <a href="/about" class="underline hover:text-[#25C079]">Studio Standards</a>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 5 — FAQS ==================== -->
  <section id="service-faqs" class="py-14 sm:py-20 bg-[#F5F7F6] border-t border-[#E5E7EB] scroll-mt-20">
    <div class="max-w-[780px] mx-auto px-4 sm:px-6">
      <div class="text-center mb-10">
        <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#EAF8F0] border border-[#E6EBE8] text-[#18221D] font-display text-[11px] font-bold tracking-[0.12em] uppercase">
          Apparel &amp; Textile FAQs
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18221D]">
          Apparel Artwork &amp; Seamless Pattern FAQs
        </h2>
        <p class="mt-3.5 font-sans text-base text-[#333333] leading-relaxed max-w-xl mx-auto">
          Quick answers on seamless repeat tile seams, scale drift across graded AOP panels, and cut-and-sew garment placement.
        </p>
      </div>

      <div class="border border-[#E6EBE8] bg-white rounded-2xl p-4 sm:p-6" data-faq-accordion>
${faqsHtml}
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 6 — FINAL CTA ==================== -->
  <section class="py-16 sm:py-20 bg-[#F5F7F6] text-center border-t border-[#E5E7EB]">
    <div class="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
      <span class="inline-flex items-center justify-center px-4 py-1.5 rounded-full bg-[#EAF8F0] border border-[#E6EBE8] text-[#18221D] font-display text-xs font-bold tracking-[0.12em] uppercase">
        Apparel &amp; Textile Prepress Studio
      </span>
      <h2 class="mt-5 font-display text-3xl sm:text-4xl font-bold text-[#18221D] tracking-tight">
        Ready to Prepare Your Next Apparel or Textile Collection?
      </h2>
      <p class="mt-4 text-base text-[#333333] max-w-xl mx-auto leading-relaxed">
        Fixed quote &amp; scope within 1 hour. 12-hour turnaround applies to standard jobs; complex timelines are confirmed with the price. Submit your garment templates, seamless pattern specs, or cut-and-sew AOP panel brief for press-ready deliverables.
      </p>
      <div class="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3.5">
        <a href="${escapeHtml(briefHref)}" class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-full bg-[#25C079] hover:bg-[#1EAA68] text-white font-semibold text-sm transition-colors">
          <span>Order Now</span>
          <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
        </a>
        <a href="${escapeHtml(packagesHref)}" data-secondary-cta class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-full bg-white hover:bg-[#F5F7F6] border border-[#D2DBD6] hover:border-[#E6EBE8] text-[#18221D] font-semibold text-sm transition-colors">
          <span>Start a Monthly Plan</span>
          <i class="fa-solid fa-box-archive text-xs text-[#25C079]" aria-hidden="true"></i>
        </a>
      </div>
      <p class="text-xs text-[#333333] mt-5">
        Strict NDA &amp; White-Label Confidentiality · ${escapeHtml(TRUST_PAYMENT_LINE)} · Revisions within original scope included before acceptance (<a href="/terms-of-service" class="text-[#168C54] underline hover:text-[#18221D]">Terms</a>) · <!--email_off--><a href="mailto:shahbaz@PressReadyArt.com" class="text-[#168C54] underline hover:text-[#18221D]">shahbaz@PressReadyArt.com</a><!--/email_off-->
      </p>
      ${renderPaymentLogosRow('light')}
    </div>
  </section>`;

  return renderLayoutDocument({
    seoTitle: config.seoTitle,
    seoDescription: config.seoDescription,
    canonicalPath: config.path,
    ogImage: config.ogImage,
    ogType: 'website',
    jsonLd,
    mainHtml,
    hasQuickBriefOnPage: false,
    deAlternatePath: config.deAlternatePath,
    extraHeadHtml: buildHreflangHeadHtml(config, { href: '/assets/apparel/POD%20Press.webp', type: 'image/webp' }),
  });
}

function renderPodPrepressPage(config: ServicePageConfig): string {
  const briefHref = `/#order-form?service=${encodeURIComponent(config.slug)}`;
  const packagesHref = '/packages';
  const jsonLd = buildServiceJsonLd(config);
  const faqsHtml = renderFaqsMarkup(config);
  const { proof } = config;

  const podServices = [
    {
      icon: 'fa-solid fa-wand-magic-sparkles',
      title: 'DTF White Halo Removal & Alpha Cleanup',
      description:
        '400% zoom edge choke stripping semi-transparent fringes and chalky white adhesive borders on dark shirts.',
    },
    {
      icon: 'fa-solid fa-table-cells-large',
      title: '22-Inch DTF Gang Sheet Layouts',
      description:
        'High-density 22"×24" to 22"×120" transfer roll nesting with uniform 0.25" cut spacing to eliminate film waste.',
    },
    {
      icon: 'fa-solid fa-file-image',
      title: '300 DPI Transparent PNG Exports',
      description:
        'Halo-free transparent PNGs formatted to Printify, Printful, Etsy, and Merch by Amazon physical dimensions.',
    },
    {
      icon: 'fa-solid fa-cubes',
      title: 'Multi-SKU Ratio Adaptation',
      description:
        'Proportioned safe zones and bleed margins tailored across tees, drinkware wraps, phone cases, and wall art.',
    },
    {
      icon: 'fa-solid fa-shirt',
      title: 'Dark & Light Colorway Variants',
      description:
        'Matched high-contrast light-ink and dark-ink transparent files organized cleanly by garment colorway.',
    },
    {
      icon: 'fa-solid fa-layer-group',
      title: 'Inside Neck Labels & Vector Ownership',
      description:
        'Compliant 2.5" neck tags plus editable .AI, .EPS, and .SVG masters for scaling from POD to wholesale.',
    },
  ];

  // Single card-based section allowed on this page (1 of 1)
  const podServicesHtml = podServices
    .map(
      (item) => `        <article class="rounded-2xl bg-white border border-[#E6EBE8] p-6 text-center flex flex-col items-center">
          <span class="w-12 h-12 rounded-xl bg-[#EAF8F0] border border-[#E6EBE8] text-[#25C079] flex items-center justify-center mb-4 shrink-0" aria-hidden="true">
            <i class="${escapeHtml(item.icon)} text-base"></i>
          </span>
          <h3 class="font-display text-lg font-bold text-[#18221D] leading-snug">
            ${escapeHtml(item.title)}
          </h3>
          <p class="mt-2.5 font-sans text-sm text-[#333333] leading-relaxed">
            ${escapeHtml(item.description)}
          </p>
        </article>`
    )
    .join('\n');

  const mainHtml = `  <!-- ==================== HERO (1600x500 Background Banner) — 100% LOCKED ==================== -->
  <section class="relative w-full max-w-[1600px] mx-auto h-[500px] overflow-hidden flex items-center">
    <div class="absolute inset-0 w-full h-full z-0 overflow-hidden bg-[#F5F7F6]">
      <picture class="block w-full h-full">
        <img src="/assets/apparel/pod-prepress-hero.webp" alt="Print-on-Demand tiger DTF t-shirt print, 22-inch gang sheet roll, and transparent background artwork on studio laptop" loading="eager" fetchpriority="high" decoding="async" width="1600" height="500" class="w-full h-full object-cover object-right block" />
      </picture>
      <div class="absolute inset-0 bg-gradient-to-r from-[#F5F7F6]/90 via-[#F5F7F6]/65 to-transparent lg:hidden pointer-events-none" aria-hidden="true"></div>
    </div>

    <div class="relative z-10 max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 w-full text-left">
      <div class="max-w-2xl space-y-4">
${renderServiceBreadcrumb(config)}
        <span class="inline-flex items-center justify-center px-4 py-1.5 rounded-full bg-[#EAF8F0] border border-[#E6EBE8] text-[#18221D] font-display text-xs font-bold tracking-[0.12em] uppercase">
          ${escapeHtml(config.eyebrow)}
        </span>
        <h1 class="font-display text-3xl sm:text-4xl lg:text-[44px] font-bold tracking-tight leading-[1.12] text-[#18221D]">
          ${escapeHtml(config.h1)}
        </h1>
        <p class="font-sans text-base sm:text-lg text-[#333333] leading-relaxed">
          ${escapeHtml(config.heroSummary)}
        </p>
        <div class="flex flex-wrap items-center gap-3.5 pt-2">
          <a href="${escapeHtml(briefHref)}" class="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-full bg-[#25C079] hover:bg-[#1EAA68] text-white font-semibold text-sm transition-colors">
            <span>Order Now</span>
            <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
          </a>
          <a href="${escapeHtml(packagesHref)}" data-secondary-cta class="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-full bg-white hover:bg-[#F5F7F6] border border-[#D2DBD6] hover:border-[#E6EBE8] text-[#18221D] font-semibold text-sm transition-colors">
            <span>Start a Monthly Plan</span>
            <i class="fa-solid fa-box-archive text-xs text-[#25C079]" aria-hidden="true"></i>
          </a>
        </div>
      </div>
    </div>
  </section>

${renderServiceDeliverablesQuoteStrip(config)}

  <!-- ==================== SECTION 1 — BEFORE & AFTER POD ARTWORK PREPRESS PROOF (MOVED ABOVE THE FOLD) ==================== -->
  <section id="proof" class="py-14 sm:py-20 bg-[#F5F7F6] text-center border-t border-[#E5E7EB] scroll-mt-20">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-10 text-center">
        <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#EAF8F0] border border-[#E6EBE8] text-[#18221D] font-display text-[11px] font-bold tracking-[0.12em] uppercase">
          Prepress Proof Inspection
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18221D] leading-[1.15]">
          Before &amp; After POD Artwork Prepress Proof
        </h2>
        <p class="mt-3.5 font-sans text-base text-[#333333] leading-relaxed max-w-2xl mx-auto">
          Compare raw raster drafts against our razor-sharp 300 DPI vector masters ready for automated print fulfillment and DTF transfer runs.
        </p>
      </div>

      <!-- Proof Comparison Slider -->
      <figure class="max-w-4xl mx-auto mb-14">
        <div class="pra-before-after rounded-2xl overflow-hidden bg-white" data-before-after-slider style="--pra-compare-position: 50%">
          <img src="${escapeHtml(proof.afterImage)}" alt="${escapeHtml(proof.afterImageAlt)}" loading="eager" decoding="async" width="795" height="488" class="pra-before-after__image pra-before-after__image--after" />
          <div class="pra-before-after__before">
            <img src="${escapeHtml(proof.beforeImage)}" alt="${escapeHtml(proof.beforeImageAlt)}" loading="eager" decoding="async" width="795" height="488" class="pra-before-after__image pra-before-after__image--before" />
          </div>
          <button type="button" class="pra-before-after__handle" role="slider" aria-label="Compare before raster and after clean vector proof" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50" aria-valuetext="50 percent before, 50 percent after">
            <span class="pra-before-after__arrows" aria-hidden="true">
              <i class="fa-solid fa-chevron-left"></i>
              <i class="fa-solid fa-chevron-right"></i>
            </span>
          </button>
        </div>
        <figcaption class="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-left">
          <div class="rounded-xl bg-white p-4 border border-[#E6EBE8]">
            <p class="font-display text-sm font-bold text-[#18221D]">Before: Raw Raster or AI Draft</p>
            <p class="mt-1 font-sans text-xs text-[#333333]">Low resolution, fuzzy alpha halo, and warped lettering unsuited for print.</p>
          </div>
          <div class="rounded-xl bg-white p-4 border border-[#E6EBE8]">
            <p class="font-display text-sm font-bold text-[#18221D]">After: 300 DPI Vector Master</p>
            <p class="mt-1 font-sans text-xs text-[#333333]">100% hard-alpha edge, crisp typography, and full editable vector ownership.</p>
          </div>
        </figcaption>
      </figure>

      <!-- Multi-SKU Sizing & Alpha Inspection Photography -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch text-left">
        <figure class="rounded-2xl bg-white border border-[#E6EBE8] overflow-hidden flex flex-col text-left">
          <div class="aspect-[4/3] w-full overflow-hidden shrink-0 bg-white pra-image-placeholder">
            <img src="/assets/apparel/dtf-gang-sheet-roll.webp" alt="High-density 22-inch DTF gang sheet transfer film roll arranged with uniform cut margins on studio prep table" loading="lazy" decoding="async" width="1200" height="896" class="w-full h-full object-cover object-center block" referrerPolicy="no-referrer" />
          </div>
          <figcaption class="p-5 sm:p-6">
            <h3 class="font-display text-xl font-bold text-[#18221D]">
              22-Inch DTF Gang Sheet Nesting &amp; Multi-SKU Prep
            </h3>
            <p class="mt-2 font-sans text-sm text-[#333333] leading-relaxed">
              Calibrated aspect ratios for 4500×5400 tees, 11oz/15oz ceramic mugs, framed wall posters, and nested 22" DTF rolls with 0.25" cut margins.
            </p>
          </figcaption>
        </figure>

        <figure class="rounded-2xl bg-white border border-[#E6EBE8] overflow-hidden flex flex-col text-left">
          <div class="aspect-[4/3] w-full overflow-hidden shrink-0 bg-white pra-image-placeholder">
            <img src="/assets/proof/pod-alpha-edge-400x.svg" alt="400 percent zoom transparent alpha channel comparison showing soft white adhesive halo fringe versus crisp hard-alpha edge" loading="lazy" decoding="async" width="1200" height="896" class="w-full h-full object-cover object-center block" />
          </div>
          <figcaption class="p-5 sm:p-6">
            <h3 class="font-display text-xl font-bold text-[#18221D]">
              DTF White Halo Removal &amp; 400% Alpha Check
            </h3>
            <p class="mt-2 font-sans text-sm text-[#333333] leading-relaxed">
              Every transparent PNG is zoomed to 400% to strip semi-transparent pixels and guarantee borderless DTF prints on dark apparel.
            </p>
          </figcaption>
        </figure>
      </div>

      <figure class="mt-10 max-w-4xl mx-auto rounded-2xl bg-white border border-[#E6EBE8] overflow-hidden text-left">
        <div class="aspect-[4/3] w-full overflow-hidden bg-[#F5F7F6] pra-image-placeholder">
          <img src="/assets/apparel/pod-dtf-halo-and-gang-sheet.webp" alt="Technical prepress visual showing 400% zoom DTF white-halo alpha edge cleanup before and after close-up paired with a 22-inch DTF gang sheet nesting layout with 0.25 inch scissor cut margins" loading="eager" decoding="async" width="1448" height="1086" class="w-full h-full object-cover object-center block" />
        </div>
        <figcaption class="p-5 sm:p-6">
          <h3 class="font-display text-lg font-bold text-[#18221D]">
            DTF White-Halo Edge Choke (400%) &amp; 22-Inch Gang Sheet Nesting (0.25" Margins)
          </h3>
          <p class="mt-1.5 font-sans text-sm text-[#333333] leading-relaxed">
            Left: Semi-transparent white adhesive fringes stripped at 400% zoom on dark apparel. Right: High-density 22" PET roll nesting with uniform 0.25" cut margins.
          </p>
        </figcaption>
      </figure>
    </div>
  </section>

  <!-- ==================== SECTION 2 — POD PREPRESS CAPABILITIES ==================== -->
  <section class="py-14 sm:py-20 bg-[#F5F7F6] text-center border-t border-[#E5E7EB]">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-12 text-center">
        <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#EAF8F0] border border-[#E6EBE8] text-[#18221D] font-display text-[11px] font-bold tracking-[0.12em] uppercase">
          Fulfillment Capabilities
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18221D] leading-[1.15]">
          DTF Halo Removal, Gang Sheets &amp; POD Prepress Capabilities
        </h2>
        <p class="mt-3.5 font-sans text-base text-[#333333] leading-relaxed max-w-2xl mx-auto">
          Turn low-res drafts, Canva files, and AI concepts into halo-free 300 DPI PNGs, nested 22-inch DTF gang sheets, and editable vector masters.
        </p>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
${podServicesHtml}
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 3 — POD PRODUCTION SOLUTIONS ==================== -->
  <section class="py-14 sm:py-20 bg-[#F5F7F6] text-center border-t border-[#E5E7EB]">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-12 text-center">
        <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#EAF8F0] border border-[#E6EBE8] text-[#18221D] font-display text-[11px] font-bold tracking-[0.12em] uppercase">
          Storefront &amp; DTF Transfer Engineering
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18221D] leading-[1.15]">
          How We Fix DTF Halos, Typography &amp; POD Sizing
        </h2>
        <p class="mt-3.5 font-sans text-base text-[#333333] leading-relaxed max-w-2xl mx-auto">
          Eliminate fuzzy white borders on dark shirts, Printful/Printify DPI rejections, and wasted 22-inch PET transfer film.
        </p>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
        <div class="rounded-2xl bg-white border border-[#E6EBE8] p-6 text-left flex flex-col justify-between">
          <div>
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] bg-[#EAF8F0] border border-[#E6EBE8] text-[#168C54] text-xs font-semibold">
              <i class="fa-solid fa-font text-[11px]" aria-hidden="true"></i> Typography Check
            </span>
            <h3 class="mt-3 font-display text-base font-bold text-[#18221D]">Clean Text &amp; Crisp Tone Prep</h3>
            <p class="mt-1 font-sans text-xs sm:text-sm text-[#333333] leading-relaxed">
              We inspect every draft for warped lettering and muddy midtones before sending artwork to fulfillment.
            </p>
          </div>
          <div class="mt-5 pt-4 border-t border-[#E6EBE8]">
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] bg-[#EAF8F0] border border-[#E6EBE8] text-[#18221D] text-xs font-semibold">
              <i class="fa-solid fa-circle-check text-[11px] text-[#25C079]" aria-hidden="true"></i> Engineered Solution
            </span>
            <h4 class="mt-2 font-display text-base font-bold text-[#18221D]">Manual Typography &amp; Vector Redraw</h4>
            <p class="mt-1 font-sans text-xs sm:text-sm text-[#333333] leading-relaxed">
              Redrawn with clean pen-tool Beziers and matched fonts for razor-sharp storefront apparel prints.
            </p>
          </div>
        </div>

        <div class="rounded-2xl bg-white border border-[#E6EBE8] p-6 text-left flex flex-col justify-between">
          <div>
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] bg-[#EAF8F0] border border-[#E6EBE8] text-[#168C54] text-xs font-semibold">
              <i class="fa-solid fa-layer-group text-[11px]" aria-hidden="true"></i> Transparency Check
            </span>
            <h3 class="mt-3 font-display text-base font-bold text-[#18221D]">DTF White Halo Removal &amp; Clean Edges</h3>
            <p class="mt-1 font-sans text-xs sm:text-sm text-[#333333] leading-relaxed">
              Feathered outer pixels and consumer Canva or AI backgrounds are stripped so dark shirts show zero fuzzy white borders.
            </p>
          </div>
          <div class="mt-5 pt-4 border-t border-[#E6EBE8]">
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] bg-[#EAF8F0] border border-[#E6EBE8] text-[#18221D] text-xs font-semibold">
              <i class="fa-solid fa-circle-check text-[11px] text-[#25C079]" aria-hidden="true"></i> Engineered Solution
            </span>
            <h4 class="mt-2 font-display text-base font-bold text-[#18221D]">400% Zoom Hard-Alpha Edge Choke</h4>
            <p class="mt-1 font-sans text-xs sm:text-sm text-[#333333] leading-relaxed">
              Every transfer PNG is choked inward at 400% zoom for crisp, borderless DTF and DTG prints on dark cotton.
            </p>
          </div>
        </div>

        <div class="rounded-2xl bg-white border border-[#E6EBE8] p-6 text-left flex flex-col justify-between">
          <div>
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] bg-[#EAF8F0] border border-[#E6EBE8] text-[#168C54] text-xs font-semibold">
              <i class="fa-solid fa-crop-simple text-[11px]" aria-hidden="true"></i> Ratio Check
            </span>
            <h3 class="mt-3 font-display text-base font-bold text-[#18221D]">Multi-SKU Safe Zone Fitting</h3>
            <p class="mt-1 font-sans text-xs sm:text-sm text-[#333333] leading-relaxed">
              Each product ratio—from tees to mugs, totes, and posters—is sized individually so key details stay centered.
            </p>
          </div>
          <div class="mt-5 pt-4 border-t border-[#E6EBE8]">
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] bg-[#EAF8F0] border border-[#E6EBE8] text-[#18221D] text-xs font-semibold">
              <i class="fa-solid fa-circle-check text-[11px] text-[#25C079]" aria-hidden="true"></i> Engineered Solution
            </span>
            <h4 class="mt-2 font-display text-base font-bold text-[#18221D]">Template-Calibrated Safe Margins</h4>
            <p class="mt-1 font-sans text-xs sm:text-sm text-[#333333] leading-relaxed">
              Individually adapted bleed zones and dimensions tailored for each catalog product SKU.
            </p>
          </div>
        </div>

        <div class="rounded-2xl bg-white border border-[#E6EBE8] p-6 text-left flex flex-col justify-between">
          <div>
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] bg-[#EAF8F0] border border-[#E6EBE8] text-[#168C54] text-xs font-semibold">
              <i class="fa-solid fa-bezier-curve text-[11px]" aria-hidden="true"></i> Resolution Check
            </span>
            <h3 class="mt-3 font-display text-base font-bold text-[#18221D]">Scalable Master Preparation</h3>
            <p class="mt-1 font-sans text-xs sm:text-sm text-[#333333] leading-relaxed">
              Winning listings are rebuilt from low-res rasters into scalable files ready for wholesale print runs.
            </p>
          </div>
          <div class="mt-5 pt-4 border-t border-[#E6EBE8]">
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#EAF8F0] border border-[#E6EBE8] text-[#18221D] text-xs font-semibold">
              <i class="fa-solid fa-circle-check text-[11px] text-[#25C079]" aria-hidden="true"></i> Engineered Solution
            </span>
            <h4 class="mt-2 font-display text-base font-bold text-[#18221D]">Complete Vector Source Ownership</h4>
            <p class="mt-1 font-sans text-xs sm:text-sm text-[#333333] leading-relaxed">
              Layered .AI/.EPS/.SVG masters included so your brand owns every bestselling asset outright.
            </p>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 4 — PRODUCTION-READY FILES & PLATFORM COMPLIANCE ==================== -->
  <section class="py-14 sm:py-20 bg-[#F5F7F6] text-center border-t border-[#E5E7EB]">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-12 text-center">
        <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#EAF8F0] border border-[#E6EBE8] text-[#18221D] font-display text-[11px] font-bold tracking-[0.12em] uppercase">
          Provider Compliance
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18221D] leading-[1.15]">
          Production-Ready Files &amp; Platform Compliance
        </h2>
        <p class="mt-3.5 font-sans text-base text-[#333333] leading-relaxed max-w-2xl mx-auto">
          Every package passes strict 300 DPI quality verification and ships formatted for major fulfillment platforms.
        </p>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch text-left">
        <!-- Print-on-Demand Merch Product Preview -->
        <div class="rounded-2xl bg-white border border-[#E6EBE8] overflow-hidden flex flex-col items-center text-center">
          <div class="aspect-[4/3] w-full overflow-hidden shrink-0 bg-white pra-image-placeholder">
            <img src="/assets/proof/pod-fulfillment-formats.svg" alt="Print-on-demand storefront deliverable formats matrix for tees, mugs, wall posters, and 22-inch DTF gang sheet rolls" loading="lazy" decoding="async" width="1200" height="800" class="w-full h-full object-cover object-center block" />
          </div>
          <div class="p-5 sm:p-6 text-center">
            <h3 class="font-display text-lg font-bold text-[#18221D]">Fulfillment Matrix &amp; DTF Roll Specs</h3>
            <p class="mt-2 font-sans text-sm text-[#333333] leading-relaxed max-w-md mx-auto">
              Automated DPI compliance for Etsy, Shopify, Printify, Printful, and Merch by Amazon plus nested 22-inch DTF gang sheet rolls.
            </p>
          </div>
        </div>

        <!-- Master Formats & Prepress QC Checklist -->
        <div class="rounded-2xl bg-white border border-[#E6EBE8] p-6 sm:p-8 flex flex-col justify-between text-left">
          <div>
            <h3 class="font-display text-lg font-bold text-[#18221D] mb-4 text-center sm:text-left">
              Production File Formats
            </h3>
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
              <div class="rounded-xl bg-[#F5F7F6] border border-[#E6EBE8] p-3 text-center">
                <span class="font-display text-sm font-bold text-[#18221D] block">.PNG</span>
                <span class="text-[11px] text-[#333333] block mt-0.5">300 DPI Transparent</span>
              </div>
              <div class="rounded-xl bg-[#F5F7F6] border border-[#E6EBE8] p-3 text-center">
                <span class="font-display text-sm font-bold text-[#18221D] block">.AI</span>
                <span class="text-[11px] text-[#333333] block mt-0.5">Vector Source Master</span>
              </div>
              <div class="rounded-xl bg-[#F5F7F6] border border-[#E6EBE8] p-3 text-center">
                <span class="font-display text-sm font-bold text-[#18221D] block">.EPS</span>
                <span class="text-[11px] text-[#333333] block mt-0.5">Commercial Master</span>
              </div>
              <div class="rounded-xl bg-[#F5F7F6] border border-[#E6EBE8] p-3 text-center">
                <span class="font-display text-sm font-bold text-[#18221D] block">.SVG</span>
                <span class="text-[11px] text-[#333333] block mt-0.5">Scalable Asset</span>
              </div>
              <div class="rounded-xl bg-[#F5F7F6] border border-[#E6EBE8] p-3 text-center">
                <span class="font-display text-sm font-bold text-[#18221D] block">.PDF</span>
                <span class="text-[11px] text-[#333333] block mt-0.5">Press / Poster Ready</span>
              </div>
            </div>

            <h3 class="font-display text-lg font-bold text-[#18221D] mb-3 text-center sm:text-left">
              Storefront Quality Checklist
            </h3>
            <ul class="space-y-2.5 text-xs sm:text-sm text-[#333333]">
              <li class="flex items-start gap-2.5">
                <i class="fa-solid fa-circle-check text-[#25C079] mt-0.5 shrink-0" aria-hidden="true"></i>
                <span>100% hard transparent perimeter with zero edge haze on black cotton.</span>
              </li>
              <li class="flex items-start gap-2.5">
                <i class="fa-solid fa-circle-check text-[#25C079] mt-0.5 shrink-0" aria-hidden="true"></i>
                <span>Light and dark ink colorways verified on dark and white mockups.</span>
              </li>
              <li class="flex items-start gap-2.5">
                <i class="fa-solid fa-circle-check text-[#25C079] mt-0.5 shrink-0" aria-hidden="true"></i>
                <span>Safe margins matched to apparel, mugs, posters, and phone cases.</span>
              </li>
              <li class="flex items-start gap-2.5">
                <i class="fa-solid fa-circle-check text-[#25C079] mt-0.5 shrink-0" aria-hidden="true"></i>
                <span>Full commercial source ownership with editable vector layers.</span>
              </li>
            </ul>
          </div>

          <div class="mt-6 pt-5 border-t border-[#E6EBE8] flex flex-wrap items-center justify-between gap-3 text-xs text-[#18221D]">
            <span class="font-semibold">Related Prepress Workflows:</span>
            <div class="flex flex-wrap items-center gap-3">
              <a href="/services/manual-vector-tracing" class="underline hover:text-[#25C079]">Manual Vector Tracing</a>
              <a href="/services/apparel-artwork" class="underline hover:text-[#25C079]">Apparel Artwork</a>
              <a href="/services/color-separations" class="underline hover:text-[#25C079]">Color Separations</a>
              <a href="/blog/prepress-and-vector-design-service-for-pod-sellers" class="underline hover:text-[#25C079]">POD Prepress Checklist</a>
              <a href="/about" class="underline hover:text-[#25C079]">Studio Standards</a>
              <a href="https://help.printful.com/hc/en-us" target="_blank" rel="noopener noreferrer" class="underline hover:text-[#25C079]">Printful File Guide</a>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 5 — FAQS ==================== -->
  <section id="service-faqs" class="py-14 sm:py-20 bg-[#F5F7F6] border-t border-[#E5E7EB] scroll-mt-20">
    <div class="max-w-[780px] mx-auto px-4 sm:px-6">
      <div class="text-center mb-10">
        <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#EAF8F0] border border-[#E6EBE8] text-[#18221D] font-display text-[11px] font-bold tracking-[0.12em] uppercase">
          Storefront FAQs
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18221D]">
          POD Prepress &amp; Vector Design FAQs
        </h2>
        <p class="mt-3.5 font-sans text-base text-[#333333] leading-relaxed max-w-xl mx-auto">
          Essential answers on DTF white halo removal, 22-inch gang sheet layouts, Printful/Printify sizing, and commercial vector ownership.
        </p>
      </div>

      <div class="border border-[#E6EBE8] bg-white rounded-2xl p-4 sm:p-6" data-faq-accordion>
${faqsHtml}
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 6 — FINAL CTA ==================== -->
  <section class="py-16 sm:py-20 bg-[#F5F7F6] text-center border-t border-[#E5E7EB]">
    <div class="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
      <span class="inline-flex items-center justify-center px-4 py-1.5 rounded-full bg-[#EAF8F0] border border-[#E6EBE8] text-[#18221D] font-display text-xs font-bold tracking-[0.12em] uppercase">
        Print-on-Demand Studio
      </span>
      <h2 class="mt-5 font-display text-3xl sm:text-4xl font-bold text-[#18221D] tracking-tight">
        Ready for Fulfillment-Ready POD Files?
      </h2>
      <p class="mt-4 text-base text-[#333333] max-w-xl mx-auto leading-relaxed">
        Fixed quote &amp; scope within 1 hour. ${escapeHtml(TRUST_TURNAROUND_LINE)} Submit your artwork or start a monthly plan for ongoing prepress support.
      </p>
      <div class="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3.5">
        <a href="${escapeHtml(briefHref)}" class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-full bg-[#25C079] hover:bg-[#1EAA68] text-white font-semibold text-sm transition-colors">
          <span>Order Now</span>
          <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
        </a>
        <a href="${escapeHtml(packagesHref)}" data-secondary-cta class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-full bg-white hover:bg-[#F5F7F6] border border-[#D2DBD6] hover:border-[#E6EBE8] text-[#18221D] font-semibold text-sm transition-colors">
          <span>Start a Monthly Plan</span>
          <i class="fa-solid fa-box-archive text-xs text-[#25C079]" aria-hidden="true"></i>
        </a>
      </div>
      <p class="text-xs text-[#333333] mt-5">
        Strict NDA &amp; White-Label Confidentiality · ${escapeHtml(TRUST_PAYMENT_LINE)} · Revisions within original scope included before acceptance (<a href="/terms-of-service" class="text-[#168C54] underline hover:text-[#18221D]">Terms</a>) · <!--email_off--><a href="mailto:shahbaz@PressReadyArt.com" class="text-[#168C54] underline hover:text-[#18221D]">shahbaz@PressReadyArt.com</a><!--/email_off-->
      </p>
      ${renderPaymentLogosRow('light')}
    </div>
  </section>`;

  return renderLayoutDocument({
    seoTitle: config.seoTitle,
    seoDescription: config.seoDescription,
    canonicalPath: config.path,
    ogImage: config.ogImage,
    ogType: 'website',
    jsonLd,
    mainHtml,
    hasQuickBriefOnPage: false,
    deAlternatePath: config.deAlternatePath,
    extraHeadHtml: buildHreflangHeadHtml(config, { href: '/assets/apparel/pod-prepress-hero.webp', type: 'image/webp' }),
  });
}

export function renderServicePageHtml(config: ServicePageConfig): string {
  if (config.slug === 'manual-vector-tracing') {
    return renderManualVectorTracingPage(config);
  }
  if (config.slug === 'color-separations') {
    return renderColorSeparationsPage(config);
  }
  if (config.slug === 'custom-packaging-dieline-design') {
    return renderPackagingDielinesPage(config);
  }
  if (config.slug === 'apparel-artwork') {
    return renderApparelArtworkPage(config);
  }
  return renderPodPrepressPage(config);
}
