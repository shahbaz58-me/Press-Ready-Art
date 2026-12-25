/**
 * Reusable German visual modules for /de/ and its related service pages.
 * Uses real local WebP assets (lazy-loaded below the hero) combined with
 * semantic HTML/CSS and crisp inline SVG diagrams so every label stays
 * real, readable, German text. Illustrative schematics are marked as "Musterdarstellung".
 */

export function renderPackagingDielineVisual(_eager = false): string {
  return `<div class="visual-stage">
  <div class="dieline-stage">
    <div class="dieline-svg-wrap">
      <svg viewBox="0 0 380 230" role="img" aria-label="Flache Faltschachtel-Stanzkontur mit Stanzlinie, Rilllinie und 3 mm Beschnitt">
        <rect x="10" y="14" width="360" height="202" rx="4" fill="#F2FBF6" stroke="#25C079" stroke-width="1.5" stroke-dasharray="3 4"/>
        <text x="18" y="30" fill="#168C54" font-family="Plus Jakarta Sans, sans-serif" font-size="10" font-weight="700">Beschnitt (3 mm)</text>
        <!-- Glue flap -->
        <polygon points="24,78 48,66 48,164 24,152" fill="#FFFFFF" stroke="#D93850" stroke-width="1.8"/>
        <!-- Main panels (cut outline) -->
        <rect x="48" y="66" width="76" height="98" fill="#FFFFFF" stroke="#D93850" stroke-width="1.8"/>
        <rect x="124" y="66" width="76" height="98" fill="#FFFFFF" stroke="#D93850" stroke-width="1.8"/>
        <rect x="200" y="66" width="76" height="98" fill="#FFFFFF" stroke="#D93850" stroke-width="1.8"/>
        <rect x="276" y="66" width="76" height="98" fill="#FFFFFF" stroke="#D93850" stroke-width="1.8"/>
        <!-- Top tuck & dust flaps -->
        <path d="M124,66 L124,42 Q124,34 132,34 L192,34 Q200,34 200,42 L200,66" fill="#FFFFFF" stroke="#D93850" stroke-width="1.8"/>
        <path d="M48,66 L56,46 L116,46 L124,66" fill="#FFFFFF" stroke="#D93850" stroke-width="1.8"/>
        <path d="M200,66 L208,46 L268,46 L276,66" fill="#FFFFFF" stroke="#D93850" stroke-width="1.8"/>
        <!-- Bottom flaps -->
        <path d="M48,164 L56,186 L116,186 L124,164" fill="#FFFFFF" stroke="#D93850" stroke-width="1.8"/>
        <path d="M124,164 L124,194 Q124,200 130,200 L194,200 Q200,200 200,194 L200,164" fill="#FFFFFF" stroke="#D93850" stroke-width="1.8"/>
        <path d="M200,164 L208,186 L268,186 L276,164" fill="#FFFFFF" stroke="#D93850" stroke-width="1.8"/>
        <!-- Crease lines -->
        <line x1="48" y1="66" x2="48" y2="164" stroke="#1D6FD8" stroke-width="1.6" stroke-dasharray="5 3"/>
        <line x1="124" y1="66" x2="124" y2="164" stroke="#1D6FD8" stroke-width="1.6" stroke-dasharray="5 3"/>
        <line x1="200" y1="66" x2="200" y2="164" stroke="#1D6FD8" stroke-width="1.6" stroke-dasharray="5 3"/>
        <line x1="276" y1="66" x2="276" y2="164" stroke="#1D6FD8" stroke-width="1.6" stroke-dasharray="5 3"/>
        <line x1="48" y1="66" x2="352" y2="66" stroke="#1D6FD8" stroke-width="1.6" stroke-dasharray="5 3"/>
        <line x1="48" y1="164" x2="352" y2="164" stroke="#1D6FD8" stroke-width="1.6" stroke-dasharray="5 3"/>
        <!-- German panel labels -->
        <text x="86" y="119" text-anchor="middle" fill="#56635C" font-family="Plus Jakarta Sans, sans-serif" font-size="9.5" font-weight="600">Seite A</text>
        <text x="162" y="119" text-anchor="middle" fill="#18221D" font-family="Plus Jakarta Sans, sans-serif" font-size="10" font-weight="700">Front</text>
        <text x="238" y="119" text-anchor="middle" fill="#56635C" font-family="Plus Jakarta Sans, sans-serif" font-size="9.5" font-weight="600">Seite B</text>
        <text x="314" y="119" text-anchor="middle" fill="#56635C" font-family="Plus Jakarta Sans, sans-serif" font-size="9.5" font-weight="600">Rückseite</text>
      </svg>
      <div class="dieline-legend">
        <span class="legend-item"><i class="legend-line legend-line--cut" aria-hidden="true"></i>Stanzlinie</span>
        <span class="legend-item"><i class="legend-line legend-line--crease" aria-hidden="true"></i>Rilllinie</span>
        <span class="legend-item"><i class="legend-line legend-line--bleed" aria-hidden="true"></i>Beschnitt (3 mm)</span>
      </div>
    </div>
    <div class="folded-preview">
      <svg viewBox="0 0 220 165" role="img" aria-label="Aufgerichtete Faltschachtel als schematische Musterdarstellung" style="width:100%;height:auto;display:block;border-radius:4px;background:#F5F8F6">
        <polygon points="110,18 176,48 110,78 44,48" fill="#EAF8F0" stroke="#18221D" stroke-width="2" stroke-linejoin="round"/>
        <polygon points="44,48 110,78 110,144 44,114" fill="#FFFFFF" stroke="#18221D" stroke-width="2" stroke-linejoin="round"/>
        <polygon points="176,48 110,78 110,144 176,114" fill="#25C079" stroke="#18221D" stroke-width="2" stroke-linejoin="round"/>
        <line x1="60" y1="68" x2="94" y2="83" stroke="#168C54" stroke-width="3" stroke-linecap="round"/>
        <line x1="60" y1="84" x2="88" y2="96" stroke="#8FA197" stroke-width="2.5" stroke-linecap="round"/>
        <text x="143" y="102" text-anchor="middle" fill="#FFFFFF" font-family="Plus Jakarta Sans, sans-serif" font-size="10" font-weight="700" transform="rotate(-24 143 102)">3 mm</text>
      </svg>
      <span>Aufgerichtete Faltschachtel</span>
    </div>
  </div>
  <div class="visual-caption">
    <span><strong>Musterdarstellung:</strong> CAD-Aufbau nach Ihren Herstellermaßen</span>
    <span>Ebenen: Cut / Crease / Bleed</span>
  </div>
</div>`;
}

export function renderVectorCompareSlider(_eager = false): string {
  return `<div class="visual-stage">
  <div class="de-compare" data-de-compare style="--compare-pos: 50%">
    <svg class="de-compare__img" viewBox="0 0 795 488" role="img" aria-label="Nachher: Sauber vektorisiertes Emblem mit präzisen Bezier-Kurven" style="background:#FFFFFF">
      <rect width="795" height="488" fill="#FFFFFF"/>
      <polygon points="397,74 562,158 518,342 397,418 276,342 232,158" fill="#18221D"/>
      <polygon points="397,104 532,174 494,326 397,390 300,326 262,174" fill="#25C079"/>
      <polygon points="397,140 468,266 430,266 414,228 380,228 364,266 326,266" fill="#FFFFFF"/>
      <polygon points="397,178 408,204 386,204" fill="#18221D"/>
      <path d="M294,310 C340,342 454,342 500,310" fill="none" stroke="#FFFFFF" stroke-width="10" stroke-linecap="round"/>
      <g stroke="#168C54" stroke-width="1.8" fill="none" opacity="0.85">
        <path d="M397,74 L562,158 L518,342 L397,418"/>
        <line x1="562" y1="158" x2="612" y2="128"/>
        <line x1="518" y1="342" x2="568" y2="352"/>
      </g>
      <g fill="#FFFFFF" stroke="#168C54" stroke-width="2">
        <rect x="392" y="69" width="10" height="10"/>
        <rect x="557" y="153" width="10" height="10"/>
        <rect x="513" y="337" width="10" height="10"/>
        <circle cx="612" cy="128" r="4.5" fill="#25C079"/>
        <circle cx="568" cy="352" r="4.5" fill="#25C079"/>
      </g>
    </svg>
    <div class="de-compare__top">
      <svg class="de-compare__img" viewBox="0 0 795 488" role="img" aria-label="Vorher: Pixelige Rastergrafik vor der manuellen Vektorisierung" shape-rendering="crispEdges" style="background:#F7F9F8">
        <rect width="795" height="488" fill="#F7F9F8"/>
        <g fill="#18221D" opacity="0.9">
          <rect x="372" y="74" width="50" height="24"/><rect x="322" y="98" width="150" height="24"/><rect x="272" y="122" width="250" height="24"/>
          <rect x="232" y="146" width="330" height="60"/><rect x="248" y="206" width="298" height="60"/><rect x="264" y="266" width="266" height="60"/>
          <rect x="296" y="326" width="202" height="36"/><rect x="336" y="362" width="122" height="30"/><rect x="372" y="392" width="50" height="26"/>
        </g>
        <g fill="#25C079" opacity="0.72">
          <rect x="372" y="106" width="50" height="22"/><rect x="322" y="128" width="150" height="24"/><rect x="268" y="152" width="258" height="58"/>
          <rect x="278" y="210" width="238" height="58"/><rect x="296" y="268" width="202" height="56"/><rect x="336" y="324" width="122" height="34"/>
          <rect x="372" y="358" width="50" height="32"/>
        </g>
        <g fill="#FFFFFF" opacity="0.92">
          <rect x="380" y="140" width="34" height="34"/><rect x="364" y="174" width="66" height="34"/><rect x="348" y="208" width="98" height="34"/>
          <rect x="330" y="242" width="38" height="28"/><rect x="426" y="242" width="38" height="28"/>
          <rect x="304" y="302" width="186" height="18"/>
        </g>
        <rect x="384" y="182" width="26" height="24" fill="#18221D"/>
      </svg>
    </div>
    <div class="de-compare__divider" aria-hidden="true"></div>
    <div class="de-compare__handle" aria-hidden="true">&harr;</div>
    <input type="range" class="de-compare__range" min="5" max="95" value="50" aria-label="Vergleich zwischen Pixelgrafik und Vektor mit Ankerpunkten">
  </div>
  <div class="compare-labels">
    <span>Vorher: Pixelgrafik</span>
    <span>Nachher: Vektor mit Ankerpunkten</span>
  </div>
  <div class="visual-caption">
    <span><strong>Reales Beispiel:</strong> Manuelle Nachzeichnung ohne Auto-Trace-Chaos</span>
    <span>Schieberegler ziehen</span>
  </div>
</div>`;
}

export function renderColorSeparationVisual(_eager = false): string {
  return `<div class="visual-stage">
  <div class="plates-stage">
    <div class="plates-source">
      <svg viewBox="0 0 280 210" role="img" aria-label="Schematische Farbseparation in C, M, Y und K Platten" style="width:100%;height:auto;display:block;border-radius:4px;background:#F3F7F5">
        <rect x="14" y="14" width="118" height="84" rx="4" fill="#E6F7FD" stroke="#00AEEF" stroke-width="1.8"/>
        <circle cx="73" cy="56" r="24" fill="#00AEEF" opacity="0.85"/>
        <text x="24" y="30" fill="#0077AA" font-family="Plus Jakarta Sans, sans-serif" font-size="11" font-weight="800">C</text>
        <rect x="148" y="14" width="118" height="84" rx="4" fill="#FDE8F3" stroke="#EC008C" stroke-width="1.8"/>
        <circle cx="207" cy="56" r="24" fill="#EC008C" opacity="0.85"/>
        <text x="158" y="30" fill="#A60062" font-family="Plus Jakarta Sans, sans-serif" font-size="11" font-weight="800">M</text>
        <rect x="14" y="112" width="118" height="84" rx="4" fill="#FEF8DF" stroke="#E5B800" stroke-width="1.8"/>
        <circle cx="73" cy="154" r="24" fill="#FFF200" stroke="#D5B200" stroke-width="1"/>
        <text x="24" y="128" fill="#8D6E00" font-family="Plus Jakarta Sans, sans-serif" font-size="11" font-weight="800">Y</text>
        <rect x="148" y="112" width="118" height="84" rx="4" fill="#ECEFED" stroke="#18221D" stroke-width="1.8"/>
        <circle cx="207" cy="154" r="24" fill="#18221D"/>
        <text x="158" y="128" fill="#18221D" font-family="Plus Jakarta Sans, sans-serif" font-size="11" font-weight="800">K</text>
      </svg>
      <span>Gesamtmotiv &rarr; getrennte Farbplatten</span>
    </div>
    <div class="plates-stack" role="list" aria-label="Einzelne Farbauszüge">
      <div class="plate-strip" role="listitem">
        <strong><i class="swatch" style="background:#00AEEF" aria-hidden="true"></i>Cyan (C)</strong>
        <em>Rasterwinkel 15&deg;</em>
      </div>
      <div class="plate-strip" role="listitem">
        <strong><i class="swatch" style="background:#EC008C" aria-hidden="true"></i>Magenta (M)</strong>
        <em>Rasterwinkel 75&deg;</em>
      </div>
      <div class="plate-strip" role="listitem">
        <strong><i class="swatch" style="background:#FFF200" aria-hidden="true"></i>Gelb / Yellow (Y)</strong>
        <em>Rasterwinkel 0&deg;</em>
      </div>
      <div class="plate-strip" role="listitem">
        <strong><i class="swatch" style="background:#18221D" aria-hidden="true"></i>Schwarz / Key (K)</strong>
        <em>100 % K für Text</em>
      </div>
      <div class="plate-strip" role="listitem">
        <strong><i class="swatch" style="background:#25C079" aria-hidden="true"></i>Pantone-Vollton</strong>
        <em>Sonderkanal</em>
      </div>
      <div class="plate-strip" role="listitem">
        <strong><i class="swatch" style="background:#FFFFFF" aria-hidden="true"></i>Weißunterdruck</strong>
        <em>Mit Unterfüllung</em>
      </div>
    </div>
  </div>
  <div class="visual-caption">
    <span><strong>Musterdarstellung:</strong> Kanalaufbau für PSO Coated v3 / FOGRA51 &amp; Siebdruck</span>
    <span>Getrennte Druckplatten</span>
  </div>
</div>`;
}

export function renderTextileDtfVisual(_eager = false): string {
  return `<div class="visual-stage">
  <div class="dtf-strip">
    <div class="dtf-step">
      <div class="dtf-step__canvas">
        <svg viewBox="0 0 120 120" role="img" aria-label="Nahtloser Textilrapport als Ausgangsgrafik">
          <rect width="120" height="120" rx="6" fill="#163228"/>
          <g fill="#25C079">
            <circle cx="30" cy="30" r="14"/><circle cx="90" cy="30" r="14"/>
            <circle cx="60" cy="60" r="16"/><circle cx="30" cy="90" r="14"/><circle cx="90" cy="90" r="14"/>
          </g>
          <g fill="#F4EFE6">
            <circle cx="60" cy="30" r="6"/><circle cx="30" cy="60" r="6"/><circle cx="90" cy="60" r="6"/><circle cx="60" cy="90" r="6"/>
          </g>
        </svg>
      </div>
      <div>
        <div class="dtf-step__label">1. Ausgangsgrafik</div>
        <div class="dtf-step__sub">Bereinigtes Motiv oder Rapport</div>
      </div>
    </div>
    <div class="dtf-step">
      <div class="dtf-step__canvas dtf-step__canvas--checker">
        <svg viewBox="0 0 120 120" role="img" aria-label="Transparente PNG-Datei mit Weißunterdruck-Kontur">
          <rect x="22" y="24" width="76" height="72" rx="10" fill="#FFFFFF" stroke="#25C079" stroke-width="2" stroke-dasharray="4 3"/>
          <circle cx="60" cy="54" r="20" fill="#18221D"/>
          <path d="M50 54l7 7 14-14" fill="none" stroke="#25C079" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
          <text x="60" y="88" text-anchor="middle" fill="#18221D" font-family="Plus Jakarta Sans, sans-serif" font-size="9.5" font-weight="700">300 dpi · PNG</text>
        </svg>
      </div>
      <div>
        <div class="dtf-step__label">2. Transparente PNG</div>
        <div class="dtf-step__sub">Saubere Kante + Weißunterdruck</div>
      </div>
    </div>
    <div class="dtf-step">
      <div class="dtf-step__canvas dtf-step__canvas--shirt">
        <svg viewBox="0 0 120 120" role="img" aria-label="Schematische Darstellung eines bedruckten dunklen T-Shirts">
          <path d="M36 22 L48 16 Q60 26 72 16 L84 22 L104 38 L92 54 L82 46 L82 104 L38 104 L38 46 L28 54 L16 38 Z" fill="#2A3630" stroke="#56635C" stroke-width="1.5"/>
          <rect x="47" y="42" width="26" height="26" rx="4" fill="#25C079"/>
          <path d="M54 55l4 4 8-8" fill="none" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </div>
      <div>
        <div class="dtf-step__label">3. Bedrucktes Shirt</div>
        <div class="dtf-step__sub">Ohne weißen Kleberand</div>
      </div>
    </div>
  </div>
  <div class="visual-caption">
    <span><strong>Musterdarstellung:</strong> Vom Motiv zur DTF-Transferdatei</span>
    <span>Inkl. Druckbogen &amp; Rapport</span>
  </div>
</div>`;
}

export function renderLabelAdaptationVisual(): string {
  return `<div class="visual-stage">
  <div class="label-stage">
    <div class="label-master">
      <svg viewBox="0 0 220 165" role="img" aria-label="Master-Produktetikett als schematische Vorlage für Sprachversionen" style="width:100%;height:auto;display:block;border-radius:4px;background:#F4F7F5">
        <rect x="24" y="16" width="172" height="133" rx="8" fill="#FFFFFF" stroke="#18221D" stroke-width="2"/>
        <rect x="24" y="16" width="172" height="32" rx="8" fill="#18221D"/>
        <rect x="24" y="34" width="172" height="14" fill="#18221D"/>
        <text x="110" y="37" text-anchor="middle" fill="#25C079" font-family="Plus Jakarta Sans, sans-serif" font-size="11" font-weight="800">MASTER-ETIKETT</text>
        <rect x="42" y="64" width="88" height="10" rx="2" fill="#18221D"/>
        <rect x="42" y="82" width="136" height="7" rx="2" fill="#9AA9A1"/>
        <rect x="42" y="95" width="118" height="7" rx="2" fill="#BAC6BF"/>
        <rect x="42" y="114" width="60" height="22" rx="3" fill="#EAF8F0" stroke="#25C079" stroke-width="1.5"/>
        <text x="72" y="129" text-anchor="middle" fill="#168C54" font-family="Plus Jakarta Sans, sans-serif" font-size="9" font-weight="700">DE · FR · IT</text>
        <g fill="#18221D">
          <rect x="128" y="114" width="3" height="22"/><rect x="134" y="114" width="2" height="22"/><rect x="139" y="114" width="4" height="22"/>
          <rect x="146" y="114" width="2" height="22"/><rect x="151" y="114" width="3" height="22"/><rect x="157" y="114" width="2" height="22"/><rect x="162" y="114" width="4" height="22"/><rect x="169" y="114" width="2" height="22"/>
        </g>
      </svg>
      <span>1 Master-Vorlage &rarr; 4 Sprachversionen</span>
    </div>
    <div class="label-variants" role="list" aria-label="Sprachvarianten eines Etiketts">
      <div class="label-variant" role="listitem">
        <span class="label-lang">DE</span>
        <div class="label-copy">
          <strong>Deutsch (Master)</strong>
          <span>Pflichttext, Zutaten, Hinweise</span>
        </div>
        <span class="label-ean">EAN-13</span>
      </div>
      <div class="label-variant" role="listitem">
        <span class="label-lang">FR</span>
        <div class="label-copy">
          <strong>Französisch</strong>
          <span>Layout &amp; Ruhezone erhalten</span>
        </div>
        <span class="label-ean">EAN-13</span>
      </div>
      <div class="label-variant" role="listitem">
        <span class="label-lang">IT</span>
        <div class="label-copy">
          <strong>Italienisch</strong>
          <span>Angepasster Umbruch &amp; Schriftgrad</span>
        </div>
        <span class="label-ean">EAN-13</span>
      </div>
      <div class="label-variant" role="listitem">
        <span class="label-lang">EN</span>
        <div class="label-copy">
          <strong>Englisch</strong>
          <span>Konsistente Marken-Hierarchie</span>
        </div>
        <span class="label-ean">EAN-13</span>
      </div>
    </div>
  </div>
  <div class="visual-caption">
    <span><strong>Musterdarstellung:</strong> Adaption nach Ihren gelieferten Übersetzungen</span>
    <span>Druck-PDFs je Variante</span>
  </div>
</div>`;
}

export const PREFLIGHT_HOTSPOTS = [
  {
    id: '1',
    title: 'Endformat',
    detail: 'Wir prüfen das exakte Fertigmaß nach Ihrer Bestellung und richten alle Text- und Logoabstände sauber innerhalb der Sicherheitszone aus.',
    top: '20%',
    left: '16%',
  },
  {
    id: '2',
    title: '3 mm Beschnitt',
    detail: 'Hintergrundflächen und Bilder laufen über die Schnittmarken hinaus, damit beim Schneiden keine weißen Blitzer an den Kanten entstehen.',
    top: '7%',
    left: '48%',
  },
  {
    id: '3',
    title: 'Überdrucken',
    detail: 'Schwarzer Kleintext, Stanzlinien und Lackebenen werden korrekt auf Überdrucken gestellt, damit darunterliegende Flächen nicht ausgespart werden.',
    top: '44%',
    left: '74%',
  },
  {
    id: '4',
    title: 'Farbmodus',
    detail: 'Wir kontrollieren CMYK-Profile wie PSO Coated v3 (FOGRA51), definierte Pantone-Volltonkanäle sowie den Gesamtfarbauftrag nach Druckvorgabe.',
    top: '61%',
    left: '28%',
  },
  {
    id: '5',
    title: 'Schriften',
    detail: 'Alle Schriften werden eingebettet oder nach Wunsch in saubere Vektorpfade umgewandelt, sodass auf keinem RIP-System Laufweiten verrutschen.',
    top: '39%',
    left: '34%',
  },
  {
    id: '6',
    title: 'Stanzkontur',
    detail: 'Stanz-, Rill- und Perforationslinien liegen auf getrennten, benannten Sonderfarben-Ebenen und sind nicht mit dem Druckbild verschmolzen.',
    top: '72%',
    left: '64%',
  },
];

export function renderPreflightHotspotGraphic(): string {
  const pins = PREFLIGHT_HOTSPOTS.map(
    (h, i) => `<button type="button" class="hotspot-pin${i === 0 ? ' is-active' : ''}" data-hotspot-pin="${h.id}" style="top:${h.top};left:${h.left}" aria-label="${h.id}. ${h.title}" aria-pressed="${i === 0 ? 'true' : 'false'}">${h.id}</button>`
  ).join('\n      ');

  const listItems = PREFLIGHT_HOTSPOTS.map(
    (h, i) => `<li class="hotspot-item${i === 0 ? ' is-active' : ''}" data-hotspot-item="${h.id}">
        <button type="button">
          <span class="hotspot-num">${h.id}</span>
          <span>
            <strong>${h.title}</strong>
            <span>${h.detail}</span>
          </span>
        </button>
      </li>`
  ).join('\n      ');

  return `<div class="preflight-layout">
  <div class="print-sheet" aria-label="Interaktive Druckbogen-Prüfung (Musterdarstellung)">
    <div class="sheet-bleed">
      <div class="sheet-trim">
        <span class="sheet-crop sheet-crop--tl" aria-hidden="true"></span>
        <span class="sheet-crop sheet-crop--tr" aria-hidden="true"></span>
        <span class="sheet-crop sheet-crop--bl" aria-hidden="true"></span>
        <span class="sheet-crop sheet-crop--br" aria-hidden="true"></span>
        <div class="sheet-dieline-zone">
          <div>
            <div class="sheet-mock-title">Druckbogen-Prüfansicht</div>
            <p class="sheet-mock-copy">Produkttext in eingebetteter Schrift oder Pfaden mit sauberem Sicherheitsabstand zur Schnittkante.</p>
            <div class="sheet-cmyk-bar">
              <i class="swatch" style="background:#00AEEF" aria-hidden="true"></i>
              <i class="swatch" style="background:#EC008C" aria-hidden="true"></i>
              <i class="swatch" style="background:#FFF200" aria-hidden="true"></i>
              <i class="swatch" style="background:#18221D" aria-hidden="true"></i>
              <span>CMYK · FOGRA51</span>
            </div>
          </div>
          <div class="sheet-overprint-box">
            Sonderkanal / Überdrucken
            <span>Lack, Stanzlinie &amp; 100 % K sauber getrennt</span>
          </div>
        </div>
        <div class="sheet-footer-meta">
          <span>Musterdarstellung: Druckbogen</span>
          <span>3 mm Beschnitt · PDF/X-4</span>
        </div>
      </div>
    </div>
    ${pins}
  </div>

  <ol class="hotspot-list" aria-label="Prüfpunkte im Detail">
    ${listItems}
  </ol>
</div>`;
}

export function renderWorkflowStepIcon(step: 1 | 2 | 3 | 4): string {
  switch (step) {
    case 1:
      return `<svg viewBox="0 0 28 28" fill="none" aria-hidden="true"><path d="M14 19V7M14 7l-4.5 4.5M14 7l4.5 4.5" stroke="#168C54" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 19v2a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2" stroke="#18221D" stroke-width="2" stroke-linecap="round"/></svg>`;
    case 2:
      return `<svg viewBox="0 0 28 28" fill="none" aria-hidden="true"><rect x="5" y="4" width="18" height="20" rx="2.5" stroke="#18221D" stroke-width="2"/><path d="M9.5 11h9M9.5 15.5h6M9.5 20l2-2" stroke="#168C54" stroke-width="2" stroke-linecap="round"/></svg>`;
    case 3:
      return `<svg viewBox="0 0 28 28" fill="none" aria-hidden="true"><path d="M5 20c4-9 8-12 18-12" stroke="#18221D" stroke-width="2" stroke-linecap="round"/><rect x="3" y="18" width="5" height="5" fill="#FFFFFF" stroke="#168C54" stroke-width="2"/><rect x="20" y="5.5" width="5" height="5" fill="#FFFFFF" stroke="#168C54" stroke-width="2"/><circle cx="14" cy="10" r="2.2" fill="#25C079"/></svg>`;
    case 4:
      return `<svg viewBox="0 0 28 28" fill="none" aria-hidden="true"><path d="M14 5v12M14 17l-4.5-4.5M14 17l4.5-4.5" stroke="#168C54" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 19v2a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2" stroke="#18221D" stroke-width="2" stroke-linecap="round"/></svg>`;
  }
}

export function renderBeforeAfterHeroByService(
  slug: 'verpackungsdruckvorstufe' | 'manuelle-vektorisierung' | 'farbseparation' | 'textildruck-artwork' | 'pod-druckvorstufe'
): string {
  switch (slug) {
    case 'verpackungsdruckvorstufe':
      return renderPackagingDielineVisual(true);
    case 'manuelle-vektorisierung':
      return renderVectorCompareSlider(true);
    case 'farbseparation':
      return renderColorSeparationVisual(true);
    case 'pod-druckvorstufe':
      return renderPodFormatsVisual();
    case 'textildruck-artwork':
      return renderTextileDtfVisual(true);
  }
}

export function renderPodFormatsVisual(): string {
  const formats: Array<[string, string]> = [['Poster', '2 / 3'], ['Tasse', '2 / 1'], ['Handyhülle', '1 / 2'], ['Stofftasche', '1 / 1']];
  const tiles = formats
    .map(([label, ratio]) => `<li style="display:flex;flex-direction:column;align-items:center;justify-content:space-between;gap:10px;padding:16px;border:1px solid var(--de-border);border-radius:4px;background:#fff;min-height:190px"><span aria-hidden="true" style="display:flex;flex:1;align-items:center"><span style="display:block;width:${label === 'Handyhülle' ? '54px' : '96px'};aspect-ratio:${ratio};background:#e4fef1;border:1px dashed #1dbf73;border-radius:3px"></span></span><strong style="font-size:13px">${label}</strong></li>`)
    .join('');
  return `<figure style="margin:0"><ul style="list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px">${tiles}</ul><figcaption style="margin-top:10px;font-size:13px;color:var(--de-muted)">Ein Motiv, angepasst an vier Druckflächen</figcaption></figure>`;
}
