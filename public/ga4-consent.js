(function () {
  'use strict';
  var MEASUREMENT_ID = 'G-B2XK50MYWP';
  var CONSENT_KEY = 'pra_analytics_consent_v1';
  var loaded = false;
  function readConsent() { try { return window.localStorage.getItem(CONSENT_KEY); } catch (_error) { return null; } }
  function loadAnalytics() {
    if (loaded) return;
    loaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', MEASUREMENT_ID, { send_page_view: true });
    var script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(MEASUREMENT_ID);
    document.head.appendChild(script);
  }
  function track(name, params) {
    if (loaded && typeof window.gtag === 'function') window.gtag('event', name, params || {});
  }
  window.praTrackGA4Event = track;
  document.addEventListener('pra:ga4', function (event) {
    var detail = event && event.detail;
    if (detail && typeof detail.name === 'string') track(detail.name, detail.params || {});
  });
  document.addEventListener('click', function (event) {
    var target = event.target instanceof Element ? event.target : null;
    var link = target && target.closest('a[href]');
    if (!link) return;
    var href = link.getAttribute('href') || '';
    if (/^(https?:)?\/\/(api\.whatsapp\.com|wa\.me)\//i.test(href)) {
      track('whatsapp_click', { cta_id: link.id || 'whatsapp_link', page_path: window.location.pathname });
    }
  }, true);
  document.addEventListener('change', function (event) {
    var field = event.target;
    if (!(field instanceof HTMLSelectElement) || !['briefProduct', 'modalBriefService'].includes(field.id)) return;
    var selectedService = String(field.value || '').trim();
    if (!selectedService) return;
    track('service_select', { service_name: selectedService, form_id: field.id });
  });
  document.addEventListener('change', function (event) {
    var checkbox = event.target;
    if (!(checkbox instanceof HTMLInputElement) || !checkbox.matches('.pra-calc-checkbox') || !checkbox.checked) return;
    var card = checkbox.closest('.pra-calc-card');
    track('pricing_package_select', {
      package_name: card && card.getAttribute('data-package-name') || 'unspecified',
      selected_service: checkbox.getAttribute('data-name') || 'unspecified',
      page_path: window.location.pathname
    });
  });
  function showConsentBanner() {
    var existing = document.getElementById('praAnalyticsConsent');
    if (existing) { existing.hidden = false; return; }
    var banner = document.createElement('section');
    banner.id = 'praAnalyticsConsent';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-label', 'Analytics preferences');
    banner.style.cssText = 'position:fixed;z-index:1000000;left:16px;right:16px;bottom:16px;max-width:760px;margin:0 auto;padding:18px 20px;background:#fff;border:1px solid #cde3d7;border-radius:16px;box-shadow:0 12px 40px rgba(15,51,37,.18);color:#0f3325;font:14px/1.5 Arial,sans-serif;';
    banner.innerHTML = '<p style="margin:0 0 12px;font-weight:600">Your privacy matters</p><p style="margin:0 0 14px;color:#3d5a4c">Allow optional Google Analytics to help us understand website visits and improve the experience. Analytics will remain off unless you accept. Read our <a href="/privacy-policy" style="color:#0b7a4b;text-decoration:underline">Privacy Policy</a>.</p><div style="display:flex;gap:10px;flex-wrap:wrap"><button type="button" data-pra-consent="accept" style="border:0;border-radius:999px;padding:10px 16px;background:#0b7a4b;color:#fff;font-weight:600;cursor:pointer">Accept analytics</button><button type="button" data-pra-consent="reject" style="border:1px solid #b9d7c7;border-radius:999px;padding:10px 16px;background:#fff;color:#0f3325;font-weight:600;cursor:pointer">Reject optional analytics</button></div>';
    document.body.appendChild(banner);
    banner.addEventListener('click', function (event) {
      var target = event.target instanceof Element ? event.target.closest('[data-pra-consent]') : null;
      if (!target) return;
      var choice = target.getAttribute('data-pra-consent');
      try { window.localStorage.setItem(CONSENT_KEY, choice === 'accept' ? 'accepted' : 'rejected'); } catch (_error) {}
      banner.hidden = true;
      if (choice === 'accept') loadAnalytics();
    });
  }
  function addSettingsControl() {
    var footer = document.querySelector('footer');
    if (!footer || document.getElementById('praCookieSettings')) return;
    var control = document.createElement('button');
    control.id = 'praCookieSettings';
    control.type = 'button';
    control.textContent = 'Cookie settings';
    control.style.cssText = 'background:transparent;border:0;color:inherit;text-decoration:underline;cursor:pointer;font:inherit;';
    control.addEventListener('click', showConsentBanner);
    var legalLinks = footer.querySelector('.pt-6');
    if (legalLinks) legalLinks.appendChild(control);
  }
  var consent = readConsent();
  if (consent === 'accepted') loadAnalytics();
  if (consent !== 'accepted' && consent !== 'rejected') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', showConsentBanner, { once: true });
    else showConsentBanner();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addSettingsControl, { once: true });
  else addSettingsControl();
})();