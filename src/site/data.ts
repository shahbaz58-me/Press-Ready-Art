export const SITE_ORIGIN = 'https://pressreadyart.com';
export const ORGANIZATION_ID = `${SITE_ORIGIN}/#organization`;
export const ORGANIZATION_SAME_AS = [
  'https://www.trustpilot.com/review/pressreadyart.com',
  'https://www.linkedin.com/company/press-ready-art',
  'https://www.instagram.com/pressreadyart/',
  'https://www.quora.com/profile/Press-Ready-Art-1',
  'https://x.com/PressReadyArt',
] as const;

export const TRUST_TURNAROUND_LINE =
  '12-hour turnaround applies to standard jobs; complex timelines are confirmed with the price.';

export const TRUST_PAYMENT_LINE =
  'Invoices & Secure Payment Links (Payoneer / Stripe / PayPal) sent after quote approval.';

export const STUDIO_SERVICES_LIST = [
  'Manual Vector Tracing',
  'Color Separation & Prepress',
  'Packaging Design',
  'Apparel & Merch Artwork',
  'POD Prepress & Vector Design',
  'Other / Not sure',
] as const;

export interface NavDropdownItem {
  label: string;
  description: string;
  href: string;
  iconClass: string;
}

export const SERVICE_DROPDOWN_ITEMS: NavDropdownItem[] = [
  {
    label: 'Manual Vector Tracing',
    description: 'Clean Bezier redraws, logo cleanup & laser/vinyl cut paths',
    href: '/services/manual-vector-tracing',
    iconClass: 'fa-solid fa-bezier-curve',
  },
  {
    label: 'Color Separations & Prepress',
    description: 'Spot Pantone, simulated process, CMYK & halftones',
    href: '/services/color-separations',
    iconClass: 'fa-solid fa-palette',
  },
  {
    label: 'Packaging Design',
    description: 'Folding cartons, labels, pouches & custom CAD dielines',
    href: '/services/custom-packaging-dieline-design',
    iconClass: 'fa-solid fa-box-open',
  },
  {
    label: 'Apparel & Merch Artwork',
    description: 'Garment graphics, seamless repeat patterns & sublimation AOP',
    href: '/services/apparel-artwork',
    iconClass: 'fa-solid fa-shirt',
  },
  {
    label: 'POD Prepress & Vector Design',
    description: 'Etsy, Shopify, Printify & Printful 300 DPI file compliance',
    href: '/services/pod-prepress-vector-design',
    iconClass: 'fa-solid fa-cubes',
  },
];

export type ServiceRouteSlug =
  | 'manual-vector-tracing'
  | 'color-separations'
  | 'custom-packaging-dieline-design'
  | 'apparel-artwork'
  | 'pod-prepress-vector-design';

export interface ServiceFaqItem {
  question: string;
  answer: string;
}

export interface ServiceProblemPoint {
  title: string;
  detail: string;
  iconClass: string;
}

export interface ServiceMechanismPillar {
  code: string;
  title: string;
  detail: string;
}

export interface ServiceUseCaseItem {
  title: string;
  detail: string;
}

export interface ServiceDeliverableItem {
  format: string;
  description: string;
}

export interface ServiceRelatedLink {
  label: string;
  description: string;
  href: string;
  type: 'Guide' | 'Service';
}

export interface ServiceBeforeAfterProof {
  heading: string;
  subtitle: string;
  beforeBadge: string;
  beforeTitle: string;
  beforeSpecs: string[];
  afterBadge: string;
  afterTitle: string;
  afterSpecs: string[];
  beforeImage: string;
  beforeImageAlt: string;
  afterImage: string;
  afterImageAlt: string;
  mode: 'slider' | 'split';
}

export interface ServiceEditorialBlock {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface ServicePageConfig {
  slug: ServiceRouteSlug;
  path: string;
  deAlternatePath?: string;
  seoTitle: string;
  seoDescription: string;
  ogImage: string;
  breadcrumbLabel: string;
  eyebrow: string;
  h1: string;
  heroSummary: string;
  preselectedService: string;
  trustHighlights: string[];
  editorialOverview: ServiceEditorialBlock;
  problemHeading: string;
  problemIntro: string;
  problems: ServiceProblemPoint[];
  mechanismHeading: string;
  mechanismIntro: string;
  mechanisms: ServiceMechanismPillar[];
  filePrepSpecs: ServiceEditorialBlock;
  qcMistakes: ServiceEditorialBlock;
  proof: ServiceBeforeAfterProof;
  useCasesHeading: string;
  useCases: ServiceUseCaseItem[];
  deliverablesHeading: string;
  deliverablesIntro: string;
  deliverables: ServiceDeliverableItem[];
  relatedHeading: string;
  relatedLinks: ServiceRelatedLink[];
  faqs: ServiceFaqItem[];
  schemaServiceType: string;
  schemaServiceName: string;
}

export const SERVICE_PAGES: Record<ServiceRouteSlug, ServicePageConfig> = {
  'manual-vector-tracing': {
    slug: 'manual-vector-tracing',
    path: '/services/manual-vector-tracing',
    deAlternatePath: '/de/leistungen/manuelle-vektorisierung/',
    seoTitle: 'AI Logo to Vector Redraw Service | Press Ready Art',
    seoDescription:
      'AI-generated logo to vector redraw & manual vector tracing for startup founders, sign makers & agencies. Clean Bezier AI, EPS, SVG, PDF in 12 hrs.',
    ogImage: `${SITE_ORIGIN}/assets/vector-engineering.png`,
    breadcrumbLabel: 'Manual Vector Tracing',
    eyebrow: 'HAND-DRAWN BEZIER VECTOR STUDIO',
    h1: 'AI Logo to Vector Redraw & Manual Vector Tracing',
    heroSummary:
      'When an AI-generated logo won’t print—warped text, broken geometry, jagged Auto-Trace nodes, or blurred pixels—we manually redraw every curve by hand for startup founders, sign makers, and agencies. Verified in Ctrl+Y Outline View with zero Auto-Trace artifacts.',
    preselectedService: 'Manual Vector Tracing',
    trustHighlights: [
      '100% Hand-Drawn Bezier Curves',
      'Quotes in 1 Hour',
      'Standard 12-Hour Turnaround',
    ],
    editorialOverview: {
      heading: 'What Manual Vector Tracing Involves in Commercial Production',
      paragraphs: [
        'When a client sends a compressed web JPEG, an old scanned letterhead, a photograph of a storefront sign, or a raster concept from an AI image tool, automated software conversion cannot produce usable production geometry. True manual vector tracing reconstructs every shape, stroke weight, symmetry axis, and letterform from the ground up inside Adobe Illustrator using the Pen tool and mathematical primitives.',
        'At Press Ready Art, our vector artists treat vectorization as mechanical drafting rather than decorative illustration. Curves are anchored cleanly at horizontal and vertical extrema so lettering scales smoothly from a 0.75-inch lapel pin up to a 40-foot trailer wrap without faceted flats or stray kinks.',
      ],
    },
    problemHeading: 'Why Automated Tracing Fails Commercial Signage & Cutters',
    problemIntro:
      'Automated raster-to-vector converters turn JPEG noise and anti-aliased edges into thousands of erratic anchor points that distort brand typography and jam vinyl plotters, CNC routers, and laser engravers.',
    problems: [
      {
        title: 'Bloat & Double-Cut Paths',
        detail:
          'Auto-Trace generates micro-anchor clusters and stacked hairline shapes that cause vinyl cutters, CNC routers, and laser beds to stall, shred substrate, or over-cut corners.',
        iconClass: 'fa-solid fa-bezier-curve',
      },
      {
        title: 'Distorted Typography & Curves',
        detail:
          'Automated software melts straight serifs into wavy blobs and breaks geometric symmetry. Brand wordmarks lose sharpness at sign, wrap, and architectural scale.',
        iconClass: 'fa-solid fa-font',
      },
      {
        title: 'AI Artifact & Unmerged Fill Soup',
        detail:
          'AI image generators output flattened bitmaps filled with painterly noise and broken symmetries that cannot be cleanly scaled, welded, or cut.',
        iconClass: 'fa-solid fa-wand-magic-sparkles',
      },
    ],
    mechanismHeading: 'How Our Vector Engineers Rebuild Your Artwork',
    mechanismIntro:
      'Every project is manually drafted layer by layer inside Adobe Illustrator using precision Bezier geometry, geometric primitives, and verified typography—never one-click tracing presets.',
    mechanisms: [
      {
        code: '01 · BEZIER PRECISION',
        title: 'Minimum-Node Bezier Curve Construction',
        detail:
          'We place anchor points only at true tangent extrema so curves remain smooth from a small lapel pin to a full vehicle wrap without jagged flats or kinks.',
      },
      {
        code: '02 · WELDED GEOMETRY',
        title: 'Closed Compound Paths & Pathfinder Welding',
        detail:
          'Overlapping strokes are outlined, expanded, and boolean-united into clean closed paths with zero unmerged hairlines, stray invisible points, or white background cutouts.',
      },
      {
        code: '03 · TYPOGRAPHY LOCK',
        title: 'Font Matching & Custom Letterform Drafting',
        detail:
          'Existing brand typefaces are matched cleanly or hand-plotted to preserve uniform stroke weights, kerning rhythm, and optical corner radii, then provided as outlined vector masters.',
      },
      {
        code: '04 · LAYERED DELIVERY',
        title: 'Organized CMYK, Pantone & Cut Contour Masters',
        detail:
          'Swatches and geometry are organized into clean named layers with dedicated cut-contour or engraving paths delivered in .AI, .EPS, .SVG, .PDF, and .PNG formats.',
      },
    ],
    filePrepSpecs: {
      heading: 'Source File Intake & Fabrication Tolerances',
      paragraphs: [
        'Any legible visual reference works as a starting point—low-resolution PNGs, scanned business cards, smartphone photos of existing uniforms or trucks, pencil sketches, or flattened PDF proofs. Tell us the final output hardware (vinyl plotter, CO2 laser, CNC router, wide-format print, or embroidery base) so node count, minimum bridge thickness, and stroke clearances match your equipment.',
      ],
      bullets: [
        'Typography Reconstruction: Send font names if known; otherwise we identify matching typefaces or draft custom letterforms cleanly.',
        'Cut-Path Geometry: All overlapping fills are Pathfinder-united into closed compound paths with zero double-cut strokes or opaque white knockouts.',
        'Color Mode Separation: Masters can be built in Pantone Solid Coated swatches, calibrated CMYK values, or single-color spot cut layers.',
      ],
    },
    qcMistakes: {
      heading: 'Common Vector Conversion Mistakes & Our Outline-View QC',
      paragraphs: [
        'Even experienced designers sometimes deliver vector files that still contain unexpanded strokes, clipping-mask clutter, or invisible stray points left behind after boolean operations. When those files reach a plotter RIP or CNC toolpath generator, the head either cuts twice over the same edge or lifts unexpectedly mid-letter.',
        'Before any vector file leaves Press Ready Art, a second prepress specialist opens it in Adobe Illustrator Outline View (Ctrl+Y / Cmd+Y), runs Path Clean Up to purge unpainted hairlines, verifies closed compound shapes, and checks font outline conversion.',
      ],
      bullets: [
        'Zero unexpanded appearance strokes or live Gaussian blur effects that rasterize unexpectedly.',
        'Zero white fill objects masquerading as transparent cutouts—knockouts are subtracted cleanly.',
        'Balanced tangent handles verified visually across tight corner radii and inner counters.',
      ],
    },
    proof: {
      heading: 'Before & After: Pixelated Source to Crisp Vector',
      subtitle:
        'Compare a low-resolution raster emblem against a hand-drawn Bezier vector master and Ctrl+Y wireframe outline. [Proof Placeholder: Add dedicated AI-generated logo render vs. clean vector Ctrl+Y wireframe comparison for approval.]',
      beforeBadge: 'BEFORE · PIXELATED RASTER SOURCE',
      beforeTitle: 'Low-Resolution Raster Emblem',
      beforeSpecs: [
        'Compression artifacts and jagged anti-aliased stair-stepping',
        'Erratic jagged anchor clusters when passed through Auto-Trace',
        'Blurry typography and uneven emblem symmetry',
      ],
      afterBadge: 'AFTER · CLEAN VECTOR & CTRL+Y WIREFRAME',
      afterTitle: 'Clean Vector Redraw & Wireframe Outline',
      afterSpecs: [
        'Mathematically smooth Pen-Tool curves with minimal tangent nodes',
        'Welded closed compound paths with zero stray overlapping shapes',
        'Infinite-scale master delivered in .AI, .EPS, .SVG, .PDF, and .PNG',
      ],
      beforeImage: '/assets/before-1.webp',
      beforeImageAlt: 'Low-resolution pixelated raster emblem before manual vector tracing',
      afterImage: '/assets/after-1.webp',
      afterImageAlt: 'Clean vector redraw and Ctrl+Y wireframe outline after manual Bezier reconstruction',
      mode: 'slider',
    },
    useCasesHeading: 'Where Precision Manual Vectorization Is Critical',
    useCases: [
      {
        title: 'Logo Redesign & Brand Cleanup',
        detail:
          'Rebuild tiny web thumbnails, legacy business cards, or asymmetrical AI concepts into crisp agency master logos.',
      },
      {
        title: 'Custom Vector Illustration & Mascots',
        detail:
          'Turn pencil drawings, rough concepts, or brand sketches into symmetric, multi-layer vector crests and mascots.',
      },
      {
        title: 'Vinyl Plotters, CNC & Laser Cutting',
        detail:
          'Prepare single-line closed cut contours, stencil bridges, and zero-overlap vector outlines for Graphtec, Roland, CNC routers, and CO2 lasers.',
      },
      {
        title: 'Signage, Vehicle Wraps & Embroidery Base Art',
        detail:
          'Deliver clean, minimum-stroke-controlled vector masters built for billboards, fleet wraps, and stitch digitizing.',
      },
    ],
    deliverablesHeading: 'What You Receive With Every Vector Order',
    deliverablesIntro:
      'All five master vector and bitmap formats are packaged cleanly together—with named layers, outlined fonts, and zero hidden licensing fees.',
    deliverables: [
      {
        format: '.AI (Adobe Illustrator Master)',
        description:
          'Layered, organized native source file with named swatch groups, expanded shapes, and live compound geometry.',
      },
      {
        format: '.EPS (Encapsulated PostScript)',
        description:
          'Universal legacy and commercial RIP compatibility for sign shops, vinyl plotters, and embroidery digitizers.',
      },
      {
        format: '.SVG (Scalable Vector Graphics)',
        description:
          'Precision XML vector file optimized for laser cutters, CNC routers, brand portals, and web usage.',
      },
      {
        format: '.PDF (Vector Master PDF)',
        description:
          'CMYK or Pantone spot-color vector output built cleanly for large-format signage and brand distribution.',
      },
      {
        format: '.PNG (300 DPI Transparent)',
        description:
          'Crisp high-resolution transparent bitmap exported cleanly at requested dimensions for presentations and digital assets.',
      },
    ],
    relatedHeading: 'Related Prepress & Production Services',
    relatedLinks: [
      {
        label: 'Color Separations & Prepress',
        description:
          'Explore dedicated channel separation services when artwork moves into multi-ink press runs.',
        href: '/services/color-separations',
        type: 'Service',
      },
    ],
    faqs: [
      {
        question: 'Why is manual vector art creation better than Illustrator Image Trace or online vectorizers?',
        answer:
          'Automated vectorizers generate thousands of jagged nodes and overlapping paths that ruin vinyl and jam cutters. Our specialists hand-plot minimal Bezier curves at tangent extrema for clean geometry verified in Outline View (Ctrl+Y).',
      },
      {
        question: 'Can you redesign or clean up an outdated or AI-generated logo into a master brand vector?',
        answer:
          'Yes. We rebuild blurry screenshots, legacy scans, and AI concepts into balanced, symmetrical brand marks with clean custom typography delivered across .AI, .EPS, .SVG, .PDF, and .PNG formats.',
      },
      {
        question: 'Are your vector paths welded and closed for vinyl plotters, CNC routers, and laser cutters?',
        answer:
          'Yes. All strokes are expanded and overlapping fills are Pathfinder-welded into closed compound paths with zero stray points or double-cut strokes, ready for plotter and CNC software.',
      },
      {
        question: 'How do manual vector tracing and logo redesign requests work inside your Monthly Packages?',
        answer:
          'Single project orders receive firm quote & scope confirmation within 1 hour, while Monthly Retainers include ongoing vector redraws inside your dedicated queue. 12-hour turnaround applies to standard jobs; complex timelines are confirmed with the price.',
      },
    ],
    schemaServiceType: 'Manual Vector Art Creation & Logo Redesign',
    schemaServiceName: 'Manual Vector Art Creation & Logo Redesign Services',
  },

  'color-separations': {
    slug: 'color-separations',
    path: '/services/color-separations',
    deAlternatePath: '/de/leistungen/farbseparation/',
    seoTitle: 'Simulated Process Color Separation | Press Ready Art',
    seoDescription:
      'Simulated process color separation service for screen print shops & contract printers. Spot Pantone, index & CMYK plates with choked white underbases.',
    ogImage: `${SITE_ORIGIN}/assets/prepress-separations.png`,
    breadcrumbLabel: 'Color Separations & Prepress',
    eyebrow: 'COMMERCIAL SCREEN PRINT & RIP PREPRESS',
    h1: 'Simulated Process & Spot Color Separation Service',
    heroSummary:
      'Stop fighting muddy ink, halftone moiré, and constant press adjustments. Built for screen print shops and contract printers, our simulated process, Spot Pantone, index, and CMYK color separations include choked white underbases and mesh-calibrated halftones ready for film output.',
    preselectedService: 'Color Separation & Prepress',
    trustHighlights: [
      'Spot, Simulated Process & Index',
      '1–2px Calibrated Underbase Choke',
      'Standard 12-Hour Turnaround',
    ],
    editorialOverview: {
      heading: 'What Screen Printing Color Separation Involves',
      paragraphs: [
        'Screen printing translates continuous-tone artwork or multi-color illustrations into discrete ink passes through woven mesh screens. Automated plugin splits rarely account for wet-on-wet ink gain, garment base color absorption, flash cure sequence, or available press heads. Manual color separation builds each ink plate deliberately around how ink behaves on press.',
        'Our separation specialists prepare spot Pantone channels, simulated process tonal blends, square-dot index grids, and four-color CMYK plates tailored to dark fleece, ring-spun cotton, poly blends, or light substrates—delivering film-ready files formatted cleanly for AccuRIP, Separation Studio, or direct screen exposure.',
      ],
    },
    problemHeading: 'Why Auto-Separations Ruin Press Runs & Burn Film Time',
    problemIntro:
      'Sending unseparated RGB composites or generic RIP defaults onto dark garments causes heavy ink buildup, visible halftone moiré, blown highlights, and white underbase halos peeking outside top ink plates.',
    problems: [
      {
        title: 'White Underbase Halo Bleeding',
        detail:
          'Without precise choke and knockouts, slight squeegee deflection exposes stark white underbase ink edges around colored type and illustrations on dark garments.',
        iconClass: 'fa-solid fa-layer-group',
      },
      {
        title: 'Incorrect LPI & Moiré Interference',
        detail:
          'Random halftone screen frequencies and angles clash with standard 110–305 mesh threads, locking ink in screens or generating distracting herringbone patterns mid-run.',
        iconClass: 'fa-solid fa-border-all',
      },
      {
        title: 'Bloat Ink Layers & Press Bottlenecks',
        detail:
          'Unoptimized channel splits force a 10-screen setup where 5 well-tuned simulated process plates plus highlight white produce richer contrast and softer hand-feel.',
        iconClass: 'fa-solid fa-droplet-slash',
      },
    ],
    mechanismHeading: 'Engineered Ink Channels for Real Pressrooms',
    mechanismIntro:
      'We separate raster illustrations and multi-tone vector designs manually using Adobe Photoshop Alpha Channels, AccuRIP-compatible halftone curves, and Illustrator Pantone Spot plates.',
    mechanisms: [
      {
        code: '01 · SEPARATION METHOD',
        title: 'Spot Color, Simulated Process, Index & CMYK',
        detail:
          'We match the separation strategy to your press: crisp vector spot plates with Pantone Solid Coated codes, custom simulated process for photorealistic dark tees, or square-dot index separations.',
      },
      {
        code: '02 · UNDERBASE & TRAPPING',
        title: 'Calibrated White Underbase & Choke / Spread',
        detail:
          'Dedicated underbase plates are choked by 1–2px (0.25–0.5pt, customizable to manual vs. automatic press tolerance) with knockout highlights so white flash never pokes past top inks.',
      },
      {
        code: '03 · HALFTONE GEOMETRY',
        title: 'Custom LPI, Dot Shape & Mesh Compatibility',
        detail:
          'Screens are output with controlled dot gain compensation, elliptical dots at harmonized angles (commonly 45–55 LPI for 156–230 mesh plastisol or water-based runs).',
      },
      {
        code: '04 · PRESS MARKS',
        title: 'Registration Crosshairs, Color Labels & Film Setup',
        detail:
          'Every channel includes centerlines, pin registration targets, ink sequence order (flash order noted), and crisp channel identifiers ready for film positive output.',
      },
    ],
    filePrepSpecs: {
      heading: 'Press Specifications & Source File Requirements',
      paragraphs: [
        'To build separations that expose cleanly on the first burn, share your highest-resolution source file (.PSD, .AI, .PDF, or high-DPI .PNG) along with your shop production parameters. If your incoming client logo is low-resolution, we can pair separation prep with manual vector reconstruction before outputting plates.',
      ],
      bullets: [
        'Press Capacity & Garment Color: Total available stations (e.g., 6-color or 8-color automatic) and shirt fabric color so black or garment-tone knockouts eliminate unnecessary screens.',
        'Mesh Count & LPI Target: Preferred mesh range (such as 156–230 or 230–305) and RIP vs. pre-halftoned monochrome film delivery preference.',
        'Ink System & Swatches: Plastisol, water-based, or discharge chemistry alongside required Pantone Solid Coated (PMS) ink references.',
      ],
    },
    qcMistakes: {
      heading: 'Common Separation Pitfalls & Prepress QC Inspection',
      paragraphs: [
        'Typical production headaches on dark garments trace back to unchoked white underbases that halo around lettering, over-saturated composite channels that cake plastisol on the back of squeegee passes, or mismatched halftone angles that trigger visible moire across smooth skin tones and gradients.',
        'Every Press Ready Art separation undergoes multi-channel composite proofing on a simulated garment background before delivery, verifying dot percentage highlights/shadows, clean flash order labeling, and crisp registration crosshairs on every film plate.',
      ],
      bullets: [
        'Highlight white plates separated cleanly from the choked base white so fine details stay bright without heavy ink buildup.',
        'Black garment shirt color utilized intentionally as shadow ink to reduce screen count without flattening contrast.',
        'Consistent centerlines, crop marks, and sequential plate names (01_White_Base, 02_Pantone_185C, etc.) on every page.',
      ],
    },
    proof: {
      heading: 'Before & After: Composite Artwork to Separated Ink Plates',
      subtitle:
        'Inspect how a composite RGB/AI illustration is decomposed into individual grayscale/spot film separation channels with registration marks and halftone dot detail. [Proof Placeholder: Add individual grayscale plate sheet, halftone dot macro close-up, and pin registration marks proof for approval.]',
      beforeBadge: 'BEFORE · UNSEPARATED RGB / AI COMPOSITE',
      beforeTitle: 'Unseparated RGB/AI Composite Illustration',
      beforeSpecs: [
        'Raw RGB gradients cannot burn individual screen-printing film plates',
        'No choked white underbase or highlight flash separation',
        'Missing registration crosshairs, LPI angles, and ink sequence labels',
      ],
      afterBadge: 'AFTER · SEPARATED FILM CHANNELS',
      afterTitle: 'Separated Grayscale & Spot Film Channels',
      afterSpecs: [
        'Discrete plates: White Underbase, Pantone Red, Yellow, Highlight White, Black',
        '45–55 LPI elliptical halftones tuned for 156–230 mesh with staggered angles',
        'Pin registration crosshairs and labeled film plates (01_White_Base, 02_Pantone_185C, 03_Black)',
      ],
      beforeImage: '/assets/prepress-separations.png',
      beforeImageAlt: 'Commercial screen printing color separations and Pantone press prep showcase',
      afterImage: '/assets/prepress-separations.png',
      afterImageAlt: 'Calibrated grayscale and spot film separation channels with registration marks',
      mode: 'split',
    },
    useCasesHeading: 'Production Environments We Separate For',
    useCases: [
      {
        title: 'Automatic & Manual Screen Print Shops',
        detail:
          'Ready-to-burn DCS2, multi-channel PSD, or separated spot-color PDFs formatted to your exact platen dimensions and flash station order.',
      },
      {
        title: 'Contract Merch & Sim-Process Decorators',
        detail:
          'High-contrast band merch, vintage wash, and tonal portrait prints engineered in 4 to 10 clean ink hits for soft plastisol, water-based, or discharge runs.',
      },
      {
        title: 'Film & Screen RIP Operators',
        detail:
          'Color-corrected spot, simulated process, and CMYK+W artwork with choked underbase channels tuned for AccuRIP, Separation Studio, and FilmMaker RIP queues.',
      },
      {
        title: 'Multi-Station Press Production',
        detail:
          'Strict station count capping, Pantone PMS ink callouts, and harmonized halftone dot gain compensation for consistent repeat runs.',
      },
    ],
    deliverablesHeading: 'Separation Deliverables Packaged for Your RIP',
    deliverablesIntro:
      'Receive pre-separated master files tailored to AccuRIP, Separation Studio, Illustrator, and Photoshop.',
    deliverables: [
      {
        format: '.PSD / DCS 2.0 (Channel Separations)',
        description:
          'Named Spot Channel Photoshop documents containing choked underbase, Pantone PMS ink channels, and ink sequence order.',
      },
      {
        format: '.PDF (Separated Press-Ready Plates)',
        description:
          'Multi-page monochrome or pre-angled halftone film-positive PDF with registration crosshairs and labeled film plates.',
      },
      {
        format: '.AI & .EPS (Vector Spot Plates)',
        description:
          'Pantone Solid Coated vector artwork with overprint previews, clean trapping strokes, and color-numbered film headers.',
      },
      {
        format: '.PNG (300 DPI Press Proof)',
        description:
          'Composite color proof and ink sequence reference sheet for pressroom sign-off before burning screens.',
      },
    ],
    relatedHeading: 'Related Prepress & Vector Services',
    relatedLinks: [
      {
        label: 'Manual Vector Art Creation & Logo Redesign',
        description:
          'Rebuild pixelated logos into crisp Bezier vector masters before burning screens.',
        href: '/services/manual-vector-tracing',
        type: 'Service',
      },
    ],
    faqs: [
      {
        question: 'Which separation method (Spot, Simulated Process, or Index) fits my artwork?',
        answer:
          'Spot Color fits bold vector logos and solid Pantone graphics (1–8 inks). Simulated Process handles photorealistic dark-garment art, while Index delivers smooth square-dot shading with zero moiré.',
      },
      {
        question: 'Can you cap separations to match our press station count (4, 6, 8, or 10 screens)?',
        answer:
          'Yes. Share your station limit and garment color in your brief, and we consolidate channels and shirt knockouts so every design prints cleanly within your press count.',
      },
      {
        question: 'How do you configure white underbase choke and halftone LPI for dark shirts?',
        answer:
          'We choke white underbases inward by 1–2px (0.25–0.5pt) to prevent halos and calibrate halftones at 45–55 LPI for 156–230 mesh with staggered screen angles.',
      },
      {
        question: 'Which file formats do you deliver for AccuRIP, Separation Studio, Illustrator, and Photoshop?',
        answer:
          'Every order includes multi-channel .PSD / DCS 2.0 files, separated film-positive .PDF plates with registration crosshairs, editable .AI / .EPS vector masters, and a composite .PNG proof.',
      },
    ],
    schemaServiceType: 'Screen Printing Color Separation Services',
    schemaServiceName: 'Screen Printing Color Separation Services',
  },

  'custom-packaging-dieline-design': {
    slug: 'custom-packaging-dieline-design',
    path: '/services/custom-packaging-dieline-design',
    deAlternatePath: '/de/leistungen/verpackungsdruckvorstufe/',
    seoTitle: 'AI Mockup to Print-Ready CAD Dieline | Press Ready Art',
    seoDescription:
      'Convert AI packaging mockups to print-ready CAD dielines for DTC founders, CPG brands & converters. Cut/crease layers, 3mm bleed & PDF/X-1a in 12 hrs.',
    ogImage: `${SITE_ORIGIN}/assets/packaging-dielines.webp`,
    breadcrumbLabel: 'Packaging Design',
    eyebrow: 'STRUCTURAL PACKAGING & CAD DIELINE PREPRESS',
    h1: 'AI Packaging Mockup to Print-Ready CAD Dieline',
    heroSummary:
      'Factories reject packaging files missing 3mm bleed, separated cut/crease overprint layers, or glue-flap ink knockouts. We turn AI packaging mockups into factory-ready CAD dielines for DTC founders, CPG and supplement brands, and packaging converters.',
    preselectedService: 'Packaging Design',
    trustHighlights: [
      'Cut / Crease / Bleed Overprint Layers',
      'AI-to-CAD Production Setup',
      'Quotes in 1 Hour',
    ],
    editorialOverview: {
      heading: 'What Custom Packaging Dieline Design Covers',
      paragraphs: [
        'Great shelf presence fails the moment a converter rejects mechanical files at preflight. Packaging prepress bridges creative artwork and die-cutting engineering: constructing mathematically accurate unfolded 2D structural CAD dielines, orienting tuck flaps and bag gussets for physical assembly, separating finishing plates, and certifying press-safe ink builds.',
        'Whether you supply an overseas factory dieline PDF that needs artwork mapped across panels or only physical product dimensions and board caliper, Press Ready Art prepares layered Adobe Illustrator and PDF/X-1a packaging masters ready for offset lithography, flexography, and digital press production.',
      ],
    },
    problemHeading: 'Common Mechanical Errors That Stall Packaging Runs',
    problemIntro:
      'Packaging factories reject over half of first-time artwork submissions because structural CAD lines flatten into CMYK ink, graphics stop short of cut edges, or varnish floods cover adhesive glue flaps.',
    problems: [
      {
        title: 'Flattened Cut/Crease Lines Printing as Ink',
        detail:
          'When dielines sit on CMYK artwork layers without Overprint Stroke enabled, factories either print black fold lines across boxes or kick the file back to prepress.',
        iconClass: 'fa-solid fa-scissors',
      },
      {
        title: 'Missing 3mm Bleed & Inverted Back Panels',
        detail:
          'Artwork placed flush to trim lines leaves white paper slivers after die-cutting, while tuck-top panels or paper bag gussets frequently print upside down after folding.',
        iconClass: 'fa-solid fa-arrows-up-down-left-right',
      },
      {
        title: 'Unusable AI-Generated 3D Box Concepts',
        detail:
          'Midjourney or 3D renders look great on moodboards, but lack unfolded 2D geometry, barcode quiet zones, glue-free margins, and 300 DPI CMYK ink limits.',
        iconClass: 'fa-solid fa-box',
      },
    ],
    mechanismHeading: 'Factory-Compliant Structural & Mechanical Setup',
    mechanismIntro:
      'Our packaging prepress specialists construct unfolded structural templates in Adobe Illustrator and calibrate every ink separation layer strictly to your converter’s finishing spec.',
    mechanisms: [
      {
        code: '01 · SPOT DIE LAYERS',
        title: 'Overprint Cut, Crease, Bleed & Perf Technical Layers',
        detail:
          'Structural CAD contours live on a locked non-printing top layer using distinct Overprint Spot swatches (e.g., Die-Cut solid, Crease dashed, Perforation dotted) so plate setters extract dies cleanly.',
      },
      {
        code: '02 · BLEED & SAFE MARGINS',
        title: '3mm+ External Bleed & Safe Zone Verification',
        detail:
          'Background wraps, floods, and photography extend cleanly 3mm–5mm (0.125"–0.2") past die trim while logos, ingredient tables, and barcodes stay locked inside safe crease clearances.',
      },
      {
        code: '03 · GLUE & FINISHING KNOCKOUTS',
        title: 'Glue-Flap Ink Knockouts & Foil/Spot UV Masks',
        detail:
          'Adhesive glue tabs are knocked out cleanly from ink and varnish layers for structural bonding, while Foil, Emboss, or Spot UV hits get dedicated overprint spot plates.',
      },
      {
        code: '04 · COLOR & BARCODES',
        title: 'CMYK / Pantone Matching & True-Black Barcodes',
        detail:
          'RGB artwork is converted using press-safe CMYK profiles (300% max total ink limit) with 100% K-only small body type and crisp EAN/UPC barcodes.',
      },
    ],
    filePrepSpecs: {
      heading: 'Converter Template & File Preparation Requirements',
      paragraphs: [
        'Share your printer-supplied CAD dieline (.AI, .PDF, or .ARD export) or provide your target box/pouch internal dimensions, material thickness (for example 350gsm SBS cardstock or E-flute corrugated), and finishing notes. Including brand guidelines, UPC/EAN barcode numbers, and regulatory panel text ensures accurate panel hierarchy on the first proof.',
      ],
      bullets: [
        'Overprint Spot Technical Layers: Structural Cut, Crease, Bleed, and Perforation contours isolated on a locked top layer with Overprint Stroke enabled.',
        'Bleed & Safe Clearances: 3mm to 5mm external bleed around cut edges plus 3mm inner safety margins away from score/crease folds.',
        'Finishing & Substrate Knockouts: Dedicated spot plates for Foil Stamp, Emboss/Deboss, Spot UV, or White Backing Ink on metallic/clear pouches.',
      ],
    },
    qcMistakes: {
      heading: 'Packaging Preflight Mistakes We Catch Before Plate Output',
      paragraphs: [
        'Flattened dieline paths accidentally knocking out underlying CMYK ink, four-color rich black small ingredient text blurring on uncoated board, and rotated rear panels or upside-down tuck flaps are among the costliest errors in print packaging.',
        'Our packaging QC checklist audits Acrobat Output Preview separation plates line by line—verifying ink knockouts on glue tabs, total area coverage limits, 100% K-black barcodes with generous quiet zones, and accurate fold orientation across every panel.',
      ],
      bullets: [
        'Adhesive glue tabs cleared cleanly of heavy ink and aqueous/UV varnish so cartons seal reliably on folding-gluing lines.',
        'UPC/EAN barcodes built strictly in 100% K black on solid high-contrast backgrounds with scanner-safe quiet zones.',
        'Multi-SKU nutrition tables, supplement facts, and compliance marks set in sharp vector text rather than rasterized pixels.',
      ],
    },
    proof: {
      heading: 'Before & After: Concept Mockup to Unfolded Factory Dieline',
      subtitle:
        'See how a 3D box concept is engineered into an unfolded, converter-approved mechanical file with spot overprint cut/crease lines, exact panel dimensions, bleed extension, and barcode zones. [Proof Placeholder: Add annotated layer-stack close-up showing cut, crease, 3mm bleed, and glue-flap knockout layers for approval.]',
      beforeBadge: 'BEFORE · CONCEPT / AI MOCKUP',
      beforeTitle: 'Unprepared 3D / Concept Packaging',
      beforeSpecs: [
        'Flat visual concept lacking unfolded panel geometry and fold tolerances',
        'No external 3mm bleed extension across dust flaps, gussets, and cut edges',
        'No isolated spot overprint Cut/Crease CAD paths or glue-flap knockouts',
      ],
      afterBadge: 'AFTER · FACTORY CAD MECHANICAL',
      afterTitle: 'Unfolded CAD Dieline with Cut, Crease, Glue Tabs & 3mm Bleed',
      afterSpecs: [
        'Locked Top CAD Layer: Cut (Overprint Spot), Crease (Dashed), and exact mm/cm dimensions',
        '3mm full perimeter bleed, verified panel rotation, and 100% K-black barcode quiet zones',
        'Clean glue-flap knockouts delivered in layered Adobe Illustrator and PDF/X-1a formats',
      ],
      beforeImage: '/assets/packaging/box-design.webp',
      beforeImageAlt: 'Three-dimensional folding carton and retail box packaging concept before mechanical dieline engineering',
      afterImage: '/assets/packaging-cad-dieline-proof.webp',
      afterImageAlt: 'Unfolded factory CAD packaging dieline with cut and crease lines, dimensions, glue flap, and barcode',
      mode: 'split',
    },
    useCasesHeading: 'Packaging Structures & Formats We Engineer',
    useCases: [
      {
        title: 'Folding Cartons & Mailer Boxes',
        detail:
          'Tuck-end cosmetics boxes, E-flute corrugated subscription mailers, sleeves, and rigid box wraps adapted cleanly to board caliper specs.',
      },
      {
        title: 'Kraft & Luxury Paper Bags',
        detail:
          'Full gusset, bottom fold, handle-hole clearance, and turn-top lip calibration—built to prevent upside-down branding during automated bag folding.',
      },
      {
        title: 'Stand-Up Pouches & Mylar Bags',
        detail:
          'Flexible packaging layouts accounting for heat-seal margins, zipper tear notches, euro-slots, and metallic foil white-ink backing masks.',
      },
      {
        title: 'Bottle, Jar & Roll-Fed Labels',
        detail:
          'Cylindrical wrap compensation, gap repeat spacing, unwind direction callouts, and high-res micro-typography for FDA/EU nutrition panels.',
      },
    ],
    deliverablesHeading: 'Converter-Ready Packaging File Bundle',
    deliverablesIntro:
      'Every packaging job delivers both editable master source files and locked press PDFs ready for immediate printer preflight approval.',
    deliverables: [
      {
        format: '.AI (Layered Mechanical Master)',
        description:
          'Clean separation between Artwork, Dieline (Cut/Crease Overprint), Spot UV/Foil, and Guides layers.',
      },
      {
        format: '.PDF (PDF/X-1a & Press Ready)',
        description:
          'High-resolution CMYK / Pantone PDF with embedded color profiles, 3mm bleed, trim boxes, and overprint simulation.',
      },
      {
        format: '.EPS (Vector Structural CAD)',
        description:
          'Precision cut and fold contours compatible with ArtiosCAD, Kongsberg tables, and commercial flatbed plotters.',
      },
      {
        format: '.SVG (CAD Structural Geometry)',
        description:
          'Exact millimeter-scaled vector linework for structural prototyping and laser sample cutting.',
      },
      {
        format: '.PNG (300 DPI Approval Proof)',
        description:
          'Labeled panel-by-panel proof callout image (Front, Back, Left/Right Gusset, Glue Flap) for effortless team sign-off.',
      },
    ],
    relatedHeading: 'In-Depth Packaging Prepress Guides',
    relatedLinks: [
      {
        label: 'Paper Bag Dieline Setup: Print-Ready Guide',
        description:
          'Step-by-step mechanical specs for gusset folds, turn-tops, and handle clearances.',
        href: '/blog/paper-bag-dieline-setup-print-ready-guide',
        type: 'Guide',
      },
      {
        label: 'AI Packaging Design to Print-Ready Files',
        description:
          'How to fix dielines, RGB-to-CMYK shifts, and missing bleed in AI-generated box concepts.',
        href: '/blog/ai-packaging-design-print-ready-files',
        type: 'Guide',
      },
    ],
    faqs: [
      {
        question: 'Can you engineer a custom packaging dieline from scratch using only our product dimensions?',
        answer:
          'Yes. Share your product length, width, height, substrate thickness, and closure style—we engineer a custom CAD dieline from scratch with calibrated flap orientations, glue tabs, and 3mm bleed.',
      },
      {
        question: 'Can you convert a concept packaging mockup into a factory-ready CAD dieline?',
        answer:
          'Yes. We reconstruct flat 2D or 3D packaging concepts into unfolded structural CAD dielines in Adobe Illustrator, rebuild blurred type and panels cleanly, and output calibrated CMYK or Pantone press plates.',
      },
      {
        question: 'How do you set up cut/crease overprint layers, bleed, glue flaps, and foil/spot-UV plates?',
        answer:
          'All structural Cut, Crease, and Perforation contours sit on a locked non-printing top layer with Overprint Stroke enabled so they never print as ink. We extend full 3mm / 0.125" perimeter bleed, knock out ink and varnish on adhesive glue flaps, and isolate Foil, Emboss, and Spot UV hits onto dedicated spot plates.',
      },
      {
        question: 'Which file formats do you deliver for offset, flexo, and digital packaging printers?',
        answer:
          'Every packaging order delivers layered Adobe Illustrator (.AI) mechanical masters, press-ready PDF/X-1a and PDF/X-4 files with 3mm bleed and trim boxes, vector .EPS and .SVG CAD contours for Kongsberg/ArtiosCAD tables, and a labeled 300 DPI panel approval proof.',
      },
    ],
    schemaServiceType: 'Custom Packaging Design & Structural Dieline Prepress',
    schemaServiceName: 'Custom Packaging Design & Structural Dieline Prepress',
  },

  'apparel-artwork': {
    slug: 'apparel-artwork',
    path: '/services/apparel-artwork',
    deAlternatePath: '/de/leistungen/textildruck-artwork/',
    seoTitle: 'Seamless Repeat Pattern AOP Prep | Press Ready Art',
    seoDescription:
      'Seamless repeat pattern AOP prep service for cut-and-sew, streetwear & sportswear brands. Zero tile seams, graded panel alignment & 300 DPI masters.',
    ogImage: `${SITE_ORIGIN}/assets/merchandise-pattern.webp`,
    breadcrumbLabel: 'Apparel & Merch Artwork',
    eyebrow: 'COMMERCIAL APPAREL & TEXTILE PREPRESS',
    h1: 'Seamless Repeat Pattern & AOP Apparel Prep Service',
    heroSummary:
      'Visible tile seams, scale drift across garment panels, and clipped motifs at stitch lines ruin cut-and-sew runs. Our seamless repeat pattern and all-over-print (AOP) prep service builds mathematically aligned textile tiles and graded panel layouts for streetwear, sportswear, and cut-and-sew brands.',
    preselectedService: 'Apparel & Merch Artwork',
    trustHighlights: [
      'True Seamless Textile Repeat Tiles',
      'Sublimation & Cut-and-Sew AOP Panels',
      'Quotes in 1 Hour',
    ],
    editorialOverview: {
      heading: 'What Apparel Artwork & Seamless Pattern Engineering Covers',
      paragraphs: [
        'Commercial garment and textile production demands far more than flat chest illustrations. Sublimation sportswear, cut-and-sew yardage fabrics, distressed vintage wash tees, and multi-panel hoodies all follow strict physical fabric geometry—accounting for seam allowances, shrinkage bleed, pattern repeat offsets, and graded size continuity.',
        'Our apparel prepress specialists construct production-ready textile artwork and garment graphics directly inside Adobe Illustrator and Photoshop. Whether your mill requires a half-drop seamless botanical repeat or graded XS–3XL cut-and-sew sublimation panels, every file arrives dimensioned for floor production.',
      ],
    },
    problemHeading: 'Why Unprepped Apparel Graphics Fail on Fabric & Sublimation Lines',
    problemIntro:
      'Designs exported at generic web settings create visible tile seams across fabric yardage, scale drift between graded garment panels, and chopped motifs at cut-and-sew stitch lines.',
    problems: [
      {
        title: 'Broken Textile Repeat Seams & Tile Grids',
        detail:
          'Even a 1-pixel motif misalignment creates distracting horizontal or vertical striping across printed polyester, cotton poplin, and home-textile yardage rolls.',
        iconClass: 'fa-solid fa-table-cells',
      },
      {
        title: 'Misaligned Cut-and-Sew & Sublimation Panels',
        detail:
          'Artwork placed without factory seam-allowance bleed gets chopped at collars, raglan sleeves, side gussets, and pocket bindings once stitched.',
        iconClass: 'fa-solid fa-scissors',
      },
      {
        title: 'Scale Drift Across Graded Sizes (XS–3XL)',
        detail:
          'Uncompensated artwork stretches unevenly between youth, small, and oversized panels, breaking visual rhythm across sleeve joins and side seams.',
        iconClass: 'fa-solid fa-border-style',
      },
    ],
    mechanismHeading: 'Production-Engineered Garment & Textile Preparation',
    mechanismIntro:
      'Every apparel and textile deliverable is checked against garment zones, 3x3 repeat tiling grids, factory tech packs, and graded seam-allowance bleeds.',
    mechanisms: [
      {
        code: '01 · SEAMLESS PATTERNS',
        title: 'Straight-Block & Half-Drop Seamless Repeat Tiles',
        detail:
          'Custom botanical, streetwear, camo, and geometric motifs wrapped cleanly edge-to-edge in vector swatches (.AI/.EPS) or high-res 300 DPI PSD/PNG tiles.',
      },
      {
        code: '02 · AOP & SUBLIMATION',
        title: 'Cut-and-Sew & Dye-Sublimation Panel Layouts',
        detail:
          'Full garment artwork mapped cleanly across graded size patterns (XS–3XL) for jerseys, hoodies, leggings, and swimwear with full bleed past stitch lines.',
      },
      {
        code: '03 · GARMENT PLACEMENT',
        title: 'Placement Scaling, Distressed Halftones & Neck Tags',
        detail:
          'Proportioned left-chest crests, oversized back prints, sleeve graphics, woven/printed neck labels, and breathable distressed halftone treatments.',
      },
      {
        code: '04 · TECH-PACK SCALING',
        title: 'Graded Panel Alignment & Print-Zone Spec Sheets',
        detail:
          'Consistent motif density across XS–3XL size grades with organized seam-allowance bleeds, stitch notches, and placement-labeled factory tech packs.',
      },
    ],
    filePrepSpecs: {
      heading: 'Garment Tech Pack & Textile File Requirements',
      paragraphs: [
        'Provide your cut-and-sew factory pattern templates (.AI, .PDF, or .DXF), yardage repeat width specs, or target garment placement dimensions alongside source illustrations or moodboards. Let us know your decoration workflow (sublimation, rotary textile print, or cut-and-sew yardage) and fabric blend so color gamut and bleed rules align with production.',
      ],
      bullets: [
        'Seamless Repeat Specs: Target tile dimensions (e.g., 12" × 12" or 24" × 24" at 300 DPI), repeat style (full drop, half-drop, brick), and color count.',
        'Sublimation & AOP Sizing: Graded garment panel PDFs with seam-allowance zones marked and ICC color profile notes.',
        'Tech-Pack Placement Output: Front, back, sleeve, pocket, and woven neck-tag dimensions matched across graded blank sizes.',
      ],
    },
    qcMistakes: {
      heading: 'Common Apparel Prepress Mistakes & Production QC',
      paragraphs: [
        'Apparel runs fail when repeat pattern edges slip during tile mirroring, motif scale drifts inconsistently across graded sleeve and torso panels, or stitch clearances omit factory seam-allowance bleed.',
        'Our apparel QC step tests seamless swatches inside a live 3x3 offset tile check, checks pattern continuity across front/back/sleeve joins, and verifies seam bleed across every sublimation panel before uploading deliverables.',
      ],
      bullets: [
        'Seamless edges verified horizontally and vertically across 3x3 repeat previews with zero seam lines or clipped motifs.',
        'Consistent motif scale and directional flow verified across XS–3XL graded garment panels and pocket joins.',
        'Organized placement-labeled folders (Front, Back, Sleeve, Neck Tag, Seamless Swatch) for immediate factory handoff.',
      ],
    },
    proof: {
      heading: 'Before & After: Tile Seam & Garment Panel Alignment',
      subtitle:
        'Compare an unaligned repeat tile with visible seam lines against a mathematically matched seamless repeat swatch and graded AOP panel layout. [Proof Placeholder: Dedicated 3x3 tile seam comparison and garment panel alignment proof images needed for approval.]',
      beforeBadge: 'BEFORE · VISIBLE TILE SEAMS',
      beforeTitle: 'Unaligned Repeat Tile & Panel Scale Drift',
      beforeSpecs: [
        '1–2px tile edge mismatches creating striping across fabric yardage',
        'Motifs cut unevenly across collar, raglan sleeve, and side seams',
        'Inconsistent artwork scale between S, M, L, and XL garment panels',
      ],
      afterBadge: 'AFTER · SEAMLESS AOP MASTER',
      afterTitle: 'Seamless 3×3 Verified Repeat & Graded AOP Panels',
      afterSpecs: [
        'Mathematically wrapped straight-block and half-drop seamless tiles',
        'Exact garment placement sizing (chest, back, sleeve, neck label, AOP panel)',
        'Editable vector .AI/.EPS swatches and full-bleed cut-and-sew panel PDFs',
      ],
      beforeImage: '/assets/merchandise-pattern.webp',
      beforeImageAlt: 'Print-ready apparel graphics, garment decoration, and seamless textile pattern examples',
      afterImage: '/assets/merchandise-pattern.webp',
      afterImageAlt: 'Seamless repeat textile pattern and graded AOP panel alignment production assets',
      mode: 'split',
    },
    useCasesHeading: 'Apparel & Textile Workflows We Support Daily',
    useCases: [
      {
        title: 'Cut-and-Sew & Streetwear Labels',
        detail:
          'Complete graphic suites across chest prints, oversized backs, woven neck tags, and graded all-over-print hoodie and jersey panels.',
      },
      {
        title: 'Streetwear & Capsule Collection Brands',
        detail:
          'Cohesive graphic placement suites across chest prints, oversized backs, woven neck tags, and balanced colorways scaled cleanly for factory blanks.',
      },
      {
        title: 'Sportswear & Sublimation Houses',
        detail:
          'High-vibrancy panel-matched jersey, legging, rashguard, and teamwear graphics engineered for polyester dye-sublimation.',
      },
      {
        title: 'Textile Mills & Surface Pattern Brands',
        detail:
          'Mathematically verified straight and half-drop seamless repeat patterns delivered as vector swatches or layered 300 DPI production files.',
      },
    ],
    deliverablesHeading: 'Apparel & Textile Deliverable Formats',
    deliverablesIntro:
      'Every apparel project arrives clearly labeled by garment zone, size grade, or repeat tile spec for immediate mill or floor production.',
    deliverables: [
      {
        format: '.PNG (300 DPI Seamless Repeat Tile)',
        description:
          'Edge-verified 300 DPI straight-block and half-drop pattern tiles exported at exact mill repeat dimensions.',
      },
      {
        format: '.AI (Vector & Pattern Swatch Master)',
        description:
          'Editable Illustrator source files containing live seamless pattern swatches, scalable graphics, and garment placement layers.',
      },
      {
        format: '.EPS (Commercial Garment Master)',
        description:
          'Universal vector artwork compatible with factory tech packs, vinyl cutters, and garment suppliers.',
      },
      {
        format: '.SVG (Scalable Merch Asset)',
        description:
          'Clean vector file for embroidery digitization handoff, woven labels, and promotional gear.',
      },
      {
        format: '.PDF (Press-Ready AOP Panel Pack)',
        description:
          'Graded cut-and-sew sublimation panel PDFs with seam-allowance bleed guides and placement spec notes.',
      },
    ],
    relatedHeading: 'Related Apparel & Prepress Workflows',
    relatedLinks: [
      {
        label: 'Color Separations & White Underbase Prepress',
        description:
          'Need spot Pantone plates, simulated process halftones, or choked white underbase layers for garment screen printing?',
        href: '/services/color-separations',
        type: 'Service',
      },
      {
        label: 'POD Prepress & Multi-SKU Fulfillment Prep',
        description:
          'Need Printful/Printify 300 DPI sizing, dark-garment transfer prep, or multi-SKU catalog resizing? Visit our dedicated POD prepress service.',
        href: '/services/pod-prepress-vector-design',
        type: 'Service',
      },
    ],
    faqs: [
      {
        question: 'How do you prevent visible tile seams in straight-block and half-drop repeat patterns?',
        answer:
          'Every seamless pattern tile is built mathematically in vector or 300 DPI raster layers and verified inside a live 3x3 offset repeat grid horizontally and vertically so zero seam lines, brightness shifts, or clipped motifs appear across fabric yardage.',
      },
      {
        question: 'How do you eliminate scale drift across graded cut-and-sew AOP garment sizes?',
        answer:
          'Send your graded factory templates (XS–3XL in .AI, .PDF, or .DXF) and we lock motif density, directional alignment, and seam-allowance bleed independently across front, back, collar, and sleeve panels so every size stitches cleanly.',
      },
      {
        question: 'How do you verify seamless textile repeat patterns and cut-and-sew AOP templates?',
        answer:
          'Every seamless pattern tile—whether straight block or half-drop—is tested across a full 3x3 offset repeat grid in both editable vector (.AI/.EPS) and 300 DPI .PNG/.PSD formats. For All-Over-Print cut-and-sew hoodies, leggings, and jerseys, we map artwork inside exact factory seam-allowance bleeds.',
      },
      {
        question: 'Which file formats do you deliver for textile mills, sublimation houses, and cut-and-sew factories?',
        answer:
          'Every order ships with edge-verified 300 DPI .PNG seamless repeat tiles, layered Adobe Illustrator (.AI) and .EPS live pattern swatches, scalable .SVG merch assets, and press-ready .PDF graded AOP panel packs with seam-allowance bleed guides.',
      },
    ],
    schemaServiceType: 'Apparel Artwork, Sublimation AOP & Seamless Pattern Design',
    schemaServiceName: 'Apparel Artwork, AOP Layouts & Seamless Pattern Design',
  },

  'pod-prepress-vector-design': {
    slug: 'pod-prepress-vector-design',
    deAlternatePath: '/de/leistungen/pod-druckvorstufe/',
    path: '/services/pod-prepress-vector-design',
    seoTitle: 'DTF Halo Removal & POD Prepress | Press Ready Art',
    seoDescription:
      'DTF white halo removal file prep & 22-inch DTF gang sheet layout service for POD brands, Etsy/Shopify sellers & DTF shops. Printful/Printify ready.',
    ogImage: `${SITE_ORIGIN}/assets/vector-engineering.png`,
    breadcrumbLabel: 'POD Prepress & Vector Design',
    eyebrow: 'DTF & Print-on-Demand Catalog Production',
    h1: 'DTF White Halo Removal, Gang Sheets & POD Prepress',
    heroSummary:
      'Tired of fuzzy white borders on dark shirts, wasted transfer film, or Printful and Printify rejections? Built for POD brand owners, Etsy and Shopify sellers, and DTF shops, we deliver DTF white halo removal, 22-inch DTF gang sheet layouts, and 300 DPI transparent PNGs ready to print.',
    preselectedService: 'POD Prepress & Vector Design',
    trustHighlights: [
      'Printify / Printful / Merch Compliant',
      'Multi-SKU Template Resizing',
      'Quotes in 1 Hour',
    ],
    editorialOverview: {
      heading: 'Why POD Stores & DTF Shops Need Dedicated Prepress Engineering',
      paragraphs: [
        'Most Print-on-Demand rejections and customer returns happen not because a concept lacks demand, but because consumer exports from Canva or AI image tools break under fulfillment automation and DTF RIP software. Semi-transparent anti-aliased edges print as chalky white adhesive halos on dark shirts, poorly nested film rolls waste transfer budget, and stretched square graphics get cropped onto mug wraps or framed posters.',
        'Our DTF and POD Prepress service acts as an ongoing technical prepress desk for POD brand owners, Etsy and Shopify sellers, Merch by Amazon catalogs, and commercial DTF shops—delivering DTF white halo removal, 22-inch DTF gang sheet layouts, and SKU-named 300 DPI print packages backed by clean vector source ownership.',
      ],
    },
    problemHeading: 'Why POD Sellers & DTF Shops Lose Margin to File Rejections',
    problemIntro:
      'Uploading unprepped graphics directly to POD fulfillment providers or DTF printers leads to fuzzy white borders on dark shirts, Printful and Printify upload rejections, wasted transfer film, and cropped product artwork.',
    problems: [
      {
        title: 'Fuzzy White Borders & Semi-Transparent DTF Halos',
        detail:
          'Feathered edges and low-opacity fringe pixels trigger white underbase ink bleed during DTF transfer printing, leaving chalky borders around artwork on black and navy cotton.',
        iconClass: 'fa-solid fa-wand-magic-sparkles',
      },
      {
        title: 'Printful/Printify Rejections & Multi-SKU Format Mismatches',
        detail:
          'A single 4500 × 5400 px tee graphic breaks when pushed onto mugs, spiral notebooks, tote bags, or framed posters without ratio-matched safe zones, 300 DPI scale, and transparent backgrounds.',
        iconClass: 'fa-solid fa-cubes',
      },
      {
        title: 'Wasted 22" DTF Film & Unscalable Low-Res Best Sellers',
        detail:
          'Unoptimized gang sheet spacing burns expensive PET roll footage, while raster-only designs cannot scale cleanly into wholesale runs, woven patches, or retail packaging.',
        iconClass: 'fa-solid fa-arrow-up-right-dots',
      },
    ],
    mechanismHeading: 'POD Catalog Prepress & Multi-SKU Adaptation Pipeline',
    mechanismIntro:
      'We rebuild winning POD graphics into editable vectors and export multi-product print bundles formatted cleanly to Printify, Printful, Gooten, or Merch by Amazon template specs.',
    mechanisms: [
      {
        code: '01 · DTF HALO REMOVAL',
        title: 'DTF White Halo Removal & Alpha Edge Cleanup',
        detail:
          'Semi-transparent outer glow and anti-aliased fringe pixels are stripped at 400% zoom with a crisp inward edge choke so dark shirts print with zero fuzzy white borders.',
      },
      {
        code: '02 · 22" DTF GANG SHEETS',
        title: '22-Inch DTF Gang Sheet Layout & Nesting',
        detail:
          'High-density 22" × 24" to 22" × 120" PET transfer roll layouts with uniform 0.25" cut spacing to maximize sheet yield and eliminate film waste.',
      },
      {
        code: '03 · MULTI-SKU RESIZING',
        title: 'Printful, Printify & Multi-SKU Template Sizing',
        detail:
          'Exact 300 DPI transparent PNGs and light/dark variants formatted to 4500 × 5400 px Merch/Printful tees, 11oz/15oz wrap mugs, and standard poster ratios.',
      },
      {
        code: '04 · BRANDING EXTRAS',
        title: 'Inside Neck Prints & Package Insert Prep',
        detail:
          'Upgrade commodity POD orders into a cohesive brand with compliant inside neck-print files and custom thank-you insert cards.',
      },
    ],
    filePrepSpecs: {
      heading: 'DTF Transfer & POD Provider Spec Sheet Checklist',
      paragraphs: [
        'Share your rough draft, Canva link/export, AI concept image, or existing low-res seller file along with the target POD network or DTF gang sheet roll length in your brief. Specifying which garment colors (such as black/navy vs. white/heather gray) you list lets us deliver hard-alpha halo-free dark and light exports together.',
      ],
      bullets: [
        'DTF White Halo & Gang Sheet Specs: Roll width (22" × 24" up to 22" × 120"), target cut spacing (0.25" default), and dark-garment alpha edge choke requirements.',
        'Platform & Template Size: Printify, Printful, Merch by Amazon (4500 × 5400 px), Redbubble, or custom SKU pixel dimensions.',
        'Garment & Hard-Goods Breakdown: Standard apparel prints vs. drinkware wraps, phone cases, tote bags, or wall-art aspect ratios.',
      ],
    },
    qcMistakes: {
      heading: 'Common DTF Halo, Gang Sheet & POD Fulfillment Errors',
      paragraphs: [
        'Uploading a design with 5% semi-transparent outer glow or off-white fringe passes a casual monitor preview yet triggers white adhesive halos on black hoodies during DTF transfer printing. Likewise, loose gang sheet spacing wastes 22-inch PET film rolls, and reusing one apparel ratio on 18x24 posters or wraparound ceramic mugs pushes key text straight into trim danger zones.',
        'Every DTF and POD deliverable is inspected at 400% zoom over simulated dark and light garment backgrounds at 300 DPI physical print scale, checked against sRGB upload gamuts, and packaged with clear SKU filenames plus editable .AI/.EPS/.SVG masters so you own every winning asset outright.',
      ],
      bullets: [
        '100% hard-alpha transparent perimeter with inward edge choke stripping fuzzy white borders on dark cotton.',
        'High-density 22" DTF gang sheet nesting verified for clean 0.25" scissor cut margins and zero overlapping graphics.',
        'Full editable vector ownership retained so bestselling POD listings can transition effortlessly to wholesale print runs.',
      ],
    },
    proof: {
      heading: 'Before & After POD Artwork Prepress Proof',
      subtitle:
        'Drag the slider to inspect how raw low-resolution storefront artwork is cleaned, upscaled, and formatted into 300 DPI fulfillment-ready exports. [Proof Placeholder: Add dedicated DTF white halo before/after close-up and labeled 22-inch gang sheet nesting diagram for approval.]',
      beforeBadge: 'BEFORE · RAW WEB / CANVA FILE',
      beforeTitle: 'Blurry Edges & Unprintable Background',
      beforeSpecs: [
        'Low-DPI pixelation with soft lettering and uneven borders',
        'Opaque or fuzzy borders triggering upload warnings on dark fulfillment tees',
        'Single square export unsuited for hoodies, mugs, and wide-format posters',
      ],
      afterBadge: 'AFTER · POD MASTER BUNDLE',
      afterTitle: 'Clean Multi-Product 300 DPI Exports',
      afterSpecs: [
        'Clean high-resolution masters with sharp storefront-ready typography',
        'True transparent 300 DPI PNGs compliant with Printify, Printful & Merch specs',
        'Dark & light garment variants packaged with clear SKU naming',
      ],
      beforeImage: '/assets/before-1.webp',
      beforeImageAlt: 'Unclean raw POD raster artwork before prepress cleanup and 300 DPI formatting',
      afterImage: '/assets/after-1.webp',
      afterImageAlt: 'Clean 300 DPI POD fulfillment-ready artwork master',
      mode: 'slider',
    },
    useCasesHeading: 'Built for High-Volume POD Stores, DTF Shops & Merch Creators',
    useCases: [
      {
        title: 'Etsy & Shopify POD Apparel Stores',
        detail:
          'Turn Canva or AI concept batches into sharp, halo-free 300 DPI transparent PNGs that pass Printful and Printify checks and match storefront mockups.',
      },
      {
        title: 'DTF Print Shops & Transfer Suppliers',
        detail:
          '400% zoom DTF white halo removal and high-density 22-inch DTF gang sheet layouts packed with uniform 0.25" cut margins to maximize film yield.',
      },
      {
        title: 'Merch by Amazon & Redbubble Catalogs',
        detail:
          'Exact 4500 × 5400 px sRGB transparent deliverables plus dark/light ink swaps so listings pass automated upload checks cleanly.',
      },
      {
        title: 'Graduating POD Hits to Bulk Production',
        detail:
          'Convert top-selling storefront PNGs into full editable vector masters whenever you move inventory from on-demand to wholesale runs.',
      },
    ],
    deliverablesHeading: 'Complete DTF, POD & Vector Deliverable Package',
    deliverablesIntro:
      'Every order delivers full editable vector ownership alongside ready-to-print 300 DPI transparent PNGs and nested 22-inch DTF gang sheets.',
    deliverables: [
      {
        format: '.PNG (300 DPI Hard-Alpha & POD Ready)',
        description:
          'Pixel-exact Printify, Printful, and Merch by Amazon dimensions with verified hard-alpha transparency for dark garments.',
      },
      {
        format: '.PDF / .PNG (22" DTF Gang Sheet Roll)',
        description:
          'Space-optimized 22" × 24" to 22" × 120" transfer gang sheets with 0.25" scissor cut spacing and zero overlapping art.',
      },
      {
        format: '.AI (Editable Adobe Illustrator)',
        description:
          'Organized vector source file allowing fast colorways, text swaps, and seasonal niche SKU variations.',
      },
      {
        format: '.EPS (Commercial Bulk & Transfer)',
        description:
          'Ready for wholesale contract printers, heat-transfer vendors, and promotional suppliers.',
      },
      {
        format: '.SVG (Vector Asset)',
        description:
          'Scalable vector file compatible with stickers, decals, and automated product customizers.',
      },
    ],
    relatedHeading: 'Related Prepress Reading & Production Services',
    relatedLinks: [
      {
        label: 'How to Prepare POD Files for Printful & Printify: Prepress Checklist',
        description:
          'Step-by-step checklist for 300 DPI transparent PNGs, sRGB color, safe zones, and cleaning AI art before uploading.',
        href: '/blog/prepress-and-vector-design-service-for-pod-sellers',
        type: 'Guide',
      },
      {
        label: 'Apparel Artwork, AOP Layouts & Seamless Patterns',
        description:
          'Need cut-and-sew textile repeats, sublimation panels, or commercial garment print prep? Explore dedicated apparel engineering.',
        href: '/services/apparel-artwork',
        type: 'Service',
      },
    ],
    faqs: [
      {
        question: 'How do you remove fuzzy white halos on dark shirts for DTF printing?',
        answer:
          'We inspect every graphic at 400% zoom over a simulated dark garment layer, strip all semi-transparent outer glow and anti-aliased fringe pixels, and apply an inward hard-alpha edge choke so dark shirts transfer cleanly with zero chalky border.',
      },
      {
        question: 'Can you build ready-to-print 22-inch DTF gang sheet layouts?',
        answer:
          'Yes. Send your graphic batch with target widths and quantities, and we nest everything tightly across 22" × 24" up to 22" × 120" transfer rolls with uniform 0.25" cut spacing to minimize PET film waste.',
      },
      {
        question: 'Can you clean up and upscale Canva or low-res designs for Printify and Printful?',
        answer:
          'Yes. We strip opaque rectangular backgrounds cleanly, upscale low-resolution storefront graphics, and export 300 DPI transparent PNGs sized directly to Printify, Printful, and Etsy product templates.',
      },
      {
        question: 'Do I own full commercial rights to the source vectors when scaling beyond POD?',
        answer:
          'Yes. Once approved and paid, you retain full commercial ownership of all editable .AI, .EPS, .SVG, .PDF, and .PNG deliverables with zero royalties—making it simple to graduate winning POD products into bulk wholesale runs or wholesale packaging.',
      },
    ],
    schemaServiceType: 'POD Prepress and Vector Design Service',
    schemaServiceName: 'POD Prepress & Vector Design Service',
  },
};

export const CORE_HOMEPAGE_SERVICE_CARDS = [
  {
    slug: 'manual-vector-tracing',
    href: '/services/manual-vector-tracing',
    badge: '01 · Vector Engineering',
    title: 'Manual Vector Tracing & Artwork Cleanup',
    summary:
      'Hand-drawn Bezier vector redraws and AI artwork cleanup for crisp, infinitely scalable production files.',
    specs: ['Clean Pen-Tool Bezier Paths', 'Editable .AI, .EPS, .SVG, .PDF', 'Sign, Vinyl & CNC Cut Ready'],
    image: '/assets/vector-engineering.png',
    webp: '/assets/vector-engineering-640.webp',
    alt: 'Desktop monitor showing split wireframe-to-color vector tiger illustration with Bezier anchor nodes and pen tool icon',
  },
  {
    slug: 'color-separations',
    href: '/services/color-separations',
    badge: '02 · Press Separations',
    title: 'Color Separations & Print Prepress',
    summary:
      'Spot color, simulated process, and CMYK separations calibrated for accurate press registration.',
    specs: ['Pantone Solid Coated Matching', 'Choked White Underbase Plates', 'Screen & Film RIP Ready'],
    image: '/assets/prepress-separations.png',
    webp: '/assets/prepress-separations-768.webp',
    alt: "Pantone color fan deck overlapping a CMYK registration print proof sheet with a black printer's loupe magnifier",
  },
  {
    slug: 'custom-packaging-dieline-design',
    href: '/services/custom-packaging-dieline-design',
    badge: '03 · Packaging Design',
    title: 'Packaging Design & Dieline Prepress',
    summary:
      'Custom structural dielines, 3mm bleed setup, and AI packaging repair ready for commercial print.',
    specs: ['Boxes, Labels & Flexible Pouches', 'Overprint Cut / Crease Layers', 'PDF/X-1a & Custom CAD Dielines'],
    image: '/assets/packaging-dielines.webp',
    webp: '/assets/packaging-dielines-768.webp',
    alt: 'Eco-green & white custom folding cartons and stand-up pouch packaging mockup',
  },
  {
    slug: 'apparel-artwork',
    href: '/services/apparel-artwork',
    badge: '04 · Apparel & Textiles',
    title: 'Apparel Artwork, AOP & Seamless Patterns',
    summary:
      'Seamless repeat pattern tiles, cut-and-sew sublimation panels, and graded garment artwork.',
    specs: ['3×3 Verified Repeat Tiles', 'Cut-and-Sew AOP Panels', 'Graded XS–3XL Alignment'],
    image: '/assets/merchandise-pattern.webp',
    webp: '/assets/merchandise-pattern-768.webp',
    alt: 'White t-shirt, baseball cap, and seamless tropical botanical repeat pattern swatch',
  },
] as const;

export interface PackagingServiceCatalogItem {
  id: string;
  title: string;
  description: string;
  image: string;
  imageAlt: string;
}

export const PACKAGING_DESIGN_SERVICES: PackagingServiceCatalogItem[] = [
  {
    id: 'pkg_box_design',
    title: 'Box Design',
    description:
      'Folding cartons, right-sized e-commerce mailers, rigid boxes & corrugated shippers.',
    image: '/assets/packaging/box-design.jpg',
    imageAlt: 'Custom folding cartons and corrugated e-commerce mailer box packaging design',
  },
  {
    id: 'pkg_product_label',
    title: 'Product Label Design',
    description:
      'Bottles, jars, cans, tubes & roll labels with unwind, white-ink & GS1 barcode zones.',
    image: '/assets/packaging/product-label-design.jpg',
    imageAlt: 'Wraparound product labels on amber bottles and cosmetic ceramic jars',
  },
  {
    id: 'pkg_pouch_flexible',
    title: 'Pouch & Flexible Packaging',
    description:
      'Stand-up pouches, mylar bags, gusset bags & sachets with heat-seal margins.',
    image: '/assets/packaging/pouch-flexible-packaging.jpg',
    imageAlt: 'Stand-up pouches and resealable matte Mylar flexible packaging bags',
  },
  {
    id: 'pkg_food_beverage',
    title: 'Food & Beverage Packaging',
    description:
      'Snack bags, coffee/tea pouches, takeaway boxes & beverage cans/sleeves.',
    image: '/assets/packaging/food-beverage-packaging.jpg',
    imageAlt: 'Food and beverage retail coffee carton, glass bottle label, and snack pouch',
  },
  {
    id: 'pkg_cosmetic_skincare',
    title: 'Cosmetic & Skincare Packaging',
    description:
      'Dropper bottles, cream jars, tubes & tactile cartons with foil/spot-UV plates.',
    image: '/assets/packaging/cosmetic-skincare-packaging.jpg',
    imageAlt: 'Minimalist luxury cosmetic carton, serum dropper bottle, and face cream jar',
  },
  {
    id: 'pkg_supplement_pharma',
    title: 'Supplement & Pharma Packaging',
    description:
      'Pill bottles, blister packs, protein tubs & medicine cartons with micro-type checks.',
    image: '/assets/packaging/supplement-pharma-packaging.jpg',
    imageAlt: 'Supplement and wellness capsule bottle, vitamin tub, and outer carton box',
  },
  {
    id: 'pkg_bag_carry',
    title: 'Bag & Carry Packaging',
    description:
      'Paper shopping bags, kraft bags, poly mailers & custom tote packaging.',
    image: '/assets/packaging/bag-carry-packaging.jpg',
    imageAlt: 'Luxury retail and kraft shopping carry bags with gusset folds and handles',
  },
  {
    id: 'pkg_sleeve_belly_band',
    title: 'Sleeve & Belly Band Design',
    description:
      'Conical cup sleeves, tray sleeves & soap/candle belly bands.',
    image: '/assets/packaging/sleeve-belly-band.jpg',
    imageAlt: 'Packaging sleeve and wraparound belly band aligned over drawer and carton boxes',
  },
  {
    id: 'pkg_hang_tags',
    title: 'Hang Tags & Backing Cards',
    description:
      'Apparel hang tags & jewelry/accessory blister cards with punch coordinates.',
    image: '/assets/packaging/hang-tags-backing-cards.jpg',
    imageAlt: 'Die-cut retail hang tags and euro-slot product backing cards with barcode zone',
  },
  {
    id: 'pkg_custom_dieline',
    title: 'Custom Dieline & Structural Packaging',
    description:
      'Insert trays, POP retail display boxes & window cutout cartons.',
    image: '/assets/packaging-dielines.webp',
    imageAlt: 'Unfolded structural CAD packaging dieline with cut, crease, and bleed paths',
  },
];

export interface PackagingMarketTrendItem {
  title: string;
  description: string;
}

export const PACKAGING_MARKET_TRENDS: {
  usa: PackagingMarketTrendItem[];
  germany: PackagingMarketTrendItem[];
} = {
  usa: [
    {
      title: 'E-Commerce Mailers (Amazon SIPP/SIOC)',
      description:
        'Right-sized corrugated mailers engineered with minimal void space and interior/exterior unboxing print setup.',
    },
    {
      title: 'Stand-Up Pouches & Wellness Tubs',
      description:
        'High-barrier mylar pouches for coffee/snacks/CBD plus clean-label supplement tubs and dropper bottles.',
    },
    {
      title: 'Smart GS1-Ready Packaging',
      description:
        'Dedicated quiet zones for 2D barcodes/QR codes compliant with retail GS1 Sunrise 2027 standards.',
    },
    {
      title: 'Tactile "Quiet Luxury" Cartons',
      description:
        'Uncoated textured board specs with isolated emboss, deboss, and hot-foil overprint layers.',
    },
  ],
  germany: [
    {
      title: 'VerpackG Mono-Material Compliance',
      description:
        'Structural dielines optimized for 100% paperboard, molded pulp, and single-material recyclable pouches avoiding mixed plastics.',
    },
    {
      title: 'Organic Food, Beverage & Craft Beer',
      description:
        'EU nutritional table safe zones, bio/organic marks, and recyclable icon placement.',
    },
    {
      title: 'Refillable & Zero-Waste Cosmetics',
      description:
        'Minimalist apothecary cartons, refill pouches, and dropper bottle labels.',
    },
    {
      title: 'Multi-SKU & Multi-Language Rollouts',
      description:
        'Master CAD dielines with organized language layers for rapid European SKU scaling.',
    },
  ],
};
