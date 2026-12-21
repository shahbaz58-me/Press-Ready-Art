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
