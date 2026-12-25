/**
 * Shared CSS for all German (/de/) Press Ready Art pages.
 * Keeps brand palette, Plus Jakarta Sans font, sticky header, pure-white footer,
 * and hero layout while enforcing zero card grids across content sections.
 */
export const GERMAN_PAGE_CSS = `
:root {
  --de-green: #25C079;
  --de-green-hover: #1EAA68;
  --de-green-dark: #168C54;
  --de-green-tint: #EAF8F0;
  --de-ink: #18221D;
  --de-muted: #56635C;
  --de-bg: #FFFFFF;
  --de-surface: #F5F7F6;
  --de-border: #E6EBE8;
  --de-border-strong: #CBD5CF;
  --de-font: "Plus Jakarta Sans", system-ui, -apple-system, "Segoe UI", sans-serif;
  --de-ease: cubic-bezier(0.16, 1, 0.3, 1);
  --de-radius: 6px;
}

*, *::before, *::after { box-sizing: border-box; }

html {
  scroll-behavior: smooth;
  scroll-padding-top: 96px;
  font-family: var(--de-font);
  color: var(--de-ink);
  background: var(--de-bg);
  text-rendering: optimizeLegibility;
  -webkit-font-smoothing: antialiased;
}

body {
  margin: 0;
  font-family: var(--de-font);
  line-height: 1.65;
  color: var(--de-ink);
  background: var(--de-bg);
  overflow-x: hidden;
}

a { color: inherit; }
img { max-width: 100%; height: auto; }
button { font-family: inherit; }

:focus-visible {
  outline: 2px solid var(--de-green);
  outline-offset: 2px;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
.sr-only:focus {
  position: fixed;
  top: 12px;
  left: 12px;
  width: auto;
  height: auto;
  margin: 0;
  padding: 10px 16px;
  clip: auto;
  z-index: 9999;
  background: var(--de-green);
  color: #FFFFFF;
  border-radius: 4px;
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
}

.wrap {
  width: min(1320px, calc(100% - 48px));
  margin: 0 auto;
}

/* ==================== STICKY HEADER ==================== */
.site-header {
  position: sticky;
  top: 0;
  left: 0;
  right: 0;
  z-index: 50;
  background: rgba(255, 255, 255, 0.96);
  border-bottom: 1px solid var(--de-border);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
}

.site-header .wrap {
  width: min(1400px, calc(100% - 32px));
}
@media (min-width: 640px) {
  .site-header .wrap { width: min(1400px, calc(100% - 48px)); }
}
@media (min-width: 1024px) {
  .site-header .wrap { width: min(1400px, calc(100% - 80px)); }
}

.header-inner {
  min-height: 64px;
  height: 64px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
}
@media (min-width: 1024px) {
  .header-inner {
    min-height: 78px;
    height: 78px;
  }
}

.brand {
  display: inline-flex;
  align-items: center;
  flex: 0 0 auto;
  text-decoration: none;
  border-radius: 4px;
}
.brand img {
  display: block;
  width: 156px;
  max-width: 156px;
  max-height: 44px;
  height: auto;
  object-fit: contain;
}
@media (min-width: 1024px) {
  .brand img {
    width: 196px;
    max-width: 196px;
    max-height: 54px;
  }
}

.primary-nav {
  display: flex;
  align-items: center;
  gap: clamp(16px, 1.8vw, 28px);
  font-size: 14px;
  font-weight: 500;
  color: var(--de-ink);
}
html[lang="de"] body .primary-nav a,
html[lang="de"] body .primary-nav .nav-dropdown-btn {
  color: var(--de-ink);
  text-decoration: none;
  white-space: nowrap;
  flex-shrink: 0;
  background: transparent;
  border: 0;
  padding: 8px 0;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  font-weight: 500;
  transition: color 180ms var(--de-ease);
}
html[lang="de"] body .primary-nav a:hover,
html[lang="de"] body .primary-nav a[aria-current="page"],
html[lang="de"] body .primary-nav .nav-dropdown-btn:hover,
html[lang="de"] body .primary-nav .nav-dropdown-btn[aria-expanded="true"] {
  color: var(--de-green-dark);
  font-weight: 600;
}

.nav-dropdown { position: relative; }
.nav-chevron { width: 12px; height: 12px; transition: transform 180ms var(--de-ease); }
.nav-dropdown-btn[aria-expanded="true"] .nav-chevron { transform: rotate(180deg); }

.nav-dropdown-menu {
  position: absolute;
  left: 0;
  top: calc(100% + 10px);
  width: 330px;
  background: #FFFFFF;
  border: 1px solid var(--de-border);
  border-radius: 8px;
  padding: 8px;
  box-shadow: 0 16px 36px -12px rgba(24, 34, 29, 0.14);
  z-index: 70;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.nav-dropdown-menu[hidden] { display: none; }
html[lang="de"] body .nav-dropdown-menu a {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 10px 12px;
  border-radius: 6px;
  text-decoration: none;
  white-space: normal;
  line-height: 1.35;
  color: var(--de-ink);
  transition: background-color 150ms var(--de-ease), color 150ms var(--de-ease);
}
html[lang="de"] body .nav-dropdown-menu a:hover,
html[lang="de"] body .nav-dropdown-menu a[aria-current="page"] {
  background: var(--de-green-tint);
  color: var(--de-green-dark);
}
.nav-dd-title { font-size: 13px; font-weight: 600; color: var(--de-ink); }
.nav-dd-sub { font-size: 12px; font-weight: 400; color: var(--de-muted); }
.nav-dropdown-divider { height: 1px; background: var(--de-border); margin: 4px 8px; }

.header-actions { display: flex; align-items: center; gap: 12px; flex: 0 0 auto; }

html[lang="de"] body .btn-primary,
html[lang="de"] body .nav-cta,
html[lang="de"] body .footer-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 42px;
  padding: 0 22px;
  border-radius: 5px;
  border: 1px solid var(--de-green);
  background: var(--de-green);
  color: #FFFFFF !important;
  font-size: 12.5px;
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 180ms var(--de-ease), border-color 180ms var(--de-ease), transform 180ms var(--de-ease);
}
html[lang="de"] body .btn-primary:hover,
html[lang="de"] body .nav-cta:hover,
html[lang="de"] body .footer-action:hover {
  background: var(--de-green-hover);
  border-color: var(--de-green-hover);
}

html[lang="de"] body .btn-secondary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 42px;
  padding: 0 22px;
  border-radius: 4px;
  border: 1px solid var(--de-ink);
  background: transparent;
  color: var(--de-ink) !important;
  font-size: 13.5px;
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 180ms var(--de-ease), border-color 180ms var(--de-ease), color 180ms var(--de-ease);
}
html[lang="de"] body .btn-secondary:hover {
  background: var(--de-surface);
}

.menu-toggle {
  display: none;
  width: 44px;
  height: 44px;
  border: 1px solid var(--de-border);
  border-radius: 5px;
  background: #FFFFFF;
  color: var(--de-ink);
  align-items: center;
  justify-content: center;
  cursor: pointer;
  font-size: 20px;
}
.mobile-menu {
  display: none;
  background: #FFFFFF;
  border-top: 1px solid var(--de-border);
  padding: 16px 24px 24px;
}
.mobile-menu.open { display: block; }
.mobile-nav { display: flex; flex-direction: column; gap: 4px; font-size: 15px; font-weight: 500; }
html[lang="de"] body .mobile-nav a:not(.nav-cta) {
  color: var(--de-ink);
  text-decoration: none;
  padding: 12px 2px;
  border-bottom: 1px solid var(--de-border);
}
.mobile-submenu-toggle {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: transparent;
  border: 0;
  border-bottom: 1px solid var(--de-border);
  padding: 12px 2px;
  font: inherit;
  font-weight: 600;
  color: var(--de-ink);
  cursor: pointer;
  text-align: left;
}
.mobile-submenu {
  display: flex;
  flex-direction: column;
  padding-left: 14px;
  margin: 4px 0 8px 4px;
}
.mobile-submenu[hidden] { display: none; }
html[lang="de"] body .mobile-submenu a {
  font-size: 14px;
  padding: 9px 4px;
  border-bottom: 0;
  color: var(--de-muted);
}
html[lang="de"] body .mobile-nav .nav-cta { margin-top: 14px; width: 100%; }

/* ==================== TYPOGRAPHY & SECTIONS ==================== */
main { display: block; background: var(--de-bg); }
h1, h2, h3, h4 {
  margin: 0;
  font-family: var(--de-font);
  color: var(--de-ink);
  letter-spacing: -0.028em;
  text-wrap: balance;
}
h1 {
  font-size: clamp(2rem, 3.6vw, 3.1rem);
  line-height: 1.08;
  font-weight: 800;
}
h2 {
  font-size: clamp(1.65rem, 2.7vw, 2.45rem);
  line-height: 1.14;
  font-weight: 700;
}
h3 {
  font-size: clamp(1.25rem, 1.8vw, 1.6rem);
  line-height: 1.24;
  font-weight: 700;
}
p {
  margin: 0;
  font-size: 15.5px;
  line-height: 1.68;
  color: var(--de-muted);
}

.section {
  padding: clamp(56px, 7vw, 96px) 0;
  background: var(--de-bg);
}
.section--surface {
  background: var(--de-surface);
  border-top: 1px solid var(--de-border);
  border-bottom: 1px solid var(--de-border);
}

.section-head {
  max-width: 720px;
  margin-bottom: clamp(32px, 4.5vw, 56px);
}
.section-head p {
  margin-top: 14px;
  font-size: 16px;
}

.kicker {
  display: block;
  margin-bottom: 12px;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--de-green-dark);
}

/* ==================== BREADCRUMB ==================== */
.crumb {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 20px;
  font-size: 12.5px;
  color: var(--de-muted);
}
html[lang="de"] body .crumb a {
  color: var(--de-ink);
  font-weight: 600;
  text-decoration: none;
}
html[lang="de"] body .crumb a:hover {
  color: var(--de-green-dark);
  text-decoration: underline;
}

/* ==================== 01. HERO (KEEP EXISTING LAYOUT & IMAGE) ==================== */
.hero-band {
  background: var(--de-surface);
  padding: clamp(24px, 3.2vw, 44px) 0 clamp(44px, 5.5vw, 72px);
  border-bottom: 1px solid var(--de-border);
}
.hero {
  padding: clamp(28px, 4vw, 52px);
  border: 1px solid var(--de-border);
  border-radius: 16px;
  background: #FFFFFF;
  display: grid;
  grid-template-columns: 1.22fr 0.78fr;
  gap: clamp(28px, 4vw, 52px);
  align-items: center;
}
.hero-copy .lead {
  margin-top: 18px;
  font-size: clamp(16px, 1.28vw, 18px);
  line-height: 1.65;
  color: var(--de-muted);
  max-width: 58ch;
}
.hero-actions {
  margin-top: 28px;
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.hero-meta-line {
  margin-top: 22px;
  padding-top: 18px;
  border-top: 1px solid var(--de-border);
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 14px;
  font-size: 13px;
  font-weight: 500;
  color: var(--de-muted);
}
.hero-meta-line strong { color: var(--de-ink); font-weight: 600; }
.hero-media { width: 100%; }
.hero-media-frame {
  border-radius: 12px;
  overflow: hidden;
  background: #FFFFFF;
  border: 1px solid var(--de-border);
  aspect-ratio: 4 / 3;
}
.hero-media-frame img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

/* ==================== 02. ALTERNATING 60/40 SERVICE ROWS (NO CARD GRIDS) ==================== */
.service-rows {
  display: flex;
  flex-direction: column;
}
.service-row {
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
  gap: clamp(28px, 4vw, 60px);
  align-items: center;
  padding: clamp(36px, 5vw, 64px) 0;
  border-top: 1px solid var(--de-border);
}
.service-row:last-child {
  border-bottom: 1px solid var(--de-border);
}
.service-row--reverse {
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr);
}
.service-row--reverse .service-row__visual { order: 2; }
.service-row--reverse .service-row__copy { order: 1; }

.service-row__index {
  display: block;
  font-size: 12.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--de-green-dark);
  margin-bottom: 10px;
}
.service-row__copy p {
  margin-top: 14px;
  max-width: 48ch;
}
.service-row__deliverables {
  list-style: none;
  padding: 0;
  margin: 22px 0 0;
  border-top: 1px solid var(--de-border);
}
.service-row__deliverables li {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px solid var(--de-border);
  font-size: 14px;
  font-weight: 600;
  color: var(--de-ink);
}
.service-row__deliverables li span.del-note {
  font-size: 12.5px;
  font-weight: 400;
  color: var(--de-muted);
  text-align: right;
}
.service-row__actions {
  margin-top: 24px;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 16px 20px;
}
html[lang="de"] body .text-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  font-weight: 600;
  color: var(--de-green-dark);
  text-decoration: none;
  border-bottom: 1px solid rgba(22, 140, 84, 0.35);
  padding-bottom: 2px;
  transition: color 160ms var(--de-ease), border-color 160ms var(--de-ease);
}
html[lang="de"] body .text-link:hover {
  color: var(--de-ink);
  border-color: var(--de-ink);
}

/* Visual Stage Container */
.visual-stage {
  background: var(--de-surface);
  border: 1px solid var(--de-border);
  border-radius: 10px;
  padding: clamp(16px, 2.2vw, 24px);
}
.visual-caption {
  margin-top: 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px 12px;
  font-size: 12px;
  color: var(--de-muted);
}
.visual-caption strong { color: var(--de-ink); font-weight: 600; }

/* Packaging Dieline Visual */
.dieline-stage {
  display: grid;
  grid-template-columns: 1.45fr 0.75fr;
  gap: 16px;
  align-items: center;
  background: #FFFFFF;
  border: 1px solid var(--de-border);
  border-radius: 6px;
  padding: 16px;
}
.dieline-svg-wrap svg { display: block; width: 100%; height: auto; }
.dieline-legend {
  margin-top: 10px;
  display: flex;
  flex-wrap: wrap;
  gap: 10px 18px;
  font-size: 12px;
  color: var(--de-ink);
  font-weight: 600;
}
.legend-item { display: inline-flex; align-items: center; gap: 7px; }
.legend-line { display: inline-block; width: 20px; height: 0; }
.legend-line--cut { border-top: 2px solid #D93850; }
.legend-line--crease { border-top: 2px dashed #1D6FD8; }
.legend-line--bleed { border-top: 2px dotted #25C079; }
.folded-preview {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.folded-preview img {
  display: block;
  width: 100%;
  aspect-ratio: 4 / 3;
  object-fit: cover;
  border-radius: 4px;
  border: 1px solid var(--de-border);
}
.folded-preview span { font-size: 12px; font-weight: 600; color: var(--de-ink); }

/* Interactive Before / After Slider */
.de-compare {
  --compare-pos: 50%;
  position: relative;
  width: 100%;
  aspect-ratio: 795 / 488;
  overflow: hidden;
  border-radius: 6px;
  border: 1px solid var(--de-border-strong);
  background: #FFFFFF;
  user-select: none;
  -webkit-user-select: none;
  touch-action: pan-y;
}
.de-compare__img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  pointer-events: none;
}
.de-compare__top {
  position: absolute;
  inset: 0;
  z-index: 2;
  overflow: hidden;
  clip-path: inset(0 calc(100% - var(--compare-pos)) 0 0);
  pointer-events: none;
}
.de-compare__anchor-overlay {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.de-compare__divider {
  position: absolute;
  z-index: 3;
  top: 0;
  bottom: 0;
  left: var(--compare-pos);
  width: 2px;
  background: #FFFFFF;
  box-shadow: 0 0 10px rgba(24, 34, 29, 0.28);
  transform: translateX(-50%);
  pointer-events: none;
}
.de-compare__handle {
  position: absolute;
  z-index: 4;
  top: 50%;
  left: var(--compare-pos);
  transform: translate(-50%, -50%);
  width: 38px;
  height: 38px;
  border-radius: 50%;
  border: 2px solid #FFFFFF;
  background: var(--de-green);
  color: #FFFFFF;
  display: grid;
  place-items: center;
  cursor: ew-resize;
  box-shadow: 0 6px 18px rgba(24, 34, 29, 0.22);
  font-size: 13px;
  font-weight: 700;
}
.de-compare__range {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: ew-resize;
  z-index: 5;
}
.compare-labels {
  margin-top: 10px;
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--de-ink);
}

/* Color Separation Plates Visual */
.plates-stage {
  display: grid;
  grid-template-columns: 0.92fr 1.08fr;
  gap: 16px;
  align-items: center;
  background: #FFFFFF;
  border: 1px solid var(--de-border);
  border-radius: 6px;
  padding: 16px;
}
.plates-source img {
  display: block;
  width: 100%;
  aspect-ratio: 4 / 3;
  object-fit: cover;
  border-radius: 4px;
  border: 1px solid var(--de-border);
}
.plates-source span {
  display: block;
  margin-top: 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--de-ink);
}
.plates-stack {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.plate-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 12px;
  border-radius: 4px;
  border: 1px solid var(--de-border);
  background: var(--de-surface);
  font-size: 12.5px;
}
.plate-strip strong { display: inline-flex; align-items: center; gap: 9px; color: var(--de-ink); font-weight: 600; }
.plate-strip em { font-style: normal; color: var(--de-muted); font-variant-numeric: tabular-nums; font-size: 12px; }
.swatch { width: 14px; height: 14px; border-radius: 2px; border: 1px solid rgba(24, 34, 29, 0.2); flex: 0 0 auto; }

/* Textile / DTF 3-Step Visual */
.dtf-strip {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  align-items: stretch;
}
.dtf-step {
  background: #FFFFFF;
  border: 1px solid var(--de-border);
  border-radius: 6px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.dtf-step__canvas {
  aspect-ratio: 1 / 1;
  border-radius: 4px;
  border: 1px solid var(--de-border);
  overflow: hidden;
  display: grid;
  place-items: center;
  background: #FFFFFF;
}
.dtf-step__canvas--checker {
  background-image: linear-gradient(45deg, #E6EBE8 25%, transparent 25%),
    linear-gradient(-45deg, #E6EBE8 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #E6EBE8 75%),
    linear-gradient(-45deg, transparent 75%, #E6EBE8 75%);
  background-size: 14px 14px;
  background-position: 0 0, 0 7px, 7px -7px, -7px 0;
}
.dtf-step__canvas--shirt { background: #18221D; }
.dtf-step__canvas img { width: 100%; height: 100%; object-fit: cover; display: block; }
.dtf-step__canvas svg { width: 82%; height: 82%; display: block; }
.dtf-step__label { font-size: 12px; font-weight: 600; color: var(--de-ink); line-height: 1.35; }
.dtf-step__sub { font-size: 11.5px; color: var(--de-muted); line-height: 1.4; margin-top: 2px; }

/* Multilingual Label Visual */
.label-stage {
  display: grid;
  grid-template-columns: 0.95fr 1.05fr;
  gap: 16px;
  align-items: center;
  background: #FFFFFF;
  border: 1px solid var(--de-border);
  border-radius: 6px;
  padding: 16px;
}
.label-master img {
  display: block;
  width: 100%;
  aspect-ratio: 4 / 3;
  object-fit: cover;
  border-radius: 4px;
  border: 1px solid var(--de-border);
}
.label-master span { display: block; margin-top: 8px; font-size: 12px; font-weight: 600; color: var(--de-ink); }
.label-variants {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.label-variant {
  display: grid;
  grid-template-columns: 42px 1fr auto;
  align-items: center;
  gap: 12px;
  padding: 9px 12px;
  background: var(--de-surface);
  border: 1px solid var(--de-border);
  border-radius: 4px;
}
.label-lang {
  font-size: 12px;
  font-weight: 800;
  color: var(--de-green-dark);
  letter-spacing: 0.04em;
}
.label-copy strong { display: block; font-size: 12.5px; color: var(--de-ink); font-weight: 600; }
.label-copy span { display: block; font-size: 11.5px; color: var(--de-muted); }
.label-ean { font-size: 11px; font-variant-numeric: tabular-nums; color: var(--de-muted); white-space: nowrap; }

/* ==================== 03. PRINT-SHEET INSPECTION HOTSPOTS ==================== */
.preflight-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
  gap: clamp(28px, 4vw, 56px);
  align-items: start;
}
.print-sheet {
  position: relative;
  background: #FFFFFF;
  border: 1px solid var(--de-border-strong);
  border-radius: 8px;
  padding: clamp(24px, 4vw, 44px);
}
.sheet-bleed {
  position: relative;
  border: 2px dashed var(--de-green);
  padding: 20px;
  background: #F9FCFA;
}
.sheet-trim {
  position: relative;
  border: 2px solid var(--de-ink);
  background: #FFFFFF;
  padding: clamp(22px, 3vw, 34px);
  min-height: 290px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 20px;
}
.sheet-crop {
  position: absolute;
  width: 14px;
  height: 14px;
  pointer-events: none;
}
.sheet-crop--tl { top: -28px; left: -28px; border-right: 1px solid var(--de-ink); border-bottom: 1px solid var(--de-ink); }
.sheet-crop--tr { top: -28px; right: -28px; border-left: 1px solid var(--de-ink); border-bottom: 1px solid var(--de-ink); }
.sheet-crop--bl { bottom: -28px; left: -28px; border-right: 1px solid var(--de-ink); border-top: 1px solid var(--de-ink); }
.sheet-crop--br { bottom: -28px; right: -28px; border-left: 1px solid var(--de-ink); border-top: 1px solid var(--de-ink); }

.sheet-dieline-zone {
  border: 1.5px solid #D93850;
  border-radius: 3px;
  padding: 18px;
  display: grid;
  grid-template-columns: 1.15fr 0.85fr;
  gap: 16px;
  align-items: center;
}
.sheet-mock-title { font-size: clamp(1rem, 1.5vw, 1.3rem); font-weight: 800; color: var(--de-ink); }
.sheet-mock-copy { font-size: 12.5px; color: var(--de-muted); margin-top: 6px; line-height: 1.5; }
.sheet-cmyk-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 10px;
  font-size: 11px;
  font-weight: 600;
  color: var(--de-ink);
}
.sheet-overprint-box {
  background: var(--de-green-tint);
  border: 1px solid rgba(37, 192, 121, 0.35);
  padding: 14px;
  border-radius: 3px;
  font-size: 12px;
  font-weight: 600;
  color: var(--de-ink);
}
.sheet-overprint-box span { display: block; font-weight: 400; color: var(--de-muted); margin-top: 4px; }
.sheet-footer-meta {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 11.5px;
  color: var(--de-muted);
  border-top: 1px solid var(--de-border);
  padding-top: 10px;
}

.hotspot-pin {
  position: absolute;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  border: 2px solid #FFFFFF;
  background: var(--de-ink);
  color: #FFFFFF;
  font-size: 12.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  display: grid;
  place-items: center;
  cursor: pointer;
  transform: translate(-50%, -50%);
  box-shadow: 0 4px 12px rgba(24, 34, 29, 0.22);
  transition: background-color 160ms var(--de-ease), transform 160ms var(--de-ease);
  z-index: 6;
}
.hotspot-pin:hover,
.hotspot-pin.is-active {
  background: var(--de-green);
  transform: translate(-50%, -50%) scale(1.12);
}

.hotspot-list {
  list-style: none;
  margin: 0;
  padding: 0;
  border-top: 1px solid var(--de-border);
}
.hotspot-item {
  border-bottom: 1px solid var(--de-border);
  transition: background-color 160ms var(--de-ease);
}
.hotspot-item.is-active { background: var(--de-green-tint); }
.hotspot-item button {
  width: 100%;
  display: grid;
  grid-template-columns: 32px 1fr;
  gap: 14px;
  align-items: start;
  text-align: left;
  background: transparent;
  border: 0;
  padding: 15px 12px;
  cursor: pointer;
}
.hotspot-num {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: var(--de-ink);
  color: #FFFFFF;
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  display: grid;
  place-items: center;
  margin-top: 2px;
}
.hotspot-item.is-active .hotspot-num { background: var(--de-green); }
.hotspot-item strong { display: block; font-size: 15px; font-weight: 700; color: var(--de-ink); }
.hotspot-item span { display: block; margin-top: 3px; font-size: 13.5px; line-height: 1.55; color: var(--de-muted); }

/* ==================== 04. HORIZONTAL 4-STEP TIMELINE ==================== */
.timeline {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 28px;
  position: relative;
}
.timeline::before {
  content: "";
  position: absolute;
  top: 28px;
  left: 28px;
  right: 28px;
  height: 1px;
  background: var(--de-border-strong);
  z-index: 0;
}
.timeline-step {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.timeline-head {
  display: flex;
  align-items: center;
  gap: 14px;
}
.timeline-icon {
  width: 56px;
  height: 56px;
  border-radius: 8px;
  background: #FFFFFF;
  border: 1px solid var(--de-border-strong);
  display: grid;
  place-items: center;
  flex: 0 0 auto;
}
.timeline-icon svg { width: 28px; height: 28px; display: block; }
.timeline-num {
  font-size: 12.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--de-green-dark);
}
.timeline-step h3 { font-size: 17px; }
.timeline-step p { font-size: 14px; line-height: 1.62; }

/* ==================== 05. PPWR SECTION ==================== */
.ppwr-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  gap: clamp(28px, 4.5vw, 64px);
  align-items: start;
}
.ppwr-statement {
  margin-top: 16px;
  font-size: clamp(16px, 1.3vw, 18px);
  line-height: 1.65;
  color: var(--de-ink);
  font-weight: 500;
  max-width: 56ch;
}
.ppwr-points {
  list-style: none;
  margin: 0;
  padding: 0;
  border-top: 1px solid var(--de-border);
}
.ppwr-points li {
  padding: 14px 0;
  border-bottom: 1px solid var(--de-border);
}
.ppwr-points strong { display: block; font-size: 14.5px; color: var(--de-ink); font-weight: 700; }
.ppwr-points span { display: block; margin-top: 3px; font-size: 13.5px; color: var(--de-muted); line-height: 1.55; }

/* ==================== 06. VISIBLE FAQ LIST ==================== */
.faq-wrap { max-width: 900px; }
.faq-list {
  margin: 0;
  padding: 0;
  border-top: 1px solid var(--de-border);
}
.faq-entry {
  padding: 24px 0;
  border-bottom: 1px solid var(--de-border);
}
.faq-entry dt {
  font-size: clamp(16px, 1.35vw, 18px);
  font-weight: 700;
  color: var(--de-ink);
  line-height: 1.35;
}
.faq-entry dd {
  margin: 10px 0 0;
  font-size: 15px;
  line-height: 1.7;
  color: var(--de-muted);
  max-width: 72ch;
}

/* ==================== 07. FINAL BANNER ==================== */
.closing-band {
  padding: clamp(44px, 6vw, 72px) 0;
  background: var(--de-surface);
  border-top: 1px solid var(--de-border);
}
.closing {
  background: #FFFFFF;
  border: 1px solid var(--de-border);
  border-radius: 14px;
  padding: clamp(32px, 4.5vw, 56px);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 28px 40px;
  flex-wrap: wrap;
}
.closing-copy { max-width: 640px; }
.closing-copy p { margin-top: 12px; font-size: 15.5px; }
.closing-actions { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }

/* ==================== SERVICE DETAIL ROWS ==================== */
.spec-rows {
  list-style: none;
  margin: 0;
  padding: 0;
  border-top: 1px solid var(--de-border);
}
.spec-rows li {
  display: grid;
  grid-template-columns: minmax(180px, 0.42fr) minmax(0, 1fr);
  gap: 16px 32px;
  padding: 18px 0;
  border-bottom: 1px solid var(--de-border);
  align-items: baseline;
}
.spec-rows strong { font-size: 15px; font-weight: 700; color: var(--de-ink); }
.spec-rows span { font-size: 14.5px; line-height: 1.65; color: var(--de-muted); }

.cross-links {
  display: flex;
  flex-direction: column;
  border-top: 1px solid var(--de-border);
}
.cross-link-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 18px 0;
  border-bottom: 1px solid var(--de-border);
  text-decoration: none;
  transition: color 160ms var(--de-ease);
}
.cross-link-row strong { font-size: 16px; color: var(--de-ink); font-weight: 700; }
.cross-link-row span { font-size: 13.5px; color: var(--de-muted); }
.cross-link-row:hover strong { color: var(--de-green-dark); }

/* ==================== GERMAN PACKAGES (/de/pakete) — STACKED ROWS ==================== */
.billing-toggle {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px;
  border-radius: 6px;
  background: var(--de-surface);
  border: 1px solid var(--de-border-strong);
}
.billing-btn {
  min-height: 40px;
  padding: 0 18px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--de-ink);
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  transition: background-color 160ms var(--de-ease), color 160ms var(--de-ease);
}
.billing-btn.is-active {
  background: var(--de-green);
  color: #FFFFFF;
}
.billing-save {
  font-size: 11px;
  font-weight: 700;
  color: var(--de-green-dark);
}
.billing-btn.is-active .billing-save { color: #FFFFFF; }

.package-rows {
  display: flex;
  flex-direction: column;
  border-top: 1px solid var(--de-border);
}
.package-row {
  display: grid;
  grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.35fr) minmax(200px, 0.65fr);
  gap: 24px 40px;
  padding: clamp(28px, 3.8vw, 44px) 0;
  border-bottom: 1px solid var(--de-border);
  align-items: start;
}
.package-row__index {
  display: block;
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--de-green-dark);
  margin-bottom: 8px;
}
.package-row__intro p { margin-top: 10px; font-size: 14.5px; }
.package-row__intro .text-link { margin-top: 14px; }
.package-items {
  display: flex;
  flex-direction: column;
}
.package-check {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 11px 0;
  border-bottom: 1px solid var(--de-border);
  font-size: 14.5px;
  font-weight: 500;
  color: var(--de-ink);
  cursor: pointer;
}
.package-check:first-child { border-top: 1px solid var(--de-border); }
.package-check input[type="checkbox"] {
  width: 18px;
  height: 18px;
  accent-color: var(--de-green);
  cursor: pointer;
  flex: 0 0 auto;
}
.package-price-col {
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: flex-start;
}
.package-price {
  font-size: clamp(1.35rem, 2vw, 1.7rem);
  font-weight: 800;
  color: var(--de-ink);
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
}
.package-price small { font-size: 13px; font-weight: 500; color: var(--de-muted); }
.package-price-note { font-size: 12.5px; color: var(--de-muted); line-height: 1.5; }
.package-summary-bar {
  margin-top: 36px;
  padding: 24px 28px;
  background: var(--de-surface);
  border: 1px solid var(--de-border-strong);
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px 28px;
  flex-wrap: wrap;
}
.package-summary-text strong { display: block; font-size: 18px; color: var(--de-ink); }
.package-summary-text span { display: block; font-size: 13.5px; color: var(--de-muted); margin-top: 4px; }

/* ==================== FOOTER (PURE WHITE, 5 COLUMNS) ==================== */
.site-footer {
  background: #FFFFFF;
  border-top: 1px solid var(--de-border);
  padding: 56px 0 28px;
  color: var(--de-muted);
  font-size: 14px;
}
.footer-grid {
  display: grid;
  grid-template-columns: 1.2fr 1.25fr 1.15fr 1.05fr 1.1fr;
  gap: 32px;
  padding-bottom: 40px;
  border-bottom: 1px solid var(--de-border);
}
.footer-brand img {
  display: block;
  width: 188px;
  max-width: 100%;
  height: auto;
  margin-bottom: 12px;
}
.footer-brand p { color: var(--de-ink); font-size: 13.5px; font-weight: 500; line-height: 1.6; }
.footer-brand .muted { color: var(--de-muted); font-size: 12.5px; font-weight: 400; margin-top: 6px; }
.footer-col h2 { font-size: 15px; font-weight: 700; color: var(--de-ink); margin: 0 0 14px; }
.footer-col ul { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 9px; }
.footer-col li, .footer-col p { font-size: 13px; line-height: 1.55; color: var(--de-muted); }
html[lang="de"] body .site-footer a:not(.footer-action) {
  color: var(--de-muted);
  text-decoration: none;
  transition: color 160ms var(--de-ease);
}
html[lang="de"] body .site-footer a:not(.footer-action):hover { color: var(--de-green-dark); }
html[lang="de"] body .footer-action { margin-top: 14px; min-height: 40px; padding: 0 18px; font-size: 13px; }
.footer-bottom {
  padding-top: 22px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  font-size: 12.5px;
  color: var(--de-muted);
}
.footer-bottom-links { display: flex; align-items: center; gap: 20px; flex-wrap: wrap; }
html[lang="de"] body .language-footer { color: var(--de-green-dark); font-weight: 600; }

/* ==================== RESPONSIVE ==================== */
@media (max-width: 1080px) {
  .hero { grid-template-columns: 1fr; }
  .service-row,
  .service-row--reverse { grid-template-columns: 1fr; }
  .service-row--reverse .service-row__visual,
  .service-row--reverse .service-row__copy { order: initial; }
  .preflight-layout { grid-template-columns: 1fr; }
  .ppwr-layout { grid-template-columns: 1fr; }
  .package-row { grid-template-columns: 1fr; }
  .footer-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@media (max-width: 920px) {
  .primary-nav, .header-actions .nav-cta { display: none; }
  .menu-toggle { display: inline-flex; }
  .header-inner { min-height: 64px; height: 64px; }
  .timeline { grid-template-columns: 1fr; gap: 28px; }
  .timeline::before {
    top: 28px;
    bottom: 28px;
    left: 28px;
    right: auto;
    width: 1px;
    height: auto;
  }
}
@media (max-width: 720px) {
  .wrap { width: min(100% - 32px, 1320px); }
  .dieline-stage,
  .plates-stage,
  .label-stage,
  .sheet-dieline-zone { grid-template-columns: 1fr; }
  .dtf-strip { grid-template-columns: 1fr; }
  .spec-rows li { grid-template-columns: 1fr; gap: 6px; }
  .footer-grid { grid-template-columns: 1fr 1fr; gap: 26px 20px; }
  .footer-brand { grid-column: 1 / -1; }
  .closing-actions, .hero-actions { width: 100%; }
  .closing-actions a, .hero-actions a { flex: 1 1 auto; }
}
@media (max-width: 480px) {
  .footer-grid { grid-template-columns: 1fr; }
  .brand img { width: 156px; }
}
@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
  *, *::before, *::after { transition: none !important; animation: none !important; }
}
`;
