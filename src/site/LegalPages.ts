import { SITE_ORIGIN } from './data';
import { renderLayoutDocument } from './Layout';

function buildLegalJsonLd(title: string, description: string, path: string) {
  const url = `${SITE_ORIGIN}${path}`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${url}#webpage`,
        url,
        name: title,
        description,
        isPartOf: { '@id': `${SITE_ORIGIN}/#website` },
        publisher: { '@id': `${SITE_ORIGIN}/#organization` },
        about: { '@id': `${SITE_ORIGIN}/#organization` },
        inLanguage: 'en-US',
      },
      {
        '@type': 'BreadcrumbList',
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
            name: title.replace(' | Press Ready Art', ''),
            item: url,
          },
        ],
      },
    ],
  };
}

function renderLegalCrossLinks(currentPath: '/privacy-policy' | '/terms-of-service'): string {
  const otherHref = currentPath === '/privacy-policy' ? '/terms-of-service' : '/privacy-policy';
  const otherLabel = currentPath === '/privacy-policy' ? 'Terms of Service' : 'Privacy Policy';
  return `      <nav aria-label="Related Studio Pages" class="mt-10 pt-6 border-t border-[#E6EBE8] flex flex-wrap items-center justify-between gap-4 text-xs sm:text-sm text-[#68736D]">
        <div class="flex flex-wrap items-center gap-x-5 gap-y-2">
          <a href="/" class="text-[#18221D] hover:text-[#168C54] underline font-medium transition-colors">Home</a>
          <a href="/about" class="text-[#18221D] hover:text-[#168C54] underline font-medium transition-colors">About &amp; Standards</a>
          <a href="/services/manual-vector-tracing" class="text-[#18221D] hover:text-[#168C54] underline font-medium transition-colors">Vector Tracing</a>
          <a href="/services/color-separations" class="text-[#18221D] hover:text-[#168C54] underline font-medium transition-colors">Color Separations</a>
          <a href="/services/custom-packaging-dieline-design" class="text-[#18221D] hover:text-[#168C54] underline font-medium transition-colors">Packaging Dielines</a>
        </div>
        <a href="${otherHref}" class="text-[#168C54] hover:text-[#18221D] underline font-semibold transition-colors">${otherLabel}</a>
      </nav>`;
}

export function renderPrivacyPolicyPageHtml(): string {
  const seoTitle = 'Privacy Policy | Press Ready Art';
  const seoDescription =
    'Privacy Policy for Press Ready Art (pressreadyart.com). Learn how we protect your artwork, data, and payment information.';

  const mainHtml = `  <section class="py-12 sm:py-20 bg-[#F5F7F6]">
    <div class="max-w-[960px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="mb-10 pb-8 border-b border-[#E6EBE8] pra-legal-reveal">
        <div class="inline-flex items-center gap-2 text-[#168C54] font-display text-[11px] font-bold tracking-[0.16em] uppercase mb-3">
          <i class="fa-solid fa-shield-halved text-[11px] text-[#25C079]" aria-hidden="true"></i>
          <span>Client Data &amp; Security Policy</span>
        </div>
        <h1 class="font-display text-3xl sm:text-4xl lg:text-[44px] font-bold tracking-[-0.036em] leading-[1.08] text-[#18221D]">
          Privacy Policy
        </h1>
        <p class="mt-4 font-sans font-normal text-[15px] text-[#333333] leading-relaxed">
          At Press Ready Art (<strong>pressreadyart.com</strong>), an international prepress and art-to-print studio operating since 2022, we respect your privacy and protect your proprietary artwork. This policy details how we collect, store, and process your project briefs, graphic assets, and payment records.
        </p>
        <p class="mt-2 text-xs text-[#68736D]">Last updated: December 2026</p>
      </div>

      <div class="space-y-6 font-sans font-normal text-[15px] text-[#333333] leading-relaxed">

        <!-- 1. Information We Collect -->
        <section class="p-6 sm:p-8 rounded-[4px] bg-white border border-[#E6EBE8] space-y-3 pra-legal-reveal">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-[3px] bg-[#EAF8F0] border border-[#E6EBE8] flex items-center justify-center text-[#168C54] shrink-0">
              <i class="fa-solid fa-user-shield text-sm" aria-hidden="true"></i>
            </div>
            <h2 class="font-display text-lg sm:text-xl font-bold text-[#18221D]">1. Information We Collect</h2>
          </div>
          <p>
            When you interact with our studio portal or submit a project brief, we collect only the information necessary to evaluate, quote, and deliver your print-ready files:
          </p>
          <ul class="list-disc pl-5 space-y-1.5 text-[15px] text-[#333333]">
            <li><strong>Client Identity:</strong> Full name, verified email address, and authentication identifiers provided through Google OAuth or email sign-in.</li>
            <li><strong>Project Brief Specifications:</strong> Project title, detailed descriptions, requested print methods (screen printing, DTF, offset, embroidery), dimensions, spot colors/Pantone codes, and item quantities.</li>
            <li><strong>Artwork &amp; Reference Files:</strong> Source raster images, sketches, logos, typography references, dielines, and technical printer proofs uploaded to your order.</li>
            <li><strong>Communication History:</strong> Real-time messages, revision requests, timestamped read receipts, and delivery notes exchanged with our production engineers.</li>
          </ul>
        </section>

        <!-- 2. Supabase Secure Storage & Row-Level Security -->
        <section class="p-6 sm:p-8 rounded-[4px] bg-white border border-[#E6EBE8] space-y-3 pra-legal-reveal">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-[3px] bg-[#EAF8F0] border border-[#E6EBE8] flex items-center justify-center text-[#168C54] shrink-0">
              <i class="fa-solid fa-database text-sm" aria-hidden="true"></i>
            </div>
            <h2 class="font-display text-lg sm:text-xl font-bold text-[#18221D]">2. Supabase Secure Cloud Storage &amp; Row Level Security</h2>
          </div>
          <p>
            Your account data, briefs, and order messages are stored in an enterprise-grade <strong>Supabase PostgreSQL database</strong> protected by strict <strong>Row Level Security (RLS)</strong> policies.
          </p>
          <ul class="list-disc pl-5 space-y-1.5 text-[15px] text-[#333333]">
            <li><strong>Data Isolation:</strong> Database policies ensure that clients can only read and modify their own orders and messages where <code>client_id = auth.uid()</code>. Cross-account access is strictly blocked at the database engine level.</li>
            <li><strong>Private Storage Buckets:</strong> Client reference files, proof previews, and final deliverables are maintained in private Supabase Storage buckets (<code>brief-references</code>, <code>deliverables</code>, <code>payment-proofs</code>).</li>
            <li><strong>Time-Limited Signed URLs:</strong> File downloads are routed through short-lived cryptographic signed URLs, preventing unauthorized public URL scraping or unauthorized sharing.</li>
            <li><strong>Encryption in Transit &amp; at Rest:</strong> All data transmissions are encrypted via industry-standard TLS 1.3, and underlying storage volumes are encrypted at rest.</li>
          </ul>
        </section>

        <!-- 3. Payment Instructions, External Links & Verification -->
        <section class="p-6 sm:p-8 rounded-[4px] bg-white border border-[#E6EBE8] space-y-3 pra-legal-reveal">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-[3px] bg-[#EAF8F0] border border-[#E6EBE8] flex items-center justify-center text-[#168C54] shrink-0">
              <i class="fa-solid fa-file-invoice-dollar text-sm" aria-hidden="true"></i>
            </div>
            <h2 class="font-display text-lg sm:text-xl font-bold text-[#18221D]">3. Payment Instructions &amp; Verification</h2>
          </div>
          <p>
            Press Ready Art follows a quote-to-pay process. After reviewing your order, our team confirms the quote within 1 hour and provides invoices and secure payment links (Payoneer / Stripe / PayPal) through <a href="/your-order" class="text-[#168C54] underline hover:text-[#18221D]">Your Order</a> after quote approval.
          </p>
          <ul class="list-disc pl-5 space-y-1.5 text-[15px] text-[#333333]">
            <li><strong>External Checkout &amp; Invoice Links:</strong> Card or bank credentials are processed directly by Payoneer, Stripe, or PayPal via secure payment links sent after quote approval, never stored on Press Ready Art servers.</li>
            <li><strong>Payment Confirmation:</strong> Clients can submit a transaction reference or payment proof through Your Order. Our team manually verifies confirmation and updates production status.</li>
            <li><strong>Order Records:</strong> We retain relevant payment references, submitted proof, and verification status only as needed to administer the order and control access to final deliverables.</li>
          </ul>
        </section>

        <!-- 4. Confidentiality of Client Artwork -->
        <section class="p-6 sm:p-8 rounded-[4px] bg-white border border-[#E6EBE8] space-y-3 pra-legal-reveal">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-[3px] bg-[#EAF8F0] border border-[#E6EBE8] flex items-center justify-center text-[#168C54] shrink-0">
              <i class="fa-solid fa-file-shield text-sm" aria-hidden="true"></i>
            </div>
            <h2 class="font-display text-lg sm:text-xl font-bold text-[#18221D]">4. Confidentiality &amp; Artwork Protection</h2>
          </div>
          <p>
            Your intellectual property is sacred to us. All files, vectorizations, dielines, and digitizing patterns created for your orders remain strictly confidential:
          </p>
          <ul class="list-disc pl-5 space-y-1.5 text-[15px] text-[#333333]">
            <li>We do not sell, rent, license, or publicly publish your submitted artwork or completed print deliverables.</li>
            <li>Files are used solely by our internal design and production staff to execute your order specifications.</li>
            <li>We do not train public artificial intelligence models on your private commercial artwork.</li>
          </ul>
        </section>

        <!-- 5. Data Retention, Portability & Deletion Requests -->
        <section class="p-6 sm:p-8 rounded-[4px] bg-white border border-[#E6EBE8] space-y-3 pra-legal-reveal">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-[3px] bg-[#EAF8F0] border border-[#E6EBE8] flex items-center justify-center text-[#168C54] shrink-0">
              <i class="fa-solid fa-trash-can text-sm" aria-hidden="true"></i>
            </div>
            <h2 class="font-display text-lg sm:text-xl font-bold text-[#18221D]">5. Data Retention &amp; Deletion Requests</h2>
          </div>
          <p>
            You have full control over your project history. Within the first two hours of submitting an order before studio production commences, you may delete your brief directly within the client portal. For completed or archived projects, you may request permanent deletion of your project records and files at any time by messaging in the order chat or emailing us directly.
          </p>
        </section>

        <!-- 6. Contact Information -->
        <section class="p-6 sm:p-8 rounded-[4px] bg-white border border-[#E6EBE8] space-y-3 pra-legal-reveal">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-[3px] bg-[#EAF8F0] border border-[#E6EBE8] flex items-center justify-center text-[#168C54] shrink-0">
              <i class="fa-solid fa-envelope text-sm" aria-hidden="true"></i>
            </div>
            <h2 class="font-display text-lg sm:text-xl font-bold text-[#18221D]">6. Contact &amp; Privacy Inquiries</h2>
          </div>
          <p>
            If you have questions about our data security practices, file handling, or wish to request an export or deletion of your records, please contact our team:
          </p>
          <div class="p-4 rounded-[4px] bg-[#F5F7F6] border border-[#E6EBE8] flex items-center gap-3">
            <i class="fa-solid fa-paper-plane text-[#25C079]" aria-hidden="true"></i>
            <div>
              <p class="text-xs text-[#68736D]">Direct Studio Support &amp; Privacy Officer</p>
              <!--email_off--><a href="mailto:shahbaz@PressReadyArt.com" class="font-semibold text-sm text-[#18221D] hover:text-[#168C54] transition-colors">shahbaz@PressReadyArt.com</a><!--/email_off-->
            </div>
          </div>
        </section>

      </div>

${renderLegalCrossLinks('/privacy-policy')}
    </div>
  </section>`;

  return renderLayoutDocument({
    canonicalPath: '/privacy-policy',
    seoTitle,
    seoDescription,
    jsonLd: buildLegalJsonLd(seoTitle, seoDescription, '/privacy-policy'),
    mainHtml,
  });
}

export function renderTermsOfServicePageHtml(): string {
  const seoTitle = 'Terms of Service | Press Ready Art';
  const seoDescription =
    'Review Press Ready Art’s terms for artwork preparation, color separation, packaging files, payments and digital delivery.';

  const mainHtml = `  <section class="py-12 sm:py-20 bg-[#F5F7F6]">
    <div class="max-w-[960px] mx-auto px-4 sm:px-6 lg:px-8">
      <div class="mb-10 pb-8 border-b border-[#E6EBE8] pra-legal-reveal">
        <div class="inline-flex items-center gap-2 text-[#168C54] font-display text-[11px] font-bold tracking-[0.16em] uppercase mb-3">
          <i class="fa-solid fa-scale-balanced text-[11px] text-[#25C079]" aria-hidden="true"></i>
          <span>Service Agreement &amp; Delivery Standards</span>
        </div>
        <h1 class="font-display text-3xl sm:text-4xl lg:text-[44px] font-bold tracking-[-0.036em] leading-[1.08] text-[#18221D]">
          Terms of Service
        </h1>
        <p class="mt-4 font-sans font-normal text-[15px] text-[#333333] leading-relaxed">
          Welcome to Press Ready Art (<strong>pressreadyart.com</strong>). These terms govern our professional art-to-print, vectorizing, color separation, and digitizing services provided to apparel brands, commercial printers, merchandise manufacturers, and design agencies worldwide.
        </p>
        <p class="mt-2 text-xs text-[#68736D]">Effective Date: December 2026</p>
      </div>

      <div class="space-y-6 font-sans font-normal text-[15px] text-[#333333] leading-relaxed">

        <!-- 1. Scope of Prepress & Digitizing Services -->
        <section class="p-6 sm:p-8 rounded-[4px] bg-white border border-[#E6EBE8] space-y-3 pra-legal-reveal">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-[3px] bg-[#EAF8F0] border border-[#E6EBE8] flex items-center justify-center text-[#168C54] shrink-0">
              <i class="fa-solid fa-wand-magic-sparkles text-sm" aria-hidden="true"></i>
            </div>
            <h2 class="font-display text-lg sm:text-xl font-bold text-[#18221D]">1. Scope of Custom Artwork Services</h2>
          </div>
          <p>
            Press Ready Art specializes in technical artwork preparation for physical manufacturing. Our services include:
          </p>
          <ul class="list-disc pl-5 space-y-1.5 text-[15px] text-[#333333]">
            <li><strong>Vector Conversion &amp; Tracing:</strong> Rebuilding low-resolution bitmaps, raster sketches, and scans into clean, scalable vector curves with optimized anchor points.</li>
            <li><strong>Color Separation for Screen Printing:</strong> Spot color separations (Pantone Matching System), simulated process, CMYK index, and halftone generation with precise underbases and choke/spread traps.</li>
            <li><strong>Embroidery Digitizing:</strong> Machine embroidery file generation (.DST, .PES, .EXP) with custom stitch pathing, density management, push-pull compensation, and underlay construction.</li>
            <li><strong>Packaging &amp; Production Engineering:</strong> Dieline alignment, bleed creation, minimum line weight adjustments, and mechanical print preparation.</li>
          </ul>
        </section>

        <!-- 2. Quote-to-Pay Workflow -->
        <section class="p-6 sm:p-8 rounded-[4px] bg-white border border-[#E6EBE8] space-y-3 pra-legal-reveal">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-[3px] bg-[#EAF8F0] border border-[#E6EBE8] flex items-center justify-center text-[#168C54] shrink-0">
              <i class="fa-solid fa-receipt text-sm" aria-hidden="true"></i>
            </div>
            <h2 class="font-display text-lg sm:text-xl font-bold text-[#18221D]">2. Quote-to-Pay Workflow</h2>
          </div>
          <p>
            We follow a quote-to-pay process. The payment method and instructions are confirmed directly after the client approves the project quote:
          </p>
          <ol class="list-decimal pl-5 space-y-2 text-[15px] text-[#333333]">
            <li><strong>Brief Submission:</strong> The client submits artwork references, print method details, dimensions, and specifications through the project brief or client portal.</li>
            <li><strong>Feasibility &amp; Quote:</strong> Our production team reviews the artwork and specifications within 1 hour, confirming project scope, fixed pricing, standard 12-hour turnaround (or confirmed schedule for complex custom scopes), and revision terms.</li>
            <li><strong>Payment Instructions:</strong> Invoices &amp; secure payment links (Payoneer / Stripe / PayPal) are sent after quote approval through <a href="/your-order" class="text-[#168C54] underline hover:text-[#18221D]">Your Order</a>. Payment takes place via external checkout; this site does not store card or bank credentials.</li>
            <li><strong>Payment Verification &amp; Production:</strong> Clients can submit a transaction reference or payment proof in Your Order. Our team manually verifies payment before production proceeds and final files can be released.</li>
          </ol>
        </section>

        <!-- 3. Proof Preview & Delivery Acceptance -->
        <section class="p-6 sm:p-8 rounded-[4px] bg-white border border-[#E6EBE8] space-y-3 pra-legal-reveal">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-[3px] bg-[#EAF8F0] border border-[#E6EBE8] flex items-center justify-center text-[#168C54] shrink-0">
              <i class="fa-solid fa-file-circle-check text-sm" aria-hidden="true"></i>
            </div>
            <h2 class="font-display text-lg sm:text-xl font-bold text-[#18221D]">3. Proof Review &amp; Delivery Acceptance</h2>
          </div>
          <p>
            To guarantee fidelity before press execution, we provide watermarked digital proof previews directly in the order portal:
          </p>
          <ul class="list-disc pl-5 space-y-1.5 text-[15px] text-[#333333]">
            <li>Clients review color separations, stroke thicknesses, and dimensions on the interactive proof preview.</li>
            <li>Clicking <strong>"Accept Delivery"</strong> formally approves the proof and immediately unlocks the final, print-ready digital package for download.</li>
            <li>If adjustments are needed prior to acceptance, the client may submit a revision request.</li>
          </ul>
        </section>

        <!-- 4. Revision Policy & Limits -->
        <section class="p-6 sm:p-8 rounded-[4px] bg-white border border-[#E6EBE8] space-y-3 pra-legal-reveal">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-[3px] bg-[#EAF8F0] border border-[#E6EBE8] flex items-center justify-center text-[#168C54] shrink-0">
              <i class="fa-solid fa-arrows-rotate text-sm" aria-hidden="true"></i>
            </div>
            <h2 class="font-display text-lg sm:text-xl font-bold text-[#18221D]">4. Revision Policy</h2>
          </div>
          <p>
            We are committed to client satisfaction and accuracy:
          </p>
          <ul class="list-disc pl-5 space-y-1.5 text-[15px] text-[#333333]">
            <li><strong>Included Revisions:</strong> Unless otherwise specified in the quote, standard orders include revision allowances (e.g., 2 revision rounds or unlimited as designated in your order terms) to refine curve accuracy, pantone assignments, or alignment.</li>
            <li><strong>Scope Adjustments vs. Redesigns:</strong> Revisions cover adjustments within the scope of the original brief. Introducing fundamentally new artwork, altering the core design concept, or switching print methods requires a revised quote.</li>
            <li><strong>Turnaround on Revisions:</strong> Revision requests are typically turned around within 2 to 6 hours depending on complexity.</li>
          </ul>
        </section>

        <!-- 5. Digital File Delivery & Deliverable Ownership -->
        <section class="p-6 sm:p-8 rounded-[4px] bg-white border border-[#E6EBE8] space-y-3 pra-legal-reveal">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-[3px] bg-[#EAF8F0] border border-[#E6EBE8] flex items-center justify-center text-[#168C54] shrink-0">
              <i class="fa-solid fa-box-archive text-sm" aria-hidden="true"></i>
            </div>
            <h2 class="font-display text-lg sm:text-xl font-bold text-[#18221D]">5. Digital File Delivery &amp; Ownership</h2>
          </div>
          <p>
            Upon acceptance and full payment verification:
          </p>
          <ul class="list-disc pl-5 space-y-1.5 text-[15px] text-[#333333]">
            <li><strong>100% Commercial Ownership:</strong> You retain complete commercial ownership of the final customized vector and digitizing deliverable files created for your order.</li>
            <li><strong>Industry-Standard Formats:</strong> Deliverables are supplied in standard master formats: Adobe Illustrator (.AI), Scalable Vector Graphics (.SVG), Encapsulated PostScript (.EPS), Print-Ready PDF (.PDF), and specialized embroidery formats (.DST/.PES) where ordered.</li>
            <li><strong>No Royalty or Licensing Claims:</strong> Press Ready Art claims no ongoing royalties, licensing restrictions, or reproduction limits on completed deliverables.</li>
          </ul>
        </section>

        <!-- 6. Client Warranties on Submitted Files -->
        <section class="p-6 sm:p-8 rounded-[4px] bg-white border border-[#E6EBE8] space-y-3 pra-legal-reveal">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-[3px] bg-[#EAF8F0] border border-[#E6EBE8] flex items-center justify-center text-[#168C54] shrink-0">
              <i class="fa-solid fa-copyright text-sm" aria-hidden="true"></i>
            </div>
            <h2 class="font-display text-lg sm:text-xl font-bold text-[#18221D]">6. Client Warranties &amp; Intellectual Property</h2>
          </div>
          <p>
            Clients represent and warrant that they hold the legal rights, licenses, or authorizations to reproduce any trademarks, logos, typography, and visual assets submitted for conversion. Press Ready Art assumes no liability for copyright or trademark infringement arising from client-supplied assets.
          </p>
        </section>

        <!-- 7. Production Proofing & Limitation of Liability -->
        <section class="p-6 sm:p-8 rounded-[4px] bg-white border border-[#E6EBE8] space-y-3 pra-legal-reveal">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-[3px] bg-[#EAF8F0] border border-[#E6EBE8] flex items-center justify-center text-[#168C54] shrink-0">
              <i class="fa-solid fa-clipboard-check text-sm" aria-hidden="true"></i>
            </div>
            <h2 class="font-display text-lg sm:text-xl font-bold text-[#18221D]">7. Production Proofing &amp; Limitation of Liability</h2>
          </div>
          <p>
            While our prepress engineers apply strict quality-assurance standards, physical printing environments vary across presses, screen meshes, inks, and garments. <strong>We strongly advise running a physical test sample or pre-production strike-off</strong> prior to large-scale mass manufacturing. Press Ready Art’s liability is strictly limited to the fee paid for the specific design service rendered.
          </p>
        </section>

        <!-- 8. Contact & Legal Inquiries -->
        <section class="p-6 sm:p-8 rounded-[4px] bg-white border border-[#E6EBE8] space-y-3 pra-legal-reveal">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-[3px] bg-[#EAF8F0] border border-[#E6EBE8] flex items-center justify-center text-[#168C54] shrink-0">
              <i class="fa-solid fa-envelope text-sm" aria-hidden="true"></i>
            </div>
            <h2 class="font-display text-lg sm:text-xl font-bold text-[#18221D]">8. Contact &amp; Legal Inquiries</h2>
          </div>
          <p>
            For questions regarding these service terms, custom enterprise contracts, or order specifications, reach out to our team:
          </p>
          <div class="p-4 rounded-[4px] bg-[#F5F7F6] border border-[#E6EBE8] flex items-center gap-3">
            <i class="fa-solid fa-paper-plane text-[#25C079]" aria-hidden="true"></i>
            <div>
              <p class="text-xs text-[#68736D]">Studio Inquiries &amp; Customer Support</p>
              <!--email_off--><a href="mailto:shahbaz@PressReadyArt.com" class="font-semibold text-sm text-[#18221D] hover:text-[#168C54] transition-colors">shahbaz@PressReadyArt.com</a><!--/email_off-->
            </div>
          </div>
        </section>

      </div>

${renderLegalCrossLinks('/terms-of-service')}
    </div>
  </section>`;

  return renderLayoutDocument({
    canonicalPath: '/terms-of-service',
    seoTitle,
    seoDescription,
    jsonLd: buildLegalJsonLd(seoTitle, seoDescription, '/terms-of-service'),
    mainHtml,
  });
}
