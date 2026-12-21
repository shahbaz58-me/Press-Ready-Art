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
