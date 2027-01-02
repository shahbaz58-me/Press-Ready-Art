(function () {
  'use strict';

  var MEASUREMENT_ID = 'G-PJY6ZE4B3T';
  var CONSENT_KEY = 'pra_cookie_consent';
  var injected = false;

  function readConsent() {
    try {
      var value = window.localStorage.getItem(CONSENT_KEY);
      return value === 'granted' || value === 'denied' ? value : null;
    } catch (_error) {
      return null;
    }
  }

  function writeConsent(value) {
    try {
      window.localStorage.setItem(CONSENT_KEY, value);
    } catch (_error) {}
  }

  function injectAnalytics() {
    if (injected) return;
    injected = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function () {
      window.dataLayer.push(arguments);
    };
    window.gtag('consent', 'update', {
      analytics_storage: 'granted',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied'
    });
    var loader = document.createElement('script');
    loader.async = true;
    loader.src = 'https://www.googletagmanager.com/gtag/js?id=' + MEASUREMENT_ID;
    document.head.appendChild(loader);
    window.gtag('js', new Date());
    window.gtag('config', MEASUREMENT_ID, {
      anonymize_ip: true,
      page_path: window.location.pathname + window.location.search
    });
  }

  function trackEvents() {
    document.querySelectorAll('[data-submit-brief-cta]').forEach(function (element) {
      element.addEventListener('click', function () {
        window.gtag && window.gtag('event', 'begin_brief', {
          event_category: 'lead',
          event_label: 'order_now'
        });
      });
    });
    var form = document.getElementById('projectBriefForm');
    if (form) {
      form.addEventListener('submit', function () {
        window.gtag && window.gtag('event', 'brief_submit_attempt', {
          event_category: 'lead'
        });
      });
    }
  }

  function setConsent(value, closeBanner) {
    writeConsent(value);
    if (value === 'granted') {
      injectAnalytics();
      trackEvents();
    } else if (window.gtag) {
      window.gtag('consent', 'update', {
        analytics_storage: 'denied',
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied'
      });
    }
    if (closeBanner) {
      var banner = document.getElementById('pra-cookie-banner');
      if (banner) banner.hidden = true;
    }
  }

  function showBanner() {
    if (!document.getElementById('pra-cookie-banner')) {
      var banner = document.createElement('aside');
      banner.id = 'pra-cookie-banner';
      banner.setAttribute('role', 'dialog');
      banner.setAttribute('aria-label', 'Cookie consent');
      banner.innerHTML =
        '<div class="pra-cookie-inner">' +
          '<p><strong>Privacy choices</strong><br>We use optional analytics cookies to understand site performance. Essential site features do not require consent.</p>' +
          '<div class="pra-cookie-actions">' +
            '<button type="button" data-pra-consent="denied">Reject optional cookies</button>' +
            '<button type="button" data-pra-consent="granted">Accept analytics</button>' +
          '</div>' +
        '</div>';
      document.body.appendChild(banner);
      banner.querySelectorAll('[data-pra-consent]').forEach(function (button) {
        button.addEventListener('click', function () {
          setConsent(button.getAttribute('data-pra-consent'), true);
        });
      });
    } else {
      document.getElementById('pra-cookie-banner').hidden = false;
    }
  }

  function init() {
    var existing = readConsent();
    if (existing === 'granted') {
      injectAnalytics();
      trackEvents();
    } else if (existing === 'denied') {
      window.dataLayer = window.dataLayer || [];
      window.gtag = window.gtag || function () {
        window.dataLayer.push(arguments);
      };
      window.gtag('consent', 'default', {
        analytics_storage: 'denied',
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied'
      });
    } else {
      window.dataLayer = window.dataLayer || [];
      window.gtag = window.gtag || function () {
        window.dataLayer.push(arguments);
      };
      window.gtag('consent', 'default', {
        analytics_storage: 'denied',
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
        wait_for_update: 500
      });
      showBanner();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
