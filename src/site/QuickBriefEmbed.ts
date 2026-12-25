import { STUDIO_SERVICES_LIST, TRUST_PAYMENT_LINE, TRUST_TURNAROUND_LINE } from './data';
import { escapeHtml, renderPaymentLogosRow } from './Layout';

export interface QuickBriefEmbedProps {
  preselectedService?: string;
  eyebrow?: string;
  heading?: string;
  subheading?: string;
}

export const BRIEF_TURNAROUND_OPTIONS = [
  'Standard (12 Hours)',
  'Priority Express (6 Hours)',
  'Monthly Retainer Queue',
] as const;

export function renderQuickBriefSection(props: QuickBriefEmbedProps = {}): string {
  const preselected = (props.preselectedService || '').trim();
  const eyebrow = props.eyebrow || 'QUICK & PRODUCTION BRIEF';
  const heading =
    props.heading || 'Submit Your Order & Get Fixed Quote & Scope in 1 Hour';
  const subheading =
    props.subheading ||
    `Upload your source files and printer specifications—${TRUST_PAYMENT_LINE}`;

  const selectOptions = [
    `<option value=""${preselected ? '' : ' selected'}>Select a service (optional)</option>`,
    ...STUDIO_SERVICES_LIST.map((srv) => {
      const selectedAttr = srv === preselected ? ' selected' : '';
      return `<option value="${escapeHtml(srv)}"${selectedAttr}>${escapeHtml(srv)}</option>`;
    }),
  ].join('\n                    ');

  const turnaroundOptions = BRIEF_TURNAROUND_OPTIONS.map(
    (opt, idx) =>
      `<option value="${escapeHtml(opt)}"${idx === 0 ? ' selected' : ''}>${escapeHtml(opt)}</option>`
  ).join('\n                    ');

  const initialLabelText = preselected || 'Select a service (optional)';
  const initialLabelColorClass = preselected ? 'text-[#111111] font-semibold' : 'text-[#333333]';

  return `  <!-- ==================== CENTRALIZED ORDER FORM ==================== -->
  <section id="order-form" class="py-20 sm:py-28 lg:py-32 bg-[#e4fef1] text-[#333333] relative z-20 scroll-mt-20">
    <div id="contact" class="scroll-mt-24"></div>
    <div class="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-10 relative z-10">

      <div class="max-w-3xl mx-auto text-center mb-14 reveal-on-scroll">
        <h2 class="font-display text-3xl sm:text-4xl lg:text-[48px] font-bold tracking-[-0.034em] leading-[1.08] text-[#111111]">
          ${escapeHtml(heading)}
        </h2>
        <p class="mt-4 font-sans font-normal text-base sm:text-[17px] text-[#68736D] leading-[1.65]">
          ${escapeHtml(subheading)}
        </p>
      </div>

      <div class="max-w-3xl mx-auto">
        <div class="bg-white border border-[#D2DBD6] rounded-[4px] p-7 sm:p-10 reveal-on-scroll">
          <div class="mb-7 pb-6 border-b border-[#E6EBE8] flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
            <div>
              <h3 class="font-display text-xl font-bold tracking-[-0.02em] text-[#111111]">Project Specifications &amp; File Upload</h3>
              <p class="font-sans font-normal text-sm text-[#68736D] leading-relaxed mt-1">${escapeHtml(TRUST_TURNAROUND_LINE)}</p>
            </div>
            <span class="pra-24-badge-hover shrink-0">
              <span class="pra-24-badge">
                <img src="/assets/brand/12.svg" alt="Standard 12-hour turnaround" loading="lazy" decoding="async" width="1000" height="375" class="pra-24-badge__img h-[56px] sm:h-[64px] w-auto object-contain" />
              </span>
            </span>
          </div>

          <div id="selectedPackageBanner" class="hidden mb-5 px-4 py-3 rounded-xl bg-[#e4fef1] border border-[#1dbf73] flex flex-wrap items-center justify-between gap-3 text-xs">
            <div class="flex items-center gap-2 text-[#111111]">
              <i class="fa-solid fa-box-archive text-[#1dbf73]" aria-hidden="true"></i>
              <span>Selected Package: <strong id="selectedPackageLabel" class="font-bold text-[#111111]"></strong></span>
            </div>
            <button type="button" id="clearSelectedPackageBtn" class="text-xs font-semibold text-[#111111] hover:text-[#1dbf73] underline underline-offset-2 cursor-pointer">
              Clear
            </button>
          </div>

          <div id="briefFormFeedback" class="hidden mb-6 p-4 rounded-2xl text-xs font-medium" role="status" aria-live="polite"></div>

          <form id="projectBriefForm" class="space-y-4 text-left" novalidate>
            <input type="hidden" id="briefSelectedPackageInput" name="selectedPackage" value="" />
            <select id="briefTurnaround" name="turnaround" class="sr-only" tabindex="-1" aria-hidden="true">
              ${turnaroundOptions}
            </select>

            <div>
              <label class="block text-xs font-semibold text-[#111111] mb-1.5" for="briefTitleInput">Brief Title *</label>
              <input type="text" id="briefTitleInput" name="title" required minlength="3" maxlength="160" aria-required="true" aria-describedby="briefTitleError" placeholder="e.g., Vector Redraw & Spot Separation for Apparel Run" class="w-full px-4 py-3 rounded-xl bg-white border border-[#CFE3D4] text-[#111111] text-sm focus:outline-none focus:border-[#1dbf73] transition-colors" />
              <p id="briefTitleError" class="hidden mt-1.5 text-xs font-medium text-[#dc2626] items-center gap-1.5" role="alert"></p>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-[#111111] mb-1.5" for="clientNameInput">Name / Company *</label>
                <input type="text" id="clientNameInput" name="clientName" required aria-required="true" aria-describedby="clientNameError" placeholder="Your name or studio" class="w-full px-4 py-3 rounded-xl bg-white border border-[#CFE3D4] text-[#111111] text-sm focus:outline-none focus:border-[#1dbf73] transition-colors" />
                <p id="clientNameError" class="hidden mt-1.5 text-xs font-medium text-[#dc2626] items-center gap-1.5" role="alert"></p>
              </div>
              <div>
                <label class="block text-xs font-semibold text-[#111111] mb-1.5" for="briefProductBtn">Service needed</label>
                <div class="relative" data-service-dropdown>
                  <select id="briefProduct" name="service"${
                    preselected ? ` data-default-service="${escapeHtml(preselected)}"` : ''
                  } class="sr-only" tabindex="-1" aria-hidden="true">
                    ${selectOptions}
                  </select>
                  <button type="button" id="briefProductBtn" data-service-trigger aria-haspopup="listbox" aria-expanded="false" class="w-full px-4 py-3 rounded-xl bg-white border border-[#CFE3D4] focus:outline-none focus:border-[#1dbf73] text-sm flex items-center justify-between gap-3 transition-colors cursor-pointer text-left">
                    <span data-service-label class="truncate ${initialLabelColorClass}">${escapeHtml(initialLabelText)}</span>
                    <i data-service-chevron class="fa-solid fa-chevron-down text-xs text-[#333333] shrink-0 transition-transform duration-150" aria-hidden="true"></i>
                  </button>
                  <ul role="listbox" aria-labelledby="briefProductBtn" data-service-menu class="hidden absolute left-0 right-0 top-full mt-1.5 rounded-xl bg-white border border-[#CFE3D4] shadow-lg py-1.5 z-40 max-h-64 overflow-y-auto">
                  </ul>
                </div>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              <div>
                <label class="block text-xs font-semibold text-[#111111] mb-1.5" for="briefNumberOfItems">Number of Items *</label>
                <input type="number" id="briefNumberOfItems" name="numberOfItems" min="1" step="1" value="1" inputmode="numeric" required aria-required="true" aria-describedby="briefNumberOfItemsError" class="w-full px-4 py-3 rounded-xl bg-white border border-[#CFE3D4] text-[#111111] text-sm focus:outline-none focus:border-[#1dbf73] transition-colors tabular-nums" />
                <p id="briefNumberOfItemsError" class="hidden mt-1.5 text-xs font-medium text-[#dc2626] items-center gap-1.5" role="alert"></p>
              </div>
              <div>
                <label class="block text-xs font-semibold text-[#111111] mb-1.5" for="briefArtworkComplexity">Artwork Complexity</label>
                <select id="briefArtworkComplexity" name="artworkComplexity" class="sr-only" tabindex="-1" aria-hidden="true">
                  <option value="">Select</option>
                  <option value="Basic">Basic</option>
                  <option value="Medium">Medium</option>
                  <option value="Premium">Premium</option>
                </select>
                <div id="briefComplexityButtons" role="radiogroup" aria-label="Artwork Complexity" class="grid grid-cols-3 gap-2"></div>
                <p id="briefArtworkComplexityError" class="hidden mt-1.5 text-xs font-medium text-[#dc2626] items-center gap-1.5" role="alert"></p>
              </div>
            </div>

            <div>
              <label class="block text-xs font-semibold text-[#111111] mb-1.5" for="projectScopeDesc">Project description &amp; print specs *</label>
              <textarea id="projectScopeDesc" name="description" rows="4" required aria-required="true" aria-describedby="projectScopeDescError" placeholder="Describe your source file, print method (screen, offset, DTF, sublimation, box dieline), dimensions, color count, and target deliverables..." class="w-full px-4 py-3 rounded-xl bg-white border border-[#CFE3D4] text-[#111111] text-sm focus:outline-none focus:border-[#1dbf73] transition-colors leading-relaxed"></textarea>
              <p id="projectScopeDescError" class="hidden mt-1.5 text-xs font-medium text-[#dc2626] items-center gap-1.5" role="alert"></p>
            </div>

            <!-- Private Supabase Storage Reference File Dropzone -->
            <div>
              <div class="flex items-center justify-between gap-2 mb-1.5">
                <label class="block text-xs font-semibold text-[#111111]" for="briefFileAttachment">Reference files (optional)</label>
                <button type="button" id="briefFilesClearAllBtn" class="hidden text-xs font-medium text-[#333333] hover:text-[#dc2626] cursor-pointer transition-colors">Clear all</button>
              </div>
              <label id="briefFileDropzone" for="briefFileAttachment" class="w-full px-4 py-3 rounded-xl bg-[#e4fef1] border border-dashed border-[#CFE3D4] text-[#333333] text-xs flex items-center justify-between gap-2.5 cursor-pointer transition-colors">
                <span class="flex items-center gap-2.5 min-w-0">
                  <i class="fa-solid fa-paperclip text-[#1dbf73] text-sm shrink-0" aria-hidden="true"></i>
                  <span id="briefFileLabelText" class="truncate text-[#333333] font-medium">Attach artwork, sketches, or printer dielines</span>
                </span>
                <span class="px-3.5 py-1.5 rounded-lg bg-white border border-[#CFE3D4] text-xs font-semibold text-[#111111] shrink-0">Browse</span>
              </label>
              <input type="file" id="briefFileAttachment" name="attachment" multiple accept="image/*,.png,.jpg,.jpeg,.webp,.gif,.svg,.ai,.eps,.pdf,.psd,.zip" class="sr-only" aria-describedby="briefFileHelperText briefFileError" />
              <p id="briefFileHelperText" class="mt-1.5 text-[11px] text-[#333333]">
                Supported: PNG, JPG, WEBP, GIF, SVG, AI, EPS, PDF, PSD, ZIP · Max 50 MB per file (up to 10 files)
              </p>
              <div id="briefFileError" class="hidden mt-2 p-2.5 rounded-xl bg-[#fef2f2] border border-[#ef4444]/60 text-xs font-medium text-[#b91c1c] items-start gap-2" role="alert" aria-live="assertive"></div>
              <div id="briefUploadProgressWrap" class="hidden mt-2.5 p-3 rounded-xl bg-[#e4fef1] border border-[#CFE3D4] space-y-1.5" aria-live="polite">
                <div class="flex items-center justify-between gap-2 text-xs">
                  <span id="briefUploadProgressLabel" class="font-semibold text-[#111111] truncate">Uploading reference files...</span>
                  <span id="briefUploadProgressPct" class="font-semibold text-[#1dbf73] tabular-nums shrink-0">0%</span>
                </div>
                <div class="w-full h-1.5 rounded-full bg-[#e4fef1] overflow-hidden" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" id="briefUploadProgressTrack">
                  <div id="briefUploadProgressBar" class="h-full rounded-full bg-[#1dbf73] transition-all duration-150" style="width: 0%"></div>
                </div>
              </div>
              <div id="briefAttachedFilesList" class="hidden mt-2.5 grid-cols-1 sm:grid-cols-2 gap-2.5" aria-live="polite"></div>
            </div>

            <button id="submitBriefBtn" type="submit" class="w-full py-4 rounded-[4px] font-sans font-semibold text-sm bg-[#1dbf73] hover:bg-[#1EAA68] text-white flex items-center justify-center gap-2.5 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#1dbf73]">
              <span id="submitBtnText">Order Now</span>
              <i id="submitBtnIcon" class="fa-solid fa-paper-plane text-xs" aria-hidden="true"></i>
            </button>
            <p class="text-xs font-semibold text-[#18221D] text-center leading-relaxed">
              No payment now. Fixed quote &amp; scope within 1 hour. Standard turnaround: 12 hours (complex timelines confirmed with quote).
            </p>
            <p class="text-xs text-[#18221D] bg-[#EAF8F0] border border-[#CFE3D4] rounded-[4px] px-3 py-2 text-center leading-relaxed">
              One-time payment. No recurring subscription is created unless you explicitly choose a monthly plan.
            </p>
            <p class="text-xs text-[#333333] text-center leading-relaxed">
              Revisions within original scope included before acceptance (<a href="/terms-of-service" class="text-[#168C54] hover:underline font-medium">Terms</a>). Questions? <a href="/contact" class="text-[#168C54] hover:underline font-semibold">Contact us</a> or email <!--email_off--><a href="mailto:txrespect6@gmail.com" class="text-[#168C54] hover:underline font-medium">txrespect6@gmail.com</a><!--/email_off-->.
            </p>
            ${renderPaymentLogosRow('light')}
            <p class="text-xs text-[#333333] text-center leading-relaxed">
              Sign in with Email, Google, or LinkedIn when prompted to track quotes, invoices, deliverables, and live messages in <a href="/your-order" class="text-[#1dbf73] hover:underline font-semibold">Your Order</a>. <a href="/privacy-policy" class="text-[#1dbf73] hover:underline font-medium">Privacy Policy</a> &middot; <a href="/terms-of-service" class="text-[#1dbf73] hover:underline font-medium">Terms</a>
            </p>
          </form>
        </div>
      </div>

    </div>
  </section>`;
}
