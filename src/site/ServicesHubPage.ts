import {
  SERVICE_DROPDOWN_ITEMS,
  SERVICE_PAGES,
  ServiceRouteSlug,
  SITE_ORIGIN,
  TRUST_PAYMENT_LINE,
  TRUST_TURNAROUND_LINE,
} from './data';
import { escapeHtml, renderLayoutDocument } from './Layout';

const SERVICE_HUB_CARDS: Array<{
  slug: ServiceRouteSlug;
  badge: string;
  image: string;
  imageAlt: string;
  width: number;
  height: number;
  bestFor: string;
  deliverables: string[];
}> = [
  {
    slug: 'manual-vector-tracing',
    badge: '01 · Vector Art',
    image: '/assets/brand/vector-engineering.webp',
    imageAlt: 'Manual Bezier vector tracing, logo reconstruction, and vinyl cut-path artwork preview',
    width: 1200,
    height: 900,
    bestFor: 'Printers, sign makers, merch brands, and embroidery shops fixing low-resolution logos or AI art.',
    deliverables: ['Editable .AI, .EPS, .SVG & .PDF', 'Hand-drawn Bezier paths', 'Vinyl, CNC & laser cut paths'],
  },
  {
    slug: 'color-separations',
    badge: '02 · Separations',
    image: '/assets/proof/hub-separations-channels.svg',
    imageAlt: 'Screen printing CMYK, Pantone spot, and choked white underbase separation plate stack diagram',
    width: 768,
    height: 480,
    bestFor: 'Screen printing shops and offset presses needing accurate registration and clean underbases.',
    deliverables: ['Spot Pantone & simulated process', 'Choked white underbase plates', 'RIP-ready film positive output'],
  },
  {
    slug: 'custom-packaging-dieline-design',
    badge: '03 · Packaging',
    image: '/assets/packaging/box-design-600.webp',
    imageAlt: 'Custom folding carton, CAD dieline, and stand-up pouch print-ready packaging mockup',
    width: 600,
    height: 448,
    bestFor: 'CPG brands and packaging suppliers needing factory-ready boxes, labels, pouches, and CAD dielines.',
    deliverables: ['Cut, crease & glue overprint layers', '3 mm bleed & finish plates', 'PDF/X-1a & PDF/X-4 output'],
  },
  {
    slug: 'apparel-artwork',
    badge: '04 · Apparel & DTF',
    image: '/assets/proof/hub-apparel-repeat.svg',
    imageAlt: 'Apparel seamless repeat pattern tile, DTF transfer, and graded garment print placement schematic',
    width: 768,
    height: 480,
    bestFor: 'Apparel labels, cut-and-sew factories, and DTF transfer houses preparing garment collections.',
    deliverables: ['300 DPI transparent DTF/DTG PNGs', '22" DTF gang-sheet nesting', 'Seamless repeat & AOP layouts'],
  },
  {
    slug: 'pod-prepress-vector-design',
    badge: '05 · Print-on-Demand',
    image: '/assets/proof/hub-pod-sku-matrix.svg',
    imageAlt: 'Print-on-demand multi-SKU fulfillment canvas sizing matrix for tees, mugs, posters, and phone cases',
    width: 768,
    height: 480,
    bestFor: 'Etsy, Shopify, Printful, and Printify sellers scaling multi-product SKU catalogs cleanly.',
    deliverables: ['Provider-matched canvas templates', 'Zero-halo alpha edge cleanup', 'Poster, mug & apparel size sets'],
  },
];

export function renderServicesHubPageHtml(): string {
  const seoTitle = 'B2B Prepress & Vector Art Services | Press Ready Art';
  const seoDescription =
    'Explore all five specialist B2B prepress services: manual vector tracing, color separations, packaging dielines, apparel artwork, and POD prepress.';
  const canonicalPath = '/services/';
  const canonicalUrl = `${SITE_ORIGIN}${canonicalPath}`;
  const deAlternatePath = '/de/leistungen/';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${canonicalUrl}#webpage`,
        url: canonicalUrl,
        name: seoTitle,
        description: seoDescription,
        inLanguage: 'en-US',
        isPartOf: { '@id': `${SITE_ORIGIN}/#website` },
        publisher: { '@id': `${SITE_ORIGIN}/#organization` },
        mainEntity: { '@id': `${canonicalUrl}#itemlist` },
      },
      {
        '@type': 'ItemList',
        '@id': `${canonicalUrl}#itemlist`,
        name: 'Press Ready Art Prepress & Artwork Services',
        itemListElement: SERVICE_DROPDOWN_ITEMS.map((item, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: item.label,
          url: `${SITE_ORIGIN}${item.href}`,
        })),
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${canonicalUrl}#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_ORIGIN}/` },
          { '@type': 'ListItem', position: 2, name: 'Services', item: canonicalUrl },
        ],
      },
    ],
  };

  const cardsHtml = SERVICE_HUB_CARDS.map((card) => {
    const svc = SERVICE_PAGES[card.slug];
    const specList = card.deliverables
      .map(
        (d) =>
          `<li class="flex items-start gap-2 text-xs sm:text-sm text-[#18221D]"><i class="fa-solid fa-check text-[#25C079] mt-1 shrink-0" aria-hidden="true"></i><span>${escapeHtml(d)}</span></li>`
      )
      .join('\n                ');
    return `        <article class="bg-white border border-[#E6EBE8] rounded-[4px] overflow-hidden flex flex-col justify-between transition-colors hover:border-[#25C079]">
          <div>
            <a href="${escapeHtml(svc.path)}" class="block aspect-[16/10] bg-[#F5F7F6] overflow-hidden border-b border-[#E6EBE8]">
              <img src="${escapeHtml(card.image)}" alt="${escapeHtml(card.imageAlt)}" loading="lazy" decoding="async" width="${card.width}" height="${card.height}" class="w-full h-full object-cover object-center transition-transform duration-300 hover:scale-[1.02]" />
            </a>
            <div class="p-6 sm:p-7">
              <span class="inline-block font-display text-[11px] font-bold tracking-[0.12em] uppercase text-[#168C54]">${escapeHtml(card.badge)}</span>
              <h2 class="mt-2 font-display text-xl sm:text-2xl font-bold text-[#18221D] leading-snug">
                <a href="${escapeHtml(svc.path)}" class="hover:text-[#168C54] transition-colors">${escapeHtml(svc.h1)}</a>
              </h2>
              <p class="mt-3 text-sm text-[#4B5563] leading-relaxed">${escapeHtml(svc.seoDescription)}</p>
              <p class="mt-3 text-xs font-medium text-[#18221D] bg-[#F5F7F6] border border-[#E6EBE8] rounded-[4px] px-3 py-2">
                <span class="text-[#168C54] font-semibold">Best for:</span> ${escapeHtml(card.bestFor)}
              </p>
              <ul class="mt-4 space-y-1.5">
                ${specList}
              </ul>
            </div>
          </div>
          <div class="px-6 pb-6 sm:px-7 sm:pb-7 pt-2 flex flex-wrap items-center gap-3">
            <a href="${escapeHtml(svc.path)}" class="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[4px] bg-[#1dbf73] hover:bg-[#1EAA68] text-white text-xs font-semibold transition-colors">
              <span>View ${escapeHtml(svc.breadcrumbLabel)}</span>
              <i class="fa-solid fa-arrow-right text-[10px]" aria-hidden="true"></i>
            </a>
            <a href="/#order-form" class="inline-flex items-center justify-center px-4 py-2.5 rounded-[4px] border border-[#D2DBD6] hover:border-[#18221D] text-[#18221D] text-xs font-semibold transition-colors">
              Get a Quote
            </a>
          </div>
        </article>`;
  }).join('\n\n');

  const mainHtml = `  <!-- ==================== SERVICES HUB HEADER ==================== -->
  <section class="bg-white border-b border-[#E6EBE8] py-12 sm:py-16 lg:py-20">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10">
      <nav aria-label="Breadcrumb" class="mb-6 flex flex-wrap items-center gap-2 text-xs text-[#68736D]">
        <a href="/" class="font-semibold text-[#168C54] hover:underline">Home</a>
        <span aria-hidden="true">/</span>
        <span aria-current="page" class="text-[#18221D] font-medium">Services</span>
      </nav>
      <div class="max-w-3xl">
        <span class="inline-flex items-center font-display text-[11px] font-bold tracking-[0.16em] uppercase text-[#168C54]">
          Prepress Directory · Est. 2022
        </span>
        <h1 class="mt-3 font-display text-3xl sm:text-4xl lg:text-[46px] font-bold tracking-[-0.025em] leading-[1.12] text-[#18221D]">
          Specialist Prepress &amp; Artwork Services
        </h1>
        <p class="mt-4 font-sans text-base sm:text-lg text-[#4B5563] leading-relaxed">
          Browse our five dedicated production departments below. Every file is prepared manually to match your printer&rsquo;s specifications—with fixed quotes &amp; scope within 1 hour and standard 12-hour turnaround.
        </p>
        <div class="mt-7 flex flex-wrap items-center gap-3">
          <a href="/#order-form" class="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-[4px] bg-[#1dbf73] hover:bg-[#1EAA68] text-white text-sm font-semibold transition-colors">
            <span>Submit Your Order</span>
            <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
          </a>
          <a href="/packages" class="inline-flex items-center justify-center px-6 py-3 rounded-[4px] border border-[#18221D] hover:bg-[#F5F7F6] text-[#18221D] text-sm font-semibold transition-colors">
            Compare Monthly Packages
          </a>
          <a href="/de/leistungen/" lang="de" hreflang="de" class="inline-flex items-center justify-center px-4 py-3 text-sm font-semibold text-[#168C54] hover:underline">
            Deutsche Version (DE) &rarr;
          </a>
        </div>
      </div>
    </div>
  </section>

  <!-- ==================== 5 ACTIVE SERVICE DEPARTMENTS ==================== -->
  <section class="py-14 sm:py-20 bg-[#F5F7F6]" aria-labelledby="active-services-heading">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10">
      <div class="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-10">
        <div>
          <h2 id="active-services-heading" class="font-display text-2xl sm:text-3xl font-bold text-[#18221D]">
            Five Core Production Departments
          </h2>
          <p class="mt-2 text-sm sm:text-base text-[#4B5563] max-w-2xl">
            Select a department to review technical specs, deliverables, file requirements, and production FAQs.
          </p>
        </div>
        <p class="text-xs font-medium text-[#68736D]">${escapeHtml(TRUST_TURNAROUND_LINE)}</p>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
${cardsHtml}
      </div>
    </div>
  </section>

  <!-- ==================== NEXT STEPS & SUPPORT ==================== -->
  <section class="py-14 sm:py-16 bg-white border-t border-[#E6EBE8]">
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 grid grid-cols-1 md:grid-cols-3 gap-8">
      <div class="border-l-2 border-[#25C079] pl-5">
        <h2 class="font-display text-lg font-bold text-[#18221D]">Need Ongoing Volume?</h2>
        <p class="mt-2 text-sm text-[#4B5563] leading-relaxed">
          Combine departments with a dedicated designer under predictable monthly billing—20% off on 2-month plans.
        </p>
        <a href="/packages" class="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-[#168C54] hover:underline">Explore monthly packages &rarr;</a>
      </div>
      <div class="border-l-2 border-[#25C079] pl-5">
        <h2 class="font-display text-lg font-bold text-[#18221D]">Unsure Which Service Fits?</h2>
        <p class="mt-2 text-sm text-[#4B5563] leading-relaxed">
          Send your current file or printer template directly. We will recommend the right setup and send a fixed quote &amp; scope within 1 hour.
        </p>
        <a href="/contact" class="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-[#168C54] hover:underline">Contact our prepress team &rarr;</a>
      </div>
      <div class="border-l-2 border-[#25C079] pl-5">
        <h2 class="font-display text-lg font-bold text-[#18221D]">Technical Prepress Guides</h2>
        <p class="mt-2 text-sm text-[#4B5563] leading-relaxed">
          Read practical checklists on Printful/Printify POD file prep, paper bag dielines, and AI packaging cleanup.
        </p>
        <a href="/blog" class="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-[#168C54] hover:underline">Read the prepress blog &rarr;</a>
      </div>
    </div>
    <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 mt-10 pt-6 border-t border-[#E6EBE8] text-xs text-[#68736D]">
      ${escapeHtml(TRUST_PAYMENT_LINE)}
    </div>
  </section>`;

  const extraHeadHtml = `  <link rel="alternate" hreflang="en" href="${escapeHtml(canonicalUrl)}" />
  <link rel="alternate" hreflang="de" href="${escapeHtml(`${SITE_ORIGIN}${deAlternatePath}`)}" />
  <link rel="alternate" hreflang="x-default" href="${escapeHtml(canonicalUrl)}" />`;

  return renderLayoutDocument({
    seoTitle,
    seoDescription,
    canonicalPath,
    deAlternatePath,
    ogImage: `${SITE_ORIGIN}/assets/brand/vector-engineering.webp`,
    jsonLd,
    mainHtml,
    hasQuickBriefOnPage: false,
    extraHeadHtml,
  });
}
