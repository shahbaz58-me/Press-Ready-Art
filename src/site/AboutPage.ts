import {
  ORGANIZATION_EMAIL,
  ORGANIZATION_ID,
  ORGANIZATION_LOGO_URL,
  ORGANIZATION_SAME_AS,
  SERVICE_DROPDOWN_ITEMS,
  SITE_ORIGIN,
  TRUST_PAYMENT_LINE,
  TRUST_TURNAROUND_LINE,
} from './data';
import { escapeHtml, renderLayoutDocument } from './Layout';

export function renderAboutPageHtml(): string {
  const seoTitle = 'About Press Ready Art | B2B Prepress & Vector Art Studio';
  const seoDescription =
    'Learn about Press Ready Art, a B2B prepress and manual vector art studio established in 2022. NDA-protected, 1-hour quotes, and 12-hour print-ready delivery.';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'AboutPage',
        '@id': `${SITE_ORIGIN}/about#webpage`,
        url: `${SITE_ORIGIN}/about`,
        name: seoTitle,
        description: seoDescription,
        inLanguage: 'en-US',
        isPartOf: { '@id': `${SITE_ORIGIN}/#website` },
        publisher: { '@id': ORGANIZATION_ID },
        mainEntity: { '@id': ORGANIZATION_ID },
      },
      {
        '@type': 'Organization',
        '@id': ORGANIZATION_ID,
        name: 'Press Ready Art',
        url: `${SITE_ORIGIN}/`,
        email: ORGANIZATION_EMAIL,
        logo: {
          '@type': 'ImageObject',
          '@id': `${SITE_ORIGIN}/#logo`,
          url: ORGANIZATION_LOGO_URL,
          contentUrl: ORGANIZATION_LOGO_URL,
          width: 192,
          height: 192,
          caption: 'Press Ready Art',
        },
        sameAs: [...ORGANIZATION_SAME_AS],
        foundingDate: '2022',
        description:
          'Specialist B2B prepress and vector art studio established in 2022, providing manual Bezier vector tracing, screen-printing color separations, CAD packaging dielines, and DTF/POD apparel artwork cleanup.',
        knowsAbout: [
          'Manual Vector Tracing',
          'Color Separations & Prepress',
          'Packaging Design',
          'Apparel & Merch Artwork',
          'Prepress Quality Control',
        ],
        areaServed: 'Worldwide',
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_ORIGIN}/` },
          { '@type': 'ListItem', position: 2, name: 'About Press Ready Art', item: `${SITE_ORIGIN}/about` },
        ],
      },
    ],
  };

  const productionStages = [
    {
      step: '01',
      title: 'Spec & Scope Audit',
      detail:
        'Within 1 hour, our lead prepress engineer reviews your source files, print method, dimensions, and substrate tolerances to issue a fixed quote & scope.',
    },
    {
      step: '02',
      title: 'Manual Construction',
      detail:
        'Graphics are rebuilt manually in Adobe Illustrator or separated in Photoshop using Pen-Tool geometry, structured layers, and matched letterforms.',
    },
    {
      step: '03',
      title: 'Trapping & CAD Prep',
      detail:
        'Underbase chokes, spread traps, halftone screen angles, or Overprint Cut/Crease dieline spot layers and 3mm perimeter bleeds are dialed in to spec.',
    },
    {
      step: '04',
      title: 'Outline & Ink Preflight',
      detail:
        'A second QC specialist audits Illustrator Outline Mode (Ctrl+Y), Separations Preview, font outlines, and 400% alpha edge zoom.',
    },
    {
      step: '05',
      title: '5-Format Delivery',
      detail:
        'Completed .AI, .EPS, .SVG, .PDF, and .PNG masters upload into Your Order within our standard 12-hour window with unlimited spec-aligned revisions.',
    },
  ];

  const productionStagesHtml = productionStages
    .map(
      (stage) => `        <div class="py-6 sm:py-7 grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-8 items-baseline">
          <div class="md:col-span-4 flex items-baseline gap-4">
            <span class="font-mono text-xs font-semibold tracking-wider text-[#18221D] tabular-nums shrink-0">${escapeHtml(stage.step)}</span>
            <h3 class="font-display text-lg font-bold text-[#18221D] leading-snug">${escapeHtml(stage.title)}</h3>
          </div>
          <p class="md:col-span-8 text-sm sm:text-[15px] text-[#333333] leading-relaxed">${escapeHtml(stage.detail)}</p>
        </div>`
    )
    .join('\n');

  const qcChecklistItems = [
    {
      title: 'Clean Anchor Nodes',
      detail:
        'Tangent handles aligned horizontally and vertically; redundant collinear nodes stripped before saving.',
    },
    {
      title: 'Zero Stray Objects',
      detail:
        'Empty text frames, unpainted hairline paths, and hidden clipping debris purged via Object > Path > Clean Up.',
    },
    {
      title: '100% Outlined Type',
      detail:
        'Brand fonts converted cleanly to outlines (with live editable font names documented when requested).',
    },
    {
      title: 'True 100% K-Black Micro Text',
      detail:
        'Ingredient panels, compliance marks, and UPC barcodes built strictly on the Black channel (0C 0M 0Y 100K).',
    },
    {
      title: 'Zero Semi-Transparent Halos',
      detail:
        'DTF & DTG raster deliverables inspected at 400% over black/white matte layers to eliminate ghost adhesive outlines.',
    },
  ];

  const qcChecklistHtml = qcChecklistItems
    .map(
      (item) => `          <li class="py-4 flex items-start gap-3.5">
            <span class="mt-2.5 w-1.5 h-1.5 rounded-[1px] bg-[#25C079] shrink-0" aria-hidden="true"></span>
            <span class="text-sm sm:text-[15px] text-[#68736D] leading-relaxed">
              <strong class="font-semibold text-[#18221D]">${escapeHtml(item.title)}:</strong> ${escapeHtml(item.detail)}
            </span>
          </li>`
    )
    .join('\n');

  const expertiseLinksHtml = SERVICE_DROPDOWN_ITEMS.map(
    (item, idx) => `        <a href="${escapeHtml(item.href)}" class="group py-6 sm:py-7 border-b border-[#E5E7EB] flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors">
          <div class="flex items-baseline gap-4 sm:gap-6 min-w-0">
            <span class="font-mono text-xs font-semibold text-[#18221D] tabular-nums shrink-0">0${idx + 1}</span>
            <div class="min-w-0">
              <h3 class="font-display text-lg sm:text-xl font-bold text-[#18221D] group-hover:text-[#25C079] transition-colors">${escapeHtml(item.label)}</h3>
              <p class="text-sm text-[#333333] leading-relaxed mt-1">${escapeHtml(item.description)}</p>
            </div>
          </div>
          <span class="text-xs sm:text-sm font-semibold text-[#18221D] group-hover:text-[#25C079] inline-flex items-center gap-2 shrink-0 whitespace-nowrap transition-colors">
            <span>View Service Specs</span>
            <span aria-hidden="true">&rarr;</span>
          </span>
        </a>`
  ).join('\n');

  const mainHtml = `  <!-- ==================== 1. BRAND-FOCUSED HERO ==================== -->
  <section class="bg-white border-b border-[#E6EBE8]">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 pt-16 pb-20 sm:pt-20 sm:pb-24 lg:pt-28 lg:pb-28">
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
        <div class="lg:col-span-7 space-y-6">
          <h1 class="font-display text-4xl sm:text-5xl lg:text-[58px] font-bold tracking-[-0.038em] leading-[1.04] text-[#18221D]">
            About Press Ready Art: B2B Prepress &amp; Vector Art Studio
          </h1>

          <p class="text-base sm:text-lg text-[#68736D] leading-[1.7] max-w-2xl">
            Press Ready Art is an outsourced prepress and vector art department established in 2022 for commercial print shops, screen printers, packaging converters, promotional distributors, and fast-moving apparel brands that cannot afford press downtime caused by broken source files. We operate as your invisible backend production team under strict NDA.
          </p>

          <div class="pt-3 flex flex-wrap items-center gap-4">
            <a href="/#order-form" class="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 min-h-[46px] rounded-[4px] bg-[#25C079] hover:bg-[#1EAA68] text-white font-semibold text-sm transition-colors">
              <span>Order Now</span>
              <span aria-hidden="true">&rarr;</span>
            </a>
            <a href="/packages" data-secondary-cta class="inline-flex items-center justify-center gap-2 px-7 py-3.5 min-h-[46px] rounded-[4px] bg-transparent border border-[#18221D] text-sm font-semibold text-[#18221D] transition-colors">
              <span>Start a Monthly Plan</span>
              <i class="fa-solid fa-box-archive text-xs text-[#25C079]" aria-hidden="true"></i>
            </a>
          </div>
        </div>

        <aside class="lg:col-span-5 lg:pt-2" aria-label="Studio Profile Overview">
          <div class="border-t border-[#E5E7EB] pt-6">
            <h2 class="font-display text-lg font-bold text-[#18221D] mb-4">
              Studio Profile &amp; Operating Standards
            </h2>
            <dl class="divide-y divide-[#E5E7EB] border-b border-[#E5E7EB] text-sm">
              <div class="py-3.5 flex items-baseline justify-between gap-4">
                <dt class="text-[#333333] font-medium shrink-0">Established</dt>
                <dd class="text-[#18221D] font-semibold text-right">2022 &middot; Global Remote Studio</dd>
              </div>
              <div class="py-3.5 flex items-baseline justify-between gap-4">
                <dt class="text-[#333333] font-medium shrink-0">Construction Policy</dt>
                <dd class="text-[#18221D] font-semibold text-right">100% Manual Bezier (Zero Auto-Trace)</dd>
              </div>
              <div class="py-3.5 flex items-baseline justify-between gap-4">
                <dt class="text-[#333333] font-medium shrink-0">Turnaround SLA</dt>
                <dd class="text-[#18221D] font-semibold text-right">${escapeHtml(TRUST_TURNAROUND_LINE)}</dd>
              </div>
              <div class="py-3.5 flex items-baseline justify-between gap-4">
                <dt class="text-[#333333] font-medium shrink-0">Desk Coverage</dt>
                <dd class="text-[#18221D] font-semibold text-right">Overlapping EST / PST Business Hours</dd>
              </div>
              <div class="py-3.5 flex items-baseline justify-between gap-4">
                <dt class="text-[#333333] font-medium shrink-0">Confidentiality</dt>
                <dd class="text-[#18221D] font-semibold text-right">100% White-Label NDA Protected</dd>
              </div>
              <div class="py-3.5 flex items-baseline justify-between gap-4">
                <dt class="text-[#333333] font-medium shrink-0">Delivery Formats</dt>
                <dd class="font-mono text-xs text-[#18221D] font-semibold text-right">.AI &middot; .EPS &middot; .SVG &middot; .PDF &middot; .PNG</dd>
              </div>
              <div class="py-3.5 flex items-baseline justify-between gap-4">
                <dt class="text-[#333333] font-medium shrink-0">Client Reviews</dt>
                <dd class="text-right">
                  <a href="https://www.trustpilot.com/review/pressreadyart.com" target="_blank" rel="noopener noreferrer" class="text-[#168C54] hover:text-[#18221D] underline font-semibold transition-colors">
                    Verified on Trustpilot
                  </a>
                </dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>
    </div>
  </section>

  <!-- ==================== 2. BRAND STORY & IDENTITY ==================== -->
  <section class="bg-[#F5F7F6] border-b border-[#E6EBE8]">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-20 sm:py-24 lg:py-28">
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-start">
        <div class="lg:col-span-4 space-y-3">
          <h2 class="font-display text-2xl sm:text-3xl font-bold tracking-tight leading-snug text-[#18221D]">
            Who We Are: An Outsourced Print Production Partner Since 2022
          </h2>
        </div>

        <div class="lg:col-span-8 space-y-6">
          <p class="text-base sm:text-[17px] text-[#18221D] leading-[1.75]">
            Founded in 2022, Press Ready Art was engineered around a single operational reality: print equipment only stays profitable when incoming artwork is structurally sound. Commercial presses, screen carousels, digital DTF lines, and die-cutters stall when client files arrive with low-resolution rasters, un-outlined fonts, missing bleeds, or auto-traced node bloat.
          </p>
          <p class="text-base text-[#333333] leading-[1.75]">
            Rather than operating as a generalist creative agency, we function as an outsourced prepress and vector engineering department for commercial printers, packaging converters, promotional distributors, and apparel brands. Every brief is reviewed against physical substrate and press requirements before a single anchor point is plotted.
          </p>

          <div class="pt-8 mt-8 border-t border-[#E5E7EB] grid grid-cols-1 sm:grid-cols-3 gap-8">
            <div>
              <h3 class="font-display text-sm font-bold text-[#18221D] mb-2">Commercial Print &amp; Packaging</h3>
              <p class="text-sm text-[#333333] leading-relaxed">
                Overprint Cut/Crease dielines, 3mm perimeter bleeds, true 100% K-black compliance text, and press-calibrated CMYK and Pantone plates.
              </p>
            </div>
            <div>
              <h3 class="font-display text-sm font-bold text-[#18221D] mb-2">Apparel &amp; Promotional Support</h3>
              <p class="text-sm text-[#333333] leading-relaxed">
                Spot and simulated process screen separations, choked white underbases, halo-free 300 DPI DTF masters, and crisp vinyl/laser vector redraws.
              </p>
            </div>
            <div>
              <h3 class="font-display text-sm font-bold text-[#18221D] mb-2">Outsourced Department Model</h3>
              <p class="text-sm text-[#333333] leading-relaxed">
                Senior operator execution paired with independent preflight QC, delivered white-label into Your Order portal under strict NDA protection.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== 3. PRODUCTION PHILOSOPHY & STANDARDS ==================== -->
  <section class="bg-white border-b border-[#E6EBE8]">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-20 sm:py-24 lg:py-28">
      <div class="max-w-3xl space-y-3 mb-14">
        <h2 class="font-display text-3xl sm:text-4xl font-bold tracking-tight leading-[1.15] text-[#18221D]">
          Our Prepress Production Philosophy &amp; Quality Standards
        </h2>
        <p class="text-base text-[#333333] leading-relaxed pt-1">
          Instead of passing raw files straight to a junior designer, every project runs through technical specification intake, senior operator execution, and multi-point preflight verification before reaching Your Order portal.
        </p>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-10 pb-14 border-b border-[#E5E7EB]">
        <div class="border-t border-[#E5E7EB] pt-5">
          <h3 class="font-display text-base font-bold text-[#18221D] mb-2.5">Manual Artwork Construction</h3>
          <p class="text-sm text-[#333333] leading-relaxed">
            Every vector curve is plotted manually in Adobe Illustrator with clean tangent anchors and closed welded paths. We maintain a strict Zero Auto-Trace policy so artwork scales cleanly for plotters, CNC, signage, and offset plates.
          </p>
        </div>
        <div class="border-t border-[#E5E7EB] pt-5">
          <h3 class="font-display text-base font-bold text-[#18221D] mb-2.5">Illustrator, Photoshop &amp; Color Accuracy</h3>
          <p class="text-sm text-[#333333] leading-relaxed">
            Native Adobe Creative Cloud workflows built around Pantone Solid Coated PMS books, choked white underbases, halftone LPI screen angles, and calibrated CMYK ink densities tailored to your press hardware.
          </p>
        </div>
        <div class="border-t border-[#E5E7EB] pt-5">
          <h3 class="font-display text-base font-bold text-[#18221D] mb-2.5">Technical Verification &amp; 5-Format Delivery</h3>
          <p class="text-sm text-[#333333] leading-relaxed">
            Every master passes independent Outline View, Acrobat Output Preview, and 400% alpha-edge inspection before delivering production-ready .AI, .EPS, .SVG, .PDF, and .PNG files.
          </p>
        </div>
      </div>

      <div class="pt-14">
        <div class="mb-6">
          <h3 class="font-display text-xl sm:text-2xl font-bold text-[#18221D]">
            5-Stage Prepress &amp; Quality Control Pipeline
          </h3>
        </div>

        <div class="divide-y divide-[#E5E7EB] border-t border-b border-[#E5E7EB]">
${productionStagesHtml}
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== 4. QUALITY CONTROL & CONFIDENTIALITY ==================== -->
  <section class="bg-[#F5F7F6] border-b border-[#E6EBE8]">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-20 sm:py-24 lg:py-28">
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
        <div class="lg:col-span-7">
          <h2 class="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#18221D] mb-4">
            Manual Bezier &amp; Press QC Checklist
          </h2>
          <p class="text-sm sm:text-[15px] text-[#333333] leading-relaxed mb-6">
            We test every vector master in native Adobe Illustrator Outline View and Acrobat Output Preview so your prepress team or overseas factory can send plates directly to RIP without cleanup delays:
          </p>

          <ul class="divide-y divide-[#E5E7EB] border-t border-b border-[#E5E7EB]">
${qcChecklistHtml}
          </ul>
        </div>

        <div class="lg:col-span-5 space-y-10">
          <div class="border-t border-[#E5E7EB] pt-6">
            <h2 class="font-display text-xl sm:text-2xl font-bold text-[#18221D] mb-3">
              NDA &amp; White-Label Confidentiality Policy
            </h2>
            <p class="text-sm sm:text-[15px] text-[#333333] leading-relaxed">
              Every file uploaded to Press Ready Art—whether unreleased seasonal apparel, proprietary packaging formulas, or B2B agency client identities—remains strictly confidential. We never publish client artwork on public portfolios, sell vector assets, or reuse your intellectual property. Signed NDAs are honored prior to file transfer whenever requested.
            </p>
          </div>

          <div class="border-t border-[#E5E7EB] pt-6">
            <h2 class="font-display text-xl sm:text-2xl font-bold text-[#18221D] mb-3">
              EST / PST Overlap &amp; Post-Quote Billing
            </h2>
            <p class="text-sm sm:text-[15px] text-[#333333] leading-relaxed mb-4">
              Our production desk staffs overlapping EST and PST business hours to keep North American and European print shops moving without overnight lag.
            </p>
            <div class="space-y-2 text-sm text-[#18221D] font-medium border-t border-[#E5E7EB] pt-4">
              <p>${escapeHtml(TRUST_TURNAROUND_LINE)}.</p>
              <p class="text-[#333333] font-normal">${escapeHtml(TRUST_PAYMENT_LINE)}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== 5. OUR EXPERTISE ==================== -->
  <section class="bg-white">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-20 sm:py-24 lg:py-28">
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-start">
        <div class="lg:col-span-4 space-y-4">
          <h2 class="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#18221D]">
            Core Prepress &amp; Vector Engineering Services
          </h2>
          <p class="text-sm sm:text-[15px] text-[#68736D] leading-relaxed">
            Explore technical tolerances, before-and-after proof blocks, and print-ready deliverables across our five core prepress disciplines.
          </p>
          <div class="pt-3">
            <a href="/#order-form" class="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] rounded-[4px] bg-[#25C079] hover:bg-[#1EAA68] text-white font-semibold text-sm transition-colors">
              <span>Order Now</span>
              <span aria-hidden="true">&rarr;</span>
            </a>
          </div>
        </div>

        <div class="lg:col-span-8 border-t border-[#E5E7EB]">
${expertiseLinksHtml}
        </div>
      </div>
    </div>
  </section>`;

  return renderLayoutDocument({
    seoTitle,
    seoDescription,
    canonicalPath: '/about',
    ogImage: `${SITE_ORIGIN}/assets/brand/vector-engineering.webp`,
    ogType: 'website',
    jsonLd,
    mainHtml,
    hasQuickBriefOnPage: false,
  });
}
