import { SITE_ORIGIN } from '../data';
import { escapeHtml } from '../Layout';
import { renderGermanDocument } from './layout';
import {
  renderBeforeAfterHeroByService,
  renderColorSeparationVisual,
  renderLabelAdaptationVisual,
  renderPackagingDielineVisual,
  renderPodFormatsVisual,
  renderPreflightHotspotGraphic,
  renderTextileDtfVisual,
  renderVectorCompareSlider,
  renderWorkflowStepIcon,
} from './visuals';

interface FaqItem {
  question: string;
  answer: string;
}

const HOME_FAQS: FaqItem[] = [
  {
    question: 'Arbeiten Sie mit Druckereien und Verpackungsherstellern in Deutschland?',
    answer:
      'Ja. Wir unterstützen Druckereien, Verpackungshersteller, Siebdruckbetriebe, DTF-Dienstleister und Designagenturen vollständig remote. Alle Druckdaten werden exakt nach den von Ihnen bereitgestellten Produktionsvorgaben aufgebaut und technisch geprüft.',
  },
  {
    question: 'Welche Druckvorstufen-Leistungen kann ich auslagern?',
    answer:
      'Je nach Bedarf übernehmen wir Verpackungsdruckvorstufe und Stanzkonturen, manuelle Vektorisierung, CMYK- und Pantone-Farbseparationen, Siebdruck- und DTF-Druckdaten sowie mehrsprachige Etiketten-Adaptionen. Einzelaufträge und laufende Monatspakete sind gleichermaßen möglich.',
  },
  {
    question: 'Welche Dateiformate liefern Sie?',
    answer:
      'Sie erhalten die jeweils vereinbarten offenen Quelldaten als AI, EPS oder SVG sowie produktionsfertige PDF/X-1a- oder PDF/X-4-Dateien. Für Textildruck, DTF und Web liefern wir zudem hochauflösende transparente 300-dpi-PNG-Dateien.',
  },
  {
    question: 'Übernehmen Sie auch den eigentlichen Druck und die finale Druckfreigabe?',
    answer:
      'Nein. Press Ready Art übernimmt ausschließlich die technische Artwork-Aufbereitung, Reinzeichnung und Druckvorstufe. Der physische Proof, die rechtliche Inhaltsprüfung und die finale Druckfreigabe erfolgen durch Ihren Betrieb oder die ausführende Druckerei.',
  },
  {
    question: 'Kann ich meine technischen Anforderungen auf Deutsch übermitteln?',
    answer:
      'Ja. Das Online-Auftragsformular ist derzeit auf Englisch gehalten, damit internationale Kunden es einheitlich nutzen können. Ihre technischen Vorgaben, Druckereispezifikationen und Korrekturhinweise können Sie dort jedoch jederzeit auf Deutsch eintragen.',
  },
];

const WORKFLOW_STEPS: Array<{ step: 1 | 2 | 3 | 4; num: string; title: string; body: string }> = [
  {
    step: 1,
    num: '01',
    title: 'Dateien und Vorgaben senden',
    body: 'Übermitteln Sie Ihre Ausgangsdatei, das Druckverfahren, das Endformat sowie die vorhandenen Spezifikationen Ihrer Druckerei.',
  },
  {
    step: 2,
    num: '02',
    title: 'Umfang abstimmen',
    body: 'Wir prüfen die Unterlagen, klären offene technische Punkte und bestätigen Preis sowie Lieferumfang vor dem Produktionsstart.',
  },
  {
    step: 3,
    num: '03',
    title: 'Artwork aufbereiten',
    body: 'Stanzkonturen, Vektorpfade, Farbseparationen oder Textildruckdaten werden manuell umgesetzt und technisch gegengeprüft.',
  },
  {
    step: 4,
    num: '04',
    title: 'Produktionsdateien übergeben',
    body: 'Sie erhalten alle vereinbarten offenen und druckfertigen Dateien zur eigenen Kontrolle und Weitergabe an Ihre Druckerei.',
  },
];

function renderWorkflowTimeline(custom?: Array<{ title: string; body: string }>): string {
  const steps = custom ? WORKFLOW_STEPS.map((s, i) => ({ ...s, ...custom[i] })) : WORKFLOW_STEPS;
  const items = steps.map(
    (s) => `      <li class="timeline-step">
        <div class="timeline-head">
          <div class="timeline-icon">${renderWorkflowStepIcon(s.step)}</div>
          <span class="timeline-num">Schritt ${s.num}</span>
        </div>
        <h3>${escapeHtml(s.title)}</h3>
        <p>${escapeHtml(s.body)}</p>
      </li>`
  ).join('\n');

  return `<ol class="timeline">\n${items}\n    </ol>`;
}

function renderVisibleFaqList(faqs: FaqItem[]): string {
  const items = faqs
    .map(
      (f) => `      <div class="faq-entry">
        <dt>${escapeHtml(f.question)}</dt>
        <dd>${escapeHtml(f.answer)}</dd>
      </div>`
    )
    .join('\n');

  return `<dl class="faq-list">\n${items}\n    </dl>`;
}

export function renderDeHomePageHtml(): string {
  const seoTitle = 'Druckvorstufe & Reinzeichnung auslagern | Press Ready Art';
  const seoDescription =
    'Reinzeichnung, Stanzkonturen, Vektorisierung und Farbseparation für Druckereien, Agenturen und Marken. Druckfertige Daten nach Ihren Vorgaben.';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${SITE_ORIGIN}/#website`,
        url: `${SITE_ORIGIN}/`,
        name: 'Press Ready Art',
        publisher: { '@id': `${SITE_ORIGIN}/#organization` },
      },
      {
        '@type': 'WebPage',
        '@id': `${SITE_ORIGIN}/de/#webpage`,
        url: `${SITE_ORIGIN}/de/`,
        name: seoTitle,
        description: seoDescription,
        inLanguage: 'de-DE',
        isPartOf: { '@id': `${SITE_ORIGIN}/#website` },
        publisher: { '@id': `${SITE_ORIGIN}/#organization` },
        mainEntity: { '@id': `${SITE_ORIGIN}/de/#service` },
      },
      {
        '@type': 'Service',
        '@id': `${SITE_ORIGIN}/de/#service`,
        name: 'Druckvorstufe und Reinzeichnung für den deutschen Druck',
        description: seoDescription,
        provider: { '@id': `${SITE_ORIGIN}/#organization` },
        areaServed: [
          { '@type': 'Country', name: 'Deutschland' },
          { '@type': 'Country', name: 'Österreich' },
          { '@type': 'Country', name: 'Schweiz' },
        ],
        url: `${SITE_ORIGIN}/de/`,
        serviceType: [
          'Verpackungsdesign und Stanzkonturen',
          'Manuelle Vektorisierung',
          'Farbseparation für Sieb- und Offsetdruck',
          'Textildruck und DTF-Druckdaten',
          'POD-Druckvorstufe',
          'Mehrsprachige Etiketten-Adaption',
        ],
      },
      {
        '@type': 'FAQPage',
        '@id': `${SITE_ORIGIN}/de/#faq`,
        mainEntity: HOME_FAQS.map((f) => ({
          '@type': 'Question',
          name: f.question,
          acceptedAnswer: { '@type': 'Answer', text: f.answer },
        })),
      },
    ],
  };

  const mainHtml = `  <!-- 1. HERO (beibehaltenes Layout und Bild) -->
  <section class="hero-band" aria-labelledby="hero-heading">
    <div class="wrap">
      <div class="hero">
        <div class="hero-copy">
          <h1 id="hero-heading">Druckvorstufe und Reinzeichnung für den deutschen Druck</h1>
          <p class="lead">Wir bereiten Ihre Daten druckfertig auf: exakte Stanzkonturen, saubere Vektoren und kontrollierte Farben nach den Vorgaben Ihrer Druckerei.</p>
          <div class="hero-actions">
            <a class="btn-primary" href="/#order-form">Jetzt bestellen</a>
            <a class="btn-secondary" href="/de/pakete">Monatsplan starten</a>
          </div>
          <div class="hero-meta-line">
            <strong>PSO Coated v3 / FOGRA51</strong>
            <span aria-hidden="true">·</span>
            <span>PDF/X-1a &amp; PDF/X-4</span>
            <span aria-hidden="true">·</span>
            <span>Aufbereitung nach Ihren Druckereivorgaben</span>
          </div>
        </div>
        <div class="hero-media">
          <div class="hero-media-frame">
            <svg viewBox="0 0 800 600" role="img" aria-label="Druckvorstufe, Stanzkonturen, Farbseparation und manuelle Vektorisierung für den deutschen Druck" style="width:100%;height:auto;display:block;background:#F3F7F5">
              <rect width="800" height="600" fill="#F3F7F5"/>
              <rect x="44" y="44" width="712" height="512" rx="18" fill="#FFFFFF" stroke="#D2DFD8" stroke-width="2"/>
              <rect x="44" y="44" width="712" height="58" rx="18" fill="#18221D"/>
              <rect x="44" y="84" width="712" height="18" fill="#18221D"/>
              <text x="76" y="80" fill="#25C079" font-family="Plus Jakarta Sans, sans-serif" font-size="14" font-weight="800" letter-spacing="1.4">DRUCKVORSTUFE · PDF/X-4 · FOGRA51</text>
              <g transform="translate(76,134)">
                <rect width="308" height="226" rx="12" fill="#F7FAF8" stroke="#CFE0D6" stroke-width="2"/>
                <text x="20" y="34" fill="#168C54" font-family="Plus Jakarta Sans, sans-serif" font-size="12" font-weight="800">CAD-STANZKONTUR (1:1)</text>
                <polygon points="34,96 58,82 58,176 34,162" fill="#FFFFFF" stroke="#D93850" stroke-width="2"/>
                <rect x="58" y="82" width="66" height="94" fill="#FFFFFF" stroke="#D93850" stroke-width="2"/>
                <rect x="124" y="82" width="66" height="94" fill="#EAF8F0" stroke="#D93850" stroke-width="2"/>
                <rect x="190" y="82" width="66" height="94" fill="#FFFFFF" stroke="#D93850" stroke-width="2"/>
                <line x1="58" y1="82" x2="58" y2="176" stroke="#1D6FD8" stroke-width="2" stroke-dasharray="5 3"/>
                <line x1="124" y1="82" x2="124" y2="176" stroke="#1D6FD8" stroke-width="2" stroke-dasharray="5 3"/>
                <line x1="190" y1="82" x2="190" y2="176" stroke="#1D6FD8" stroke-width="2" stroke-dasharray="5 3"/>
                <text x="20" y="206" fill="#4B5563" font-family="Plus Jakarta Sans, sans-serif" font-size="11" font-weight="600">Cut · Crease · 3 mm Beschnitt</text>
              </g>
              <g transform="translate(412,134)">
                <rect width="308" height="226" rx="12" fill="#F7FAF8" stroke="#CFE0D6" stroke-width="2"/>
                <text x="20" y="34" fill="#168C54" font-family="Plus Jakarta Sans, sans-serif" font-size="12" font-weight="800">MANUELLE VEKTORISIERUNG</text>
                <path d="M52,162 C98,64 206,64 256,162" fill="none" stroke="#18221D" stroke-width="5" stroke-linecap="round"/>
                <line x1="52" y1="162" x2="108" y2="92" stroke="#25C079" stroke-width="2"/>
                <line x1="256" y1="162" x2="200" y2="92" stroke="#25C079" stroke-width="2"/>
                <rect x="46" y="156" width="12" height="12" fill="#FFFFFF" stroke="#168C54" stroke-width="2.5"/>
                <rect x="250" y="156" width="12" height="12" fill="#FFFFFF" stroke="#168C54" stroke-width="2.5"/>
                <circle cx="108" cy="92" r="5" fill="#25C079"/>
                <circle cx="200" cy="92" r="5" fill="#25C079"/>
                <text x="20" y="206" fill="#4B5563" font-family="Plus Jakarta Sans, sans-serif" font-size="11" font-weight="600">Saubere Bézier-Pfade · .AI / .EPS / .SVG</text>
              </g>
              <g transform="translate(76,386)">
                <rect width="644" height="132" rx="12" fill="#EAF8F0" stroke="#BFE4CE" stroke-width="2"/>
                <text x="28" y="40" fill="#168C54" font-family="Plus Jakarta Sans, sans-serif" font-size="12" font-weight="800">FARBSEPARATION &amp; CMYK-KONTROLLE</text>
                <g transform="translate(28,58)">
                  <rect width="108" height="48" rx="6" fill="#00AEEF"/><text x="54" y="30" text-anchor="middle" fill="#FFFFFF" font-family="Plus Jakarta Sans, sans-serif" font-size="13" font-weight="800">C · 15°</text>
                  <rect x="122" width="108" height="48" rx="6" fill="#EC008C"/><text x="176" y="30" text-anchor="middle" fill="#FFFFFF" font-family="Plus Jakarta Sans, sans-serif" font-size="13" font-weight="800">M · 75°</text>
                  <rect x="244" width="108" height="48" rx="6" fill="#F2C200"/><text x="298" y="30" text-anchor="middle" fill="#18221D" font-family="Plus Jakarta Sans, sans-serif" font-size="13" font-weight="800">Y · 0°</text>
                  <rect x="366" width="108" height="48" rx="6" fill="#18221D"/><text x="420" y="30" text-anchor="middle" fill="#FFFFFF" font-family="Plus Jakarta Sans, sans-serif" font-size="13" font-weight="800">K · 45°</text>
                  <rect x="488" width="100" height="48" rx="6" fill="#FFFFFF" stroke="#1DBF73" stroke-width="2"/><text x="538" y="30" text-anchor="middle" fill="#168C54" font-family="Plus Jakarta Sans, sans-serif" font-size="12" font-weight="800">PMS</text>
                </g>
              </g>
            </svg>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- 2. UNSERE LEISTUNGEN (5 abwechselnde Zeilen 60/40, kein Kartenraster) -->
  <section class="section" id="leistungen" aria-labelledby="leistungen-heading">
    <div class="wrap">
      <div class="section-head">
        <span class="kicker">Leistungsübersicht</span>
        <h2 id="leistungen-heading">Unsere Leistungen</h2>
        <p>Fünf klar getrennte Leistungen und eine Zusatzleistung für Druckereien, Verpackungshersteller, Agenturen und Marken im deutschsprachigen Raum.</p>
      </div>

      <div class="service-rows">
        <!-- a) Verpackungsdesign & Stanzkonturen -->
        <article class="service-row">
          <div class="service-row__visual">
            ${renderPackagingDielineVisual()}
          </div>
          <div class="service-row__copy">
            <span class="service-row__index">01 · Verpackung</span>
            <h3>Verpackungsdesign &amp; Stanzkonturen</h3>
            <p>Wir erstellen und prüfen flache CAD-Stanzkonturen für Faltschachteln, Beutel und Produktverpackungen inklusive getrennter Ebenen für Stanzlinie, Rilllinie und Beschnitt. Veredelungsformen wie Lack oder Prägung werden sauber als eigene Sonderfarbkanäle angelegt.</p>
            <ul class="service-row__deliverables" aria-label="Lieferumfang Verpackungsdesign">
              <li><span>AI-Stanzkontur</span><span class="del-note">offene Ebenen</span></li>
              <li><span>PDF/X-4</span><span class="del-note">druckfertig geprüft</span></li>
              <li><span>Lack- und Prägeformen</span><span class="del-note">Sonderfarben-Ebenen</span></li>
            </ul>
            <div class="service-row__actions">
              <a class="text-link" href="/de/leistungen/verpackungsdruckvorstufe/">Stanzkontur erstellen lassen &rarr;</a>
              <a class="btn-primary" href="/#order-form?service=packaging-dielines">Jetzt bestellen</a>
            </div>
          </div>
        </article>

        <!-- b) Logo & Grafik vektorisieren -->
        <article class="service-row service-row--reverse">
          <div class="service-row__visual">
            ${renderVectorCompareSlider(false)}
          </div>
          <div class="service-row__copy">
            <span class="service-row__index">02 · Vektorgrafik</span>
            <h3>Logo &amp; Grafik vektorisieren</h3>
            <p>Pixelige Logos, Scans und KI-Entwürfe zeichnen wir von Hand mit sauberen Bezier-Kurven und kontrollierten Ankerpunkten neu. So lassen sich Ihre Grafiken verlustfrei für Großformatdruck, Gravur, Folienschnitt und Verpackungen skalieren.</p>
            <ul class="service-row__deliverables" aria-label="Lieferumfang Vektorisierung">
              <li><span>AI</span><span class="del-note">editierbare Quelldatei</span></li>
              <li><span>EPS</span><span class="del-note">universeller Austausch</span></li>
              <li><span>SVG</span><span class="del-note">Web &amp; Schneideplotter</span></li>
            </ul>
            <div class="service-row__actions">
              <a class="text-link" href="/de/leistungen/manuelle-vektorisierung/">Logo vektorisieren lassen &rarr;</a>
              <a class="btn-primary" href="/#order-form?service=manual-vector-tracing">Jetzt bestellen</a>
            </div>
          </div>
        </article>

        <!-- c) Farbseparation für Sieb- und Offsetdruck -->
        <article class="service-row">
          <div class="service-row__visual">
            ${renderColorSeparationVisual()}
          </div>
          <div class="service-row__copy">
            <span class="service-row__index">03 · Farbe &amp; Platten</span>
            <h3>Farbseparation für Sieb- und Offsetdruck</h3>
            <p>Wir zerlegen Ihr Motiv in exakt steuerbare Farbauszüge für Siebdruck, Offsetdruck und Sonderfarben-Produktionen. RGB-Vorlagen werden nach Ihren Profilvorgaben konvertiert, inklusive sauberem Schwarzaufbau, Überfüllung und Weißunterdruck.</p>
            <ul class="service-row__deliverables" aria-label="Lieferumfang Farbseparation">
              <li><span>Pantone-Volltonfarben</span><span class="del-note">getrennte Kanäle</span></li>
              <li><span>CMYK (PSO Coated v3 / FOGRA51)</span><span class="del-note">profilgenau</span></li>
              <li><span>Weißunterdruck</span><span class="del-note">mit Unterfüllung</span></li>
            </ul>
            <div class="service-row__actions">
              <a class="text-link" href="/de/leistungen/farbseparation/">Farbseparation Siebdruck ansehen &rarr;</a>
              <a class="btn-primary" href="/#order-form?service=color-separations">Jetzt bestellen</a>
            </div>
          </div>
        </article>

        <!-- d) Textildruck & DTF -->
        <article class="service-row service-row--reverse">
          <div class="service-row__visual">
            ${renderTextileDtfVisual()}
          </div>
          <div class="service-row__copy">
            <span class="service-row__index">04 · Textil &amp; DTF</span>
            <h3>Textildruck &amp; DTF</h3>
            <p>Für Textilveredler, Workwear-Anbieter und Merchandise-Marken bereiten wir Motive sauber für DTF, DTG und Siebdruck auf. Halbtransparente Ränder werden entfernt, damit auf dunklen Textilien kein weißer Kleberand sichtbar bleibt.</p>
            <ul class="service-row__deliverables" aria-label="Lieferumfang Textildruck">
              <li><span>300-dpi-PNG</span><span class="del-note">freigestellt &amp; transparent</span></li>
              <li><span>DTF-Druckbogen</span><span class="del-note">platzsparend platziert</span></li>
              <li><span>Rapportmuster</span><span class="del-note">nahtlos kachelbar</span></li>
            </ul>
            <div class="service-row__actions">
              <a class="text-link" href="/de/leistungen/textildruck-artwork/">DTF Druckdaten erstellen &rarr;</a>
              <a class="btn-primary" href="/#order-form?service=apparel-artwork">Jetzt bestellen</a>
            </div>
          </div>
        </article>

        <!-- e) POD-Druckvorstufe -->
        <article class="service-row" id="pod">
          <div class="service-row__visual">
            ${renderPodFormatsVisual()}
          </div>
          <div class="service-row__copy">
            <span class="service-row__index">05 · Print-on-Demand</span>
            <h3>POD-Druckvorstufe</h3>
            <p>Für Etsy-, Shopify- und Marktplatz-Händler leiten wir aus einem Motiv passende Dateien für jedes Produktformat ab, abgestimmt auf die Vorlagen Ihres Anbieters.</p>
            <ul class="service-row__deliverables" aria-label="Lieferumfang POD-Druckvorstufe">
              <li><span>Shop-Dateien</span><span class="del-note">300 dpi</span></li>
              <li><span>Produktvarianten</span><span class="del-note">je Anbietervorlage</span></li>
              <li><span>Poster-Größensets</span><span class="del-note">passende Verhältnisse</span></li>
            </ul>
            <div class="service-row__actions">
              <a class="text-link" href="/de/leistungen/pod-druckvorstufe/">POD-Druckvorstufe ansehen &rarr;</a>
              <a class="btn-primary" href="/#order-form?service=pod-prepress-vector-design">Jetzt bestellen</a>
            </div>
          </div>
        </article>

        <!-- Zusatzleistung: Mehrsprachige Etiketten-Adaption -->
        <article class="service-row service-row--reverse" id="etiketten-adaption">
          <div class="service-row__visual">
            ${renderLabelAdaptationVisual()}
          </div>
          <div class="service-row__copy">
            <span class="service-row__index">Zusatzleistung</span>
            <h3>Mehrsprachige Etiketten-Adaption</h3>
            <p>Auf Basis Ihrer freigegebenen Master-Vorlage und Übersetzungstabelle übertragen wir Etiketten sauber in mehrere Sprachversionen wie DE, FR, IT und EN. Typografische Hierarchie, Sicherheitsabstände und die Ruhezone rund um den EAN-Code bleiben in jeder Variante konsistent.</p>
            <ul class="service-row__deliverables" aria-label="Lieferumfang Etiketten-Adaption">
              <li><span>Sprachversionen</span><span class="del-note">DE, FR, IT, EN</span></li>
              <li><span>EAN-Platzierung</span><span class="del-note">inkl. Ruhezone</span></li>
              <li><span>Druck-PDFs</span><span class="del-note">je SKU getrennt</span></li>
            </ul>
            <div class="service-row__actions">
              <a class="text-link" href="/de/leistungen/verpackungsdruckvorstufe/">Mehr zur Verpackungsdruckvorstufe &rarr;</a>
              <a class="btn-primary" href="/#order-form?service=packaging-dielines">Jetzt bestellen</a>
            </div>
          </div>
        </article>
      </div>
    </div>
  </section>

  <!-- 3. WAS WIR AN IHRER DATEI PRÜFEN -->
  <section class="section section--surface" id="dateipruefung" aria-labelledby="pruefung-heading">
    <div class="wrap">
      <div class="section-head">
        <span class="kicker">Technische Kontrolle</span>
        <h2 id="pruefung-heading">Was wir an Ihrer Datei prüfen</h2>
        <p>Wählen Sie einen nummerierten Punkt auf dem Druckbogen oder in der Liste, um die jeweilige Kontrolle in der Druckvorstufe einzusehen.</p>
      </div>
      ${renderPreflightHotspotGraphic()}
    </div>
  </section>

  <!-- 4. SO LÄUFT IHR AUFTRAG AB -->
  <section class="section" id="ablauf" aria-labelledby="ablauf-heading">
    <div class="wrap">
      <div class="section-head">
        <span class="kicker">Ablauf</span>
        <h2 id="ablauf-heading">So läuft Ihr Auftrag ab</h2>
        <p>Von Ihren Ausgangsdaten bis zur Übergabe der druckfertigen Dateien in vier nachvollziehbaren Schritten.</p>
      </div>
      ${renderWorkflowTimeline()}
    </div>
  </section>

  <!-- 5. PPWR -->
  <section class="section section--surface" id="ppwr" aria-labelledby="ppwr-heading">
    <div class="wrap">
      <div class="ppwr-layout">
        <div>
          <span class="kicker">Verpackungs-Artwork</span>
          <h2 id="ppwr-heading">PPWR: Ist Ihr Verpackungs-Artwork aktuell?</h2>
          <p class="ppwr-statement">Seit dem 12. August 2026 gilt die EU-Verpackungsverordnung (PPWR). Wir setzen Ihre vorgegebenen Pflichtangaben sauber im Layout um. Die rechtliche Prüfung bleibt bei Ihnen.</p>
          <div class="hero-actions">
            <a class="btn-primary" href="/#order-form?service=packaging-dielines">Jetzt bestellen</a>
            <a class="text-link" href="/de/leistungen/verpackungsdruckvorstufe/">Details zu Stanzkonturen &amp; Layouts &rarr;</a>
          </div>
        </div>
        <ul class="ppwr-points">
          <li>
            <strong>Pflichtangaben und Lesbarkeit</strong>
            <span>Klare Platzierung Ihrer freigegebenen Texte, Piktogramme und Kennzeichnungen mit sauberem Sicherheitsabstand.</span>
          </li>
          <li>
            <strong>Getrennte Sonderfarben-Ebenen</strong>
            <span>Hinweise, Stanzkonturen und Veredelungszonen werden so getrennt, dass spätere Änderungen schnell möglich sind.</span>
          </li>
          <li>
            <strong>Mehrsprachige Variantenpflege</strong>
            <span>Einheitliche Übertragung geänderter Pflichthinweise über Ihre deutschen und europäischen Sprachversionen hinweg.</span>
          </li>
        </ul>
      </div>
    </div>
  </section>

  <!-- 6. FAQ (alle 5 Fragen und Antworten sichtbar im HTML) -->
  <section class="section" id="faq" aria-labelledby="faq-heading">
    <div class="wrap">
      <div class="faq-wrap">
        <div class="section-head">
          <span class="kicker">Häufige Fragen</span>
          <h2 id="faq-heading">Häufig gestellte Fragen zur Druckvorstufe</h2>
        </div>
        ${renderVisibleFaqList(HOME_FAQS)}
      </div>
    </div>
  </section>

  <!-- 7. FINAL BANNER -->
  <section class="closing-band" aria-labelledby="closing-heading">
    <div class="wrap">
      <div class="closing">
        <div class="closing-copy">
          <h2 id="closing-heading">Stanzkontur oder Druckdaten offen?</h2>
          <p>Senden Sie uns Ihre Ausgangsdatei und die Vorgaben Ihrer Druckerei für eine technische Prüfung oder wählen Sie ein passendes Monatspaket für laufende Aufträge.</p>
        </div>
        <div class="closing-actions">
          <a class="btn-primary" href="/#order-form">Jetzt bestellen</a>
          <a class="btn-secondary" href="/de/pakete">Monatsplan starten</a>
        </div>
      </div>
    </div>
  </section>`;

  return renderGermanDocument({
    seoTitle,
    seoDescription,
    canonicalPath: '/de/',
    deAlternatePath: '/de/',
    enEquivalentPath: '/',
    ogImageAlt: 'Press Ready Art – Druckvorstufe und Reinzeichnung für den deutschen Druck',
    jsonLd,
    mainHtml,
    currentPath: '/de/',
    preloadImage: undefined,
  });
}

interface DeServiceConfig {
  slug: 'verpackungsdruckvorstufe' | 'manuelle-vektorisierung' | 'farbseparation' | 'textildruck-artwork' | 'pod-druckvorstufe';
  legacyPath?: string;
  workflowIntro: string;
  deliverablesIntro: string;
  requirementsIntro: string;
  closingTitle: string;
  closingText: string;
  steps: Array<{ title: string; body: string }>;
  enEquivalentPath: string;
  orderServiceParam: string;
  seoTitle: string;
  seoDescription: string;
  h1: string;
  lead: string;
  breadcrumbName: string;
  beforeCaption: string;
  afterCaption: string;
  deliverables: Array<{ name: string; detail: string }>;
  requirements: Array<{ label: string; detail: string }>;
  faqs: FaqItem[];
}

export const DE_SERVICE_CONFIGS: DeServiceConfig[] = [
  {
    slug: 'verpackungsdruckvorstufe',
    legacyPath: '/de/services/verpackungsdruckvorstufe',
    enEquivalentPath: '/services/custom-packaging-dieline-design',
    orderServiceParam: 'packaging-dielines',
    seoTitle: 'Stanzkontur erstellen lassen | Press Ready Art',
    seoDescription:
      'Stanzkontur erstellen lassen: präzise AI-Stanzkonturen, Rilllinien, 3 mm Beschnitt, Lack- und Prägeformen sowie PDF/X-4 für Faltschachteln und Etiketten.',
    h1: 'Stanzkontur erstellen lassen – präzise Verpackungsdruckvorstufe',
    lead: 'Wir konstruieren und prüfen flache CAD-Stanzkonturen für Faltschachteln, Umkartons, Beutel und Produktetiketten. Jede Ebene für Stanzlinie, Rilllinie, Klebelasche, Lack und Prägung wird exakt nach den Vorgaben Ihres Herstellers getrennt.',
    breadcrumbName: 'Verpackungsdruckvorstufe & Stanzkonturen',
    beforeCaption: 'Ungeprüftes Layout ohne getrennte Stanz- und Beschnittebenen',
    afterCaption: 'Saubere CAD-Stanzkontur mit Stanzlinie, Rilllinie und 3 mm Beschnitt',
    workflowIntro: 'Von den Maßen Ihrer Verpackung bis zur geprüften Stanzkontur.',
    deliverablesIntro: 'Stanzkontur, Druckdatei und Veredelungsebenen getrennt und eindeutig benannt.',
    requirementsIntro: 'Maße, Material und Vorgaben Ihres Verpackungsherstellers bestimmen den Aufbau.',
    closingTitle: 'Fehlt noch die passende Stanzkontur?',
    closingText: 'Senden Sie uns Maße, Material und die Vorgaben Ihres Herstellers.',
    steps: [
      { title: 'Maße und Material senden', body: 'Länge, Breite, Höhe, Materialstärke und vorhandene Herstellervorlagen übermitteln Sie mit Ihrem Auftrag.' },
      { title: 'Konstruktion abstimmen', body: 'Wir klären Verschlussart, Klebelaschen und Veredelungen und bestätigen Preis und Umfang.' },
      { title: 'Stanzkontur anlegen', body: 'Stanz-, Rill- und Perforationslinien entstehen auf eigenen Ebenen, das Artwork wird darauf ausgerichtet.' },
      { title: 'Daten prüfen lassen', body: 'Sie erhalten AI und PDF/X-4 zum Abgleich mit Ihrem Hersteller vor der Produktion.' },
    ],
    deliverables: [
      { name: 'AI-Stanzkontur', detail: 'Offene, editierbare Datei mit klar benannten Ebenen für Stanzlinie, Rilllinie, Perforation und Klebeflächen.' },
      { name: 'PDF/X-4', detail: 'Druckfertige Produktionsdatei mit korrektem 3 mm Beschnitt, eingebetteten oder konvertierten Schriften und Überdrucken-Einstellungen.' },
      { name: 'Lack- und Prägeformen', detail: 'Getrennte Sonderfarben-Ebenen für partielle Lackierung, Blindprägung oder Heißfolienprägung.' },
    ],
    requirements: [
      { label: 'Innen- oder Außenmaße', detail: 'Länge, Breite und Höhe in Millimetern sowie die gewünschte Karton- oder Materialstärke.' },
      { label: 'Vorhandene Stanzvorlage', detail: 'Falls Ihr Kartonagenhersteller bereits eine CAD-Stanzkontur geliefert hat, richten wir Ihr Artwork exakt darauf aus.' },
      { label: 'Druckdaten & Farben', detail: 'Logo, Texte, EAN-Codes, gewünschte CMYK-Profile (z. B. PSO Coated v3 / FOGRA51) und eventuell definierte Pantone-Volltonfarben.' },
      { label: 'Veredelungswünsche', detail: 'Kurzer Hinweis, welche Elemente lackiert, geprägt oder ausgespart werden sollen.' },
    ],
    faqs: [
      {
        question: 'Kann ich eine Stanzkontur nach eigenen Maßen erstellen lassen?',
        answer: 'Ja. Teilen Sie uns Innen- oder Außenmaße, Verschlussart und Materialstärke mit, damit wir eine passende flache Stanzkontur als AI- und PDF-Datei aufbauen können. Vor der Serienproduktion sollte die Kontur stets kurz mit Ihrem Hersteller abgeglichen werden.',
      },
      {
        question: 'Welche Farben und Ebenen verwenden Sie für Stanz- und Rilllinien?',
        answer: 'Stanzlinien, Rilllinien, Perforationen und Klebelaschen legen wir als eigene, klar benannte Sonderfarben-Ebenen auf Überdrucken an. So erkennt der Workflow Ihrer Druckerei sofort, welche Konturen gedruckt und welche geschnitten oder gerillt werden.',
      },
      {
        question: 'Setzen Sie auch mehrsprachige Verpackungen und PPWR-Pflichtangaben um?',
        answer: 'Ja. Sobald Sie die freigegebenen Texte, Piktogramme und Übersetzungen liefern, platzieren wir diese sauber im Verpackungslayout. Die rechtliche Prüfung der Pflichtangaben bleibt dabei vollständig bei Ihnen.',
      },
    ],
  },
  {
    slug: 'manuelle-vektorisierung',
    legacyPath: '/de/services/manuelle-vektorisierung',
    enEquivalentPath: '/services/manual-vector-tracing',
    orderServiceParam: 'manual-vector-tracing',
    seoTitle: 'Logo vektorisieren lassen: AI, EPS, SVG | Press Ready Art',
    seoDescription:
      'Logo vektorisieren lassen statt unsauberer Automatik: manuelle Bezier-Nachzeichnung für Druck, Folienschnitt, Stickerei und Großformat als AI, EPS und SVG.',
    h1: 'Logo vektorisieren lassen – saubere manuelle Vektorisierung',
    lead: 'Wir verwandeln pixelige Logos, alte Scans, Screenshots und KI-Grafiken von Hand in verlustfrei skalierbare Vektorgrafiken. Durch präzise Bezier-Kurven und sparsame Ankerpunkte funktionieren Ihre Dateien zuverlässig im Druck und am Schneideplotter.',
    breadcrumbName: 'Logo & Grafik vektorisieren',
    beforeCaption: 'Niedrig aufgelöste Pixelgrafik mit unscharfen Kanten',
    afterCaption: 'Handgezeichnete Vektorpfade mit sauberen Ankerpunkten',
    workflowIntro: 'Vom unscharfen Pixelbild zum sauberen Vektorpfad.',
    deliverablesIntro: 'Editierbare und universell einsetzbare Vektorformate Ihres Motivs.',
    requirementsIntro: 'Je besser die Vorlage und je klarer der Einsatzzweck, desto genauer die Nachzeichnung.',
    closingTitle: 'Logo nur als Pixelbild vorhanden?',
    closingText: 'Laden Sie die beste Vorlage hoch und nennen Sie den Einsatzzweck.',
    steps: [
      { title: 'Vorlage hochladen', body: 'PNG, JPG, Scan oder Foto Ihres Logos zusammen mit dem geplanten Einsatz senden.' },
      { title: 'Details klären', body: 'Wir stimmen Schriften, Farben und gewünschte Vereinfachungen ab und bestätigen den Preis.' },
      { title: 'Pfade von Hand zeichnen', body: 'Kurven und Ankerpunkte werden manuell gesetzt und mit der Vorlage verglichen.' },
      { title: 'Vektordateien erhalten', body: 'Sie prüfen die Kontur und erhalten AI, EPS und SVG.' },
    ],
    deliverables: [
      { name: 'AI (Adobe Illustrator)', detail: 'Vollständig editierbare Master-Vektordatei mit sauber geschlossenen Pfaden und logisch gegliederten Ebenen.' },
      { name: 'EPS', detail: 'Kompatibles Austauschformat für Druckereien, Werbetechniker und weiterverarbeitende Layoutprogramme.' },
      { name: 'SVG & Druck-PDF', detail: 'Skalierbare Vektorausgabe für Webanwendungen, Schneideplotter, Lasergravur und scharfen Digitaldruck.' },
    ],
    requirements: [
      { label: 'Ausgangsdatei', detail: 'Senden Sie die beste verfügbare Vorlage – auch ein Foto, ein Scan, ein PNG/JPG oder eine KI-generierte Grafik reicht in der Regel aus.' },
      { label: 'Verwendungszweck', detail: 'Kurze Angabe, ob die Datei für Offsetdruck, Textilveredelung, Folienschnitt, Gravur oder Web benötigt wird.' },
      { label: 'Farbangaben', detail: 'Vorhandene CMYK-, RGB- oder Pantone-Werte, falls bestimmte Markenfarben verbindlich eingehalten werden müssen.' },
      { label: 'Korrekturwünsche', detail: 'Hinweis, falls Linien vereinheitlicht, schiefe Buchstaben begradigt oder Farben reduziert werden sollen.' },
    ],
    faqs: [
      {
        question: 'Warum sollte man ein Logo manuell vektorisieren lassen?',
        answer: 'Automatische Nachzeichnungsfunktionen erzeugen häufig tausende unruhige Ankerpunkte, doppelte Pfade und unregelmäßige Kurven. Durch manuelle Nachzeichnung entstehen glatte, geschlossene Formen, die sich vergrößern, einfärben und problemlos schneiden lassen.',
      },
      {
        question: 'Eignet sich jedes Bild für die Vektorisierung?',
        answer: 'Logos, Signets, Icons, Schriftzüge und flächige Illustrationen eignen sich sehr gut. Detailreiche Fotografien mit natürlichen Farbverläufen bleiben dagegen üblicherweise Rasterbilder.',
      },
      {
        question: 'In welchen Formaten erhalte ich mein vektorisiertes Logo?',
        answer: 'Standardmäßig liefern wir die offenen Vektorformate AI, EPS und SVG sowie auf Wunsch ergänzend eine druckfertige PDF- und transparente 300-dpi-PNG-Datei.',
      },
    ],
  },
  {
    slug: 'farbseparation',
    legacyPath: '/de/services/farbseparation-druckvorstufe',
    enEquivalentPath: '/services/color-separations',
    orderServiceParam: 'color-separations',
    seoTitle: 'Farbseparation Siebdruck & Offsetdruck | Press Ready Art',
    seoDescription:
      'Farbseparation Siebdruck, Pantone-Volltonfarben, CMYK (PSO Coated v3 / FOGRA51) und Weißunterdruck sauber nach Ihren Druckereivorgaben aufbereitet.',
    h1: 'Farbseparation Siebdruck & Offsetdruck nach Druckvorgabe',
    lead: 'Wir bereiten Ihre Motive in sauber getrennte Farbauszüge für Siebdruck, Offsetdruck und Sonderfarben-Workflows auf. Dabei achten wir auf korrekte Farbprofile, definierte Volltonkanäle, Überfüllung und einen präzise abgestimmten Weißunterdruck.',
    breadcrumbName: 'Farbseparation Sieb- & Offsetdruck',
    beforeCaption: 'Unkalibrierte RGB- oder Sammeldatei ohne Kanal-Trennung',
    afterCaption: 'Getrennte CMYK-, Pantone- und Weißunterdruck-Platten',
    workflowIntro: 'Von der Sammeldatei zu getrennten, druckbaren Farbkanälen.',
    deliverablesIntro: 'Farbkanäle passend zu Druckverfahren, Bedruckstoff und Anzahl der Druckwerke.',
    requirementsIntro: 'Druckverfahren, Profil und Bedruckstoff legen fest, wie separiert wird.',
    closingTitle: 'Bereit für saubere Farbauszüge?',
    closingText: 'Senden Sie Motiv, Druckverfahren und maximale Farbanzahl.',
    steps: [
      { title: 'Motiv und Verfahren nennen', body: 'Originaldatei, Siebdruck oder Offset, Farbanzahl und Bedruckstoff übermitteln.' },
      { title: 'Separationsweg festlegen', body: 'Wir wählen Vollton, CMYK, Index oder Simulated Process und bestätigen den Preis.' },
      { title: 'Kanäle aufbauen', body: 'Farbauszüge, Überfüllung und Weißunterdruck werden angelegt und kanalweise geprüft.' },
      { title: 'Separationen übernehmen', body: 'Sie erhalten die getrennten Kanäle für Film, Platte oder RIP.' },
    ],
    deliverables: [
      { name: 'Pantone-Volltonfarben', detail: 'Präzise getrennte Spot-Farbkanäle inklusive sauberer Unterfüllung (Trapping) für Sieb- und Verpackungsdruck.' },
      { name: 'CMYK (PSO Coated v3 / FOGRA51)', detail: 'Profilkonforme Separation für gestrichene und ungestrichene Papiere nach den Vorgaben Ihrer Druckerei.' },
      { name: 'Weißunterdruck', detail: 'Exakt eingezogener Unterdruckkanal für dunkle Textilien, transparente Folien oder metallische Bedruckstoffe.' },
    ],
    requirements: [
      { label: 'Druckverfahren', detail: 'Angabe, ob für Siebdruck (Textil/Flachbett), Offsetdruck, Flexodruck oder Digitaldruck separiert wird.' },
      { label: 'Farbprofil & Farbanzahl', detail: 'Gewünschtes Profil (z. B. PSO Coated v3 / FOGRA51), Pantone-Fächer sowie maximale Anzahl verfügbarer Druckwerke oder Siebe.' },
      { label: 'Bedruckstoff & Untergrundfarbe', detail: 'Papierart, Folie oder Textilfarbe, damit Weißunterdruck und Gesamtfarbauftrag passend eingestellt werden.' },
      { label: 'Ausgangsdatei', detail: 'Möglichst die offene Originaldatei (AI, PSD, PDF) oder eine hochauflösende Rastervorlage.' },
    ],
    faqs: [
      {
        question: 'Unterstützen Sie Spot-Farben und Simulated Process im Siebdruck?',
        answer: 'Ja. Je nach Motiv und Anzahl der Siebe erstellen wir klassische Vollton-Separationen, CMYK-Rasterauszüge oder Simulated-Process-Kanäle für fotografische Motive auf hellen und dunklen Textilien.',
      },
      {
        question: 'Wie berücksichtigen Sie PSO Coated v3 und FOGRA51?',
        answer: 'Wir konvertieren RGB-Daten gezielt in das für Ihren Bedruckstoff vorgegebene CMYK-Ausgabeprofil, prüfen den Gesamtfarbauftrag und stellen feine schwarze Schriften bei Bedarf auf reines 100 % Schwarz (K).',
      },
      {
        question: 'Ist ein Weißunterdruck für dunkle Stoffe enthalten?',
        answer: 'Ja. Auf Wunsch legen wir eine separat steuerbare Weißunterdruck-Platte mit leichtem Einzug an, damit keine weißen Ränder unter den Deckfarben hervorblitzen.',
      },
    ],
  },
  {
    slug: 'textildruck-artwork',
    legacyPath: '/de/services/textildruck-artwork',
    enEquivalentPath: '/services/apparel-artwork',
    orderServiceParam: 'apparel-artwork',
    seoTitle: 'DTF Druckdaten erstellen lassen | Press Ready Art',
    seoDescription:
      'DTF Druckdaten erstellen lassen: freigestellte 300-dpi-PNGs ohne Kleberand, platzsparende DTF-Druckbögen und nahtlose Rapportmuster für den Textildruck.',
    h1: 'DTF Druckdaten erstellen & Textildruck-Artwork aufbereiten',
    lead: 'Wir liefern saubere Produktionsdaten für DTF-Transfers, DTG-Druck, Sublimation und Allover-Textilien. Halbtransparente Ränder, fehlender Weißunterdruck und ungeeignete Auflösungen werden gezielt bereinigt, bevor Ihr Motiv in den Druck geht.',
    breadcrumbName: 'Textildruck & DTF-Druckdaten',
    beforeCaption: 'Grafik mit unsauberem Hintergrund oder halbtransparentem Rand',
    afterCaption: 'Freigestellte 300-dpi-PNG mit sauberer Kante und Weißunterdruck',
    workflowIntro: 'Vom Motiv zur transfertauglichen Druckdatei.',
    deliverablesIntro: 'Freigestellte Motive, Druckbögen und Muster in Ihrer Zielgröße.',
    requirementsIntro: 'Druckgröße, Textilfarbe und Rollenbreite entscheiden über den Dateiaufbau.',
    closingTitle: 'Motiv für den Textildruck aufbereiten?',
    closingText: 'Senden Sie Grafik, Druckgröße und Textilfarbe.',
    steps: [
      { title: 'Motiv und Textil angeben', body: 'Grafik, Druckgröße, Textilfarbe und Verfahren mit dem Auftrag senden.' },
      { title: 'Aufbau abstimmen', body: 'Wir klären Freistellung, Weißunterdruck und Bogenaufteilung und bestätigen den Preis.' },
      { title: 'Kanten bereinigen', body: 'Halbtransparente Pixel werden entfernt und die Motive auf Maß angelegt.' },
      { title: 'Transferdaten erhalten', body: 'Sie erhalten PNG oder Druckbogen für Ihren DTF- oder DTG-Betrieb.' },
    ],
    deliverables: [
      { name: '300-dpi-PNG', detail: 'Exakt auf Druckmaß angelegte, freigestellte Datei mit echtem transparentem Hintergrund und sauberen Alpha-Kanten.' },
      { name: 'DTF-Druckbogen', detail: 'Platzsparend verschachtelte Sammelbögen (Gang Sheets) nach der Rollenbreite und den Vorgaben Ihres DTF-Dienstleisters.' },
      { name: 'Rapportmuster', detail: 'Nahtlos kachelbare Musterdateien für Meterware, Allover-Shirts, Hoodies oder Accessoires.' },
    ],
    requirements: [
      { label: 'Ausgangsgrafik', detail: 'Ihr bestehendes Motiv, ein Logo, eine Skizze oder eine KI-Vorlage zur Bereinigung und Freistellung.' },
      { label: 'Druckgröße & Textilfarbe', detail: 'Exakte Breite/Höhe in cm sowie Angabe, ob auf hellen oder dunklen Textilien gedruckt wird.' },
      { label: 'Rollenbreite (für DTF-Druckbogen)', detail: 'Breite und maximale Länge der gewünschten Transferrolle sowie der erforderliche Schnittabstand zwischen den Motiven.' },
      { label: 'Ausgabeformat', detail: 'Standardmäßig transparente 300-dpi-PNG; auf Wunsch ergänzend PDF, SVG, AI oder PSD.' },
    ],
    faqs: [
      {
        question: 'Warum entstehen bei DTF-Transfers manchmal weiße Kleberänder?',
        answer: 'Weiche Schatten und halbtransparente Pixel am Motivrand werden von RIP-Systemen häufig mit weißer Unterfarbe gefüllt. Wir bereinigen diese Kanten und sorgen für klar definierte Transparenzbereiche.',
      },
      {
        question: 'Können Sie mehrere Motive auf einem DTF-Druckbogen anordnen?',
        answer: 'Ja. Senden Sie uns alle Motive inklusive gewünschter Stückzahl und Breite, und wir erstellen einen platzsparenden DTF-Druckbogen exakt nach der Rollenbreite Ihres Anbieters.',
      },
      {
        question: 'Erstellen Sie auch nahtlose Rapportmuster für Allover-Textildruck?',
        answer: 'Ja. Wir setzen Kachelmuster so um, dass die Übergänge horizontal und vertikal exakt anschließen und beim Druck auf Stoffbahnen keine sichtbaren Nähte entstehen.',
      },
    ],
  },
  {
    slug: 'pod-druckvorstufe',
    enEquivalentPath: '/services/pod-prepress-vector-design',
    orderServiceParam: 'pod-prepress-vector-design',
    seoTitle: 'POD Druckdaten für Etsy & Printful | Press Ready Art',
    seoDescription:
      'POD-Druckvorstufe für Etsy, Shopify, Printify und Printful: Motive in passenden Produktformaten mit 300 dpi für Poster, Tassen, Hüllen und Taschen.',
    h1: 'POD-Druckvorstufe: ein Motiv, jedes Produktformat',
    lead: 'Für Print-on-Demand-Shops passen wir Ihr Motiv an die Druckflächen Ihres Anbieters an. Format, Auflösung, Transparenz und Sicherheitsabstände werden je Produkt eingestellt, statt eine Datei nur zu vergrößern.',
    breadcrumbName: 'POD-Druckvorstufe',
    beforeCaption: 'Eine einzelne Datei, die auf keinem Produkt richtig sitzt',
    afterCaption: 'Passende Dateien je Produkt und Anbieter',
    workflowIntro: 'Von Ihrem Master-Motiv zum fertigen Dateisatz für Ihren Shop.',
    deliverablesIntro: 'Ein geordneter Dateisatz, benannt nach Produkt und Größe.',
    requirementsIntro: 'Anbieter, Produkte und Größen bestimmen, welche Dateien entstehen.',
    closingTitle: 'Neues Motiv für Ihren Shop?',
    closingText: 'Senden Sie Motiv, Anbieter und Produktliste.',
    steps: [
      { title: 'Motiv und Produktliste senden', body: 'Nennen Sie Anbieter wie Printify oder Printful sowie die Produkte und Größen.' },
      { title: 'Vorlagen abgleichen', body: 'Wir prüfen die Druckflächen des Anbieters, klären Beschnitt und Varianten und bestätigen den Preis.' },
      { title: 'Formate ableiten', body: 'Das Motiv wird je Produkt neu platziert, freigestellt und bei Bedarf hochskaliert.' },
      { title: 'Dateisatz hochladen', body: 'Sie prüfen die benannten Dateien und laden sie in Ihren Shop.' },
    ],
    deliverables: [
      { name: 'Shop-Dateien', detail: 'PNG oder JPG mit 300 dpi in den Maßen der jeweiligen Anbietervorlage.' },
      { name: 'Produktvarianten', detail: 'Eigene Anordnungen für Tassen, Handyhüllen, Stofftaschen und Kissen.' },
      { name: 'Poster-Größensets', detail: 'Abgestimmte Seitenverhältnisse für Kunstdrucke, ohne ungewollten Anschnitt.' },
    ],
    requirements: [
      { label: 'Master-Motiv', detail: 'Die größte verfügbare Datei, idealerweise mit getrennten Ebenen.' },
      { label: 'Anbieter', detail: 'Printify, Printful oder eine andere Plattform samt Vorlage, falls vorhanden.' },
      { label: 'Produkte und Größen', detail: 'Liste aller Artikel, die Sie mit dem Motiv verkaufen möchten.' },
      { label: 'Hintergrund', detail: 'Angabe, ob transparent, einfarbig oder vollflächig gedruckt wird.' },
    ],
    faqs: [
      { question: 'Kann eine Datei für alle POD-Produkte verwendet werden?', answer: 'Meist nicht. Seitenverhältnisse und Druckflächen unterscheiden sich, deshalb legen wir je Produktgruppe eine eigene Anordnung an.' },
      { question: 'Laden Sie die Dateien auch in meinen Shop hoch?', answer: 'Nein. Sie erhalten die fertigen Dateien und veröffentlichen sie selbst in Ihrem Shop.' },
      { question: 'Lässt sich eine kleine Grafik auf 300 dpi bringen?', answer: 'Flächige Motive zeichnen wir bei Bedarf als Vektor neu. Bei Fotos hängt das Ergebnis von der Vorlage ab, was wir vorab offen ansprechen.' },
    ],
  },
];

export function renderDeServicesHubPageHtml(): string {
  const seoTitle = 'Leistungen in der Druckvorstufe | Press Ready Art';
  const seoDescription =
    'Alle fünf Fachbereiche für Druckereien, Agenturen und Marken: Verpackungsdruckvorstufe, Vektorisierung, Farbseparation, Textildruck und POD.';
  const canonicalPath = '/de/leistungen/';
  const canonicalUrl = `${SITE_ORIGIN}${canonicalPath}`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${canonicalUrl}#webpage`,
        url: canonicalUrl,
        name: seoTitle,
        description: seoDescription,
        inLanguage: 'de-DE',
        isPartOf: { '@id': `${SITE_ORIGIN}/#website` },
        publisher: { '@id': `${SITE_ORIGIN}/#organization` },
        mainEntity: { '@id': `${canonicalUrl}#itemlist` },
      },
      {
        '@type': 'ItemList',
        '@id': `${canonicalUrl}#itemlist`,
        name: 'Leistungen in der Druckvorstufe',
        itemListElement: DE_SERVICE_CONFIGS.map((s, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: s.breadcrumbName,
          url: `${SITE_ORIGIN}/de/leistungen/${s.slug}/`,
        })),
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${canonicalUrl}#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Startseite', item: `${SITE_ORIGIN}/de/` },
          { '@type': 'ListItem', position: 2, name: 'Leistungen', item: canonicalUrl },
        ],
      },
    ],
  };

  const rowsHtml = DE_SERVICE_CONFIGS.map((s, idx) => {
    const flip = idx % 2 === 1 ? ' service-row--flip' : '';
    const href = `/de/leistungen/${s.slug}/`;
    return `        <article class="service-row${flip}">
          <div class="service-row__copy">
            <span class="kicker">0${idx + 1} &middot; Fachbereich</span>
            <h2>${escapeHtml(s.breadcrumbName)}</h2>
            <p>${escapeHtml(s.lead)}</p>
            <div class="service-row__actions">
              <a class="text-link" href="${href}">${escapeHtml(s.breadcrumbName)} ansehen &rarr;</a>
              <a class="btn-primary" href="/#order-form?service=${escapeHtml(s.orderServiceParam)}">Jetzt bestellen</a>
            </div>
          </div>
          <div class="service-row__visual">
            ${renderBeforeAfterHeroByService(s.slug)}
          </div>
        </article>`;
  }).join('\n\n');

  const mainHtml = `  <section class="hero-band" aria-labelledby="de-leistungen-heading">
    <div class="wrap">
      <nav class="crumb" aria-label="Brotkrümelnavigation">
        <a href="/de/">Startseite</a>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Leistungen</span>
      </nav>
      <div class="section-head" style="margin-bottom:20px;max-width:780px">
        <span class="kicker">Übersicht aller Fachbereiche</span>
        <h1 id="de-leistungen-heading">Unsere Leistungen in der Druckvorstufe</h1>
        <p style="margin-top:14px;font-size:17px">Wählen Sie den passenden Fachbereich für Ihre Druckerei, Agentur oder Marke. Alle Dateien werden manuell nach Ihren Druckereivorgaben aufbereitet.</p>
      </div>
      <div class="hero-actions">
        <a class="btn-primary" href="/#order-form">Jetzt bestellen</a>
        <a class="btn-secondary" href="/de/pakete">Monatspakete ansehen</a>
      </div>
    </div>
  </section>

  <section class="section" aria-label="Alle deutschen Leistungen">
    <div class="wrap">
      <div class="service-rows">
${rowsHtml}
      </div>
    </div>
  </section>

  <section class="closing-band" aria-labelledby="de-leistungen-closing">
    <div class="wrap">
      <div class="closing">
        <div class="closing-copy">
          <h2 id="de-leistungen-closing">Nicht sicher, welcher Bereich passt?</h2>
          <p>Senden Sie uns Ihre Ausgangsdatei oder Druckereivorlage – Sie erhalten innerhalb von 1 Stunde eine klare Empfehlung und ein verbindliches Angebot.</p>
        </div>
        <div class="closing-actions">
          <a class="btn-primary" href="/#order-form">Jetzt bestellen</a>
          <a class="btn-secondary" href="/contact">Kontakt (EN)</a>
        </div>
      </div>
    </div>
  </section>`;

  return renderGermanDocument({
    seoTitle,
    seoDescription,
    canonicalPath,
    deAlternatePath: canonicalPath,
    enEquivalentPath: '/services/',
    ogImageAlt: 'Press Ready Art Leistungen in der Druckvorstufe',
    jsonLd,
    mainHtml,
    currentPath: canonicalPath,
  });
}

export function renderDeServicePageHtml(config: DeServiceConfig, isLegacyAlias = false): string {
  const canonicalPath = `/de/leistungen/${config.slug}/`;
  const currentPath = isLegacyAlias && config.legacyPath ? config.legacyPath : canonicalPath;
  const siblingLinks = DE_SERVICE_CONFIGS.filter((s) => s.slug !== config.slug)
    .map(
      (s) => `        <a class="cross-link-row" href="/de/leistungen/${s.slug}/">
          <strong>${escapeHtml(s.breadcrumbName)}</strong>
          <span>Ansehen &rarr;</span>
        </a>`
    )
    .join('\n');

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${SITE_ORIGIN}${canonicalPath}#webpage`,
        url: `${SITE_ORIGIN}${canonicalPath}`,
        name: config.seoTitle,
        description: config.seoDescription,
        inLanguage: 'de-DE',
        isPartOf: { '@id': `${SITE_ORIGIN}/#website` },
        publisher: { '@id': `${SITE_ORIGIN}/#organization` },
        mainEntity: { '@id': `${SITE_ORIGIN}${canonicalPath}#service` },
      },
      {
        '@type': 'Service',
        '@id': `${SITE_ORIGIN}${canonicalPath}#service`,
        name: config.h1,
        serviceType: config.breadcrumbName,
        description: config.seoDescription,
        provider: { '@id': `${SITE_ORIGIN}/#organization` },
        areaServed: [
          { '@type': 'Country', name: 'Deutschland' },
          { '@type': 'Country', name: 'Österreich' },
          { '@type': 'Country', name: 'Schweiz' },
        ],
        url: `${SITE_ORIGIN}${canonicalPath}`,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Startseite', item: `${SITE_ORIGIN}/de/` },
          { '@type': 'ListItem', position: 2, name: 'Leistungen', item: `${SITE_ORIGIN}/de/leistungen/` },
          { '@type': 'ListItem', position: 3, name: config.breadcrumbName, item: `${SITE_ORIGIN}${canonicalPath}` },
        ],
      },
      {
        '@type': 'FAQPage',
        mainEntity: config.faqs.map((f) => ({
          '@type': 'Question',
          name: f.question,
          acceptedAnswer: { '@type': 'Answer', text: f.answer },
        })),
      },
    ],
  };

  const deliverablesRows = config.deliverables
    .map(
      (d) => `        <li>
          <strong>${escapeHtml(d.name)}</strong>
          <span>${escapeHtml(d.detail)}</span>
        </li>`
    )
    .join('\n');

  const requirementsRows = config.requirements
    .map(
      (r) => `        <li>
          <strong>${escapeHtml(r.label)}</strong>
          <span>${escapeHtml(r.detail)}</span>
        </li>`
    )
    .join('\n');

  const mainHtml = `  <!-- 1. VORHER / NACHHER HERO -->
  <section class="hero-band" aria-labelledby="service-hero-heading">
    <div class="wrap">
      <nav class="crumb" aria-label="Brotkrümelnavigation">
        <a href="/de/">Startseite</a>
        <span aria-hidden="true">/</span>
        <a href="/de/leistungen/">Leistungen</a>
        <span aria-hidden="true">/</span>
        <span aria-current="page">${escapeHtml(config.breadcrumbName)}</span>
      </nav>
      <div class="service-row" style="padding:0;border:0">
        <div class="service-row__copy" style="order:1">
          <span class="kicker">Druckvorstufe für Deutschland</span>
          <h1 id="service-hero-heading">${escapeHtml(config.h1)}</h1>
          <p class="lead">${escapeHtml(config.lead)}</p>
          <div class="hero-actions">
            <a class="btn-primary" href="/#order-form?service=${escapeHtml(config.orderServiceParam)}">Jetzt bestellen</a>
            <a class="btn-secondary" href="/de/pakete">Monatsplan starten</a>
          </div>
          <div class="hero-meta-line">
            <span><strong>Vorher:</strong> ${escapeHtml(config.beforeCaption)}</span>
          </div>
        </div>
        <div class="service-row__visual" style="order:2">
          ${renderBeforeAfterHeroByService(config.slug)}
        </div>
      </div>
    </div>
  </section>

  <!-- 2. ABLAUF -->
  <section class="section" id="ablauf" aria-labelledby="ablauf-heading">
    <div class="wrap">
      <div class="section-head">
        <span class="kicker">Ablauf</span>
        <h2 id="ablauf-heading">So läuft Ihr Auftrag ab</h2>
        <p>${escapeHtml(config.workflowIntro)}</p>
      </div>
      ${renderWorkflowTimeline(config.steps)}
    </div>
  </section>

  <!-- 3. LIEFERUMFANG -->
  <section class="section section--surface" id="lieferumfang" aria-labelledby="lieferumfang-heading">
    <div class="wrap">
      <div class="section-head">
        <span class="kicker">Ergebnis</span>
        <h2 id="lieferumfang-heading">Was Sie geliefert bekommen</h2>
        <p>${escapeHtml(config.deliverablesIntro)}</p>
      </div>
      <ul class="spec-rows">
${deliverablesRows}
      </ul>
    </div>
  </section>

  <!-- 4. DATEIANFORDERUNGEN -->
  <section class="section" id="dateianforderungen" aria-labelledby="anforderungen-heading">
    <div class="wrap">
      <div class="section-head">
        <span class="kicker">Vorbereitung</span>
        <h2 id="anforderungen-heading">Welche Dateien und Angaben wir benötigen</h2>
        <p>${escapeHtml(config.requirementsIntro)}</p>
      </div>
      <ul class="spec-rows">
${requirementsRows}
      </ul>
    </div>
  </section>

  <!-- 5. FAQ (sichtbar im HTML) -->
  <section class="section section--surface" id="faq" aria-labelledby="faq-heading">
    <div class="wrap">
      <div class="faq-wrap">
        <div class="section-head">
          <span class="kicker">Häufige Fragen</span>
          <h2 id="faq-heading">FAQ zu ${escapeHtml(config.breadcrumbName)}</h2>
        </div>
        ${renderVisibleFaqList(config.faqs)}
      </div>
    </div>
  </section>

  <!-- 6. WEITERE LEISTUNGEN -->
  <section class="section" aria-labelledby="weitere-heading">
    <div class="wrap">
      <div class="section-head">
        <h2 id="weitere-heading">Weitere Leistungen in der Druckvorstufe</h2>
      </div>
      <div class="cross-links">
${siblingLinks}
        <a class="cross-link-row" href="/de/leistungen/">
          <strong>Zur Übersicht aller deutschen Leistungen</strong>
          <span>Alle Leistungen &rarr;</span>
        </a>
        <a class="cross-link-row" href="/de/#etiketten-adaption">
          <strong>Mehrsprachige Etiketten-Adaption (DE / FR / IT / EN)</strong>
          <span>Abschnitt ansehen &rarr;</span>
        </a>
      </div>
    </div>
  </section>

  <!-- 7. FINAL BANNER -->
  <section class="closing-band" aria-labelledby="closing-heading">
    <div class="wrap">
      <div class="closing">
        <div class="closing-copy">
          <h2 id="closing-heading">${escapeHtml(config.closingTitle)}</h2>
          <p>${escapeHtml(config.closingText)}</p>
        </div>
        <div class="closing-actions">
          <a class="btn-primary" href="/#order-form?service=${escapeHtml(config.orderServiceParam)}">Jetzt bestellen</a>
          <a class="btn-secondary" href="/de/pakete">Monatsplan starten</a>
        </div>
      </div>
    </div>
  </section>`;

  return renderGermanDocument({
    seoTitle: config.seoTitle,
    seoDescription: config.seoDescription,
    canonicalPath,
    deAlternatePath: canonicalPath,
    enEquivalentPath: config.enEquivalentPath,
    ogImageAlt: config.h1,
    jsonLd,
    mainHtml,
    currentPath,
    preloadImage: undefined,
  });
}

interface DePackageTier {
  name: string;
  description: string;
  href: string;
  linkLabel: string;
  baseMin: number;
  baseMax: number;
  minMonthly: number;
  items: Array<{ id: string; name: string; addMin: number; addMax: number }>;
}

const DE_MONTHLY_PACKAGES: DePackageTier[] = [
  {
    name: 'Verpackungsdesign & Stanzkonturen',
    description: 'Laufende Faltschachteln, Etiketten, Stanzkonturen und druckfertige PDF/X-4-Ausgaben.',
    href: '/de/leistungen/verpackungsdruckvorstufe/',
    linkLabel: 'Mehr zur Verpackungsdruckvorstufe',
    baseMin: 240,
    baseMax: 310,
    minMonthly: 350,
    items: [
      { id: 'de_pkg_box', name: 'Faltschachtel- & Karton-Design', addMin: 140, addMax: 220 },
      { id: 'de_pkg_label', name: 'Produktetiketten & Sprachadaption', addMin: 110, addMax: 165 },
      { id: 'de_pkg_pouch', name: 'Beutel- & Standbodenbeutel-Layout', addMin: 110, addMax: 160 },
      { id: 'de_pkg_dieline', name: 'Individuelle CAD-Stanzkonturen', addMin: 110, addMax: 160 },
      { id: 'de_pkg_preflight', name: 'Preflight, Lack- & Prägeebenen', addMin: 110, addMax: 155 },
    ],
  },
  {
    name: 'Manuelle Vektorisierung',
    description: 'Regelmäßige Nachzeichnung von Logos, KI-Grafiken, Emblemen und Plotterpfaden.',
    href: '/de/leistungen/manuelle-vektorisierung/',
    linkLabel: 'Mehr zur Vektorisierung',
    baseMin: 180,
    baseMax: 240,
    minMonthly: 250,
    items: [
      { id: 'de_vec_logo', name: 'Logo-Vektorisierung (Raster zu Vektor)', addMin: 70, addMax: 100 },
      { id: 'de_vec_ai', name: 'KI-Grafik als saubere Vektordatei', addMin: 85, addMax: 125 },
      { id: 'de_vec_mascot', name: 'Illustrationen, Wappen & Maskottchen', addMin: 130, addMax: 190 },
      { id: 'de_vec_cut', name: 'Plotter-, CNC- & Laserschneidepfade', addMin: 90, addMax: 135 },
      { id: 'de_vec_emb', name: 'Vektorbasis für Stickereivorlagen', addMin: 95, addMax: 140 },
    ],
  },
  {
    name: 'Farbseparation',
    description: 'Konstante Kapazität für Pantone-Vollton, FOGRA51-CMYK und Siebdruck-Auszüge.',
    href: '/de/leistungen/farbseparation/',
    linkLabel: 'Mehr zur Farbseparation',
    baseMin: 140,
    baseMax: 190,
    minMonthly: 200,
    items: [
      { id: 'de_sep_spot', name: 'Pantone-Vollton-Separationen', addMin: 60, addMax: 115 },
      { id: 'de_sep_sim', name: 'Simulated-Process-Separationen', addMin: 130, addMax: 195 },
      { id: 'de_sep_cmyk', name: 'CMYK- & Index-Separationen', addMin: 100, addMax: 155 },
      { id: 'de_sep_white', name: 'Weißunterdruck & Überfüllung (Trapping)', addMin: 60, addMax: 90 },
      { id: 'de_sep_rip', name: 'RIP-fähige Filmvorlagen', addMin: 70, addMax: 100 },
    ],
  },
  {
    name: 'Textildruck & Merchandise',
    description: 'Druckfertige T-Shirt-, Hoodie- und Transferdateien für Textilveredler.',
    href: '/de/leistungen/textildruck-artwork/',
    linkLabel: 'Mehr zu Textildruck & DTF',
    baseMin: 180,
    baseMax: 240,
    minMonthly: 250,
    items: [
      { id: 'de_app_shirt', name: 'T-Shirt- & Hoodie-Grafiken', addMin: 110, addMax: 170 },
      { id: 'de_app_dtf', name: 'DTF-/DTG-Aufbereitung (300-dpi-PNG)', addMin: 70, addMax: 105 },
      { id: 'de_app_gang', name: 'DTF-Druckbogen (Gang Sheet)', addMin: 80, addMax: 120 },
      { id: 'de_app_repeat', name: 'Nahtlose Rapportmuster', addMin: 120, addMax: 180 },
      { id: 'de_app_aop', name: 'Sublimations- & Allover-Vorlagen', addMin: 110, addMax: 165 },
    ],
  },
  {
    name: 'POD-Druckvorstufe',
    description: 'Skalierbare 300-dpi-Aufbereitung für Online-Shops, Poster, Tassen und Bekleidung.',
    href: '/de/leistungen/pod-druckvorstufe/',
    linkLabel: 'Mehr zur POD-Druckvorstufe',
    baseMin: 180,
    baseMax: 240,
    minMonthly: 250,
    items: [
      { id: 'de_pod_shop', name: 'Etsy- & Shopify-Dateien (300 dpi)', addMin: 70, addMax: 105 },
      { id: 'de_pod_tpl', name: 'Printify- & Printful-Vorlagen', addMin: 75, addMax: 115 },
      { id: 'de_pod_resize', name: 'Tassen-, Hüllen- & Taschen-Formate', addMin: 80, addMax: 120 },
      { id: 'de_pod_poster', name: 'Poster- & Kunstdruck-Größensets', addMin: 85, addMax: 125 },
      { id: 'de_pod_bg', name: 'Freistellen & Qualitätsverbesserung', addMin: 70, addMax: 100 },
    ],
  },
];

export function renderDePackagesPageHtml(): string {
  const seoTitle = 'Monatspakete Druckvorstufe | Press Ready Art';
  const seoDescription =
    'Monatliche Druckvorstufen-Pakete für Verpackung, Vektorisierung, Farbseparation und Textildruck. Mit 2-Monats-Abrechnung 20 % Rabatt sichern.';

  const rowsHtml = DE_MONTHLY_PACKAGES.map((pkg, idx) => {
    const itemsHtml = pkg.items
      .map(
        (sub) => `          <label class="package-check">
            <input type="checkbox" data-name="${escapeHtml(sub.name)}" data-add-min="${sub.addMin}" data-add-max="${sub.addMax}">
            <span>${escapeHtml(sub.name)}</span>
          </label>`
      )
      .join('\n');

    return `      <article class="package-row" data-de-package-row data-base-min="${pkg.baseMin}" data-base-max="${pkg.baseMax}" data-min-monthly="${pkg.minMonthly}">
        <div class="package-row__intro">
          <span class="package-row__index">Paket 0${idx + 1}</span>
          <h2>${escapeHtml(pkg.name)}</h2>
          <p>${escapeHtml(pkg.description)}</p>
          <a class="text-link" href="${escapeHtml(pkg.href)}">${escapeHtml(pkg.linkLabel)} &rarr;</a>
        </div>
        <div class="package-items">
${itemsHtml}
        </div>
        <div class="package-price-col">
          <p class="package-price" data-de-row-price>ab $${pkg.minMonthly} <small>/ Monat</small></p>
          <p class="package-price-note">Unverbindlicher Richtwert in USD. Der genaue Monatspreis richtet sich nach Ihrem tatsächlichen Volumen.</p>
          <a class="btn-primary" href="/#order-form">Jetzt bestellen</a>
        </div>
      </article>`;
  }).join('\n');

  const packageFaqs: FaqItem[] = [
    {
      question: 'Wie funktioniert der Rabatt bei 2-Monats-Abrechnung?',
      answer: 'Wenn Sie sich für die 2-Monats-Abrechnung entscheiden, reduziert sich der geschätzte Monatsbetrag in allen gewählten Bereichen um 20 %. Die finale Berechnung erfolgt stets vor Rechnungsstellung auf Basis Ihres tatsächlichen Umfangs.',
    },
    {
      question: 'Muss ich ein Monatspaket buchen oder gehen auch Einzelaufträge?',
      answer: 'Einzelaufträge sind jederzeit ohne laufende Bindung möglich. Nutzen Sie dazu einfach den Button „Jetzt bestellen“ und übermitteln Sie Ihre Ausgangsdatei inklusive Druckvorgaben.',
    },
    {
      question: 'Kann ich Pakete aus mehreren Bereichen kombinieren?',
      answer: 'Ja. Wählen Sie im Rechner oben die benötigten Bausteine aus Verpackung, Vektorisierung, Farbseparation oder Textildruck aus und senden Sie die Auswahl unverbindlich zur Abstimmung.',
    },
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${SITE_ORIGIN}/de/pakete#webpage`,
        url: `${SITE_ORIGIN}/de/pakete`,
        name: seoTitle,
        description: seoDescription,
        inLanguage: 'de-DE',
        isPartOf: { '@id': `${SITE_ORIGIN}/#website` },
        publisher: { '@id': `${SITE_ORIGIN}/#organization` },
        mainEntity: { '@id': `${SITE_ORIGIN}/de/pakete#catalog` },
      },
      {
        '@type': 'OfferCatalog',
        '@id': `${SITE_ORIGIN}/de/pakete#catalog`,
        name: 'Monatspakete für Druckvorstufe & Reinzeichnung',
        url: `${SITE_ORIGIN}/de/pakete`,
        provider: { '@id': `${SITE_ORIGIN}/#organization` },
        itemListElement: DE_MONTHLY_PACKAGES.map((pkg) => ({
          '@type': 'Offer',
          name: pkg.name,
          price: String(pkg.minMonthly),
          priceCurrency: 'USD',
          url: `${SITE_ORIGIN}/de/pakete`,
        })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Startseite', item: `${SITE_ORIGIN}/de/` },
          { '@type': 'ListItem', position: 2, name: 'Monatspakete', item: `${SITE_ORIGIN}/de/pakete` },
        ],
      },
      {
        '@type': 'FAQPage',
        mainEntity: packageFaqs.map((f) => ({
          '@type': 'Question',
          name: f.question,
          acceptedAnswer: { '@type': 'Answer', text: f.answer },
        })),
      },
    ],
  };

  const mainHtml = `  <section class="hero-band" aria-labelledby="pakete-heading">
    <div class="wrap">
      <nav class="crumb" aria-label="Brotkrümelnavigation">
        <a href="/de/">Startseite</a>
        <span aria-hidden="true">/</span>
        <span>Monatspakete</span>
      </nav>
      <div class="section-head" style="margin-bottom:28px;max-width:780px">
        <span class="kicker">Planbare Kapazität</span>
        <h1 id="pakete-heading">Monatspakete für Druckvorstufe &amp; Reinzeichnung</h1>
        <p style="margin-top:14px;font-size:17px">Wählen Sie die gewünschten Bausteine aus einem oder mehreren Bereichen. Bei 2-Monats-Abrechnung erhalten Sie 20 % Rabatt auf den geschätzten Monatswert.</p>
      </div>
      <div class="billing-toggle" role="group" aria-label="Abrechnungszeitraum">
        <button type="button" class="billing-btn is-active" data-de-billing="monthly" aria-pressed="true">Monatlich</button>
        <button type="button" class="billing-btn" data-de-billing="bimonthly" aria-pressed="false">
          <span>2-Monats-Abrechnung</span>
          <span class="billing-save">20 % Rabatt</span>
        </button>
      </div>
    </div>
  </section>

  <section class="section" aria-label="Paketübersicht">
    <div class="wrap">
      <div class="package-rows">
${rowsHtml}
      </div>

      <div class="package-summary-bar" role="region" aria-live="polite" aria-label="Zusammenfassung Ihrer Auswahl">
        <div class="package-summary-text">
          <strong id="deCalcSummaryTitle">Noch keine Leistungen ausgewählt</strong>
          <span id="deCalcSummaryNote">Wählen Sie oben gewünschte Bausteine für eine unverbindliche Orientierung.</span>
        </div>
        <div class="closing-actions">
          <button type="button" class="btn-secondary" id="deCalcClear">Auswahl zurücksetzen</button>
          <a class="btn-secondary" id="deCalcWhatsApp" href="https://api.whatsapp.com/send?phone=923100666795" target="_blank" rel="noopener noreferrer">Per WhatsApp anfragen</a>
          <a class="btn-primary" href="/#order-form">Jetzt bestellen</a>
        </div>
      </div>
    </div>
  </section>

  <section class="section section--surface" id="faq" aria-labelledby="faq-heading">
    <div class="wrap">
      <div class="faq-wrap">
        <div class="section-head">
          <span class="kicker">Häufige Fragen</span>
          <h2 id="faq-heading">FAQ zu den Monatspaketen</h2>
        </div>
        ${renderVisibleFaqList(packageFaqs)}
      </div>
    </div>
  </section>

  <section class="closing-band" aria-labelledby="closing-heading">
    <div class="wrap">
      <div class="closing">
        <div class="closing-copy">
          <h2 id="closing-heading">Stanzkontur oder Druckdaten offen?</h2>
          <p>Starten Sie mit einem einzelnen Auftrag oder lassen Sie uns Ihren monatlichen Bedarf gemeinsam abstimmen.</p>
        </div>
        <div class="closing-actions">
          <a class="btn-primary" href="/#order-form">Jetzt bestellen</a>
          <a class="btn-secondary" href="/de/">Zurück zur Übersicht</a>
        </div>
      </div>
    </div>
  </section>`;

  return renderGermanDocument({
    seoTitle,
    seoDescription,
    canonicalPath: '/de/pakete',
    deAlternatePath: '/de/pakete',
    enEquivalentPath: '/packages',
    ogImageAlt: 'Monatspakete für Druckvorstufe und Reinzeichnung – Press Ready Art',
    jsonLd,
    mainHtml,
    currentPath: '/de/pakete',
    includePackagesScript: true,
  });
}
