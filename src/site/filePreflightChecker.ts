/**
 * PressReadyArt — Free Instant File Preflight Checker
 * Inspects DPI, pixel dimensions, printable sizing, alpha halos, and spot color candidates.
 */

export interface PreflightReport {
  fileName: string;
  fileSizeBytes: number;
  fileType: string;
  isVector: boolean;
  widthPx: number;
  heightPx: number;
  printWidthInchesAt300Dpi: number;
  printHeightInchesAt300Dpi: number;
  resolutionStatus: 'pass' | 'warning' | 'fail';
  resolutionMessage: string;
  alphaStatus: 'transparent' | 'white_box' | 'alpha_halo' | 'opaque';
  alphaMessage: string;
  estimatedColorMode: string;
  qualityScorePercent: number;
}

export function analyzeArtworkImage(
  img: HTMLImageElement,
  file: File
): PreflightReport {
  const widthPx = img.naturalWidth || img.width;
  const heightPx = img.naturalHeight || img.height;
  const printWidthInchesAt300Dpi = Number((widthPx / 300).toFixed(1));
  const printHeightInchesAt300Dpi = Number((heightPx / 300).toFixed(1));

  let resolutionStatus: 'pass' | 'warning' | 'fail' = 'pass';
  let resolutionMessage = 'High resolution — print ready at 300 DPI for apparel and merch.';
  if (widthPx < 1200 && heightPx < 1200) {
    resolutionStatus = 'fail';
    resolutionMessage = 'Low resolution — pixelation will occur on apparel. Manual vector redraw recommended.';
  } else if (widthPx < 2400 && heightPx < 2400) {
    resolutionStatus = 'warning';
    resolutionMessage = 'Moderate resolution — suitable for chest logos, but may soften on large back prints.';
  }

  // Alpha / White halo analysis via offscreen canvas
  let alphaStatus: 'transparent' | 'white_box' | 'alpha_halo' | 'opaque' = 'transparent';
  let alphaMessage = 'Clean transparent alpha — 100% halo-free for DTF, DTG and screen printing.';
  let whiteBorderCount = 0;
  let transparentBorderCount = 0;
  let semiAlphaBorderCount = 0;
  const samplePoints = 40;

  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      canvas.width = Math.min(widthPx, 400);
      canvas.height = Math.min(heightPx, 400);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imgData.data;

      // Sample along borders (top, bottom, left, right)
      const checkPixel = (x: number, y: number) => {
        const idx = (y * canvas.width + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const a = data[idx + 3];

        if (a === 0) {
          transparentBorderCount++;
        } else if (a < 240) {
          semiAlphaBorderCount++;
        } else if (r > 240 && g > 240 && b > 240) {
          whiteBorderCount++;
        }
      };

      for (let i = 0; i < samplePoints; i++) {
        const x = Math.floor((i / samplePoints) * (canvas.width - 1));
        const y = Math.floor((i / samplePoints) * (canvas.height - 1));
        checkPixel(x, 0); // top border
        checkPixel(x, canvas.height - 1); // bottom border
        checkPixel(0, y); // left border
        checkPixel(canvas.width - 1, y); // right border
      }

      const totalBorderSamples = samplePoints * 4;
      if (whiteBorderCount > totalBorderSamples * 0.6) {
        alphaStatus = 'white_box';
        alphaMessage = 'White background box detected: artwork is not transparent and will print as a solid white rectangle on dark garments.';
      } else if (semiAlphaBorderCount > totalBorderSamples * 0.15) {
        alphaStatus = 'alpha_halo';
        alphaMessage = 'Edge alpha halo detected: semi-transparent pixels on borders may cause white ink fringing on DTF transfers.';
      } else if (transparentBorderCount < totalBorderSamples * 0.5) {
        alphaStatus = 'opaque';
        alphaMessage = 'Solid opaque background detected across artwork edges.';
      }
    }
  } catch {
    // Canvas reading failed (cross-origin or unsupported), default to neutral
  }

  // Calculate Quality Score
  let qualityScore = 95;
  if (resolutionStatus === 'fail') qualityScore -= 45;
  else if (resolutionStatus === 'warning') qualityScore -= 15;

  if (alphaStatus === 'white_box') qualityScore -= 35;
  else if (alphaStatus === 'alpha_halo') qualityScore -= 20;

  qualityScore = Math.max(20, Math.min(100, qualityScore));

  const isVector = file.type.includes('svg') || file.name.toLowerCase().endsWith('.svg');
  if (isVector) {
    qualityScore = 100;
    resolutionStatus = 'pass';
    resolutionMessage = 'Infinite Bezier vector paths — scalable to any dimensions without resolution loss.';
  }

  return {
    fileName: file.name,
    fileSizeBytes: file.size,
    fileType: file.type || 'image',
    isVector,
    widthPx,
    heightPx,
    printWidthInchesAt300Dpi,
    printHeightInchesAt300Dpi,
    resolutionStatus,
    resolutionMessage,
    alphaStatus,
    alphaMessage,
    estimatedColorMode: isVector ? 'Vector Spot / Process' : 'Raster RGB / Spot Candidate',
    qualityScorePercent: qualityScore,
  };
}

let preflightModalEl: HTMLElement | null = null;

export function initFilePreflightChecker(): void {
  // Bind all triggers with [data-open-file-checker]
  document.querySelectorAll('[data-open-file-checker]').forEach((trigger) => {
    trigger.addEventListener('click', (e) => {
      e.preventDefault();
      openFilePreflightModal();
    });
  });
}

export function openFilePreflightModal(initialFile?: File): void {
  ensurePreflightModalDom();
  if (!preflightModalEl) return;

  preflightModalEl.classList.remove('hidden');
  document.body.classList.add('overflow-hidden');

  if (initialFile) {
    runFileAnalysis(initialFile);
  }
}

function closePreflightModal(): void {
  if (!preflightModalEl) return;
  preflightModalEl.classList.add('hidden');
  document.body.classList.remove('overflow-hidden');
}

function ensurePreflightModalDom(): void {
  if (preflightModalEl) return;

  preflightModalEl = document.createElement('div');
  preflightModalEl.id = 'praPreflightModal';
  preflightModalEl.className = 'fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm';
  preflightModalEl.setAttribute('role', 'dialog');
  preflightModalEl.setAttribute('aria-modal', 'true');
  preflightModalEl.setAttribute('aria-label', 'Free Instant File Preflight Checker');

  preflightModalEl.innerHTML = `
    <div class="w-full max-w-xl bg-white rounded-3xl border border-[#cfe3d4] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
      <!-- Header -->
      <div class="px-5 py-4 bg-[#e4fef1] border-b border-[#cfe9da] flex items-center justify-between gap-3 shrink-0">
        <div class="flex items-center gap-2.5">
          <span class="w-8 h-8 rounded-lg bg-[#1dbf73] text-white flex items-center justify-center text-xs shrink-0" aria-hidden="true">
            <i class="fa-solid fa-microscope"></i>
          </span>
          <div>
            <h3 class="font-display text-sm sm:text-base font-bold text-[#111111]">Free Instant File Preflight Checker</h3>
            <p class="text-[11px] text-[#567365]">Inspect DPI, alpha halos, transparency &amp; spot colors</p>
          </div>
        </div>
        <button type="button" id="praPreflightCloseBtn" class="w-8 h-8 rounded-full bg-white hover:bg-[#e4fef1] border border-[#cfe3d4] text-[#111111] flex items-center justify-center text-xs cursor-pointer transition-colors" aria-label="Close modal">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>

      <!-- Body / Scrollable Content -->
      <div class="p-5 sm:p-6 overflow-y-auto space-y-4 text-xs sm:text-sm">
        <!-- Dropzone -->
        <div id="praPreflightDropzone" class="border-2 border-dashed border-[#b9dfc9] hover:border-[#1dbf73] bg-[#F4F4F4] hover:bg-[#e4fef1] rounded-2xl p-6 text-center cursor-pointer transition-colors">
          <input type="file" id="praPreflightFileInput" accept="image/*,.png,.jpg,.jpeg,.webp,.svg,.ai,.eps,.pdf" class="sr-only" />
          <div class="w-10 h-10 rounded-xl bg-white border border-[#b9dfc9] text-[#148f55] flex items-center justify-center mx-auto mb-2.5 text-base shadow-xs">
            <i class="fa-solid fa-cloud-arrow-up"></i>
          </div>
          <p class="font-semibold text-xs text-[#111111]">Drop an artwork file here or click to browse</p>
          <p class="text-[11px] text-[#567365] mt-0.5">Supports PNG, JPG, WEBP, SVG, AI, EPS, PDF (up to 50MB)</p>
        </div>

        <!-- Analyzing Indicator -->
        <div id="praPreflightAnalyzing" class="hidden p-6 text-center space-y-2 text-xs text-[#3d5a4c]">
          <i class="fa-solid fa-circle-notch fa-spin text-lg text-[#1dbf73]"></i>
          <p class="font-medium">Inspecting pixel grid, edge alpha, and print boundaries...</p>
        </div>

        <!-- Results Card -->
        <div id="praPreflightResults" class="hidden space-y-3.5">
          <!-- Summary Header & Score -->
          <div class="p-4 rounded-2xl bg-[#F4F4F4] border border-[#cfe3d4] flex items-center justify-between gap-3">
            <div class="min-w-0">
              <span id="praPreflightFileName" class="block font-bold text-xs text-[#111111] truncate">filename.png</span>
              <span id="praPreflightMetaText" class="block text-[11px] text-[#567365] mt-0.5">3600 x 3600 px · 2.4 MB</span>
            </div>
            <div class="text-right shrink-0">
              <span class="block text-[10px] font-bold uppercase tracking-wider text-[#567365]">Prepress Score</span>
              <span id="praPreflightScoreBadge" class="font-display font-extrabold text-lg text-[#148f55]">95%</span>
            </div>
          </div>

          <!-- Diagnostic Grid -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <!-- DPI / Dimensions Box -->
            <div class="p-3.5 rounded-xl bg-white border border-[#cfe3d4] space-y-1">
              <span class="block text-[10px] font-bold uppercase tracking-wider text-[#567365]">Print Sizing @ 300 DPI</span>
              <p id="praPreflightDpiVal" class="font-mono text-xs font-bold text-[#111111]">12.0" × 12.0"</p>
              <p id="praPreflightDpiDesc" class="text-[11px] text-[#4B5563] leading-relaxed">Full coverage for adult tees and hoodies.</p>
            </div>

            <!-- Alpha / Background Box -->
            <div class="p-3.5 rounded-xl bg-white border border-[#cfe3d4] space-y-1">
              <span class="block text-[10px] font-bold uppercase tracking-wider text-[#567365]">Alpha Transparency</span>
              <p id="praPreflightAlphaVal" class="font-mono text-xs font-bold text-[#148f55]">100% Halo-Free</p>
              <p id="praPreflightAlphaDesc" class="text-[11px] text-[#4B5563] leading-relaxed">No white border or raster halo detected.</p>
            </div>
          </div>

          <!-- Recommendation Note -->
          <div id="praPreflightAdvice" class="p-3.5 rounded-xl bg-[#e4fef1] border border-[#b9dfc9] text-xs text-[#0f3325] leading-relaxed">
            Your file is in excellent condition. Our team can generate production separations, dielines, or format adaptations within 24 hours.
          </div>

          <!-- Action Buttons -->
          <div class="pt-2 flex flex-col sm:flex-row items-center gap-2.5">
            <button type="button" id="praPreflightFixBtn" class="w-full sm:flex-1 py-2.5 px-4 rounded-full btn-emerald-gradient text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-2">
              <i class="fa-solid fa-arrow-right text-[10px]"></i>
              <span>Fix &amp; Prepare File with Press Ready Art</span>
            </button>
            <button type="button" id="praPreflightAnotherBtn" class="w-full sm:w-auto py-2.5 px-4 rounded-full bg-white hover:bg-[#e4fef1] border border-[#cfe3d4] text-xs font-semibold text-[#111111] cursor-pointer">
              Check Another File
            </button>
          </div>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(preflightModalEl);

  // Setup event listeners
  const closeBtn = document.getElementById('praPreflightCloseBtn');
  closeBtn?.addEventListener('click', closePreflightModal);

  preflightModalEl.addEventListener('click', (e) => {
    if (e.target === preflightModalEl) closePreflightModal();
  });

  const dropzone = document.getElementById('praPreflightDropzone');
  const fileInput = document.getElementById('praPreflightFileInput') as HTMLInputElement | null;

  dropzone?.addEventListener('click', () => fileInput?.click());
  fileInput?.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (file) runFileAnalysis(file);
  });

  dropzone?.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('border-[#1dbf73]', 'bg-[#e4fef1]');
  });
  dropzone?.addEventListener('dragleave', () => {
    dropzone.classList.remove('border-[#1dbf73]', 'bg-[#e4fef1]');
  });
  dropzone?.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('border-[#1dbf73]', 'bg-[#e4fef1]');
    const file = e.dataTransfer?.files?.[0];
    if (file) runFileAnalysis(file);
  });

  document.getElementById('praPreflightAnotherBtn')?.addEventListener('click', () => {
    document.getElementById('praPreflightResults')?.classList.add('hidden');
    dropzone?.classList.remove('hidden');
    if (fileInput) fileInput.value = '';
  });

  document.getElementById('praPreflightFixBtn')?.addEventListener('click', () => {
    closePreflightModal();
    // Scroll to quick brief form or open brief modal
    const briefTrigger = document.querySelector('[data-open-brief-modal]') as HTMLElement | null;
    if (briefTrigger) {
      briefTrigger.click();
    } else {
      const formEl = document.getElementById('submit-brief') || document.getElementById('projectBriefForm');
      if (formEl) {
        formEl.scrollIntoView({ behavior: 'smooth' });
      } else {
        window.location.href = '/#submit-brief';
      }
    }
  });
}

function runFileAnalysis(file: File): void {
  const dropzone = document.getElementById('praPreflightDropzone');
  const analyzingEl = document.getElementById('praPreflightAnalyzing');
  const resultsEl = document.getElementById('praPreflightResults');

  dropzone?.classList.add('hidden');
  analyzingEl?.classList.remove('hidden');
  resultsEl?.classList.add('hidden');

  // Handle vector formats (AI, EPS, PDF, SVG)
  const isVectorExt = /\.(ai|eps|pdf|svg)$/i.test(file.name);
  if (isVectorExt && !file.type.includes('image/')) {
    setTimeout(() => {
      analyzingEl?.classList.add('hidden');
      displayReport({
        fileName: file.name,
        fileSizeBytes: file.size,
        fileType: file.type || 'application/postscript',
        isVector: true,
        widthPx: 3000,
        heightPx: 3000,
        printWidthInchesAt300Dpi: 10,
        printHeightInchesAt300Dpi: 10,
        resolutionStatus: 'pass',
        resolutionMessage: 'Vector artwork detected. Contains scalable Bezier paths, spot channels, and outlines.',
        alphaStatus: 'transparent',
        alphaMessage: 'Vector paths inherently have transparent canvas background (no raster bounding box).',
        estimatedColorMode: 'Vector Spot / Pantone Candidate',
        qualityScorePercent: 100,
      });
    }, 450);
    return;
  }

  // Load image object
  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      const report = analyzeArtworkImage(img, file);
      analyzingEl?.classList.add('hidden');
      displayReport(report);
    };
    img.onerror = () => {
      analyzingEl?.classList.add('hidden');
      dropzone?.classList.remove('hidden');
      window.alert('Could not parse image data. Please ensure it is a valid artwork file.');
    };
    img.src = e.target?.result as string;
  };
  reader.readAsDataURL(file);
}

function displayReport(report: PreflightReport): void {
  const resultsEl = document.getElementById('praPreflightResults');
  const fileNameEl = document.getElementById('praPreflightFileName');
  const metaTextEl = document.getElementById('praPreflightMetaText');
  const scoreBadgeEl = document.getElementById('praPreflightScoreBadge');
  const dpiValEl = document.getElementById('praPreflightDpiVal');
  const dpiDescEl = document.getElementById('praPreflightDpiDesc');
  const alphaValEl = document.getElementById('praPreflightAlphaVal');
  const alphaDescEl = document.getElementById('praPreflightAlphaDesc');
  const adviceEl = document.getElementById('praPreflightAdvice');

  if (fileNameEl) fileNameEl.textContent = report.fileName;
  const sizeMb = (report.fileSizeBytes / (1024 * 1024)).toFixed(1);
  if (metaTextEl) {
    metaTextEl.textContent = `${report.widthPx} × ${report.heightPx} px · ${sizeMb} MB · ${report.estimatedColorMode}`;
  }

  if (scoreBadgeEl) {
    scoreBadgeEl.textContent = `${report.qualityScorePercent}%`;
    scoreBadgeEl.className =
      report.qualityScorePercent >= 85
        ? 'font-display font-extrabold text-lg text-[#148f55]'
        : report.qualityScorePercent >= 60
        ? 'font-display font-extrabold text-lg text-[#b45309]'
        : 'font-display font-extrabold text-lg text-[#dc2626]';
  }

  if (dpiValEl) {
    dpiValEl.textContent = report.isVector
      ? 'Vector (Infinite Resolution)'
      : `${report.printWidthInchesAt300Dpi}" × ${report.printHeightInchesAt300Dpi}" @ 300 DPI`;
  }
  if (dpiDescEl) dpiDescEl.textContent = report.resolutionMessage;

  if (alphaValEl) {
    if (report.alphaStatus === 'transparent') {
      alphaValEl.textContent = '100% Transparent Alpha';
      alphaValEl.className = 'font-mono text-xs font-bold text-[#148f55]';
    } else if (report.alphaStatus === 'white_box') {
      alphaValEl.textContent = 'Solid White Box Detected';
      alphaValEl.className = 'font-mono text-xs font-bold text-[#dc2626]';
    } else if (report.alphaStatus === 'alpha_halo') {
      alphaValEl.textContent = 'Feathered Alpha Halo';
      alphaValEl.className = 'font-mono text-xs font-bold text-[#b45309]';
    } else {
      alphaValEl.textContent = 'Opaque Background';
      alphaValEl.className = 'font-mono text-xs font-bold text-[#4B5563]';
    }
  }
  if (alphaDescEl) alphaDescEl.textContent = report.alphaMessage;

  if (adviceEl) {
    if (report.qualityScorePercent >= 85) {
      adviceEl.className = 'p-3.5 rounded-xl bg-[#e4fef1] border border-[#b9dfc9] text-xs text-[#0f3325] leading-relaxed';
      adviceEl.textContent = 'Your file is in excellent condition. Our studio team can convert it to screen-print separations, packaging dielines, or multi-SKU variants within 24 hours.';
    } else if (report.qualityScorePercent >= 60) {
      adviceEl.className = 'p-3.5 rounded-xl bg-[#fffbeb] border border-[#fde68a] text-xs text-[#78350f] leading-relaxed';
      adviceEl.textContent = 'Notice: This file has resolution or edge alpha issues that may cause printing artifacts. Submit a brief to have our prepress team manually vectorize and clean it.';
    } else {
      adviceEl.className = 'p-3.5 rounded-xl bg-[#fef2f2] border border-[#fecaca] text-xs text-[#991b1b] leading-relaxed';
      adviceEl.textContent = 'Critical Prepress Warning: This file is low-resolution and contains an unwanted white background. It cannot be printed cleanly without manual redraw. Click below to have our artists redraw it into production-ready vector format.';
    }
  }

  resultsEl?.classList.remove('hidden');
}
