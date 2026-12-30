import { SITE_ORIGIN } from '../data';
import { escapeHtml, safeJsonLd } from '../Layout';

export interface GermanNavService {
  label: string;
  subtitle: string;
  href: string;
  orderServiceParam: string;
}

export const GERMAN_SERVICES_NAV: GermanNavService[] = [
  {
    label: 'Verpackungsdruckvorstufe & Stanzkonturen',
    subtitle: 'AI-Stanzkontur, Faltschachteln, PDF/X-4 und Veredelung',
    href: '/de/leistungen/verpackungsdruckvorstufe/',
    orderServiceParam: 'packaging-dielines',
  },
  {
    label: 'Logo & Grafik vektorisieren',
    subtitle: 'Manuelle Vektorisierung als AI, EPS und SVG',
    href: '/de/leistungen/manuelle-vektorisierung/',
    orderServiceParam: 'manual-vector-tracing',
  },
  {
    label: 'Farbseparation Sieb- & Offsetdruck',
    subtitle: 'Pantone-Vollton, FOGRA51 und Weißunterdruck',
    href: '/de/leistungen/farbseparation/',
    orderServiceParam: 'color-separations',
  },
  {
    label: 'Textildruck & DTF-Druckdaten',
    subtitle: '300-dpi-PNG, DTF-Druckbogen und Rapportmuster',
    href: '/de/leistungen/textildruck-artwork/',
    orderServiceParam: 'apparel-artwork',
  },
  {
    label: 'POD-Druckvorstufe',
    subtitle: 'Druckdateien für Etsy, Shopify, Printify und Printful',
    href: '/de/leistungen/pod-druckvorstufe/',
    orderServiceParam: 'pod-prepress-vector-design',
  },
];

export interface GermanDocumentProps {
  seoTitle: string;
  seoDescription: string;
  canonicalPath: string;
  enEquivalentPath?: string;
  deAlternatePath?: string;
  ogImage?: string;
  ogImageAlt: string;
  jsonLd: unknown;
  mainHtml: string;
  currentPath: string;
  includePackagesScript?: boolean;
  preloadImage?: { href: string; type?: string };
}

function renderGermanHeader(currentPath: string): string {
  const isServicesActive =
    currentPath === '/de/leistungen/' ||
    GERMAN_SERVICES_NAV.some((item) => item.href === currentPath);
  const isPackages = currentPath === '/de/pakete';
  const dropdownItems = GERMAN_SERVICES_NAV.map(
    (item) => `<a role="menuitem" href="${escapeHtml(item.href)}"${
      currentPath === item.href ? ' aria-current="page"' : ''
    }>
            <span class="nav-dd-title">${escapeHtml(item.label)}</span>
            <span class="nav-dd-sub">${escapeHtml(item.subtitle)}</span>
          </a>`
  ).join('\n          ');

  const mobileItems = GERMAN_SERVICES_NAV.map(
    (item) => `<a href="${escapeHtml(item.href)}"${
      currentPath === item.href ? ' aria-current="page"' : ''
    }>${escapeHtml(item.label)}</a>`
  ).join('\n        ');

  return `<header class="site-header">
  <div class="wrap header-inner">
    <a class="brand" href="/de/" aria-label="Press Ready Art Startseite">
      <img class="pra-site-logo" src="/assets/brand/Art%20Logo.svg" alt="Press Ready Art Logo — B2B-Druckvorstufe und Vektor-Artwork" width="196" height="52" decoding="async">
    </a>

    <nav class="primary-nav" aria-label="Hauptnavigation">
      <div class="nav-dropdown" data-de-dropdown>
        <button type="button" class="nav-dropdown-btn" id="deServicesBtn" aria-haspopup="true" aria-expanded="false" aria-controls="deServicesMenu"${
          isServicesActive ? ' style="color:#168C54"' : ''
        }>
          <span>Leistungen</span>
          <svg class="nav-chevron" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M2.5 4.5L6 8L9.5 4.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
        <div class="nav-dropdown-menu" id="deServicesMenu" role="menu" aria-labelledby="deServicesBtn" hidden>
          <a role="menuitem" href="/de/leistungen/"${currentPath === '/de/leistungen/' ? ' aria-current="page"' : ''}>
            <span class="nav-dd-title">Alle Leistungen im Überblick</span>
            <span class="nav-dd-sub">Unsere fünf Fachbereiche für die Druckvorstufe</span>
          </a>
          <div class="nav-dropdown-divider" role="separator"></div>
          ${dropdownItems}
          <div class="nav-dropdown-divider" role="separator"></div>
          <a role="menuitem" href="/de/#etiketten-adaption">
            <span class="nav-dd-title">Mehrsprachige Etiketten-Adaption</span>
            <span class="nav-dd-sub">DE, FR, IT, EN auf Basis Ihrer Master-Vorlage</span>
          </a>
        </div>
      </div>
      <a href="/de/#dateipruefung">Dateiprüfung</a>
      <a href="/de/#ablauf">Ablauf</a>
      <a href="/de/pakete"${isPackages ? ' aria-current="page"' : ''}>Pakete</a>
      <a href="/de/#faq">FAQ</a>
      <a href="/blog">Blog</a>
    </nav>

    <div class="header-actions">
      <a class="nav-cta" href="/#order-form">Jetzt bestellen</a>
      <button class="menu-toggle" id="mobileMenuBtn" type="button" aria-label="Navigation öffnen" aria-expanded="false" aria-controls="mobileMenu">☰</button>
    </div>
  </div>

  <div class="mobile-menu" id="mobileMenu">
    <nav class="wrap mobile-nav" aria-label="Mobile Navigation">
      <button type="button" class="mobile-submenu-toggle" id="mobileServicesBtn" aria-expanded="false" aria-controls="mobileServicesSubmenu">
        <span>Leistungen</span>
        <span aria-hidden="true">+</span>
      </button>
      <div class="mobile-submenu" id="mobileServicesSubmenu" hidden>
        <a href="/de/leistungen/">Alle Leistungen</a>
        ${mobileItems}
        <a href="/de/#etiketten-adaption">Mehrsprachige Etiketten-Adaption</a>
      </div>
      <a href="/de/#dateipruefung">Dateiprüfung</a>
      <a href="/de/#ablauf">Ablauf</a>
      <a href="/de/pakete">Pakete</a>
      <a href="/de/#faq">FAQ</a>
      <a href="/blog">Blog</a>
      <a class="nav-cta" href="/#order-form">Jetzt bestellen</a>
    </nav>
  </div>
</header>`;
}

function renderGermanFooter(enEquivalentPath?: string): string {
  const enHref = enEquivalentPath || '/';
  return `<footer class="site-footer">
  <div class="wrap">
    <div class="footer-grid">
      <div class="footer-brand">
        <a href="/de/" aria-label="Press Ready Art Startseite">
          <img src="/assets/brand/Art%20Logo.svg" alt="Press Ready Art — Studio für Druckvorstufe, Reinzeichnung und Vektorisierung" width="188" height="50" loading="lazy" decoding="async">
        </a>
        <p>Spezialisiertes Studio für Druckvorstufe, Reinzeichnung und Vektorisierung.</p>
        <p class="muted">Remote-Zusammenarbeit für Druckereien, Agenturen und Marken im DACH-Raum.</p>
      </div>
      <div class="footer-col">
        <h2>Leistungen</h2>
        <ul>
          <li><a href="/de/leistungen/">Alle Leistungen</a></li>
          <li><a href="/de/leistungen/verpackungsdruckvorstufe/">Verpackungsdruckvorstufe &amp; Stanzkonturen</a></li>
          <li><a href="/de/leistungen/manuelle-vektorisierung/">Logo &amp; Grafik vektorisieren</a></li>
          <li><a href="/de/leistungen/farbseparation/">Farbseparation Sieb- &amp; Offsetdruck</a></li>
          <li><a href="/de/leistungen/textildruck-artwork/">Textildruck &amp; DTF-Druckdaten</a></li>
          <li><a href="/de/leistungen/pod-druckvorstufe/">POD-Druckvorstufe</a></li>
          <li><a href="/de/#etiketten-adaption">Mehrsprachige Etiketten-Adaption</a></li>
        </ul>
      </div>
      <div class="footer-col">
        <h2>Arbeitsweise</h2>
        <ul>
          <li>Aufbereitung nach Ihren Druckereivorgaben</li>
          <li>Technische Prüfung vor der Übergabe</li>
          <li>Vertrauliche Bearbeitung auf Anfrage</li>
          <li>Offene Abstimmung vor Produktionsstart</li>
        </ul>
      </div>
      <div class="footer-col">
        <h2>Übersicht</h2>
        <ul>
          <li><a href="/de/">Startseite</a></li>
          <li><a href="/de/leistungen/">Leistungen</a></li>
          <li><a href="/de/pakete">Monatspakete</a></li>
          <li><a href="/de/#dateipruefung">Dateiprüfung</a></li>
          <li><a href="/de/#ppwr">PPWR-Hinweis</a></li>
          <li><a href="/de/#faq">Häufige Fragen</a></li>
          <li><a href="/blog">Fachblog (EN)</a></li>
          <li><a href="/contact">Kontakt (EN)</a></li>
        </ul>
      </div>
      <div class="footer-col">
        <h2>Auftrag starten</h2>
        <p>Dateien und Vorgaben übermitteln. Das Auftragsformular ist aktuell auf Englisch; Angaben können Sie auf Deutsch eintragen.</p>
        <a class="footer-action" href="/#order-form">Jetzt bestellen</a>
      </div>
    </div>
    <div class="footer-bottom">
      <p>&copy; 2026 Press Ready Art. Alle Rechte vorbehalten.</p>
      <div class="footer-bottom-links">
        <a href="/privacy-policy">Datenschutz</a>
        <a href="/terms-of-service">Nutzungsbedingungen</a>
        <a class="language-footer" href="${escapeHtml(enHref)}" lang="en" hreflang="en" aria-label="Zur englischen Version wechseln">English</a>
        <a href="#top">Nach oben</a>
      </div>
    </div>
  </div>
</footer>`;
}

const GERMAN_INTERACTIVE_JS = `
(function () {
  /* Leistungen-Dropdown */
  var ddWrap = document.querySelector('[data-de-dropdown]');
  var ddBtn = document.getElementById('deServicesBtn');
  var ddMenu = document.getElementById('deServicesMenu');
  if (ddWrap && ddBtn && ddMenu) {
    function setDropdown(open) {
      ddBtn.setAttribute('aria-expanded', String(open));
      if (open) ddMenu.removeAttribute('hidden');
      else ddMenu.setAttribute('hidden', '');
    }
    ddBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      setDropdown(ddBtn.getAttribute('aria-expanded') !== 'true');
    });
    document.addEventListener('click', function (e) {
      if (!ddWrap.contains(e.target)) setDropdown(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') setDropdown(false);
    });
    ddMenu.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', function () { setDropdown(false); });
    });
  }

  /* Mobile Navigation */
  var mobileBtn = document.getElementById('mobileMenuBtn');
  var mobileMenu = document.getElementById('mobileMenu');
  if (mobileBtn && mobileMenu) {
    mobileBtn.addEventListener('click', function () {
      var open = mobileMenu.classList.toggle('open');
      mobileBtn.setAttribute('aria-expanded', String(open));
      mobileBtn.setAttribute('aria-label', open ? 'Navigation schließen' : 'Navigation öffnen');
      mobileBtn.textContent = open ? '×' : '☰';
    });
    mobileMenu.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', function () {
        mobileMenu.classList.remove('open');
        mobileBtn.setAttribute('aria-expanded', 'false');
        mobileBtn.setAttribute('aria-label', 'Navigation öffnen');
        mobileBtn.textContent = '☰';
      });
    });
  }

  var mobileSubBtn = document.getElementById('mobileServicesBtn');
  var mobileSubMenu = document.getElementById('mobileServicesSubmenu');
  if (mobileSubBtn && mobileSubMenu) {
    mobileSubBtn.addEventListener('click', function () {
      var isExpanded = mobileSubBtn.getAttribute('aria-expanded') === 'true';
      mobileSubBtn.setAttribute('aria-expanded', String(!isExpanded));
      if (isExpanded) mobileSubMenu.setAttribute('hidden', '');
      else mobileSubMenu.removeAttribute('hidden');
      var sym = mobileSubBtn.querySelector('span[aria-hidden="true"]');
      if (sym) sym.textContent = isExpanded ? '+' : '−';
    });
  }

  /* Vorher/Nachher-Slider */
  document.querySelectorAll('[data-de-compare]').forEach(function (container) {
    var range = container.querySelector('.de-compare__range');
    if (!range) return;
    function update(val) {
      var num = Math.max(5, Math.min(95, Number(val) || 50));
      container.style.setProperty('--compare-pos', num + '%');
    }
    range.addEventListener('input', function (e) {
      update(e.target.value);
    });
    update(range.value);
  });

  /* Druckbogen-Hotspots */
  var pins = document.querySelectorAll('[data-hotspot-pin]');
  var items = document.querySelectorAll('[data-hotspot-item]');
  function activateHotspot(id) {
    pins.forEach(function (pin) {
      var active = pin.getAttribute('data-hotspot-pin') === id;
      pin.classList.toggle('is-active', active);
      pin.setAttribute('aria-pressed', String(active));
    });
    items.forEach(function (item) {
      item.classList.toggle('is-active', item.getAttribute('data-hotspot-item') === id);
    });
  }
  pins.forEach(function (pin) {
    pin.addEventListener('click', function () {
      activateHotspot(pin.getAttribute('data-hotspot-pin'));
    });
  });
  items.forEach(function (item) {
    var btn = item.querySelector('button');
    if (btn) {
      btn.addEventListener('click', function () {
        activateHotspot(item.getAttribute('data-hotspot-item'));
      });
    }
  });
})();
`;

const GERMAN_PACKAGES_JS = `
(function () {
  var billingButtons = document.querySelectorAll('[data-de-billing]');
  var rows = document.querySelectorAll('[data-de-package-row]');
  var summaryTitle = document.getElementById('deCalcSummaryTitle');
  var summaryNote = document.getElementById('deCalcSummaryNote');
  var waBtn = document.getElementById('deCalcWhatsApp');
  var clearBtn = document.getElementById('deCalcClear');
  var billing = 'monthly';

  function formatUsd(amount) {
    return '$' + Math.round(amount).toLocaleString('de-DE');
  }

  function recalc() {
    var totalMin = 0;
    var totalMax = 0;
    var selectedNames = [];
    var factor = billing === 'bimonthly' ? 0.8 : 1;

    rows.forEach(function (row) {
      var baseMin = Number(row.getAttribute('data-base-min')) || 0;
      var baseMax = Number(row.getAttribute('data-base-max')) || 0;
      var minMonthly = Number(row.getAttribute('data-min-monthly')) || 0;
      var checks = row.querySelectorAll('input[type="checkbox"]:checked');
      var rowMin = 0;
      var rowMax = 0;

      if (checks.length > 0) {
        rowMin = baseMin;
        rowMax = baseMax;
        checks.forEach(function (ch) {
          rowMin += Number(ch.getAttribute('data-add-min')) || 0;
          rowMax += Number(ch.getAttribute('data-add-max')) || 0;
          selectedNames.push(ch.getAttribute('data-name') || '');
        });
        rowMin = Math.max(rowMin, minMonthly);
        rowMax = Math.max(rowMax, rowMin);
        totalMin += rowMin;
        totalMax += rowMax;
      }

      var priceEl = row.querySelector('[data-de-row-price]');
      if (priceEl) {
        var displayFrom = Math.round(minMonthly * factor);
        if (checks.length > 0) {
          var adjMin = Math.round(rowMin * factor);
          var adjMax = Math.round(rowMax * factor);
          priceEl.innerHTML = formatUsd(adjMin) + ' – ' + formatUsd(adjMax) + ' <small>/ Monat</small>';
        } else {
          priceEl.innerHTML = 'ab ' + formatUsd(displayFrom) + ' <small>/ Monat</small>';
        }
      }
    });

    var cycleLabel = billing === 'bimonthly' ? '2-Monats-Abrechnung (20 % Rabatt)' : 'Monatliche Abrechnung';
    if (selectedNames.length === 0) {
      if (summaryTitle) summaryTitle.textContent = 'Noch keine Leistungen ausgewählt';
      if (summaryNote) summaryNote.textContent = 'Wählen Sie oben gewünschte Bausteine für eine unverbindliche Orientierung.';
      if (waBtn) waBtn.href = 'https://api.whatsapp.com/send?phone=923100666795&text=' + encodeURIComponent('Hallo Press Ready Art, ich interessiere mich für ein Monatspaket (' + cycleLabel + ').');
    } else {
      var adjTotalMin = Math.round(totalMin * factor);
      var adjTotalMax = Math.round(totalMax * factor);
      if (summaryTitle) summaryTitle.textContent = 'Geschätzter Richtwert: ' + formatUsd(adjTotalMin) + ' – ' + formatUsd(adjTotalMax) + ' / Monat';
      if (summaryNote) summaryNote.textContent = selectedNames.length + ' Positionen · ' + cycleLabel + ' · Verbindliches Angebot nach Umfangsprüfung.';
      if (waBtn) {
        var msg = 'Hallo Press Ready Art, ich möchte folgendes Monatspaket anfragen (' + cycleLabel + '): ' + selectedNames.join(', ') + '. Geschätzt: ' + formatUsd(adjTotalMin) + ' – ' + formatUsd(adjTotalMax) + '/Monat.';
        waBtn.href = 'https://api.whatsapp.com/send?phone=923100666795&text=' + encodeURIComponent(msg);
      }
    }
  }

  billingButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      billing = btn.getAttribute('data-de-billing') === 'bimonthly' ? 'bimonthly' : 'monthly';
      billingButtons.forEach(function (b) {
        var active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      recalc();
    });
  });

  rows.forEach(function (row) {
    row.querySelectorAll('input[type="checkbox"]').forEach(function (ch) {
      ch.addEventListener('change', recalc);
    });
  });

  if (clearBtn) {
    clearBtn.addEventListener('click', function () {
      rows.forEach(function (row) {
        row.querySelectorAll('input[type="checkbox"]').forEach(function (ch) { ch.checked = false; });
      });
      recalc();
    });
  }

  recalc();
})();
`;

export function renderGermanDocument(props: GermanDocumentProps): string {
  const canonicalUrl = `${SITE_ORIGIN}${props.canonicalPath}`;
  const ogImage = props.ogImage || `${SITE_ORIGIN}/assets/brand/vector-engineering.webp`;

  const hreflangTags: string[] = [];
  if (props.enEquivalentPath && props.deAlternatePath) {
    const deUrl = `${SITE_ORIGIN}${props.deAlternatePath}`;
    const enUrl = `${SITE_ORIGIN}${props.enEquivalentPath}`;
    hreflangTags.push(`<link rel="alternate" hreflang="de" href="${escapeHtml(deUrl)}" />`);
    hreflangTags.push(`<link rel="alternate" hreflang="en" href="${escapeHtml(enUrl)}" />`);
    hreflangTags.push(`<link rel="alternate" hreflang="x-default" href="${escapeHtml(enUrl)}" />`);
  }

  return `<!DOCTYPE html>
<html lang="de" id="top" data-pra-public="true">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(props.seoTitle)}</title>
  <meta name="description" content="${escapeHtml(props.seoDescription)}" />
  <meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1" />
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
  ${hreflangTags.join('\n  ')}
  <meta name="theme-color" content="#FFFFFF" />
  <meta property="og:site_name" content="Press Ready Art" />
  <meta property="og:type" content="website" />
  <meta property="og:locale" content="de_DE" />
  <meta property="og:title" content="${escapeHtml(props.seoTitle)}" />
  <meta property="og:description" content="${escapeHtml(props.seoDescription)}" />
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
  <meta property="og:image" content="${escapeHtml(ogImage)}" />
  <meta property="og:image:alt" content="${escapeHtml(props.ogImageAlt)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(props.seoTitle)}" />
  <meta name="twitter:description" content="${escapeHtml(props.seoDescription)}" />
  <meta name="twitter:image" content="${escapeHtml(ogImage)}" />
  <link rel="icon" type="image/png" sizes="48x48" href="/favicon-48x48.png" />
  <link rel="icon" type="image/png" sizes="192x192" href="/favicon.png" />
  <link rel="shortcut icon" href="/favicon.ico" />
  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet" media="print" onload="this.media='all'" />
  <noscript><link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet" /></noscript>
  <link rel="stylesheet" href="/de-styles.css" />
  ${props.preloadImage ? `<link rel="preload" as="image" href="${escapeHtml(props.preloadImage.href)}"${props.preloadImage.type ? ` type="${escapeHtml(props.preloadImage.type)}"` : ''} fetchpriority="high" />` : ''}
  <script type="application/ld+json">
${safeJsonLd(props.jsonLd)}
  </script>
</head>
<body>
  <a href="#main-content" class="sr-only">Zum Hauptinhalt springen</a>
${renderGermanHeader(props.currentPath)}
  <main id="main-content">
${props.mainHtml}
  </main>
${renderGermanFooter(props.enEquivalentPath)}
  <script src="/de-site.js" defer></script>
${props.includePackagesScript ? '  <script src="/de-packages.js" defer></script>' : ''}
</body>
</html>
`;
}
