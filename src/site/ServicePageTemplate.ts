import {
  PACKAGING_DESIGN_SERVICES,
  PackagingServiceCatalogItem,
  ServiceEditorialBlock,
  ServicePageConfig,
  SITE_ORIGIN,
  TRUST_PAYMENT_LINE,
  TRUST_TURNAROUND_LINE,
} from './data';
import { escapeHtml, renderLayoutDocument } from './Layout';

function buildHreflangHeadHtml(config: ServicePageConfig): string {
  const enUrl = `${SITE_ORIGIN}${config.path}`;
  const lines = [
    `  <link rel="alternate" hreflang="en-US" href="${escapeHtml(enUrl)}" />`,
  ];
  if (config.deAlternatePath) {
    lines.push(
      `  <link rel="alternate" hreflang="de-DE" href="${escapeHtml(`${SITE_ORIGIN}${config.deAlternatePath}`)}" />`
    );
  }
  lines.push(`  <link rel="alternate" hreflang="x-default" href="${escapeHtml(enUrl)}" />`);
  return lines.join('\n');
}

function buildServiceJsonLd(config: ServicePageConfig) {
  const canonicalUrl = `${SITE_ORIGIN}${config.path}`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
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
          '@type': 'Organization',
          '@id': `${SITE_ORIGIN}/#organization`,
          name: 'Press Ready Art',
          url: SITE_ORIGIN,
        },
        offers: {
          '@type': 'Offer',
          availability: 'https://schema.org/InStock',
          priceCurrency: 'USD',
          description: `${TRUST_TURNAROUND_LINE}. ${TRUST_PAYMENT_LINE}`,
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
            name: config.breadcrumbLabel,
            item: canonicalUrl,
          },
        ],
      },
    ],
  };
}

function renderFaqsMarkup(config: ServicePageConfig): string {
  return config.faqs
    .map(
      (faq, idx) => `        <div class="faq-item border-b border-[#E5E7EB] last:border-b-0 bg-transparent transition-colors" itemscope itemprop="mainEntity" itemtype="https://schema.org/Question">
          <h3 class="m-0">
            <button type="button" class="faq-trigger w-full py-5 px-2 text-left flex items-center justify-between gap-4 font-display font-semibold text-base sm:text-[17px] text-[#111111] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1dbf73]" aria-expanded="false" aria-controls="service-faq-panel-${idx + 1}">
              <span itemprop="name">${escapeHtml(faq.question)}</span>
              <span class="faq-icon w-8 h-8 rounded-lg bg-[#B2ED96] text-white flex items-center justify-center shrink-0" aria-hidden="true">
                <i class="fa-solid fa-plus text-xs"></i>
              </span>
            </button>
          </h3>
          <div id="service-faq-panel-${idx + 1}" class="faq-panel grid grid-rows-[0fr] transition-[grid-template-rows] duration-200 ease-out" aria-hidden="true" itemscope itemprop="acceptedAnswer" itemtype="https://schema.org/Answer">
            <div class="overflow-hidden">
              <p class="px-2 pb-5 text-sm sm:text-[15px] text-[#111111] leading-relaxed text-left" itemprop="text">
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
  _bgClass = 'bg-[#F4F4F4]'
): string {
  const paragraphsHtml = block.paragraphs
    .map(
      (p) =>
        `        <p class="font-sans text-[15px] sm:text-base text-[#333333] leading-relaxed">${escapeHtml(p)}</p>`
    )
    .join('\n');

  const bulletsHtml =
    block.bullets && block.bullets.length > 0
      ? `      <ul class="mt-6 space-y-3 border-l-2 border-[#1dbf73] pl-5">
${block.bullets
  .map(
    (item) =>
      `        <li class="flex items-start gap-2.5 text-sm sm:text-[15px] text-[#111111] leading-relaxed"><i class="fa-solid fa-check text-[#1dbf73] mt-1 shrink-0" aria-hidden="true"></i><span>${escapeHtml(item)}</span></li>`
  )
  .join('\n')}
      </ul>`
      : '';

  return `  <section class="py-12 sm:py-16 bg-[#F4F4F4]">
    <div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-left">
      <h2 class="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#111111] leading-[1.2]">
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
          <h3 class="font-display text-lg font-bold text-[#111111] flex items-center gap-2.5">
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
      (mech) => `        <div class="border-l-2 border-[#1dbf73] pl-5 py-1">
          <h3 class="font-display text-lg font-bold text-[#111111]">${escapeHtml(mech.title)}</h3>
          <p class="mt-2 font-sans text-sm sm:text-[15px] text-[#333333] leading-relaxed">${escapeHtml(mech.detail)}</p>
        </div>`
    )
    .join('\n');

  return `  <section class="py-12 sm:py-16 bg-[#F4F4F4]">
    <div class="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-14 text-left">
      <div>
        <h2 class="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#111111] leading-[1.2]">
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
        <h2 class="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#111111] leading-[1.2]">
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
          <h3 class="font-display text-base sm:text-lg font-bold text-[#111111]">${escapeHtml(uc.title)}</h3>
          <p class="mt-1.5 font-sans text-sm sm:text-[15px] text-[#333333] leading-relaxed">${escapeHtml(uc.detail)}</p>
        </div>`
    )
    .join('\n');

  const deliverablesHtml = config.deliverables
    .map(
      (del) => `        <div class="py-3.5 border-b border-[#E5E7EB] last:border-b-0 flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4">
          <dt class="sm:w-64 shrink-0 font-display text-sm sm:text-[15px] font-bold text-[#111111]">
            <i class="fa-solid fa-file-circle-check text-[#1dbf73] mr-2 text-xs" aria-hidden="true"></i>${escapeHtml(del.format)}
          </dt>
          <dd class="font-sans text-sm sm:text-[15px] text-[#333333] leading-relaxed">${escapeHtml(del.description)}</dd>
        </div>`
    )
    .join('\n');

  const relatedLinksListHtml = config.relatedLinks
    .map(
      (link) => `        <li class="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-2">
          <a href="${escapeHtml(link.href)}" class="font-semibold text-[#111111] hover:text-[#1dbf73] underline underline-offset-2 shrink-0">${escapeHtml(link.label)}</a>
          <span class="text-[#333333]">— ${escapeHtml(link.description)}</span>
        </li>`
    )
    .join('\n');

  return `  <section class="py-12 sm:py-16 bg-[#F4F4F4]">
    <div class="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12 text-left">
      <div>
        <h2 class="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#111111]">
          ${escapeHtml(config.useCasesHeading)}
        </h2>
        <div class="mt-5 grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-2">
${useCasesHtml}
        </div>
      </div>

      <div class="pt-8 border-t border-[#E5E7EB]">
        <h2 class="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#111111]">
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
        <h2 class="font-display text-xl sm:text-2xl font-bold text-[#111111]">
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
  const briefHref = `/#submit-brief?service=${encodeURIComponent(config.slug)}`;
  const packagesHref = '/#packages';
  const jsonLd = buildServiceJsonLd(config);
  const faqsHtml = renderFaqsMarkup(config);

  const vectorServices = [
    {
      image: '/assets/vector/trace.jpg',
      alt: 'Manual vector tracing of a tiger head mascot showing Bezier curve anchor points in Adobe Illustrator',
      title: 'Manual Vector Tracing (Raster-to-Vector)',
      description: 'Hand-drawn Bezier curves converting low-res scans and photos into infinite-scale vector masters.',
    },
    {
      image: '/assets/vector/logo-redesign.jpg',
      alt: 'Precision logo redesign with geometric grid lines and custom kerning on digital artboard',
      title: 'Logo Redesign & Brand Cleanup',
      description: 'Reconstructing blurry or AI-generated logos into balanced, geometric vector brand marks.',
    },
    {
      image: '/assets/vector/mascot.jpg',
      alt: 'Custom vector illustration and esports mascot emblem with multi-layer color shading',
      title: 'Custom Vector Illustration & Mascots',
      description: 'Original emblems, badges, and multi-layer vector illustrations with clean closed paths.',
    },
    {
      image: '/assets/vector/cut-paths.jpg',
      alt: 'Clean closed contour cut paths for vinyl plotters and CNC laser cutters',
      title: 'Vinyl, CNC & Laser Cut-Ready Paths',
      description: 'Welded single-line contour paths engineered for vinyl plotters, CNC routers, and laser engravers.',
    },
    {
      image: '/assets/vector/embroidery.jpg',
      alt: 'High density satin stitch embroidery patch created from clean vector base art',
      title: 'Embroidery Digitizing Base Art',
      description: 'Simplified vector geometry with controlled line weights tailored for crisp stitch digitizing.',
    },
    {
      image: '/assets/vector/large-format.jpg',
      alt: 'Commercial vehicle delivery van wrap and outdoor billboard vector graphics',
      title: 'Large-Format & Vehicle Wrap Vectors',
      description: 'Infinite-resolution vectors built for commercial fleet wraps, trade shows, and outdoor signage.',
    },
  ];

  // Single card-based section allowed on this page (1 of 1)
  const vectorServicesHtml = vectorServices
    .map(
      (item) => `        <article class="rounded-2xl bg-white border border-[#EFEFEF] overflow-hidden flex flex-col items-center text-center h-full">
          <div class="aspect-[4/3] w-full overflow-hidden shrink-0 bg-white pra-image-placeholder">
            <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.alt)}" loading="lazy" decoding="async" width="1200" height="900" class="w-full h-full object-cover object-center block" referrerPolicy="no-referrer" />
          </div>
          <div class="p-5 flex-1 flex flex-col items-center justify-start text-center">
            <h3 class="font-display text-base font-bold text-[#111111] leading-snug">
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
    <div class="absolute inset-0 w-full h-full z-0 overflow-hidden bg-[#F4F4F4]">
      <picture class="block w-full h-full">
        <source srcset="/assets/Vector Tracing.jpg" type="image/jpeg" />
        <img src="/assets/Vector Tracing.jpg" alt="Manual vector tracing and bezier pen tool redrawing" loading="eager" fetchpriority="high" decoding="async" width="1600" height="500" class="w-full h-full object-cover object-center block" />
      </picture>
    </div>

    <div class="relative z-10 max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 w-full text-left">
      <div class="max-w-2xl space-y-4">
        <span class="inline-flex items-center justify-center px-4 py-1.5 rounded-full bg-[#B2ED96] text-[#111111] font-display text-xs font-bold tracking-[0.12em] uppercase">
          ${escapeHtml(config.eyebrow)}
        </span>
        <h1 class="font-display text-3xl sm:text-4xl lg:text-[44px] font-bold tracking-tight leading-[1.12] text-[#111111]">
          ${escapeHtml(config.h1)}
        </h1>
        <p class="font-sans text-base sm:text-lg text-[#333333] leading-relaxed">
          ${escapeHtml(config.heroSummary)}
        </p>
        <div class="flex flex-wrap items-center gap-3.5 pt-2">
          <a href="${escapeHtml(briefHref)}" class="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-full bg-[#1dbf73] hover:bg-[#65F1B0] text-white font-semibold text-sm transition-colors">
            <span>Submit Brief</span>
            <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
          </a>
          <a href="${escapeHtml(packagesHref)}" data-secondary-cta class="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-full bg-transparent hover:bg-transparent border-[1.5px] border-[#1DBF73] hover:border-[#B2ED96] text-[#111111] font-semibold text-sm transition-colors">
            <span>Select Packages</span>
            <i class="fa-solid fa-box-archive text-xs text-[#1dbf73]" aria-hidden="true"></i>
          </a>
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 1 — WHAT WE CREATE & REBUILD ==================== -->
  <section class="py-14 sm:py-16 bg-[#F4F4F4] text-center">
    <div class="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-10 text-center">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111] leading-[1.15]">
          What We Create &amp; Rebuild by Hand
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

  <!-- ==================== SECTION 2 — WHY MANUAL VECTORIZATION ==================== -->
  <section class="py-14 sm:py-16 bg-[#F4F4F4] text-center">
    <div class="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-10 text-center">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111] leading-[1.15]">
          Visual Proof: Automated Trace vs. Manual Pen-Tool Precision
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333] leading-relaxed">
          Manual Bezier pen-tool redrawing eliminates jagged node clusters, warped letterforms, and double cut paths.
        </p>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
        <figure class="rounded-2xl bg-white border border-[#EFEFEF] overflow-hidden flex flex-col items-center text-center">
          <div class="aspect-[4/3] w-full overflow-hidden bg-white pra-image-placeholder">
            <picture class="block w-full h-full">
              <source srcset="/assets/before-1.avif" type="image/avif" />
              <source srcset="/assets/before-1.webp" type="image/webp" />
              <img src="/assets/Before%201.png" alt="Low-resolution raster graphic with jagged edges and compression artifacts before manual vector reconstruction" loading="lazy" decoding="async" width="795" height="488" class="w-full h-full object-cover object-center block" />
            </picture>
          </div>
          <figcaption class="p-5 sm:p-6 text-center">
            <h3 class="font-display text-lg font-bold text-[#111111]">Automated Image-Trace Limitations</h3>
            <p class="mt-1.5 font-sans text-sm text-[#333333]">Jagged node clusters, warped letters, and overlapping paths that jam plotters.</p>
          </figcaption>
        </figure>

        <figure class="rounded-2xl bg-white border border-[#EFEFEF] overflow-hidden flex flex-col items-center text-center">
          <div class="aspect-[4/3] w-full overflow-hidden bg-white pra-image-placeholder">
            <picture class="block w-full h-full">
              <source srcset="/assets/vector-engineering-640.avif 640w, /assets/vector-engineering.avif 1024w" sizes="(max-width: 1024px) 100vw, 540px" type="image/avif" />
              <source srcset="/assets/vector-engineering-640.webp 640w, /assets/vector-engineering.webp 1024w" sizes="(max-width: 1024px) 100vw, 540px" type="image/webp" />
              <img src="/assets/vector-engineering-640.webp" alt="Precision manual Bezier redraw verified in outline geometry view for commercial vinyl plotters" loading="lazy" decoding="async" width="1024" height="768" class="w-full h-full object-cover object-center block" />
            </picture>
          </div>
          <figcaption class="p-5 sm:p-6 text-center">
            <h3 class="font-display text-lg font-bold text-[#111111]">Manual Bezier Redraw — Outline View (Ctrl+Y)</h3>
            <p class="mt-1.5 font-sans text-sm text-[#333333]">Smooth Bezier curves at tangent extrema with welded closed compound geometry.</p>
          </figcaption>
        </figure>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 3 — BEFORE & AFTER ARTWORK COMPARISON ==================== -->
  <section id="proof" class="py-16 sm:py-20 bg-[#F4F4F4] text-center scroll-mt-20">
    <div class="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-12 text-center">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111] leading-[1.15]">
          Before &amp; After: Pixelated Source to Crisp Vector
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333] leading-relaxed">
          Low-resolution raster source recreated by hand into clean vector curves and Ctrl+Y wireframe geometry.
        </p>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
        <figure class="text-center space-y-3">
          <div class="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white pra-image-placeholder">
            <picture class="block w-full h-full">
              <source srcset="/assets/before-1.avif" type="image/avif" />
              <source srcset="/assets/before-1.webp" type="image/webp" />
              <img src="/assets/Before%201.png" alt="${escapeHtml(config.proof.beforeImageAlt)}" loading="lazy" decoding="async" width="795" height="488" class="w-full h-full object-cover object-center block" />
            </picture>
          </div>
          <figcaption>
            <h3 class="font-display text-base font-bold text-[#111111]">Original Pixelated Artwork</h3>
            <p class="mt-0.5 font-sans text-xs text-[#333333]">Low-resolution raster graphic with jagged edges and artifacts.</p>
          </figcaption>
        </figure>

        <figure class="text-center space-y-3">
          <div class="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white pra-image-placeholder">
            <picture class="block w-full h-full">
              <source srcset="/assets/after-1-480.avif 480w, /assets/after-1.avif 795w" sizes="(max-width: 1024px) 100vw, 620px" type="image/avif" />
              <source srcset="/assets/after-1-480.webp 480w, /assets/after-1.webp 795w" sizes="(max-width: 1024px) 100vw, 620px" type="image/webp" />
              <img src="/assets/After%201.png" alt="${escapeHtml(config.proof.afterImageAlt)}" loading="lazy" decoding="async" width="795" height="488" class="w-full h-full object-cover object-center block" />
            </picture>
          </div>
          <figcaption>
            <h3 class="font-display text-base font-bold text-[#111111]">Professionally Recreated Vector Artwork</h3>
            <p class="mt-0.5 font-sans text-xs text-[#333333]">Clean manual Bezier redraw verified in Outline View (Ctrl+Y).</p>
          </figcaption>
        </figure>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 4 — VECTOR QUALITY & PRODUCTION STANDARDS ==================== -->
  <section class="py-14 sm:py-16 bg-[#F4F4F4] text-center">
    <div class="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-10 text-center">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111] leading-[1.15]">
          Vector Quality &amp; Production Standards
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333] leading-relaxed">
          Strict fabrication geometry, node-count control, and dual-monitor prepress QC for seamless cutting and printing.
        </p>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
        <div class="rounded-2xl bg-white border border-[#EFEFEF] p-6 text-center flex flex-col items-center">
          <div class="w-12 h-12 rounded-xl bg-[#B2ED96] text-white flex items-center justify-center mb-4 shrink-0">
            <i class="fa-solid fa-file-import text-lg" aria-hidden="true"></i>
          </div>
          <h3 class="font-display text-base font-bold text-[#111111]">Source File Intake</h3>
          <p class="mt-2 font-sans text-xs sm:text-sm text-[#333333] leading-relaxed">
            Any legible reference accepted: low-res PNG, JPG, scanned cards, photos, or hand-drawn sketches.
          </p>
        </div>

        <div class="rounded-2xl bg-white border border-[#EFEFEF] p-6 text-center flex flex-col items-center">
          <div class="w-12 h-12 rounded-xl bg-[#B2ED96] text-white flex items-center justify-center mb-4 shrink-0">
            <i class="fa-solid fa-bezier-curve text-lg" aria-hidden="true"></i>
          </div>
          <h3 class="font-display text-base font-bold text-[#111111]">Fabrication Tolerances</h3>
          <p class="mt-2 font-sans text-xs sm:text-sm text-[#333333] leading-relaxed">
            Pathfinder-welded closed shapes, expanded strokes, 0.5pt minimum hairline clearances, and zero double cuts.
          </p>
        </div>

        <div class="rounded-2xl bg-white border border-[#EFEFEF] p-6 text-center flex flex-col items-center">
          <div class="w-12 h-12 rounded-xl bg-[#B2ED96] text-white flex items-center justify-center mb-4 shrink-0">
            <i class="fa-solid fa-circle-check text-lg" aria-hidden="true"></i>
          </div>
          <h3 class="font-display text-base font-bold text-[#111111]">Outline-View (Ctrl+Y) QC</h3>
          <p class="mt-2 font-sans text-xs sm:text-sm text-[#333333] leading-relaxed">
            Dual-monitor wireframe inspection purges unpainted paths, confirms smooth tangent extrema, and outlines fonts.
          </p>
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 5 — WHERE MANUAL VECTORIZATION MATTERS ==================== -->
  <section class="py-14 sm:py-16 bg-[#F4F4F4] text-center">
    <div class="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-10 text-center">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111] leading-[1.15]">
          Where Manual Vectorization Matters
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333] leading-relaxed">
          Commercial applications demanding mathematically perfect vector geometry across physical and digital production.
        </p>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-6 items-stretch">
        <div class="rounded-2xl bg-white border border-[#EFEFEF] p-6 text-center flex flex-col items-center">
          <div class="w-11 h-11 rounded-xl bg-[#B2ED96] text-white flex items-center justify-center mb-3.5 shrink-0">
            <i class="fa-solid fa-vector-square text-base" aria-hidden="true"></i>
          </div>
          <h3 class="font-display text-base font-bold text-[#111111]">Brand Logos &amp; Corporate Identity</h3>
          <p class="mt-2 font-sans text-xs sm:text-sm text-[#333333] leading-relaxed">
            Rebuild low-resolution thumbnails, legacy stationery, or AI concepts into pristine master logo assets.
          </p>
        </div>

        <div class="rounded-2xl bg-white border border-[#EFEFEF] p-6 text-center flex flex-col items-center">
          <div class="w-11 h-11 rounded-xl bg-[#B2ED96] text-white flex items-center justify-center mb-3.5 shrink-0">
            <i class="fa-solid fa-shirt text-base" aria-hidden="true"></i>
          </div>
          <h3 class="font-display text-base font-bold text-[#111111]">Apparel &amp; Merch Graphics</h3>
          <p class="mt-2 font-sans text-xs sm:text-sm text-[#333333] leading-relaxed">
            Clean vector curves and balanced color separations engineered for apparel, uniforms, and merchandise.
          </p>
        </div>

        <div class="rounded-2xl bg-white border border-[#EFEFEF] p-6 text-center flex flex-col items-center">
          <div class="w-11 h-11 rounded-xl bg-[#B2ED96] text-white flex items-center justify-center mb-3.5 shrink-0">
            <i class="fa-solid fa-scissors text-base" aria-hidden="true"></i>
          </div>
          <h3 class="font-display text-base font-bold text-[#111111]">Vinyl Plotters, CNC &amp; Laser Cutting</h3>
          <p class="mt-2 font-sans text-xs sm:text-sm text-[#333333] leading-relaxed">
            Closed single-line cut paths and stencil bridges tailored for Roland, Graphtec, and CO2 lasers.
          </p>
        </div>

        <div class="rounded-2xl bg-white border border-[#EFEFEF] p-6 text-center flex flex-col items-center">
          <div class="w-11 h-11 rounded-xl bg-[#B2ED96] text-white flex items-center justify-center mb-3.5 shrink-0">
            <i class="fa-solid fa-truck-moving text-base" aria-hidden="true"></i>
          </div>
          <h3 class="font-display text-base font-bold text-[#111111]">Signage, Vehicle Wraps &amp; Embroidery Base</h3>
          <p class="mt-2 font-sans text-xs sm:text-sm text-[#333333] leading-relaxed">
            Infinite-scale vectors built for fleet wraps, storefront billboards, and stitch digitizing.
          </p>
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 6 — WHAT YOU RECEIVE ==================== -->
  <section class="py-14 sm:py-16 bg-[#F4F4F4] text-center">
    <div class="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-10 text-center">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111] leading-[1.15]">
          What You Receive With Every Vector Order
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333] leading-relaxed">
          All five master formats packaged together with named layers, outlined typography, and zero licensing restrictions.
        </p>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 items-stretch">
        <div class="rounded-2xl bg-white border border-[#EFEFEF] p-5 text-center flex flex-col items-center">
          <span class="font-display text-xl font-extrabold text-[#111111]">.AI</span>
          <h3 class="mt-2 font-display text-xs font-bold text-[#111111]">Adobe Illustrator</h3>
          <p class="mt-1 font-sans text-[11px] text-[#333333] leading-relaxed">Layered native vector master with expanded live geometry.</p>
        </div>

        <div class="rounded-2xl bg-white border border-[#EFEFEF] p-5 text-center flex flex-col items-center">
          <span class="font-display text-xl font-extrabold text-[#111111]">.EPS</span>
          <h3 class="mt-2 font-display text-xs font-bold text-[#111111]">Commercial EPS</h3>
          <p class="mt-1 font-sans text-[11px] text-[#333333] leading-relaxed">Universal legacy vector standard for plotters and RIPs.</p>
        </div>

        <div class="rounded-2xl bg-white border border-[#EFEFEF] p-5 text-center flex flex-col items-center">
          <span class="font-display text-xl font-extrabold text-[#111111]">.SVG</span>
          <h3 class="mt-2 font-display text-xs font-bold text-[#111111]">Scalable Vector</h3>
          <p class="mt-1 font-sans text-[11px] text-[#333333] leading-relaxed">Precision XML paths for laser cutters, CNC, and web.</p>
        </div>

        <div class="rounded-2xl bg-white border border-[#EFEFEF] p-5 text-center flex flex-col items-center">
          <span class="font-display text-xl font-extrabold text-[#111111]">.PDF</span>
          <h3 class="mt-2 font-display text-xs font-bold text-[#111111]">Vector Master PDF</h3>
          <p class="mt-1 font-sans text-[11px] text-[#333333] leading-relaxed">Print-ready press vector master for commercial production.</p>
        </div>

        <div class="rounded-2xl bg-white border border-[#EFEFEF] p-5 text-center flex flex-col items-center col-span-2 sm:col-span-1">
          <span class="font-display text-xl font-extrabold text-[#111111]">.PNG</span>
          <h3 class="mt-2 font-display text-xs font-bold text-[#111111]">300 DPI Transparent</h3>
          <p class="mt-1 font-sans text-[11px] text-[#333333] leading-relaxed">Ultra high-resolution transparent preview for client review.</p>
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 7 — FAQS ==================== -->
  <section id="service-faqs" class="py-14 sm:py-16 bg-[#F4F4F4] scroll-mt-20">
    <div class="max-w-[780px] mx-auto px-4 sm:px-6">
      <div class="text-center mb-10">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111]">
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
  <section class="py-14 sm:py-16 bg-[#F4F4F4] text-center">
    <div class="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8">
      <h2 class="font-display text-3xl sm:text-4xl font-bold text-[#111111] tracking-tight">
        Ready to Rebuild Your Logo or Artwork in Clean Vector?
      </h2>
      <p class="mt-3.5 font-sans text-base text-[#333333] max-w-xl mx-auto leading-relaxed">
        Quotes in 4 business hours with 24-hour standard delivery. Upload your raster logo, sketch, or AI concept for hand-drawn Bezier vector files.
      </p>
      <div class="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3.5">
        <a href="${escapeHtml(briefHref)}" class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-full bg-[#1dbf73] hover:bg-[#65F1B0] text-white font-semibold text-sm transition-colors">
          <span>Submit Brief</span>
          <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
        </a>
        <a href="${escapeHtml(packagesHref)}" data-secondary-cta class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-full bg-transparent hover:bg-transparent border-[1.5px] border-[#1DBF73] hover:border-[#B2ED96] text-[#111111] font-semibold text-sm transition-colors">
          <span>Select Packages</span>
          <i class="fa-solid fa-box-archive text-xs text-[#1dbf73]" aria-hidden="true"></i>
        </a>
      </div>
      <p class="text-xs text-[#333333] mt-5">
        Strict NDA &amp; White-Label Confidentiality · ${escapeHtml(TRUST_PAYMENT_LINE)}
      </p>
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
    extraHeadHtml: buildHreflangHeadHtml(config),
  });
}

function renderColorSeparationsPage(config: ServicePageConfig): string {
  const briefHref = `/#submit-brief?service=${encodeURIComponent(config.slug)}`;
  const packagesHref = '/#packages';
  const jsonLd = buildServiceJsonLd(config);
  const faqsHtml = renderFaqsMarkup(config);

  const separationMethods = [
    {
      image: '/assets/separations/spot.jpg',
      alt: 'Stacked Pantone spot color separation ink plates with corner registration marks',
      title: 'Spot Color Separations (1–8 Inks)',
      description: 'Solid Pantone (PMS) ink plates for bold logos and graphics.',
    },
    {
      image: '/assets/separations/simprocess.jpg',
      alt: 'Simulated process halftone screen print detail on dark cotton garment',
      title: 'Simulated Process Separations',
      description: 'Halftone channels for photorealistic artwork on dark garments.',
    },
    {
      image: '/assets/separations/index.jpg',
      alt: 'Square-dot index color separation dither pattern preview',
      title: 'Index Color Separations',
      description: 'Square-dot grids for smooth shading with zero moiré.',
    },
    {
      image: '/assets/separations/cmyk.jpg',
      alt: 'CMYK four-color process and opaque white underbase separation film sheets on light table',
      title: 'CMYK Process & DTF Underbase Channels',
      description: 'Four-color process plates and choked white underbase layers.',
    },
  ];

  // Single card-based section allowed on this page (1 of 1)
  const separationMethodsHtml = separationMethods
    .map(
      (method) => `        <article class="rounded-2xl bg-white border border-[#EFEFEF] overflow-hidden flex flex-col items-center text-center h-full">
          <div class="aspect-[4/3] w-full overflow-hidden shrink-0 bg-white pra-image-placeholder">
            <img src="${escapeHtml(method.image)}" alt="${escapeHtml(method.alt)}" loading="lazy" decoding="async" width="1200" height="900" class="w-full h-full object-cover object-center block" referrerPolicy="no-referrer" />
          </div>
          <div class="p-5 flex-1 flex flex-col items-center justify-start">
            <h3 class="font-display text-base font-bold text-[#111111] leading-snug">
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
    <div class="absolute inset-0 w-full h-full z-0 overflow-hidden bg-[#F4F4F4]">
      <picture class="block w-full h-full">
        <source srcset="/assets/Color Sepration.jpg" type="image/jpeg" />
        <img src="/assets/Color Sepration.jpg" alt="Commercial screen printing color separations and Pantone swatch calibration" loading="eager" fetchpriority="high" decoding="async" width="1600" height="500" class="w-full h-full object-cover object-center block" />
      </picture>
    </div>

    <div class="relative z-10 max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 w-full text-left">
      <div class="max-w-2xl space-y-4">
        <span class="inline-flex items-center justify-center px-4 py-1.5 rounded-full bg-[#B2ED96] text-[#111111] font-display text-xs font-bold tracking-[0.12em] uppercase">
          ${escapeHtml(config.eyebrow)}
        </span>
        <h1 class="font-display text-3xl sm:text-4xl lg:text-[44px] font-bold tracking-tight leading-[1.12] text-[#111111]">
          ${escapeHtml(config.h1)}
        </h1>
        <p class="font-sans text-base sm:text-lg text-[#333333] leading-relaxed">
          ${escapeHtml(config.heroSummary)}
        </p>
        <div class="flex flex-wrap items-center gap-3.5 pt-2">
          <a href="${escapeHtml(briefHref)}" class="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-full bg-[#1dbf73] hover:bg-[#65F1B0] text-white font-semibold text-sm transition-colors">
            <span>Submit Brief</span>
            <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
          </a>
          <a href="${escapeHtml(packagesHref)}" data-secondary-cta class="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-full bg-transparent hover:bg-transparent border-[1.5px] border-[#1DBF73] hover:border-[#B2ED96] text-[#111111] font-semibold text-sm transition-colors">
            <span>Select Packages</span>
            <i class="fa-solid fa-box-archive text-xs text-[#1dbf73]" aria-hidden="true"></i>
          </a>
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 1 — SEPARATION METHODS ==================== -->
  <section class="py-14 sm:py-16 bg-[#F4F4F4] text-center">
    <div class="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-10 text-center">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111] leading-[1.15]">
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

  <!-- ==================== SECTION 2 — PRECISION SEPARATION FOR PRODUCTION ==================== -->
  <section class="py-14 sm:py-16 bg-[#F4F4F4] text-center">
    <div class="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-10 text-center">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111] leading-[1.15]">
          Precision Separation for Production
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333] leading-relaxed">
          Engineered to Prevent Ink Bleed, Moiré &amp; White Halos on Press.
        </p>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
        <figure class="rounded-2xl bg-white border border-[#EFEFEF] p-5 sm:p-6 flex flex-col items-center text-center">
          <div class="w-full rounded-xl overflow-hidden bg-[#FFFFFF] p-3">
            <svg viewBox="0 0 460 250" class="w-full h-auto block" role="img" aria-label="Auto-separation problems diagram showing unchoked white underbase halo, halftone moiré clash, and excessive ink layers">
              <rect width="460" height="250" rx="8" fill="#FFFFFF" />
              <rect x="14" y="16" width="136" height="178" rx="8" fill="#FEF2F2" stroke="#FECACA" stroke-width="1.2" />
              <rect x="38" y="48" width="88" height="82" rx="10" fill="#FFFFFF" stroke="#EF4444" stroke-width="2" />
              <rect x="44" y="54" width="76" height="70" rx="6" fill="#64748B" />
              <text x="82" y="93" text-anchor="middle" font-size="11" font-weight="700" fill="#FFFFFF" font-family="sans-serif">HALO</text>
              <text x="82" y="156" text-anchor="middle" font-size="9.5" font-weight="700" fill="#B91C1C" font-family="sans-serif">WHITE HALO BLEED</text>
              <text x="82" y="172" text-anchor="middle" font-size="8.5" fill="#64748B" font-family="sans-serif">Unchoked base edge</text>

              <rect x="162" y="16" width="136" height="178" rx="8" fill="#FEF2F2" stroke="#FECACA" stroke-width="1.2" />
              <g stroke="#DC2626" stroke-width="1.3" opacity="0.65">
                <line x1="184" y1="50" x2="276" y2="128" /><line x1="184" y1="68" x2="258" y2="128" /><line x1="202" y1="50" x2="276" y2="110" />
                <line x1="184" y1="128" x2="276" y2="50" /><line x1="184" y1="110" x2="258" y2="50" /><line x1="202" y1="128" x2="276" y2="68" />
              </g>
              <text x="230" y="156" text-anchor="middle" font-size="9.5" font-weight="700" fill="#B91C1C" font-family="sans-serif">MOIRÉ CLASH</text>
              <text x="230" y="172" text-anchor="middle" font-size="8.5" fill="#64748B" font-family="sans-serif">Mismatched angles</text>

              <rect x="310" y="16" width="136" height="178" rx="8" fill="#FEF2F2" stroke="#FECACA" stroke-width="1.2" />
              <rect x="338" y="48" width="80" height="14" rx="3" fill="#FCA5A5" />
              <rect x="338" y="67" width="80" height="14" rx="3" fill="#F87171" />
              <rect x="338" y="86" width="80" height="14" rx="3" fill="#EF4444" />
              <rect x="338" y="105" width="80" height="14" rx="3" fill="#DC2626" />
              <text x="378" y="156" text-anchor="middle" font-size="9.5" font-weight="700" fill="#B91C1C" font-family="sans-serif">BLOATED LAYERS</text>
              <text x="378" y="172" text-anchor="middle" font-size="8.5" fill="#64748B" font-family="sans-serif">10+ unoptimized screens</text>

              <rect x="14" y="206" width="432" height="30" rx="6" fill="#FEF2F2" />
              <text x="230" y="225" text-anchor="middle" font-size="10" font-weight="700" fill="#B91C1C" font-family="sans-serif">AUTO-SEPARATION · HALO BLEED · MOIRÉ · POOR REGISTRATION</text>
            </svg>
          </div>
          <figcaption class="mt-5 text-center">
            <h3 class="font-display text-lg font-bold text-[#111111]">Auto-Separation Problems</h3>
            <p class="mt-1.5 font-sans text-sm text-[#333333]">Unchoked white halos, halftone moiré, ink bleed, and excess screens.</p>
          </figcaption>
        </figure>

        <figure class="rounded-2xl bg-white border border-[#EFEFEF] p-5 sm:p-6 flex flex-col items-center text-center">
          <div class="w-full rounded-xl overflow-hidden bg-[#FFFFFF] p-3">
            <svg viewBox="0 0 460 250" class="w-full h-auto block" role="img" aria-label="Engineered ink channels diagram showing 1 to 2 pixel choked white underbase, staggered 45 to 55 LPI elliptical halftones, and pin registration marks">
              <defs>
                <pattern id="precisionHalftone" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(22.5)">
                  <circle cx="5" cy="5" r="2.2" fill="#1dbf73" fill-opacity="0.45" />
                </pattern>
              </defs>
              <rect width="460" height="250" rx="8" fill="#FFFFFF" />
              <rect x="14" y="16" width="136" height="178" rx="8" fill="#F4F4F4" stroke="#EFEFEF" stroke-width="1.2" />
              <rect x="38" y="48" width="88" height="82" rx="10" fill="#1dbf73" />
              <rect x="46" y="56" width="72" height="66" rx="6" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-dasharray="4 2" />
              <text x="82" y="93" text-anchor="middle" font-size="10.5" font-weight="800" fill="#FFFFFF" font-family="sans-serif">-1.5PX</text>
              <text x="82" y="156" text-anchor="middle" font-size="9.5" font-weight="700" fill="#111111" font-family="sans-serif">CHOKED BASE</text>
              <text x="82" y="172" text-anchor="middle" font-size="8.5" fill="#333333" font-family="sans-serif">Zero edge halo</text>

              <rect x="162" y="16" width="136" height="178" rx="8" fill="#F4F4F4" stroke="#EFEFEF" stroke-width="1.2" />
              <rect x="184" y="48" width="92" height="82" rx="8" fill="url(#precisionHalftone)" stroke="#1dbf73" stroke-width="1.2" />
              <text x="230" y="156" text-anchor="middle" font-size="9.5" font-weight="700" fill="#111111" font-family="sans-serif">45–55 LPI MESH</text>
              <text x="230" y="172" text-anchor="middle" font-size="8.5" fill="#333333" font-family="sans-serif">Staggered angles</text>

              <rect x="310" y="16" width="136" height="178" rx="8" fill="#F4F4F4" stroke="#EFEFEF" stroke-width="1.2" />
              <g stroke="#111111" stroke-width="1.6" fill="none">
                <circle cx="378" cy="89" r="24" />
                <line x1="344" y1="89" x2="412" y2="89" />
                <line x1="378" y1="55" x2="378" y2="123" />
              </g>
              <text x="378" y="156" text-anchor="middle" font-size="9.5" font-weight="700" fill="#111111" font-family="sans-serif">PIN REGISTERED</text>
              <text x="378" y="172" text-anchor="middle" font-size="8.5" fill="#333333" font-family="sans-serif">Optimized screen count</text>

              <rect x="14" y="206" width="432" height="30" rx="6" fill="#B2ED96" />
              <text x="230" y="225" text-anchor="middle" font-size="10" font-weight="700" fill="#111111" font-family="sans-serif">ENGINEERED CHANNELS · CHOKED BASE · CALIBRATED HALFTONES</text>
            </svg>
          </div>
          <figcaption class="mt-5 text-center">
            <h3 class="font-display text-lg font-bold text-[#111111]">Engineered Ink Channels</h3>
            <p class="mt-1.5 font-sans text-sm text-[#333333]">1–2px choked underbase, mesh-tuned LPI halftones, and clean registration.</p>
          </figcaption>
        </figure>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 3 — BEFORE & AFTER COLOR SEPARATION (MAIN VISUAL SECTION) ==================== -->
  <section id="proof" class="py-16 sm:py-20 bg-[#F4F4F4] text-center scroll-mt-20">
    <div class="max-w-[1060px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-2xl mx-auto mb-12 text-center">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111] leading-[1.15]">
          Before &amp; After Color Separation
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333] leading-relaxed">
          Large-format technical previews comparing underbase choke control and composite artwork against separated ink plates.
        </p>
      </div>

      <div class="space-y-12">
        <!-- Comparison A -->
        <figure class="text-center">
          <figcaption class="font-display text-xl sm:text-2xl font-bold text-[#111111] mb-4">
            Comparison A: Underbase &amp; White Ink Treatment
          </figcaption>
          <div class="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white pra-image-placeholder">
            <img src="/assets/separations/compare-underbase.jpg" alt="Comparison A showing unchoked white underbase halo versus 1 to 2 pixel choked white underbase and bright highlight white ink on dark cotton" loading="lazy" decoding="async" width="1408" height="768" class="w-full h-full object-cover object-center block" referrerPolicy="no-referrer" />
          </div>
          <div class="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-center">
            <div class="rounded-xl bg-white border border-[#EFEFEF] px-5 py-3">
              <p class="font-display text-sm font-bold text-[#111111]">Before: Unchoked White Underbase</p>
              <p class="mt-0.5 font-sans text-xs text-[#333333]">White flash bleeds outside colored edges on dark fabric.</p>
            </div>
            <div class="rounded-xl bg-white border border-[#EFEFEF] px-5 py-3">
              <p class="font-display text-sm font-bold text-[#111111]">After: 1–2px Choked Base &amp; Highlight White</p>
              <p class="mt-0.5 font-sans text-xs text-[#333333]">White base tucks beneath top inks with crisp white highlights.</p>
            </div>
          </div>
        </figure>

        <!-- Comparison B -->
        <figure class="text-center">
          <figcaption class="font-display text-xl sm:text-2xl font-bold text-[#111111] mb-4">
            Comparison B: Before &amp; After: Composite Artwork to Separated Ink Plates
          </figcaption>
          <div class="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white pra-image-placeholder">
            <img src="/assets/separations/compare-plates.jpg" alt="Comparison B showing full-color composite illustration alongside five separated halftone ink film plates with corner registration crosshairs" loading="lazy" decoding="async" width="1408" height="768" class="w-full h-full object-cover object-center block" referrerPolicy="no-referrer" />
          </div>
          <div class="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-center">
            <div class="rounded-xl bg-white border border-[#EFEFEF] px-5 py-3">
              <p class="font-display text-sm font-bold text-[#111111]">Before: Composite Artwork</p>
              <p class="mt-0.5 font-sans text-xs text-[#333333]">Unseparated RGB/AI illustration cannot expose individual screens.</p>
            </div>
            <div class="rounded-xl bg-white border border-[#EFEFEF] px-5 py-3">
              <p class="font-display text-sm font-bold text-[#111111]">After: Separated Ink Plates</p>
              <p class="mt-0.5 font-sans text-xs text-[#333333]">Individual halftone plates with registration crosshairs and color labels.</p>
            </div>
          </div>
        </figure>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 4 — PRINT-READY FILES & QUALITY CONTROL ==================== -->
  <section class="py-14 sm:py-16 bg-[#F4F4F4] text-center">
    <div class="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-2xl mx-auto mb-10 text-center">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111] leading-[1.15]">
          Print-Ready Files &amp; Quality Control
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333] leading-relaxed">
          Every separation passes garment-proof QC and ships ready for automatic presses, manual shops, and RIP queues.
        </p>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
        <div class="rounded-2xl bg-white border border-[#EFEFEF] overflow-hidden flex flex-col items-center text-center">
          <div class="aspect-[4/3] w-full overflow-hidden bg-white pra-image-placeholder">
            <picture class="block w-full h-full">
              <source srcset="/assets/prepress-separations-768.avif 768w, /assets/prepress-separations.avif 1200w" sizes="(max-width: 1024px) 100vw, 540px" type="image/avif" />
              <source srcset="/assets/prepress-separations-768.webp 768w, /assets/prepress-separations.webp 1200w" sizes="(max-width: 1024px) 100vw, 540px" type="image/webp" />
              <img src="/assets/prepress-separations.png" alt="Screen printing color separation press proof, Pantone swatch deck, and film positives" loading="lazy" decoding="async" width="1200" height="800" class="w-full h-full object-cover object-center block" />
            </picture>
          </div>
          <div class="p-5 sm:p-6">
            <h3 class="font-display text-lg font-bold text-[#111111]">Source Requirements &amp; Prepress QC</h3>
            <p class="mt-2 font-sans text-sm text-[#333333] leading-relaxed max-w-md">
              Send .PSD, .AI, .PDF, or 300 DPI .PNG with station count (4–10 screens) and mesh (110–305). <a href="/services/manual-vector-tracing" class="text-[#111111] font-semibold underline underline-offset-2 hover:text-[#1dbf73]">Need vector cleanup?</a>
            </p>
          </div>
        </div>

        <div class="rounded-2xl bg-white border border-[#EFEFEF] overflow-hidden flex flex-col items-center text-center">
          <div class="aspect-[4/3] w-full overflow-hidden bg-white p-4">
            <svg viewBox="0 0 480 360" class="w-full h-full block" role="img" aria-label="Separated film plate previews 01_White_Base, 02_Pantone_185C, 03_Black and deliverable file formats PSD, PDF, AI, EPS, PNG">
              <defs>
                <pattern id="deliverableHalftone" width="8" height="8" patternUnits="userSpaceOnUse">
                  <circle cx="4" cy="4" r="1.4" fill="#334155" fill-opacity="0.4" />
                </pattern>
              </defs>
              <rect width="480" height="360" fill="#FFFFFF" />
              <!-- Top row: 3 labeled film plates -->
              <rect x="24" y="22" width="136" height="176" rx="8" fill="#FFFFFF" stroke="#1dbf73" stroke-width="1.5" />
              <circle cx="92" cy="40" r="4" fill="none" stroke="#111111" stroke-width="1" />
              <line x1="86" y1="40" x2="98" y2="40" stroke="#111111" stroke-width="1" /><line x1="92" y1="34" x2="92" y2="46" stroke="#111111" stroke-width="1" />
              <circle cx="92" cy="96" r="32" fill="#F4F4F4" stroke="#1dbf73" stroke-width="2" />
              <text x="92" y="156" text-anchor="middle" font-size="10" font-weight="700" fill="#111111" font-family="monospace">01_White_Base</text>
              <text x="92" y="176" text-anchor="middle" font-size="8.5" font-weight="700" fill="#111111" font-family="sans-serif">CHOKED 1–2PX</text>

              <rect x="172" y="22" width="136" height="176" rx="8" fill="#FFFFFF" stroke="#EFEFEF" stroke-width="1.5" />
              <circle cx="240" cy="40" r="4" fill="none" stroke="#111111" stroke-width="1" />
              <line x1="234" y1="40" x2="246" y2="40" stroke="#111111" stroke-width="1" /><line x1="240" y1="34" x2="240" y2="46" stroke="#111111" stroke-width="1" />
              <circle cx="240" cy="96" r="32" fill="url(#deliverableHalftone)" stroke="#DC2626" stroke-width="1.5" />
              <text x="240" y="156" text-anchor="middle" font-size="10" font-weight="700" fill="#111111" font-family="monospace">02_Pantone_185C</text>
              <text x="240" y="176" text-anchor="middle" font-size="8.5" font-weight="700" fill="#333333" font-family="sans-serif">50 LPI · 22.5°</text>

              <rect x="320" y="22" width="136" height="176" rx="8" fill="#FFFFFF" stroke="#EFEFEF" stroke-width="1.5" />
              <circle cx="388" cy="40" r="4" fill="none" stroke="#111111" stroke-width="1" />
              <line x1="382" y1="40" x2="394" y2="40" stroke="#111111" stroke-width="1" /><line x1="388" y1="34" x2="388" y2="46" stroke="#111111" stroke-width="1" />
              <circle cx="388" cy="96" r="32" fill="none" stroke="#111111" stroke-width="4" />
              <text x="388" y="156" text-anchor="middle" font-size="10" font-weight="700" fill="#111111" font-family="monospace">03_Black</text>
              <text x="388" y="176" text-anchor="middle" font-size="8.5" font-weight="700" fill="#333333" font-family="sans-serif">TOP LINEWORK</text>

              <!-- Bottom row: 4 Deliverable Format Previews -->
              <rect x="24" y="220" width="99" height="114" rx="8" fill="#F4F4F4" stroke="#EFEFEF" stroke-width="1.4" />
              <text x="73" y="268" text-anchor="middle" font-size="13" font-weight="800" fill="#111111" font-family="sans-serif">.PSD</text>
              <text x="73" y="290" text-anchor="middle" font-size="9" font-weight="700" fill="#111111" font-family="sans-serif">DCS 2.0 Channels</text>

              <rect x="135" y="220" width="99" height="114" rx="8" fill="#F4F4F4" stroke="#EFEFEF" stroke-width="1.4" />
              <text x="184" y="268" text-anchor="middle" font-size="13" font-weight="800" fill="#111111" font-family="sans-serif">.PDF</text>
              <text x="184" y="290" text-anchor="middle" font-size="9" font-weight="700" fill="#111111" font-family="sans-serif">Film Positive Plates</text>

              <rect x="246" y="220" width="99" height="114" rx="8" fill="#F4F4F4" stroke="#EFEFEF" stroke-width="1.4" />
              <text x="295" y="268" text-anchor="middle" font-size="13" font-weight="800" fill="#111111" font-family="sans-serif">.AI / .EPS</text>
              <text x="295" y="290" text-anchor="middle" font-size="9" font-weight="700" fill="#111111" font-family="sans-serif">Spot Vector Masters</text>

              <rect x="357" y="220" width="99" height="114" rx="8" fill="#F4F4F4" stroke="#EFEFEF" stroke-width="1.4" />
              <text x="406" y="268" text-anchor="middle" font-size="13" font-weight="800" fill="#111111" font-family="sans-serif">.PNG</text>
              <text x="406" y="290" text-anchor="middle" font-size="9" font-weight="700" fill="#111111" font-family="sans-serif">300 DPI Press Proof</text>
            </svg>
          </div>
          <div class="p-5 sm:p-6">
            <h3 class="font-display text-lg font-bold text-[#111111]">RIP &amp; Pressroom Deliverables</h3>
            <p class="mt-2 font-sans text-sm text-[#333333] leading-relaxed max-w-md">
              Formatted for AccuRIP, Separation Studio, and FilmMaker with .PSD/DCS 2.0, .PDF plates, .AI/.EPS, and .PNG proof.
            </p>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 5 — FAQS ==================== -->
  <section id="service-faqs" class="py-14 sm:py-16 bg-[#F4F4F4] scroll-mt-20">
    <div class="max-w-[780px] mx-auto px-4 sm:px-6">
      <div class="text-center mb-10">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111]">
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
  <section class="py-14 sm:py-16 bg-[#F4F4F4] text-center">
    <div class="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8">
      <h2 class="font-display text-3xl sm:text-4xl font-bold text-[#111111] tracking-tight">
        Ready to Optimize Your Next Screen Print Press Run?
      </h2>
      <p class="mt-3.5 font-sans text-base text-[#333333] max-w-xl mx-auto leading-relaxed">
        Quotes in 4 business hours with 24-hour standard delivery for your screen print pressroom.
      </p>
      <div class="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3.5">
        <a href="${escapeHtml(briefHref)}" class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-full bg-[#1dbf73] hover:bg-[#65F1B0] text-white font-semibold text-sm transition-colors">
          <span>Get a Quote</span>
          <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
        </a>
        <a href="${escapeHtml(packagesHref)}" data-secondary-cta class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-full bg-transparent hover:bg-transparent border-[1.5px] border-[#1DBF73] hover:border-[#B2ED96] text-[#111111] font-semibold text-sm transition-colors">
          <span>View Packages</span>
          <i class="fa-solid fa-box-archive text-xs text-[#1dbf73]" aria-hidden="true"></i>
        </a>
      </div>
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
    extraHeadHtml: buildHreflangHeadHtml(config),
  });
}

function renderPackagingItemPicture(item: PackagingServiceCatalogItem): string {
  if (item.image.endsWith('.jpg')) {
    const base = item.image.slice(0, -4);
    return `            <picture class="block w-full h-full">
              <source srcset="${escapeHtml(base)}-600.avif 600w, ${escapeHtml(base)}.avif 1200w" sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 20vw" type="image/avif" />
              <source srcset="${escapeHtml(base)}-600.webp 600w, ${escapeHtml(base)}.webp 1200w" sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 20vw" type="image/webp" />
              <img src="${escapeHtml(base)}-600.webp" alt="${escapeHtml(item.imageAlt)}" loading="lazy" decoding="async" width="1200" height="896" class="w-full h-full object-cover object-center block" />
            </picture>`;
  }
  if (item.image === '/assets/packaging-dielines.webp') {
    return `            <picture class="block w-full h-full">
              <source srcset="/assets/packaging-dielines-768.avif 768w, /assets/packaging-dielines.avif 1470w" sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 20vw" type="image/avif" />
              <source srcset="/assets/packaging-dielines-768.webp 768w, /assets/packaging-dielines.webp 1470w" sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 20vw" type="image/webp" />
              <img src="/assets/packaging-dielines-768.webp" alt="${escapeHtml(item.imageAlt)}" loading="lazy" decoding="async" width="1470" height="1000" class="w-full h-full object-cover object-center block" />
            </picture>`;
  }
  return `            <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.imageAlt)}" loading="lazy" decoding="async" width="800" height="600" class="w-full h-full object-cover object-center block" />`;
}

function renderPackagingDielinesPage(config: ServicePageConfig): string {
  const briefHref = '/#submit-brief?service=packaging-dielines';
  const packagesHref = '/#packages';
  const jsonLd = buildServiceJsonLd(config);
  const faqsHtml = renderFaqsMarkup(config);

  const packagingServicesHtml = PACKAGING_DESIGN_SERVICES.map(
    (item) => `        <article class="group rounded-2xl bg-white border border-[#EFEFEF] overflow-hidden flex flex-col items-center text-center h-full">
          <div class="relative aspect-[4/3] w-full overflow-hidden shrink-0 bg-white pra-image-placeholder">
${renderPackagingItemPicture(item)}
            <div class="absolute inset-0 bg-transparent opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto transition-opacity duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] flex flex-col items-center justify-end p-3.5 gap-2">
              <a href="${escapeHtml(briefHref)}" class="w-full max-w-[196px] inline-flex items-center justify-center gap-1.5 py-2 px-3.5 rounded-full bg-[#1DBF73] hover:bg-[#65F1B0] text-white font-sans font-semibold text-xs tracking-tight whitespace-nowrap focus-visible:outline-2 focus-visible:outline-white">
                <span>Get a Free Quote</span>
                <i class="fa-solid fa-arrow-right text-[10px]" aria-hidden="true"></i>
              </a>
            </div>
          </div>
          <div class="p-5 flex-1 flex flex-col items-center text-center justify-start">
            <h3 class="font-display text-base font-bold text-[#111111] leading-snug">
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
    <div class="absolute inset-0 w-full h-full z-0 overflow-hidden bg-[#F4F4F4]">
      <picture class="block w-full h-full">
        <source srcset="/assets/Packing Design.jpg" type="image/jpeg" />
        <img src="/assets/Packing Design.jpg" alt="Custom packaging dieline and box mockup suite" loading="eager" fetchpriority="high" decoding="async" width="1600" height="500" class="w-full h-full object-cover object-center block" />
      </picture>
    </div>

    <div class="relative z-10 max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 w-full text-left">
      <div class="max-w-2xl space-y-4">
        <span class="inline-flex items-center justify-center px-4 py-1.5 rounded-full bg-[#B2ED96] text-[#111111] font-display text-xs font-bold tracking-[0.12em] uppercase">
          ${escapeHtml(config.eyebrow)}
        </span>
        <h1 class="font-display text-3xl sm:text-4xl lg:text-[44px] font-bold tracking-tight leading-[1.12] text-[#111111]">
          ${escapeHtml(config.h1)}
        </h1>
        <p class="font-sans text-base sm:text-lg text-[#333333] leading-relaxed">
          Engineer factory-ready CAD dielines and print files with zero press errors.
        </p>
        <div class="flex flex-wrap items-center gap-3.5 pt-2">
          <a href="${escapeHtml(briefHref)}" class="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-full bg-[#1DBF73] hover:bg-[#65F1B0] text-white font-semibold text-sm transition-colors">
            <span>Get a Free Quote</span>
            <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
          </a>
          <a href="${escapeHtml(packagesHref)}" data-secondary-cta class="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-full bg-transparent hover:bg-transparent border-[1.5px] border-[#1DBF73] hover:border-[#B2ED96] text-[#111111] font-semibold text-sm transition-colors">
            <span>View Packages</span>
            <i class="fa-solid fa-box-archive text-xs text-[#1DBF73]" aria-hidden="true"></i>
          </a>
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 1 — PACKAGING DIELINE DESIGN ==================== -->
  <section class="py-16 sm:py-24 bg-[#F4F4F4] text-center">
    <div class="max-w-4xl mx-auto px-4 sm:px-6">
      <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#B2ED96] text-[#111111] font-display text-[11px] font-bold tracking-[0.12em] uppercase">
        Structural Engineering
      </span>
      <h2 class="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111]">
        Precision CAD Dielines Built for Commercial Die-Cutters
      </h2>
      <p class="mt-3 font-sans text-base text-[#333333] max-w-2xl mx-auto leading-relaxed">
        Accurate panel folding, crisp crease lines, and verified bleed tolerances for zero converter jams.
      </p>
      <div class="mt-10 rounded-2xl overflow-hidden bg-white aspect-[4/3] max-w-3xl mx-auto pra-image-placeholder">
        <picture class="block w-full h-full">
          <source srcset="/assets/packaging-dielines-768.avif 768w, /assets/packaging-dielines.avif 1470w" sizes="(max-width: 1024px) 100vw, 900px" type="image/avif" />
          <source srcset="/assets/packaging-dielines-768.webp 768w, /assets/packaging-dielines.webp 1470w" sizes="(max-width: 1024px) 100vw, 900px" type="image/webp" />
          <img src="/assets/packaging-dielines-768.webp" alt="Unfolded CAD dieline blueprint with cut and crease paths" loading="lazy" decoding="async" width="1470" height="1000" class="w-full h-full object-cover object-center block" />
        </picture>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 2 — PACKAGING STRUCTURES ==================== -->
  <section class="py-16 sm:py-24 bg-[#F4F4F4] text-center border-t border-b border-[#E5E7EB]">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-12">
        <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#B2ED96] text-[#111111] font-display text-[11px] font-bold tracking-[0.12em] uppercase">
          Supported Box Styles
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111]">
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

  <!-- ==================== SECTION 3 — OUR PRODUCTION SOLUTIONS ==================== -->
  <section class="py-16 sm:py-24 bg-[#F4F4F4] text-center">
    <div class="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-12">
        <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#B2ED96] text-[#111111] font-display text-[11px] font-bold tracking-[0.12em] uppercase">
          Problem Solved
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111]">
          Eliminating Common Prepress Packaging Errors
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333]">
          Zero unglued flaps, unaligned bleed, or unreadable barcodes on press.
        </p>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-8 text-left">
        <div class="p-6 rounded-2xl bg-white border border-[#EFEFEF]">
          <div class="w-10 h-10 rounded-xl bg-[#B2ED96] text-white flex items-center justify-center mb-4">
            <i class="fa-solid fa-triangle-exclamation text-sm"></i>
          </div>
          <h3 class="font-display text-lg font-bold text-[#111111]">Unfolded AI Mockups</h3>
          <p class="mt-2 font-sans text-sm text-[#333333] leading-relaxed">
            Flat 3D visual mockups lack mechanical cut/crease paths and converter bleed.
          </p>
        </div>

        <div class="p-6 rounded-2xl bg-white border border-[#EFEFEF]">
          <div class="w-10 h-10 rounded-xl bg-[#B2ED96] text-white flex items-center justify-center mb-4">
            <i class="fa-solid fa-scissors text-sm"></i>
          </div>
          <h3 class="font-display text-lg font-bold text-[#111111]">Incorrect Glue Knockouts</h3>
          <p class="mt-2 font-sans text-sm text-[#333333] leading-relaxed">
            Ink printed on adhesive tabs causes cartons to split open on high-speed glue lines.
          </p>
        </div>

        <div class="p-6 rounded-2xl bg-white border border-[#EFEFEF]">
          <div class="w-10 h-10 rounded-xl bg-[#B2ED96] text-white flex items-center justify-center mb-4">
            <i class="fa-solid fa-check text-sm"></i>
          </div>
          <h3 class="font-display text-lg font-bold text-[#111111]">Press-Ready CAD Master</h3>
          <p class="mt-2 font-sans text-sm text-[#333333] leading-relaxed">
            Locked vector layers, 3mm bleed, and clean glue flaps ready for immediate converter output.
          </p>
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 4 — CONCEPT TO PRODUCTION ==================== -->
  <section class="py-16 sm:py-24 bg-[#F4F4F4] text-center border-t border-[#E5E7EB]">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-12">
        <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#B2ED96] text-[#111111] font-display text-[11px] font-bold tracking-[0.12em] uppercase">
          Visual Proof
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111]">
          Concept Mockup to Unfolded Factory Dieline
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333]">
          See how rough visual concepts transform into precision converter-ready mechanicals.
        </p>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-10 items-start text-left">
        <figure class="space-y-3">
          <div class="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white pra-image-placeholder">
            <picture class="block w-full h-full">
              <source srcset="/assets/packaging/box-design-600.avif 600w, /assets/packaging/box-design.avif 1200w" sizes="(max-width: 1024px) 100vw, 620px" type="image/avif" />
              <source srcset="/assets/packaging/box-design-600.webp 600w, /assets/packaging/box-design.webp 1200w" sizes="(max-width: 1024px) 100vw, 620px" type="image/webp" />
              <img src="${escapeHtml(config.proof.beforeImage)}" alt="${escapeHtml(config.proof.beforeImageAlt)}" loading="lazy" decoding="async" width="1200" height="896" class="w-full h-full object-cover object-center block" />
            </picture>
          </div>
          <figcaption>
            <h3 class="font-display text-lg font-bold text-[#111111]">Raw 3D Concept Mockup</h3>
          </figcaption>
        </figure>

        <figure class="space-y-3">
          <div class="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white pra-image-placeholder">
            <picture class="block w-full h-full">
              <source srcset="/assets/packaging-cad-dieline-proof.avif" type="image/avif" />
              <source srcset="/assets/packaging-cad-dieline-proof.webp" type="image/webp" />
              <img src="${escapeHtml(config.proof.afterImage)}" alt="${escapeHtml(config.proof.afterImageAlt)}" loading="lazy" decoding="async" width="900" height="500" class="w-full h-full object-cover object-center block" />
            </picture>
          </div>
          <figcaption>
            <h3 class="font-display text-lg font-bold text-[#111111]">Converter-Ready CAD Dieline</h3>
          </figcaption>
        </figure>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 5 — OUR PREPRESS PROCESS ==================== -->
  <section class="py-16 sm:py-24 bg-[#F4F4F4] text-center border-t border-[#E5E7EB]">
    <div class="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-14">
        <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#B2ED96] text-[#111111] font-display text-[11px] font-bold tracking-[0.12em] uppercase">
          Workflow
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111]">
          Our 4-Step Prepress Process
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333]">
          Fast, precise, and verified against your factory specifications.
        </p>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6 text-left">
        <div class="p-6 rounded-2xl bg-white border border-[#EFEFEF]">
          <h3 class="font-display text-base font-bold text-[#111111]">Upload Brief</h3>
          <p class="mt-1 font-sans text-xs sm:text-sm text-[#333333]">Submit your dimensions, dieline template, or artwork files.</p>
        </div>

        <div class="p-6 rounded-2xl bg-white border border-[#EFEFEF]">
          <h3 class="font-display text-base font-bold text-[#111111]">Structural Audit</h3>
          <p class="mt-1 font-sans text-xs sm:text-sm text-[#333333]">Our prepress engineers check folds, bleeds, and panel geometry.</p>
        </div>

        <div class="p-6 rounded-2xl bg-white border border-[#EFEFEF]">
          <h3 class="font-display text-base font-bold text-[#111111]">CAD Assembly</h3>
          <p class="mt-1 font-sans text-xs sm:text-sm text-[#333333]">Build locked spot layers, glue knockouts, and 3mm bleeds.</p>
        </div>

        <div class="p-6 rounded-2xl bg-white border border-[#EFEFEF]">
          <h3 class="font-display text-base font-bold text-[#111111]">Instant Delivery</h3>
          <p class="mt-1 font-sans text-xs sm:text-sm text-[#333333]">Receive verified AI, PDF/X-1a, and EPS press files within 24 hours.</p>
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 6 — WHAT YOU RECEIVE ==================== -->
  <section class="py-16 sm:py-24 bg-[#F4F4F4] text-center border-t border-[#E5E7EB]">
    <div class="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-12">
        <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#B2ED96] text-[#111111] font-display text-[11px] font-bold tracking-[0.12em] uppercase">
          Deliverables
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111]">
          What You Receive in Every Order
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333]">
          Complete production-ready file package formatted for your converter.
        </p>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6 text-left">
        <div class="p-6 rounded-2xl bg-white border border-[#EFEFEF]">
          <div class="w-10 h-10 rounded-xl bg-[#B2ED96] text-white flex items-center justify-center mb-3">
            <i class="fa-solid fa-file-code text-sm"></i>
          </div>
          <h3 class="font-display text-base font-bold text-[#111111]">.AI / .EPS Master</h3>
          <p class="mt-1 font-sans text-xs sm:text-sm text-[#333333]">Editable vector file with isolated cut and crease layers.</p>
        </div>

        <div class="p-6 rounded-2xl bg-white border border-[#EFEFEF]">
          <div class="w-10 h-10 rounded-xl bg-[#B2ED96] text-white flex items-center justify-center mb-3">
            <i class="fa-solid fa-file-pdf text-sm"></i>
          </div>
          <h3 class="font-display text-base font-bold text-[#111111]">PDF/X-1a Mechanical</h3>
          <p class="mt-1 font-sans text-xs sm:text-sm text-[#333333]">Standardized print-ready mechanical with crop and bleed marks.</p>
        </div>

        <div class="p-6 rounded-2xl bg-white border border-[#EFEFEF]">
          <div class="w-10 h-10 rounded-xl bg-[#B2ED96] text-white flex items-center justify-center mb-3">
            <i class="fa-solid fa-cube text-sm"></i>
          </div>
          <h3 class="font-display text-base font-bold text-[#111111]">3D Box Mockup</h3>
          <p class="mt-1 font-sans text-xs sm:text-sm text-[#333333]">High-resolution rendered visual preview for client sign-off.</p>
        </div>

        <div class="p-6 rounded-2xl bg-white border border-[#EFEFEF]">
          <div class="w-10 h-10 rounded-xl bg-[#B2ED96] text-white flex items-center justify-center mb-3">
            <i class="fa-solid fa-shield-halved text-sm"></i>
          </div>
          <h3 class="font-display text-base font-bold text-[#111111]">Preflight Audit Report</h3>
          <p class="mt-1 font-sans text-xs sm:text-sm text-[#333333]">Detailed checklist confirming bleed, resolution, and color profiles.</p>
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 7 — RELATED PACKAGING GUIDES ==================== -->
  <section class="py-16 sm:py-24 bg-[#F4F4F4] text-center border-t border-[#E5E7EB]">
    <div class="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-12">
        <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#B2ED96] text-[#111111] font-display text-[11px] font-bold tracking-[0.12em] uppercase">
          Resources
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111]">
          Related Packaging Guides
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333]">
          Explore expert tips on box dielines, bleed setups, and carton preflight.
        </p>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-8 text-left">
        <a href="/blog/paper-bag-dieline-setup-print-ready-guide" class="group p-6 rounded-2xl bg-white border border-[#EFEFEF] flex flex-col justify-between">
          <div>
            <div class="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white mb-4 pra-image-placeholder">
              <img src="/assets/packaging-dielines-768.webp" alt="Packaging dieline guide" loading="lazy" class="w-full h-full object-cover" />
            </div>
            <h3 class="font-display text-lg font-bold text-[#111111]">How to Prepare CAD Dielines for Folding Cartons</h3>
            <p class="mt-2 font-sans text-sm text-[#333333]">Essential rules for bleed, folding scores, and glue-flap knockouts.</p>
          </div>
          <span class="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#111111]">Read Guide <i class="fa-solid fa-arrow-right text-[10px]"></i></span>
        </a>

        <a href="/blog/ai-packaging-design-print-ready-files" class="group p-6 rounded-2xl bg-white border border-[#EFEFEF] flex flex-col justify-between">
          <div>
            <div class="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white mb-4 pra-image-placeholder">
              <img src="/assets/packaging/box-design-600.webp" alt="Rigid box prepress guide" loading="lazy" class="w-full h-full object-cover" />
            </div>
            <h3 class="font-display text-lg font-bold text-[#111111]">Rigid Box &amp; Pouch Prepress Specifications</h3>
            <p class="mt-2 font-sans text-sm text-[#333333]">Avoiding common foil stamping and lamination misregistrations.</p>
          </div>
          <span class="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#111111]">Read Guide <i class="fa-solid fa-arrow-right text-[10px]"></i></span>
        </a>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 8 — FAQS ==================== -->
  <section id="service-faqs" class="py-16 sm:py-24 bg-[#F4F4F4] border-t border-[#E5E7EB] scroll-mt-20">
    <div class="max-w-[780px] mx-auto px-4 sm:px-6">
      <div class="text-center mb-12">
        <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#B2ED96] text-[#111111] font-display text-[11px] font-bold tracking-[0.12em] uppercase">
          FAQ
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111]">
          Packaging Dieline FAQs
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333]">Quick answers to common structural packaging questions.</p>
      </div>

      <div class="border border-[#EFEFEF] bg-white rounded-2xl p-4 sm:p-6" data-faq-accordion>
${faqsHtml}
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 9 — FINAL CTA ==================== -->
  <section class="py-16 sm:py-24 bg-[#F4F4F4] text-center border-t border-[#E5E7EB]">
    <div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
      <span class="inline-flex items-center justify-center px-4 py-1.5 rounded-full bg-[#B2ED96] text-[#111111] font-display text-xs font-bold tracking-[0.12em] uppercase">
        Get Started Today
      </span>
      <h2 class="mt-5 font-display text-3xl sm:text-4xl font-bold text-[#111111] tracking-tight">
        Ready to Prepare Your Packaging for Production?
      </h2>
      <p class="mt-4 text-base text-[#333333] max-w-xl mx-auto leading-relaxed">
        Upload your dieline or artwork to receive a firm technical quote within 4 business hours.
      </p>
      <div class="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3.5">
        <a href="${escapeHtml(briefHref)}" class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-full bg-[#1DBF73] hover:bg-[#65F1B0] text-white font-semibold text-sm transition-colors">
          <span>Get a Free Quote</span>
          <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
        </a>
        <a href="${escapeHtml(packagesHref)}" data-secondary-cta class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-full bg-transparent hover:bg-transparent border-[1.5px] border-[#1DBF73] hover:border-[#B2ED96] text-[#111111] font-semibold text-sm transition-colors">
          <span>View Packages</span>
          <i class="fa-solid fa-box-archive text-xs text-[#1DBF73]" aria-hidden="true"></i>
        </a>
      </div>
      <p class="text-xs text-[#64748B] mt-5">
        Strict NDA &amp; White-Label Confidentiality · ${escapeHtml(TRUST_PAYMENT_LINE)}
      </p>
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
    extraHeadHtml: buildHreflangHeadHtml(config),
  });
}

function renderApparelArtworkPage(config: ServicePageConfig): string {
  const briefHref = `/#submit-brief?service=${encodeURIComponent(config.slug)}`;
  const packagesHref = '/#packages';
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
      title: '22" DTF Gang-Sheet Nesting',
      description:
        'Space-optimized multi-graphic gang rolls (22"×24" to 22"×120") with uniform 0.25" cut margins.',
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
      (item) => `        <article class="rounded-2xl bg-white border border-[#EFEFEF] p-6 text-center flex flex-col items-center">
          <span class="w-12 h-12 rounded-xl bg-[#B2ED96] text-white flex items-center justify-center mb-4 shrink-0" aria-hidden="true">
            <i class="${escapeHtml(item.icon)} text-base"></i>
          </span>
          <h3 class="font-display text-lg font-bold text-[#111111] leading-snug">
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
    <div class="absolute inset-0 w-full h-full z-0 overflow-hidden bg-[#F4F4F4]">
      <picture class="block w-full h-full">
        <source srcset="/assets/POD Press.jpg" type="image/jpeg" />
        <img src="/assets/POD Press.jpg" alt="Production-ready apparel graphics and seamless textile patterns" loading="eager" fetchpriority="high" decoding="async" width="1600" height="500" class="w-full h-full object-cover object-center block" />
      </picture>
    </div>

    <div class="relative z-10 max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 w-full text-left">
      <div class="max-w-2xl space-y-4">
        <span class="inline-flex items-center justify-center px-4 py-1.5 rounded-full bg-[#B2ED96] text-[#111111] font-display text-xs font-bold tracking-[0.12em] uppercase">
          ${escapeHtml(config.eyebrow)}
        </span>
        <h1 class="font-display text-3xl sm:text-4xl lg:text-[44px] font-bold tracking-tight leading-[1.12] text-[#111111]">
          ${escapeHtml(config.h1)}
        </h1>
        <p class="font-sans text-base sm:text-lg text-[#333333] leading-relaxed">
          ${escapeHtml(config.heroSummary)}
        </p>
        <div class="flex flex-wrap items-center gap-3.5 pt-2">
          <a href="${escapeHtml(briefHref)}" class="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-full bg-[#1DBF73] hover:bg-[#65F1B0] text-white font-semibold text-sm transition-colors">
            <span>Submit Brief</span>
            <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
          </a>
          <a href="${escapeHtml(packagesHref)}" data-secondary-cta class="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-full bg-transparent hover:bg-transparent border-[1.5px] border-[#1DBF73] hover:border-[#B2ED96] text-[#111111] font-semibold text-sm transition-colors">
            <span>Select Packages</span>
            <i class="fa-solid fa-box-archive text-xs text-[#1DBF73]" aria-hidden="true"></i>
          </a>
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 1 — APPAREL ARTWORK CAPABILITIES ==================== -->
  <section class="py-14 sm:py-20 bg-[#F4F4F4] text-center border-t border-[#E5E7EB]">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-12 text-center">
        <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#B2ED96] text-[#111111] font-display text-[11px] font-bold tracking-[0.12em] uppercase">
          Production Capabilities
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111] leading-[1.15]">
          Apparel Artwork &amp; Textile Capabilities
        </h2>
        <p class="mt-3.5 font-sans text-base text-[#333333] leading-relaxed max-w-2xl mx-auto">
          Engineered garment graphics, seamless repeat patterns, and DTF gang sheets built for commercial apparel production.
        </p>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
${apparelServicesHtml}
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 2 — APPAREL PRODUCTION SOLUTIONS ==================== -->
  <section class="py-14 sm:py-20 bg-[#F4F4F4] text-center border-t border-[#E5E7EB]">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-12 text-center">
        <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#B2ED96] text-[#111111] font-display text-[11px] font-bold tracking-[0.12em] uppercase">
          Production Engineering
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111] leading-[1.15]">
          Apparel Production Solutions
        </h2>
        <p class="mt-3.5 font-sans text-base text-[#333333] leading-relaxed max-w-2xl mx-auto">
          Eliminate flawed textile seams, blurry transfer halos, and wasted film before sending artwork to print floors.
        </p>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
        <div class="rounded-2xl bg-white border border-[#EFEFEF] p-6 text-left flex flex-col justify-between">
          <div>
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#FEE2E2] text-[#DC2626] text-xs font-semibold">
              <i class="fa-solid fa-triangle-exclamation text-[11px]" aria-hidden="true"></i> Production Challenge
            </span>
            <h3 class="mt-3 font-display text-base font-bold text-[#111111]">Broken Textile Repeat Seams</h3>
            <p class="mt-1 font-sans text-xs sm:text-sm text-[#333333] leading-relaxed">
              Unchecked tile motifs create visible grid lines and mismatched seams across printed fabric yardage rolls.
            </p>
          </div>
          <div class="mt-5 pt-4 border-t border-[#EFEFEF]">
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#B2ED96] text-[#111111] text-xs font-semibold">
              <i class="fa-solid fa-circle-check text-[11px] text-[#1DBF73]" aria-hidden="true"></i> Engineered Solution
            </span>
            <h4 class="mt-2 font-display text-base font-bold text-[#111111]">3×3 Offset Verified Tiles</h4>
            <p class="mt-1 font-sans text-xs sm:text-sm text-[#333333] leading-relaxed">
              Mathematically calibrated vector and raster repeat tiles tested across 3×3 offset grids with zero seam artifacts.
            </p>
          </div>
        </div>

        <div class="rounded-2xl bg-white border border-[#EFEFEF] p-6 text-left flex flex-col justify-between">
          <div>
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#FEE2E2] text-[#DC2626] text-xs font-semibold">
              <i class="fa-solid fa-triangle-exclamation text-[11px]" aria-hidden="true"></i> Production Challenge
            </span>
            <h3 class="mt-3 font-display text-base font-bold text-[#111111]">DTF White Adhesive Halos</h3>
            <p class="mt-1 font-sans text-xs sm:text-sm text-[#333333] leading-relaxed">
              Semi-transparent feathered shadows trigger chalky white adhesive borders on dark cotton and blends.
            </p>
          </div>
          <div class="mt-5 pt-4 border-t border-[#EFEFEF]">
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#B2ED96] text-[#111111] text-xs font-semibold">
              <i class="fa-solid fa-circle-check text-[11px] text-[#1DBF73]" aria-hidden="true"></i> Engineered Solution
            </span>
            <h4 class="mt-2 font-display text-base font-bold text-[#111111]">100% Hard-Alpha Edge Choke</h4>
            <p class="mt-1 font-sans text-xs sm:text-sm text-[#333333] leading-relaxed">
              Inspected at 400% zoom with clean edge choke for crisp, borderless transfers on black garments.
            </p>
          </div>
        </div>

        <div class="rounded-2xl bg-white border border-[#EFEFEF] p-6 text-left flex flex-col justify-between">
          <div>
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#FEE2E2] text-[#DC2626] text-xs font-semibold">
              <i class="fa-solid fa-triangle-exclamation text-[11px]" aria-hidden="true"></i> Production Challenge
            </span>
            <h3 class="mt-3 font-display text-base font-bold text-[#111111]">Misaligned Cut-and-Sew Seams</h3>
            <p class="mt-1 font-sans text-xs sm:text-sm text-[#333333] leading-relaxed">
              Artwork placed without factory seam allowance gets cropped at collar, sleeve, and binding stitch lines.
            </p>
          </div>
          <div class="mt-5 pt-4 border-t border-[#EFEFEF]">
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#B2ED96] text-[#111111] text-xs font-semibold">
              <i class="fa-solid fa-circle-check text-[11px] text-[#1DBF73]" aria-hidden="true"></i> Engineered Solution
            </span>
            <h4 class="mt-2 font-display text-base font-bold text-[#111111]">Tech-Pack Seam Bleed Mapping</h4>
            <p class="mt-1 font-sans text-xs sm:text-sm text-[#333333] leading-relaxed">
              Full-bleed layouts mapped cleanly past graded stitch contours for hoodies, jerseys, and activewear.
            </p>
          </div>
        </div>

        <div class="rounded-2xl bg-white border border-[#EFEFEF] p-6 text-left flex flex-col justify-between">
          <div>
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#FEE2E2] text-[#DC2626] text-xs font-semibold">
              <i class="fa-solid fa-triangle-exclamation text-[11px]" aria-hidden="true"></i> Production Challenge
            </span>
            <h3 class="mt-3 font-display text-base font-bold text-[#111111]">Wasted Gang-Sheet Film</h3>
            <p class="mt-1 font-sans text-xs sm:text-sm text-[#333333] leading-relaxed">
              Unorganized loose files leave empty gaps across expensive PET transfer rolls, driving up print costs.
            </p>
          </div>
          <div class="mt-5 pt-4 border-t border-[#EFEFEF]">
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#B2ED96] text-[#111111] text-xs font-semibold">
              <i class="fa-solid fa-circle-check text-[11px] text-[#1DBF73]" aria-hidden="true"></i> Engineered Solution
            </span>
            <h4 class="mt-2 font-display text-base font-bold text-[#111111]">High-Density 22" Roll Nesting</h4>
            <p class="mt-1 font-sans text-xs sm:text-sm text-[#333333] leading-relaxed">
              Interlocked multi-graphic roll layouts with uniform 0.25" cut margins cutting film transfer waste.
            </p>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 3 — GARMENT LAYOUTS & ARTWORK COMPARISONS ==================== -->
  <section class="py-14 sm:py-20 bg-[#F4F4F4] text-center border-t border-[#E5E7EB]">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-12 text-center">
        <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#B2ED96] text-[#111111] font-display text-[11px] font-bold tracking-[0.12em] uppercase">
          Print Zones &amp; Proof Inspection
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111] leading-[1.15]">
          Engineered for Exact Garment Print Zones &amp; Zero Film Waste
        </h2>
        <p class="mt-3.5 font-sans text-base text-[#333333] leading-relaxed max-w-2xl mx-auto">
          Calibrated print-zone dimensions and tight 22-inch DTF gang-sheet nesting prevent floor errors and film waste.
        </p>
      </div>

      <!-- Garment Blueprint & Gang Sheet Nesting SVGs -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start text-left mb-16">
        <figure class="border-t-2 border-[#1DBF73] pt-6">
          <figcaption class="font-display text-xl font-bold text-[#111111] mb-4">
            Calibrated Garment Placement &amp; Line Specs
          </figcaption>
          <div class="rounded-2xl bg-white border border-[#EFEFEF] p-4">
            <svg viewBox="0 0 380 210" class="w-full h-auto block" role="img" aria-label="Garment placement blueprint showing Left Chest 3.5 to 4 inches, Full Front or Back 12 by 16 inches, Sleeve 3 by 3 inches, Neck Tag 2.5 inches, 300 DPI and 0.5mm minimum line weight">
              <rect x="0" y="0" width="380" height="210" rx="10" fill="#FFFFFF" />
              <path d="M126 24 L154 24 C162 38, 178 38, 186 24 L214 24 L268 46 L252 88 L228 80 L228 186 L112 186 L112 80 L88 88 L72 46 Z" fill="#F4F4F4" stroke="#1DBF73" stroke-width="2" />
              <rect x="155" y="34" width="30" height="14" rx="2" fill="#FFFFFF" stroke="#1DBF73" stroke-width="1.2" stroke-dasharray="2 2" />
              <rect x="190" y="62" width="26" height="24" rx="2" fill="#B2ED96" fill-opacity="0.35" stroke="#1DBF73" stroke-width="1.4" />
              <rect x="132" y="64" width="76" height="96" rx="4" fill="#B2ED96" fill-opacity="0.22" stroke="#1DBF73" stroke-width="1.5" stroke-dasharray="4 3" />
              <text x="170" y="109" text-anchor="middle" font-size="10" font-weight="700" fill="#111111" font-family="sans-serif">FULL FRONT / BACK</text>
              <text x="170" y="124" text-anchor="middle" font-size="10" font-weight="600" fill="#111111" font-family="sans-serif">12" × 16"</text>
              <rect x="82" y="54" width="20" height="20" rx="2" fill="#B2ED96" fill-opacity="0.35" stroke="#1DBF73" stroke-width="1.4" />
              <line x1="216" y1="74" x2="264" y2="74" stroke="#1DBF73" stroke-width="1" />
              <text x="268" y="72" text-anchor="start" font-size="9" font-weight="700" fill="#111111" font-family="sans-serif">Left Chest</text>
              <text x="268" y="83" text-anchor="start" font-size="9" font-weight="700" fill="#111111" font-family="sans-serif">3.5"–4" wide</text>
              <line x1="170" y1="34" x2="264" y2="26" stroke="#1DBF73" stroke-width="1" />
              <text x="268" y="25" text-anchor="start" font-size="9" font-weight="700" fill="#111111" font-family="sans-serif">Neck Tag: 2.5"</text>
              <line x1="82" y1="64" x2="58" y2="112" stroke="#1DBF73" stroke-width="1" />
              <text x="14" y="114" text-anchor="start" font-size="9" font-weight="700" fill="#111111" font-family="sans-serif">Sleeve</text>
              <text x="14" y="125" text-anchor="start" font-size="9" font-weight="700" fill="#111111" font-family="sans-serif">3" × 3"</text>
              <rect x="264" y="142" width="102" height="22" rx="6" fill="#F4F4F4" stroke="#EFEFEF" />
              <text x="315" y="156" text-anchor="middle" font-size="9" font-weight="700" fill="#111111" font-family="sans-serif">300 DPI · sRGB</text>
              <rect x="264" y="170" width="102" height="22" rx="6" fill="#F4F4F4" stroke="#EFEFEF" />
              <text x="315" y="184" text-anchor="middle" font-size="9" font-weight="700" fill="#111111" font-family="sans-serif">Min Line: 0.5mm</text>
            </svg>
          </div>
        </figure>

        <figure class="border-t-2 border-[#1DBF73] pt-6">
          <figcaption class="font-display text-xl font-bold text-[#111111] mb-4">
            High-Density 22" DTF Gang-Sheet Nesting
          </figcaption>
          <div class="rounded-2xl bg-white border border-[#EFEFEF] p-4">
            <svg viewBox="0 0 380 210" class="w-full h-auto block" role="img" aria-label="22-inch DTF gang sheet nesting diagram showing tightly packed front prints, sleeve hits, and neck labels with 0.25-inch cut margins">
              <rect x="0" y="0" width="380" height="210" rx="10" fill="#FFFFFF" />
              <line x1="34" y1="20" x2="346" y2="20" stroke="#1DBF73" stroke-width="1.4" />
              <line x1="34" y1="15" x2="34" y2="25" stroke="#1DBF73" stroke-width="1.4" />
              <line x1="346" y1="15" x2="346" y2="25" stroke="#1DBF73" stroke-width="1.4" />
              <rect x="122" y="10" width="136" height="18" rx="4" fill="#B2ED96" />
              <text x="190" y="23" text-anchor="middle" font-size="10" font-weight="700" fill="#111111" font-family="sans-serif">22" DTF ROLL WIDTH</text>
              <rect x="34" y="34" width="312" height="148" rx="6" fill="#F4F4F4" stroke="#1DBF73" stroke-width="1.6" stroke-dasharray="5 3" />
              <rect x="44" y="44" width="110" height="128" rx="5" fill="#B2ED96" fill-opacity="0.3" stroke="#1DBF73" stroke-width="1.4" />
              <text x="99" y="104" text-anchor="middle" font-size="10" font-weight="700" fill="#111111" font-family="sans-serif">BACK PRINT</text>
              <text x="99" y="118" text-anchor="middle" font-size="9" font-weight="600" fill="#111111" font-family="sans-serif">12" × 15"</text>
              <rect x="164" y="44" width="92" height="90" rx="5" fill="#B2ED96" fill-opacity="0.3" stroke="#1DBF73" stroke-width="1.4" />
              <text x="210" y="88" text-anchor="middle" font-size="10" font-weight="700" fill="#111111" font-family="sans-serif">FRONT</text>
              <text x="210" y="101" text-anchor="middle" font-size="9" font-weight="600" fill="#111111" font-family="sans-serif">10" × 11"</text>
              <rect x="266" y="44" width="70" height="42" rx="4" fill="#FFFFFF" stroke="#1DBF73" stroke-width="1.3" />
              <text x="301" y="68" text-anchor="middle" font-size="9" font-weight="700" fill="#111111" font-family="sans-serif">CHEST 4"</text>
              <rect x="266" y="94" width="70" height="40" rx="4" fill="#FFFFFF" stroke="#1DBF73" stroke-width="1.3" />
              <text x="301" y="117" text-anchor="middle" font-size="9" font-weight="700" fill="#111111" font-family="sans-serif">SLEEVE 3"</text>
              <rect x="164" y="142" width="52" height="30" rx="4" fill="#FFFFFF" stroke="#1DBF73" stroke-width="1.2" />
              <text x="190" y="160" text-anchor="middle" font-size="8.5" font-weight="700" fill="#111111" font-family="sans-serif">NECK 2.5"</text>
              <rect x="224" y="142" width="52" height="30" rx="4" fill="#FFFFFF" stroke="#1DBF73" stroke-width="1.2" />
              <text x="250" y="160" text-anchor="middle" font-size="8.5" font-weight="700" fill="#111111" font-family="sans-serif">NECK 2.5"</text>
              <rect x="284" y="142" width="52" height="30" rx="4" fill="#FFFFFF" stroke="#1DBF73" stroke-width="1.2" />
              <text x="310" y="160" text-anchor="middle" font-size="8.5" font-weight="700" fill="#111111" font-family="sans-serif">NECK 2.5"</text>
              <text x="190" y="199" text-anchor="middle" font-size="9.5" font-weight="700" fill="#111111" font-family="sans-serif">0.25" UNIFORM SCISSOR CUT MARGINS · ZERO WASTED FILM</text>
            </svg>
          </div>
        </figure>
      </div>

      <!-- Before & After Proof Comparison -->
      <div id="proof" class="scroll-mt-20">
        <div class="max-w-3xl mx-auto mb-10 text-center">
          <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#B2ED96] text-[#111111] font-display text-[11px] font-bold tracking-[0.12em] uppercase">
            400% Alpha Channel Inspection
          </span>
          <h3 class="mt-4 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#111111] leading-[1.15]">
            Before &amp; After: DTF Edge Cleanup &amp; Dark-Garment Precision
          </h3>
          <p class="mt-3.5 font-sans text-base text-[#333333] leading-relaxed max-w-2xl mx-auto">
            Compare fuzzy semi-transparent white halos against razor-sharp 300 DPI alpha-cleaned edges on dark cotton.
          </p>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start text-left">
          <figure class="space-y-3">
            <figcaption class="font-display text-lg font-bold text-[#111111]">
              Fuzzy White Adhesive Halo &amp; Jagged Low-DPI Edges
            </figcaption>
            <div class="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white pra-image-placeholder">
              <svg viewBox="0 0 360 270" class="w-full h-full block" role="img" aria-label="Before comparison on dark cotton garment showing semi-transparent white adhesive halo and jagged pixelated corners">
                <rect x="0" y="0" width="360" height="270" fill="#FFFFFF" />
                <path d="M0 45 H360 M0 90 H360 M0 135 H360 M0 180 H360 M0 225 H360" stroke="#EFEFEF" stroke-width="1" />
                <circle cx="130" cy="122" r="52" fill="none" stroke="#94A3B8" stroke-opacity="0.45" stroke-width="10" stroke-dasharray="3 2" />
                <circle cx="130" cy="122" r="48" fill="none" stroke="#CBD5E1" stroke-opacity="0.85" stroke-width="4" />
                <polygon points="130,82 162,102 156,152 104,152 98,102" fill="#1DBF73" stroke="#94A3B8" stroke-width="2" stroke-dasharray="4 1" />
                <text x="130" y="128" text-anchor="middle" font-size="14" font-weight="800" fill="#FFFFFF" font-family="sans-serif">72 DPI</text>
                <circle cx="272" cy="116" r="48" fill="#FFFFFF" stroke="#DC2626" stroke-width="2" />
                <line x1="176" y1="108" x2="225" y2="108" stroke="#DC2626" stroke-width="1.4" stroke-dasharray="3 3" />
                <rect x="242" y="94" width="12" height="12" fill="#CBD5E1" stroke="#94A3B8" stroke-width="0.5" />
                <rect x="254" y="94" width="12" height="12" fill="#E2E8F0" stroke="#94A3B8" stroke-width="0.5" />
                <rect x="266" y="106" width="14" height="28" fill="#1DBF73" />
                <text x="272" y="148" text-anchor="middle" font-size="8.5" font-weight="700" fill="#DC2626" font-family="sans-serif">WHITE HALO PIXELS</text>
                <text x="180" y="230" text-anchor="middle" font-size="10" font-weight="700" fill="#DC2626" font-family="sans-serif">1–30% ALPHA FRINGE = CHALKY WHITE OUTLINE ON DARK SHIRT</text>
              </svg>
            </div>
            <ul class="space-y-2 text-sm text-[#333333]">
              <li class="flex items-start gap-2.5"><i class="fa-solid fa-xmark text-[#DC2626] mt-1 shrink-0" aria-hidden="true"></i><span>Semi-transparent feathered shadows trigger white glue spray on dark garments</span></li>
              <li class="flex items-start gap-2.5"><i class="fa-solid fa-xmark text-[#DC2626] mt-1 shrink-0" aria-hidden="true"></i><span>Low-DPI raster upscaling causes stair-stepped, pixelated edges</span></li>
            </ul>
          </figure>

          <figure class="space-y-3">
            <figcaption class="font-display text-lg font-bold text-[#111111]">
              Razor-Sharp Hard-Alpha Graphic with Zero Halo
            </figcaption>
            <div class="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white pra-image-placeholder">
              <svg viewBox="0 0 360 270" class="w-full h-full block" role="img" aria-label="After comparison on dark cotton garment showing 300 DPI transparent edge cleanup with zero white border">
                <rect x="0" y="0" width="360" height="270" fill="#FFFFFF" />
                <path d="M0 45 H360 M0 90 H360 M0 135 H360 M0 180 H360 M0 225 H360" stroke="#EFEFEF" stroke-width="1" />
                <polygon points="130,82 162,102 156,152 104,152 98,102" fill="#1DBF73" />
                <text x="130" y="128" text-anchor="middle" font-size="13" font-weight="800" fill="#FFFFFF" font-family="sans-serif">300 DPI</text>
                <circle cx="272" cy="116" r="48" fill="#FFFFFF" stroke="#1DBF73" stroke-width="2" />
                <line x1="162" y1="108" x2="225" y2="108" stroke="#1DBF73" stroke-width="1.4" />
                <path d="M250 136 L272 92 L294 136 Z" fill="#1DBF73" />
                <text x="272" y="150" text-anchor="middle" font-size="8.5" font-weight="700" fill="#111111" font-family="sans-serif">0% HALO · CRISP EDGE</text>
                <text x="180" y="230" text-anchor="middle" font-size="10" font-weight="700" fill="#111111" font-family="sans-serif">100% HARD-ALPHA CHOKED MASK · CLEAN DARK GARMENT PRINT</text>
              </svg>
            </div>
            <ul class="space-y-2 text-sm text-[#333333]">
              <li class="flex items-start gap-2.5"><i class="fa-solid fa-check text-[#1DBF73] mt-1 shrink-0" aria-hidden="true"></i><span>100% hard-alpha perimeter with inward edge choke and zero white halo</span></li>
              <li class="flex items-start gap-2.5"><i class="fa-solid fa-check text-[#1DBF73] mt-1 shrink-0" aria-hidden="true"></i><span>True 300 DPI sRGB PNG plus editable vector masters ready for production</span></li>
            </ul>
          </figure>
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 4 — PRODUCTION-READY FILES & DELIVERABLES ==================== -->
  <section class="py-14 sm:py-20 bg-[#F4F4F4] text-center border-t border-[#E5E7EB]">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-3xl mx-auto mb-12 text-center">
        <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#B2ED96] text-[#111111] font-display text-[11px] font-bold tracking-[0.12em] uppercase">
          Factory Deliverables
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111] leading-[1.15]">
          Production-Ready Files &amp; Prepress Deliverables
        </h2>
        <p class="mt-3.5 font-sans text-base text-[#333333] leading-relaxed max-w-2xl mx-auto">
          Layered vector masters, high-resolution tiles, and press-verified outputs formatted for apparel mills and print shops.
        </p>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch text-left">
        <!-- Tile & Fabric Yardage Repeat Visual Preview -->
        <div class="rounded-2xl bg-white border border-[#EFEFEF] overflow-hidden flex flex-col items-center text-center">
          <div class="aspect-[4/3] w-full overflow-hidden bg-white pra-image-placeholder">
            <picture class="block w-full h-full">
              <source srcset="/assets/merchandise-pattern-768.avif 768w, /assets/merchandise-pattern.avif 1400w" sizes="(max-width: 1024px) 100vw, 540px" type="image/avif" />
              <source srcset="/assets/merchandise-pattern-768.webp 768w, /assets/merchandise-pattern.webp 1400w" sizes="(max-width: 1024px) 100vw, 540px" type="image/webp" />
              <img src="/assets/merchandise-pattern-768.webp" alt="Production seamless textile repeat pattern and apparel graphics preview" loading="lazy" decoding="async" width="1400" height="933" class="w-full h-full object-cover object-center block" />
            </picture>
          </div>
          <div class="p-5 sm:p-6 text-center">
            <h3 class="font-display text-lg font-bold text-[#111111]">Seamless Repeat &amp; Fabric Yardage</h3>
            <p class="mt-2 font-sans text-sm text-[#333333] leading-relaxed max-w-md mx-auto">
              Full-bleed straight-block and half-drop repeat swatches calibrated for fabric rolls and AOP cut-and-sew panels.
            </p>
          </div>
        </div>

        <!-- Master Formats & Prepress QC Checklist -->
        <div class="rounded-2xl bg-white border border-[#EFEFEF] p-6 sm:p-8 flex flex-col justify-between text-left">
          <div>
            <h3 class="font-display text-lg font-bold text-[#111111] mb-4 text-center sm:text-left">
              Production File Formats
            </h3>
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
              <div class="rounded-xl bg-[#F4F4F4] border border-[#EFEFEF] p-3 text-center">
                <span class="font-display text-sm font-bold text-[#111111] block">.AI</span>
                <span class="text-[11px] text-[#333333] block mt-0.5">Vector &amp; Live Swatches</span>
              </div>
              <div class="rounded-xl bg-[#F4F4F4] border border-[#EFEFEF] p-3 text-center">
                <span class="font-display text-sm font-bold text-[#111111] block">.EPS</span>
                <span class="text-[11px] text-[#333333] block mt-0.5">Commercial Master</span>
              </div>
              <div class="rounded-xl bg-[#F4F4F4] border border-[#EFEFEF] p-3 text-center">
                <span class="font-display text-sm font-bold text-[#111111] block">.SVG</span>
                <span class="text-[11px] text-[#333333] block mt-0.5">Scalable Asset</span>
              </div>
              <div class="rounded-xl bg-[#F4F4F4] border border-[#EFEFEF] p-3 text-center">
                <span class="font-display text-sm font-bold text-[#111111] block">.PDF</span>
                <span class="text-[11px] text-[#333333] block mt-0.5">Press-Ready Rolls</span>
              </div>
              <div class="rounded-xl bg-[#F4F4F4] border border-[#EFEFEF] p-3 text-center col-span-2 sm:col-span-1">
                <span class="font-display text-sm font-bold text-[#111111] block">.PNG</span>
                <span class="text-[11px] text-[#333333] block mt-0.5">300 DPI Hard-Alpha</span>
              </div>
            </div>

            <h3 class="font-display text-lg font-bold text-[#111111] mb-3 text-center sm:text-left">
              Prepress Quality Checklist
            </h3>
            <ul class="space-y-2.5 text-xs sm:text-sm text-[#333333]">
              <li class="flex items-start gap-2.5">
                <i class="fa-solid fa-circle-check text-[#1DBF73] mt-0.5 shrink-0" aria-hidden="true"></i>
                <span>Exact print zones scaled to target garment blanks (chest, back, sleeve, neck).</span>
              </li>
              <li class="flex items-start gap-2.5">
                <i class="fa-solid fa-circle-check text-[#1DBF73] mt-0.5 shrink-0" aria-hidden="true"></i>
                <span>Seamless repeat integrity verified across live 3×3 offset tiling grids.</span>
              </li>
              <li class="flex items-start gap-2.5">
                <i class="fa-solid fa-circle-check text-[#1DBF73] mt-0.5 shrink-0" aria-hidden="true"></i>
                <span>100% hard-alpha edge choke stripping white adhesive fringes on dark cotton.</span>
              </li>
              <li class="flex items-start gap-2.5">
                <i class="fa-solid fa-circle-check text-[#1DBF73] mt-0.5 shrink-0" aria-hidden="true"></i>
                <span>Color calibrated for dye-sublimation profiles and commercial DTF inks.</span>
              </li>
            </ul>
          </div>

          <div class="mt-6 pt-5 border-t border-[#EFEFEF] flex flex-wrap items-center justify-between gap-3 text-xs text-[#111111]">
            <span class="font-semibold">Related Workflows:</span>
            <div class="flex flex-wrap items-center gap-3">
              <a href="/services/manual-vector-tracing" class="underline hover:text-[#1DBF73]">Manual Vector Tracing</a>
              <a href="/services/pod-prepress-vector-design" class="underline hover:text-[#1DBF73]">POD Prepress</a>
              <a href="/blog/dtf-file-setup-guide" class="underline hover:text-[#1DBF73]">DTF Setup Guide</a>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 5 — FAQS ==================== -->
  <section id="service-faqs" class="py-14 sm:py-20 bg-[#F4F4F4] border-t border-[#E5E7EB] scroll-mt-20">
    <div class="max-w-[780px] mx-auto px-4 sm:px-6">
      <div class="text-center mb-10">
        <span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#B2ED96] text-[#111111] font-display text-[11px] font-bold tracking-[0.12em] uppercase">
          Apparel &amp; Textile FAQs
        </span>
        <h2 class="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111]">
          Apparel Artwork &amp; Seamless Pattern FAQs
        </h2>
        <p class="mt-3.5 font-sans text-base text-[#333333] leading-relaxed max-w-xl mx-auto">
          Quick answers on DTF halo removal, 22-inch gang sheets, seamless textile patterns, and garment placement.
        </p>
      </div>

      <div class="border border-[#EFEFEF] bg-white rounded-2xl p-4 sm:p-6" data-faq-accordion>
${faqsHtml}
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 6 — FINAL CTA ==================== -->
  <section class="py-16 sm:py-20 bg-[#F4F4F4] text-center border-t border-[#E5E7EB]">
    <div class="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
      <span class="inline-flex items-center justify-center px-4 py-1.5 rounded-full bg-[#B2ED96] text-[#111111] font-display text-xs font-bold tracking-[0.12em] uppercase">
        Apparel &amp; Textile Prepress Studio
      </span>
      <h2 class="mt-5 font-display text-3xl sm:text-4xl font-bold text-[#111111] tracking-tight">
        Ready to Prepare Your Next Apparel or Textile Collection?
      </h2>
      <p class="mt-4 text-base text-[#333333] max-w-xl mx-auto leading-relaxed">
        Submit your garment templates, seamless pattern specs, or DTF roll brief for press-ready deliverables.
      </p>
      <div class="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3.5">
        <a href="${escapeHtml(briefHref)}" class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-full bg-[#1DBF73] hover:bg-[#65F1B0] text-white font-semibold text-sm transition-colors">
          <span>Submit Brief</span>
          <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
        </a>
        <a href="${escapeHtml(packagesHref)}" data-secondary-cta class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-full bg-transparent hover:bg-transparent border-[1.5px] border-[#1DBF73] hover:border-[#B2ED96] text-[#111111] font-semibold text-sm transition-colors">
          <span>Select Packages</span>
          <i class="fa-solid fa-box-archive text-xs text-[#1DBF73]" aria-hidden="true"></i>
        </a>
      </div>
      <p class="text-xs text-[#333333] mt-5">
        Strict NDA &amp; White-Label Confidentiality · ${escapeHtml(TRUST_PAYMENT_LINE)}
      </p>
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
    extraHeadHtml: buildHreflangHeadHtml(config),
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

  // Dedicated POD Prepress & Vector Design page (/services/pod-prepress-vector-design)
  const briefHref = `/#submit-brief?service=${encodeURIComponent(config.slug)}`;
  const packagesHref = '/#packages';
  const jsonLd = buildServiceJsonLd(config);
  const faqsHtml = renderFaqsMarkup(config);
  const { proof } = config;

  const mainHtml = `  <!-- ==================== HERO (1600x500 Background Banner) ==================== -->
  <section class="relative w-full max-w-[1600px] mx-auto h-[500px] overflow-hidden flex items-center">
    <div class="absolute inset-0 w-full h-full z-0 overflow-hidden bg-[#F4F4F4]">
      <picture class="block w-full h-full">
        <source srcset="/assets/POD Press.jpg" type="image/jpeg" />
        <img src="/assets/POD Press.jpg" alt="Print-on-Demand prepress and vector design" loading="eager" fetchpriority="high" decoding="async" width="1600" height="500" class="w-full h-full object-cover object-center block" />
      </picture>
    </div>

    <div class="relative z-10 max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 w-full text-left">
      <div class="max-w-2xl space-y-4">
        <span class="inline-flex items-center justify-center px-4 py-1.5 rounded-full bg-[#B2ED96] text-[#111111] font-display text-xs font-bold tracking-[0.12em] uppercase">
          ${escapeHtml(config.eyebrow)}
        </span>
        <h1 class="font-display text-3xl sm:text-4xl lg:text-[44px] font-bold tracking-tight leading-[1.12] text-[#111111]">
          ${escapeHtml(config.h1)}
        </h1>
        <p class="font-sans text-base sm:text-lg text-[#333333] leading-relaxed">
          ${escapeHtml(config.heroSummary)}
        </p>
        <div class="flex flex-wrap items-center gap-3.5 pt-2">
          <a href="${escapeHtml(briefHref)}" class="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-full bg-[#1DBF73] hover:bg-[#65F1B0] text-white font-semibold text-sm transition-colors">
            <span>Submit Quick Brief</span>
            <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
          </a>
          <a href="${escapeHtml(packagesHref)}" data-secondary-cta class="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-full bg-transparent hover:bg-transparent border-[1.5px] border-[#1DBF73] hover:border-[#B2ED96] text-[#111111] font-semibold text-sm transition-colors">
            <span>Start a Monthly Plan</span>
            <i class="fa-solid fa-box-archive text-xs text-[#1DBF73]" aria-hidden="true"></i>
          </a>
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 1 — INTRODUCTION ==================== -->
  <section class="py-16 sm:py-22 bg-[#F4F4F4]">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
      <div class="lg:col-span-5 text-left">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111] leading-[1.15]">
          Print-Ready Artwork Built for Fulfillment Automation
        </h2>
        <p class="mt-4 font-sans text-base text-[#333333] leading-relaxed max-w-md">
          Turn rough AI drafts and Canva exports into clean 300 DPI files backed by editable vectors.
        </p>
      </div>
      <div class="lg:col-span-7">
        <div class="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white pra-image-placeholder">
          <picture class="block w-full h-full">
            <source srcset="/assets/vector-engineering-640.avif 640w, /assets/vector-engineering.avif 1024w" sizes="(max-width: 1024px) 100vw, 720px" type="image/avif" />
            <source srcset="/assets/vector-engineering-640.webp 640w, /assets/vector-engineering.webp 1024w" sizes="(max-width: 1024px) 100vw, 720px" type="image/webp" />
            <img src="/assets/vector-engineering-640.webp" alt="Print-on-Demand vector prepress artwork reconstruction preview" loading="lazy" decoding="async" width="1024" height="768" class="w-full h-full object-cover object-center block" />
          </picture>
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 2 — POD PREPRESS & MULTI-SKU ADAPTATION (SINGLE CARD SECTION) ==================== -->
  <section class="py-16 sm:py-24 bg-[#F4F4F4] border-t border-[#E5E7EB]">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-2xl mb-12 text-left">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111] leading-[1.15]">
          POD Prepress &amp; Multi-SKU Adaptation
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333] leading-relaxed">
          From AI text repair to full catalog sizing, every design ships upload-ready.
        </p>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-8">
        <article class="rounded-2xl bg-white border border-[#EFEFEF] overflow-hidden flex flex-col">
          <div class="aspect-[4/3] w-full overflow-hidden bg-white pra-image-placeholder">
            <svg viewBox="0 0 480 360" class="w-full h-full block" role="img" aria-label="Warped raster lettering reconstructed into crisp Bezier vector geometry">
              <rect width="480" height="360" fill="#FFFFFF" />
              <rect x="28" y="42" width="196" height="276" rx="10" fill="#F4F4F4" stroke="#E2E8F0" stroke-width="1.5" />
              <text x="126" y="74" text-anchor="middle" font-size="11" font-weight="700" fill="#DB5461" font-family="sans-serif">RAW AI / RASTER</text>
              <rect x="54" y="102" width="144" height="144" rx="6" fill="#FFFFFF" stroke="#CBD5E1" stroke-dasharray="4 3" />
              <path d="M84 188 L104 128 L124 184 L144 134 L168 188" fill="none" stroke="#94A3B8" stroke-width="8" stroke-linejoin="bevel" stroke-dasharray="6 3" />
              <text x="126" y="274" text-anchor="middle" font-size="12" font-weight="600" fill="#64748B" font-family="sans-serif">Boxed BG · Warped Type</text>
              <path d="M230 180 H252" stroke="#1DBF73" stroke-width="3" stroke-linecap="round" />
              <polygon points="250,173 262,180 250,187" fill="#1DBF73" />
              <rect x="266" y="42" width="186" height="276" rx="10" fill="#FFFFFF" stroke="#1DBF73" stroke-width="1.8" />
              <text x="359" y="74" text-anchor="middle" font-size="11" font-weight="700" fill="#111111" font-family="sans-serif">CLEAN VECTOR</text>
              <path d="M294 214 C314 140, 336 122, 359 122 C382 122, 404 140, 424 214" fill="none" stroke="#1DBF73" stroke-width="6" stroke-linecap="round" />
              <circle cx="359" cy="122" r="5" fill="#111111" />
              <line x1="326" y1="122" x2="392" y2="122" stroke="#1DBF73" stroke-width="1.5" />
              <circle cx="326" cy="122" r="3.5" fill="#1DBF73" />
              <circle cx="392" cy="122" r="3.5" fill="#1DBF73" />
              <text x="359" y="274" text-anchor="middle" font-size="12" font-weight="700" fill="#111111" font-family="sans-serif">Crisp Bezier · Zero BG</text>
            </svg>
          </div>
          <div class="p-6 text-left">
            <h3 class="font-display text-xl font-bold text-[#111111]">Artwork Reconstruction</h3>
            <p class="mt-2 font-sans text-sm text-[#333333] leading-relaxed">
              Redraw garbled AI text and blurry drafts into clean Bezier vectors.
            </p>
          </div>
        </article>

        <article class="rounded-2xl bg-white border border-[#EFEFEF] overflow-hidden flex flex-col">
          <div class="aspect-[4/3] w-full overflow-hidden bg-white pra-image-placeholder">
            <svg viewBox="0 0 480 360" class="w-full h-full block" role="img" aria-label="Dark and light garment 300 DPI transparent PNG fulfillment previews">
              <rect width="480" height="360" fill="#FFFFFF" />
              <path d="M58 76 L100 60 C114 78, 146 78, 160 60 L202 76 L224 128 L194 140 L194 294 L66 294 L66 140 L36 128 Z" fill="#1E3A2F" />
              <circle cx="130" cy="164" r="36" fill="none" stroke="#FFFFFF" stroke-width="4" />
              <text x="130" y="169" text-anchor="middle" font-size="13" font-weight="800" fill="#B2ED96" font-family="sans-serif">LIGHT INK</text>
              <text x="130" y="324" text-anchor="middle" font-size="12" font-weight="700" fill="#111111" font-family="sans-serif">Dark Garment Variant</text>
              <path d="M278 76 L320 60 C334 78, 366 78, 380 60 L422 76 L444 128 L414 140 L414 294 L286 294 L286 140 L256 128 Z" fill="#F4F4F4" stroke="#CBD5E1" stroke-width="1.5" />
              <circle cx="350" cy="164" r="36" fill="none" stroke="#334155" stroke-width="4" />
              <text x="350" y="169" text-anchor="middle" font-size="13" font-weight="800" fill="#111111" font-family="sans-serif">DARK INK</text>
              <text x="350" y="324" text-anchor="middle" font-size="12" font-weight="700" fill="#111111" font-family="sans-serif">Light Garment Variant</text>
            </svg>
          </div>
          <div class="p-6 text-left">
            <h3 class="font-display text-xl font-bold text-[#111111]">Print-Ready File Preparation</h3>
            <p class="mt-2 font-sans text-sm text-[#333333] leading-relaxed">
              Export halo-free 300 DPI transparent PNGs for dark and light blanks.
            </p>
          </div>
        </article>

        <article class="rounded-2xl bg-white border border-[#EFEFEF] overflow-hidden flex flex-col">
          <div class="aspect-[4/3] w-full overflow-hidden bg-white pra-image-placeholder">
            <svg viewBox="0 0 480 360" class="w-full h-full block" role="img" aria-label="Multi-SKU sizing grid across 4500 by 5400 tee, 11oz mug wrap, tote bag, and poster template">
              <rect width="480" height="360" fill="#FFFFFF" />
              <rect x="36" y="42" width="170" height="196" rx="8" fill="#FFFFFF" stroke="#1DBF73" stroke-width="1.8" />
              <text x="121" y="72" text-anchor="middle" font-size="11" font-weight="700" fill="#111111" font-family="sans-serif">TEE · 4500 × 5400</text>
              <rect x="64" y="88" width="114" height="128" rx="6" fill="#F4F4F4" stroke="#1DBF73" stroke-dasharray="4 3" />
              <circle cx="121" cy="152" r="28" fill="#B2ED96" fill-opacity="0.45" stroke="#1DBF73" stroke-width="2" />
              <rect x="234" y="42" width="210" height="90" rx="8" fill="#FFFFFF" stroke="#1DBF73" stroke-width="1.8" />
              <text x="339" y="70" text-anchor="middle" font-size="11" font-weight="700" fill="#111111" font-family="sans-serif">MUG WRAP · 11OZ / 15OZ</text>
              <rect x="256" y="82" width="166" height="36" rx="4" fill="#F4F4F4" stroke="#1DBF73" stroke-dasharray="4 3" />
              <rect x="234" y="150" width="98" height="168" rx="8" fill="#FFFFFF" stroke="#1DBF73" stroke-width="1.8" />
              <text x="283" y="178" text-anchor="middle" font-size="10" font-weight="700" fill="#111111" font-family="sans-serif">POSTER 18×24</text>
              <rect x="250" y="192" width="66" height="106" rx="4" fill="#F4F4F4" stroke="#1DBF73" stroke-dasharray="4 3" />
              <rect x="348" y="150" width="96" height="168" rx="8" fill="#FFFFFF" stroke="#1DBF73" stroke-width="1.8" />
              <text x="396" y="178" text-anchor="middle" font-size="10" font-weight="700" fill="#111111" font-family="sans-serif">PHONE CASE</text>
              <rect x="368" y="194" width="56" height="102" rx="10" fill="#F4F4F4" stroke="#1DBF73" stroke-dasharray="4 3" />
              <rect x="36" y="254" width="170" height="64" rx="8" fill="#F4F4F4" stroke="#EFEFEF" stroke-width="1.5" />
              <text x="121" y="291" text-anchor="middle" font-size="11" font-weight="700" fill="#111111" font-family="sans-serif">Zero Cropping · Exact Safe Zones</text>
            </svg>
          </div>
          <div class="p-6 text-left">
            <h3 class="font-display text-xl font-bold text-[#111111]">Multi-SKU Adaptation</h3>
            <p class="mt-2 font-sans text-sm text-[#333333] leading-relaxed">
              Scale winning designs cleanly across apparel, drinkware wraps, cases, and posters.
            </p>
          </div>
        </article>

        <article class="rounded-2xl bg-white border border-[#EFEFEF] overflow-hidden flex flex-col">
          <div class="aspect-[4/3] w-full overflow-hidden bg-white pra-image-placeholder">
            <svg viewBox="0 0 480 360" class="w-full h-full block" role="img" aria-label="Custom inside neck label print template and branded packaging thank-you card">
              <rect width="480" height="360" fill="#FFFFFF" />
              <rect x="44" y="64" width="176" height="132" rx="10" fill="#F4F4F4" stroke="#1DBF73" stroke-width="1.8" />
              <path d="M98 64 C110 88, 154 88, 166 64" fill="#FFFFFF" stroke="#1DBF73" stroke-width="1.5" />
              <rect x="92" y="104" width="80" height="58" rx="4" fill="#FFFFFF" stroke="#1DBF73" stroke-dasharray="3 2" />
              <text x="132" y="136" text-anchor="middle" font-size="11" font-weight="700" fill="#111111" font-family="sans-serif">NECK TAG</text>
              <text x="132" y="178" text-anchor="middle" font-size="10" font-weight="700" fill="#111111" font-family="sans-serif">2.5" × 2.5" SAFE</text>
              <rect x="248" y="64" width="188" height="232" rx="10" fill="#F4F4F4" stroke="#1DBF73" stroke-width="1.8" />
              <rect x="266" y="84" width="152" height="172" rx="6" fill="#FFFFFF" stroke="#1DBF73" stroke-dasharray="4 3" />
              <text x="342" y="156" text-anchor="middle" font-size="13" font-weight="700" fill="#111111" font-family="sans-serif">BRANDED INSERT</text>
              <text x="342" y="178" text-anchor="middle" font-size="10.5" font-weight="600" fill="#111111" font-family="sans-serif">CMYK · 3mm BLEED</text>
              <rect x="44" y="218" width="176" height="78" rx="10" fill="#F4F4F4" stroke="#EFEFEF" stroke-width="1.5" />
              <text x="132" y="262" text-anchor="middle" font-size="11.5" font-weight="700" fill="#111111" font-family="sans-serif">Sticker &amp; Polybag Ready</text>
            </svg>
          </div>
          <div class="p-6 text-left">
            <h3 class="font-display text-xl font-bold text-[#111111]">Product &amp; Format Adaptation</h3>
            <p class="mt-2 font-sans text-sm text-[#333333] leading-relaxed">
              Add compliant inside neck labels, sticker cutlines, and packaging inserts.
            </p>
          </div>
        </article>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 3 — POD FILE REJECTION PROBLEMS ==================== -->
  <section class="py-16 sm:py-24 bg-[#F4F4F4] border-t border-[#E5E7EB]">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-2xl mb-12 text-left">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111] leading-[1.15]">
          Eliminate POD File Rejection Problems
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333] leading-relaxed">
          Visual fixes for halo outlines, cropped layouts, and low-resolution upload warnings.
        </p>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-3 gap-8 text-left">
        <figure class="space-y-4">
          <div class="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white pra-image-placeholder">
            <picture class="block w-full h-full">
              <source srcset="/assets/packaging/box-design-600.avif 600w, /assets/packaging/box-design.avif 1200w" sizes="(max-width: 1024px) 100vw, 420px" type="image/avif" />
              <source srcset="/assets/packaging/box-design-600.webp 600w, /assets/packaging/box-design.webp 1200w" sizes="(max-width: 1024px) 100vw, 420px" type="image/webp" />
              <img src="/assets/packaging/box-design-600.webp" alt="Transparent die-cut and print-ready mockup eliminating AI background box clutter" loading="lazy" decoding="async" width="600" height="450" class="w-full h-full object-cover object-center block" />
            </picture>
          </div>
          <figcaption>
            <h3 class="font-display text-lg font-bold text-[#111111]">AI Clutter &amp; Background Boxes</h3>
          </figcaption>
        </figure>

        <figure class="space-y-4">
          <div class="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white pra-image-placeholder">
            <picture class="block w-full h-full">
              <source srcset="/assets/merchandise-pattern-768.avif 768w, /assets/merchandise-pattern.avif 1200w" sizes="(max-width: 1024px) 100vw, 420px" type="image/avif" />
              <source srcset="/assets/merchandise-pattern-768.webp 768w, /assets/merchandise-pattern.webp 1200w" sizes="(max-width: 1024px) 100vw, 420px" type="image/webp" />
              <img src="/assets/merchandise-pattern-768.webp" alt="Multi-SKU seamless merchandise ratios matched to safe zones without clipped edges" loading="lazy" decoding="async" width="768" height="576" class="w-full h-full object-cover object-center block" />
            </picture>
          </div>
          <figcaption>
            <h3 class="font-display text-lg font-bold text-[#111111]">Multi-SKU Ratio Mismatches</h3>
          </figcaption>
        </figure>

        <figure class="space-y-4">
          <div class="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white pra-image-placeholder">
            <picture class="block w-full h-full">
              <source srcset="/assets/after-1-480.avif 480w, /assets/after-1.avif 795w" sizes="(max-width: 1024px) 100vw, 420px" type="image/avif" />
              <source srcset="/assets/after-1-480.webp 480w, /assets/after-1.webp 795w" sizes="(max-width: 1024px) 100vw, 420px" type="image/webp" />
              <img src="/assets/After%201.png" alt="Low-resolution raster artwork rebuilt into sharp infinitely scalable 300 DPI vector masters" loading="lazy" decoding="async" width="795" height="596" class="w-full h-full object-cover object-center block" />
            </picture>
          </div>
          <figcaption>
            <h3 class="font-display text-lg font-bold text-[#111111]">Low-Resolution Best Sellers</h3>
          </figcaption>
        </figure>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 4 — BEFORE & AFTER POD ARTWORK PREPRESS PROOF (BOSS SLIDER) ==================== -->
  <section id="proof" class="py-16 sm:py-24 bg-[#F4F4F4] border-t border-[#E5E7EB] scroll-mt-20">
    <div class="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-2xl mx-auto text-center mb-10">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111] leading-[1.15]">
          ${escapeHtml(proof.heading)}
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333] leading-relaxed">
          Drag the slider to compare raw raster artwork against our clean 300 DPI vector master.
        </p>
      </div>

      <figure class="max-w-4xl mx-auto">
        <div class="pra-compare-slider relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white pra-image-placeholder" data-compare-slider style="--pra-compare-position: 50%">
          <picture class="block w-full h-full">
            <source srcset="/assets/after-1-480.avif 480w, /assets/after-1.avif 795w" sizes="(max-width: 1024px) 100vw, 1000px" type="image/avif" />
            <source srcset="/assets/after-1-480.webp 480w, /assets/after-1.webp 795w" sizes="(max-width: 1024px) 100vw, 1000px" type="image/webp" />
            <img src="${escapeHtml(proof.afterImage)}" alt="${escapeHtml(proof.afterImageAlt)}" loading="lazy" decoding="async" width="795" height="488" class="pra-compare-image pra-compare-after w-full h-full object-cover" />
          </picture>
          <div class="pra-compare-before-layer">
            <picture class="block w-full h-full">
              <source srcset="/assets/before-1.avif" type="image/avif" />
              <source srcset="/assets/before-1.webp" type="image/webp" />
              <img src="${escapeHtml(proof.beforeImage)}" alt="${escapeHtml(proof.beforeImageAlt)}" loading="lazy" decoding="async" width="795" height="488" class="pra-compare-image pra-compare-before w-full h-full object-cover" />
            </picture>
          </div>
          <div class="pra-compare-labels" aria-hidden="true">
            <span class="pra-compare-label pra-compare-label--before">Before (Raster)</span>
            <span class="pra-compare-label pra-compare-label--after">After (Vector Master)</span>
          </div>
          <button type="button" class="pra-compare-handle" role="slider" aria-label="Compare before raster and after clean vector proof" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50" aria-valuetext="50 percent before, 50 percent after">
            <span class="pra-compare-divider" aria-hidden="true"></span>
            <span class="pra-compare-knob" aria-hidden="true">
              <i class="fa-solid fa-arrows-left-right text-xs"></i>
            </span>
          </button>
        </div>
        <figcaption class="mt-4 grid grid-cols-1 md:grid-cols-2 gap-6 text-left">
          <div class="rounded-2xl bg-white p-5 border border-[#EFEFEF]">
            <h3 class="font-display text-base font-bold text-[#111111]">Original Source File</h3>
          </div>
          <div class="rounded-2xl bg-white p-5 border border-[#EFEFEF]">
            <h3 class="font-display text-base font-bold text-[#111111]">Print-Ready Vector &amp; 300 DPI Master</h3>
          </div>
        </figcaption>
      </figure>
    </div>
  </section>

  <!-- ==================== SECTION 5 — POD PROVIDER REQUIREMENTS ==================== -->
  <section class="py-16 sm:py-24 bg-[#F4F4F4] border-t border-[#E5E7EB]">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
      <div class="lg:col-span-6">
        <div class="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white pra-image-placeholder">
          <svg viewBox="0 0 480 360" class="w-full h-full block" role="img" aria-label="POD provider upload compliance matrix for Printify, Printful, Merch by Amazon, and Etsy">
            <rect width="480" height="360" fill="#FFFFFF" />
            <rect x="34" y="38" width="412" height="58" rx="10" fill="#F4F4F4" stroke="#EFEFEF" stroke-width="1.5" />
            <text x="56" y="72" font-size="14" font-weight="700" fill="#111111" font-family="sans-serif">Printify · Printful</text>
            <text x="424" y="72" text-anchor="end" font-size="13" font-weight="700" fill="#111111" font-family="monospace">4500 × 5400 PX · 300 DPI</text>
            <rect x="34" y="112" width="412" height="58" rx="10" fill="#F4F4F4" stroke="#EFEFEF" stroke-width="1.5" />
            <text x="56" y="146" font-size="14" font-weight="700" fill="#111111" font-family="sans-serif">Merch by Amazon</text>
            <text x="424" y="146" text-anchor="end" font-size="13" font-weight="700" fill="#111111" font-family="monospace">sRGB · HARD TRANSPARENCY</text>
            <rect x="34" y="186" width="412" height="58" rx="10" fill="#F4F4F4" stroke="#EFEFEF" stroke-width="1.5" />
            <text x="56" y="220" font-size="14" font-weight="700" fill="#111111" font-family="sans-serif">Drinkware &amp; Hard Goods</text>
            <text x="424" y="220" text-anchor="end" font-size="13" font-weight="700" fill="#111111" font-family="monospace">FULL BLEED · SAFE ZONES</text>
            <rect x="34" y="260" width="412" height="58" rx="10" fill="#F4F4F4" stroke="#1DBF73" stroke-width="1.5" />
            <text x="56" y="294" font-size="14" font-weight="700" fill="#111111" font-family="sans-serif">SKU File Organization</text>
            <text x="424" y="294" text-anchor="end" font-size="13" font-weight="700" fill="#111111" font-family="monospace">DARK / LIGHT LABELED</text>
          </svg>
        </div>
      </div>

      <div class="lg:col-span-6 text-left">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111] leading-[1.15]">
          Exact Compliance for Every POD Platform
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333] leading-relaxed">
          Share your target storefronts and product list; we deliver ready-to-upload packages.
        </p>
        <ul class="mt-6 space-y-4">
          <li class="flex items-start gap-3">
            <i class="fa-solid fa-check text-[#1DBF73] mt-1 shrink-0" aria-hidden="true"></i>
            <span class="font-sans text-[15px] text-[#111111]"><strong>Platform Dimensions:</strong> Printify, Printful, and 4500 × 5400 px Merch templates.</span>
          </li>
          <li class="flex items-start gap-3">
            <i class="fa-solid fa-check text-[#1DBF73] mt-1 shrink-0" aria-hidden="true"></i>
            <span class="font-sans text-[15px] text-[#111111]"><strong>Ink Color Variants:</strong> Matched light-ink and dark-ink files by garment color.</span>
          </li>
          <li class="flex items-start gap-3">
            <i class="fa-solid fa-check text-[#1DBF73] mt-1 shrink-0" aria-hidden="true"></i>
            <span class="font-sans text-[15px] text-[#111111]"><strong>Catalog Variations:</strong> Text swaps, niche editions, and multi-product sizing.</span>
          </li>
        </ul>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 6 — POD FULFILLMENT & QUALITY VERIFICATION ==================== -->
  <section class="py-16 sm:py-24 bg-[#F4F4F4] border-t border-[#E5E7EB]">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-2xl mx-auto text-center mb-12">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111] leading-[1.15]">
          Verified at 300 DPI Before Every Delivery
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333] leading-relaxed">
          Every export is inspected on dark and light garment previews prior to sign-off.
        </p>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-10 text-left">
        <figure class="space-y-3">
          <div class="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white pra-image-placeholder">
            <svg viewBox="0 0 480 360" class="w-full h-full block" role="img" aria-label="400 percent alpha zoom inspection proving zero white edge halo on black shirts">
              <rect width="480" height="360" fill="#FFFFFF" />
              <path d="M0 90 H480 M0 180 H480 M0 270 H480 M120 0 V360 M240 0 V360 M360 0 V360" stroke="#EFEFEF" stroke-width="1" />
              <polygon points="155,95 215,135 200,245 110,245 95,135" fill="#1DBF73" />
              <circle cx="325" cy="175" r="78" fill="#FFFFFF" stroke="#1DBF73" stroke-width="3" />
              <line x1="205" y1="150" x2="249" y2="155" stroke="#1DBF73" stroke-width="2" />
              <path d="M290 210 L325 132 L360 210 Z" fill="#1DBF73" />
              <text x="325" y="232" text-anchor="middle" font-size="11" font-weight="700" fill="#111111" font-family="sans-serif">0% ALPHA HALO</text>
              <text x="240" y="324" text-anchor="middle" font-size="13" font-weight="700" fill="#111111" font-family="sans-serif">400% ZOOM · CRISP DARK-GARMENT PERIMETER</text>
            </svg>
          </div>
          <figcaption>
            <h3 class="font-display text-lg font-bold text-[#111111]">Zero White Edge Halos</h3>
          </figcaption>
        </figure>

        <figure class="space-y-3">
          <div class="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white pra-image-placeholder">
            <svg viewBox="0 0 480 360" class="w-full h-full block" role="img" aria-label="Safe zone and sRGB gamut verification across POD apparel and print frames">
              <rect width="480" height="360" fill="#FFFFFF" />
              <rect x="44" y="42" width="392" height="276" rx="10" fill="#F4F4F4" stroke="#CBD5E1" stroke-width="1.5" />
              <rect x="68" y="66" width="344" height="228" rx="6" fill="none" stroke="#1DBF73" stroke-width="2" stroke-dasharray="6 4" />
              <rect x="108" y="102" width="264" height="156" rx="6" fill="#FFFFFF" />
              <text x="240" y="172" text-anchor="middle" font-size="16" font-weight="800" fill="#111111" font-family="sans-serif">SAFE ARTWORK ZONE</text>
              <text x="240" y="198" text-anchor="middle" font-size="12" font-weight="700" fill="#111111" font-family="sans-serif">300 DPI · sRGB VERIFIED</text>
              <text x="240" y="59" text-anchor="middle" font-size="10.5" font-weight="700" fill="#64748B" font-family="sans-serif">BLEED &amp; TRIM BOUNDARY</text>
            </svg>
          </div>
          <figcaption>
            <h3 class="font-display text-lg font-bold text-[#111111]">Verified Safe Zones &amp; Color Contrast</h3>
          </figcaption>
        </figure>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 7 — BUILT FOR POD BUSINESSES ==================== -->
  <section class="py-16 sm:py-24 bg-[#F4F4F4] border-t border-[#E5E7EB]">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-2xl mb-12 text-left">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111] leading-[1.15]">
          Built for Growing POD Businesses
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333] leading-relaxed">
          Consistent prepress quality for active storefronts, merch drops, and scaling catalogs.
        </p>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 text-left">
        <div class="space-y-3">
          <div class="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white pra-image-placeholder">
            <picture class="block w-full h-full">
              <source srcset="/assets/merchandise-pattern-768.avif 768w, /assets/merchandise-pattern.avif 1200w" sizes="(max-width: 1024px) 50vw, 300px" type="image/avif" />
              <source srcset="/assets/merchandise-pattern-768.webp 768w, /assets/merchandise-pattern.webp 1200w" sizes="(max-width: 1024px) 50vw, 300px" type="image/webp" />
              <img src="/assets/merchandise-pattern-768.webp" alt="Etsy and Shopify POD apparel store artwork preview" loading="lazy" decoding="async" width="768" height="576" class="w-full h-full object-cover object-center block" />
            </picture>
          </div>
          <h3 class="font-display text-base font-bold text-[#111111]">Etsy &amp; Shopify POD Stores</h3>
          <p class="font-sans text-sm text-[#333333]">Crisp print files matching your storefront mockups.</p>
        </div>

        <div class="space-y-3">
          <div class="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white pra-image-placeholder">
            <svg viewBox="0 0 360 270" class="w-full h-full block" role="img" aria-label="Merchandise creator hoodie, cap, and drop artwork preview">
              <rect width="360" height="270" fill="#FFFFFF" />
              <path d="M92 58 L138 42 C152 60, 208 60, 222 42 L268 58 L296 116 L262 130 L262 232 L98 232 L98 130 L64 116 Z" fill="#F4F4F4" stroke="#1DBF73" stroke-width="2" />
              <rect x="134" y="92" width="92" height="92" rx="8" fill="#FFFFFF" stroke="#1DBF73" stroke-width="1.5" />
              <text x="180" y="143" text-anchor="middle" font-size="13" font-weight="800" fill="#111111" font-family="sans-serif">MERCH DROP</text>
            </svg>
          </div>
          <h3 class="font-display text-base font-bold text-[#111111]">Merchandise Creators</h3>
          <p class="font-sans text-sm text-[#333333]">Clean artwork across drops, hoodies, and creator lines.</p>
        </div>

        <div class="space-y-3">
          <div class="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white pra-image-placeholder">
            <picture class="block w-full h-full">
              <source srcset="/assets/prepress-separations-768.avif 768w, /assets/prepress-separations.avif 1200w" sizes="(max-width: 1024px) 50vw, 300px" type="image/avif" />
              <source srcset="/assets/prepress-separations-768.webp 768w, /assets/prepress-separations.webp 1200w" sizes="(max-width: 1024px) 50vw, 300px" type="image/webp" />
              <img src="/assets/prepress-separations-768.webp" alt="Multi-product print files resized for POD hard goods and apparel" loading="lazy" decoding="async" width="768" height="576" class="w-full h-full object-cover object-center block" />
            </picture>
          </div>
          <h3 class="font-display text-base font-bold text-[#111111]">Multi-Product Sellers</h3>
          <p class="font-sans text-sm text-[#333333]">Ratio-fitted exports for mugs, totes, and wall art.</p>
        </div>

        <div class="space-y-3">
          <div class="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white pra-image-placeholder">
            <picture class="block w-full h-full">
              <source srcset="/assets/packaging-dielines-768.webp" type="image/webp" />
              <img src="/assets/packaging-dielines-768.webp" alt="Wholesale and retail vector master scaling for high-volume POD brands" loading="lazy" decoding="async" width="768" height="576" class="w-full h-full object-cover object-center block" />
            </picture>
          </div>
          <h3 class="font-display text-base font-bold text-[#111111]">High-Volume POD Businesses</h3>
          <p class="font-sans text-sm text-[#333333]">Graduate hits from POD into wholesale vector runs.</p>
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 8 — COMPLETE POD DELIVERABLES ==================== -->
  <section class="py-16 sm:py-24 bg-[#F4F4F4] border-t border-[#E5E7EB]">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-2xl mb-12 text-left">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111] leading-[1.15]">
          Complete POD File Package
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333] leading-relaxed">
          Full vector source ownership packaged alongside ready-to-upload print files.
        </p>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-5 text-left">
        <div class="rounded-2xl bg-white border border-[#EFEFEF] p-5">
          <div class="pra-pod-format-tile aspect-[4/3] w-full rounded-xl bg-[#F4F4F4] flex items-center justify-center mb-4">
            <span class="font-display text-2xl font-bold text-[#111111]">.AI / .EPS</span>
          </div>
          <h3 class="font-display text-base font-bold text-[#111111]">Vector Masters</h3>
          <p class="mt-1 font-sans text-xs text-[#333333]">Editable paths for wholesale and bulk production.</p>
        </div>

        <div class="rounded-2xl bg-white border border-[#EFEFEF] p-5">
          <div class="pra-pod-format-tile aspect-[4/3] w-full rounded-xl bg-[#F4F4F4] flex items-center justify-center mb-4">
            <span class="font-display text-2xl font-bold text-[#111111]">.SVG</span>
          </div>
          <h3 class="font-display text-base font-bold text-[#111111]">Scalable Vector</h3>
          <p class="mt-1 font-sans text-xs text-[#333333]">Clean files for stickers, decals, and customizers.</p>
        </div>

        <div class="rounded-2xl bg-white border border-[#EFEFEF] p-5">
          <div class="pra-pod-format-tile aspect-[4/3] w-full rounded-xl bg-[#F4F4F4] flex items-center justify-center mb-4">
            <span class="font-display text-2xl font-bold text-[#111111]">.PSD</span>
          </div>
          <h3 class="font-display text-base font-bold text-[#111111]">Layered Source</h3>
          <p class="mt-1 font-sans text-xs text-[#333333]">High-resolution layered templates for POD SKUs.</p>
        </div>

        <div class="rounded-2xl bg-white border border-[#EFEFEF] p-5">
          <div class="pra-pod-format-tile aspect-[4/3] w-full rounded-xl bg-[#F4F4F4] flex items-center justify-center mb-4">
            <span class="font-display text-xl font-bold text-[#111111] text-center leading-tight">300 DPI<br />PNG</span>
          </div>
          <h3 class="font-display text-base font-bold text-[#111111]">POD Upload Ready</h3>
          <p class="mt-1 font-sans text-xs text-[#333333]">Transparent sRGB files for Printify &amp; Printful.</p>
        </div>

        <div class="rounded-2xl bg-white border border-[#EFEFEF] p-5">
          <div class="pra-pod-format-tile aspect-[4/3] w-full rounded-xl bg-[#F4F4F4] flex items-center justify-center mb-4">
            <span class="font-display text-xl font-bold text-[#111111]">PDF/X-1a</span>
          </div>
          <h3 class="font-display text-base font-bold text-[#111111]">Print PDF</h3>
          <p class="mt-1 font-sans text-xs text-[#333333]">CMYK press files for posters, cards, and inserts.</p>
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 9 — RELATED SERVICES & GUIDES ==================== -->
  <section class="py-16 sm:py-24 bg-[#F4F4F4] border-t border-[#E5E7EB]">
    <div class="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="max-w-2xl mb-10 text-left">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111]">
          Related Services &amp; Guides
        </h2>
        <p class="mt-3 font-sans text-base text-[#333333]">
          Explore related garment prepress guides and production design capabilities.
        </p>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-8 text-left">
        <a href="/blog/dtf-file-setup-guide" class="group block rounded-2xl bg-white border border-[#EFEFEF] p-5">
          <div class="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white mb-4 pra-image-placeholder">
            <img src="/assets/prepress-separations-768.webp" alt="DTF print-ready artwork guide" loading="lazy" decoding="async" width="768" height="576" class="w-full h-full object-cover object-center block" />
          </div>
          <h3 class="font-display text-lg font-bold text-[#111111]">
            DTF File Setup: How to Prepare Print-Ready Artwork
          </h3>
          <p class="mt-1.5 font-sans text-sm text-[#333333]">
            Avoid white adhesive halos and thin-line peeling on dark fulfillment apparel.
          </p>
        </a>

        <a href="/services/apparel-artwork" class="group block rounded-2xl bg-white border border-[#EFEFEF] p-5">
          <div class="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white mb-4 pra-image-placeholder">
            <img src="/assets/merchandise-pattern-768.webp" alt="Apparel artwork and seamless pattern production" loading="lazy" decoding="async" width="768" height="576" class="w-full h-full object-cover object-center block" />
          </div>
          <h3 class="font-display text-lg font-bold text-[#111111]">
            Apparel Artwork, AOP Layouts &amp; Seamless Patterns
          </h3>
          <p class="mt-1.5 font-sans text-sm text-[#333333]">
            Cut-and-sew textile repeats, sublimation panels, and 22-inch DTF gang sheets.
          </p>
        </a>
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 10 — FAQS ==================== -->
  <section id="service-faqs" class="py-16 sm:py-24 bg-[#F4F4F4] border-t border-[#E5E7EB] scroll-mt-20">
    <div class="max-w-[780px] mx-auto px-4 sm:px-6">
      <div class="text-center mb-10">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111]">POD Prepress &amp; Vector Design FAQs</h2>
      </div>
      <div class="border border-[#EFEFEF] bg-white rounded-2xl p-4 sm:p-6" data-faq-accordion>
${faqsHtml}
      </div>
    </div>
  </section>

  <!-- ==================== SECTION 11 — FINAL CTA ==================== -->
  <section class="py-16 sm:py-24 bg-[#F4F4F4] text-center border-t border-[#E5E7EB]">
    <div class="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
      <h2 class="font-display text-3xl sm:text-4xl font-bold text-[#111111] tracking-tight mb-4">
        Ready for Fulfillment-Ready POD Files?
      </h2>
      <p class="text-base text-[#333333] max-w-xl mx-auto mb-8 leading-relaxed">
        ${escapeHtml(TRUST_TURNAROUND_LINE)}. Submit your artwork or start a monthly plan.
      </p>
      <div class="flex flex-col sm:flex-row items-center justify-center gap-3.5">
        <a href="${escapeHtml(briefHref)}" class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-full bg-[#1DBF73] hover:bg-[#65F1B0] text-white font-semibold text-sm transition-colors">
          <span>Submit Quick Brief</span>
          <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
        </a>
        <a href="${escapeHtml(packagesHref)}" data-secondary-cta class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-full bg-transparent hover:bg-transparent border-[1.5px] border-[#1DBF73] hover:border-[#B2ED96] text-[#111111] font-semibold text-sm transition-colors">
          <span>Start a Monthly Plan</span>
          <i class="fa-solid fa-box-archive text-xs text-[#1DBF73]" aria-hidden="true"></i>
        </a>
      </div>
      <p class="text-xs text-[#333333] mt-5">
        Strict NDA &amp; White-Label Confidentiality · ${escapeHtml(TRUST_PAYMENT_LINE)}
      </p>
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
    extraHeadHtml: buildHreflangHeadHtml(config),
  });
}
