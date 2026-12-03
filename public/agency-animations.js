/**
 * Press Ready Art - Print & Prepress Production Studio UI & Motion Engine
 * Handles scroll progress bar, ambient particle canvas, magnetic cursor,
 * 3D card tilt, scroll reveal animations, mobile nav, and FAQ accordion.
 * All authenticated briefs, files, status workflows, and conversations are
 * powered by Supabase in /src/portal.ts.
 */

function runStudioMotionBootstrap() {
  if (document.documentElement.dataset.praInitialized === 'true') return;
  document.documentElement.dataset.praInitialized = 'true';
  document.documentElement.setAttribute('data-pra-client', 'true');

  const preloader = document.getElementById('press-ready-art-preloader');
  if (preloader) preloader.remove();
  if (document.body) {
    document.body.style.overflow = '';
  }

  initInteractiveFeedback();
  initBackgroundCanvas();
  initHeroScrollParallax();
  initHeroMouseParallax();
  initTilt3D();
  initScrollAnimations();
  initMobileNav();
  initFaqAccordion();
  initScrollProgressBar();
  initBlurUpImages();
  initStartDiscussionActions();
  initServiceDropdown();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', runStudioMotionBootstrap);
} else {
  runStudioMotionBootstrap();
}


/* ==========================================================================
   2. AMBIENT EMERALD PARTICLE CANVAS
   ========================================================================== */
function initBackgroundCanvas() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const canvas = document.getElementById('ambientCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let width = (canvas.width = window.innerWidth);
  let height = (canvas.height = window.innerHeight);

  window.addEventListener('resize', () => {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
  });

  const particleCount = Math.min(width < 768 ? 18 : 42, 48);
  const particles = [];
  const mouse = { x: -1000, y: -1000, radius: 130 };

  window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
  });
  window.addEventListener('mouseleave', () => {
    mouse.x = -1000;
    mouse.y = -1000;
  });

  for (let i = 0; i < particleCount; i++) {
    particles.push({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.3,
      vy: (Math.random() - 0.5) * 0.3,
      size: Math.random() * 1.8 + 0.8,
      baseAlpha: Math.random() * 0.25 + 0.1
    });
  }

  function animate() {
    ctx.clearRect(0, 0, width, height);

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;

      if (p.x < 0) p.x = width;
      if (p.x > width) p.x = 0;
      if (p.y < 0) p.y = height;
      if (p.y > height) p.y = 0;

      const dx = mouse.x - p.x;
      const dy = mouse.y - p.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < mouse.radius && dist > 0) {
        const force = (mouse.radius - dist) / mouse.radius;
        p.x -= (dx / dist) * force * 2.5;
        p.y -= (dy / dist) * force * 2.5;
      }

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(44, 212, 139, ${p.baseAlpha})`;
      ctx.fill();

      for (let j = i + 1; j < particles.length; j++) {
        const p2 = particles[j];
        const d = Math.hypot(p.x - p2.x, p.y - p2.y);
        if (d < 105) {
          ctx.beginPath();
          ctx.strokeStyle = `rgba(92, 235, 169, ${0.09 * (1 - d / 105)})`;
          ctx.lineWidth = 0.7;
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();
        }
      }
    }

    requestAnimationFrame(animate);
  }
  animate();
}

/* ==========================================================================
   2B. GSAP SCROLL-TRIGGERED PARALLAX FOR HERO CASE-BOARD
   ========================================================================== */
function initHeroScrollParallax() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const heroStage = document.getElementById('heroVisualStage');
  if (!heroStage) return;

  const board = heroStage.firstElementChild;
  const stageImages = heroStage.querySelectorAll('img');

  if (typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined') {
    window.gsap.registerPlugin(window.ScrollTrigger);

    if (board) {
      window.gsap.fromTo(
        board,
        {
          transformPerspective: 1200,
          rotateX: 2.5,
          y: 12
        },
        {
          transformPerspective: 1200,
          rotateX: -1,
          y: -14,
          ease: 'power1.out',
          scrollTrigger: {
            trigger: heroStage,
            start: 'top 85%',
            end: 'bottom 15%',
            scrub: 1.15,
            invalidateOnRefresh: true
          }
        }
      );
    }

    if (stageImages.length) {
      window.gsap.fromTo(
        stageImages,
        { scale: 1.05, yPercent: -4 },
        {
          scale: 1,
          yPercent: 4,
          ease: 'none',
          scrollTrigger: {
            trigger: heroStage,
            start: 'top 85%',
            end: 'bottom 15%',
            scrub: 1.1,
            invalidateOnRefresh: true
          }
        }
      );
    }
  } else {
    let ticking = false;
    window.addEventListener('scroll', () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const rect = heroStage.getBoundingClientRect();
          const windowHeight = window.innerHeight;
          if (rect.top < windowHeight && rect.bottom > 0) {
            const scrollProgress = (windowHeight - rect.top) / (windowHeight + rect.height);
            const translateY = (scrollProgress - 0.5) * 20;
            if (board) {
              board.style.transform = `translate3d(0, ${translateY.toFixed(2)}px, 0)`;
            }
          }
          ticking = false;
        });
        ticking = true;
      }
    }, { passive: true });
  }
}

/* ==========================================================================
   2C. HERO BACKGROUND AMBIENT MOUSE PARALLAX
   ========================================================================== */
function initHeroMouseParallax() {
  if (window.matchMedia('(pointer: coarse)').matches) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const heroSection = document.getElementById('home');
  if (!heroSection) return;

  const orb1 = heroSection.querySelector('.hero-orb-1');
  const orb2 = heroSection.querySelector('.hero-orb-2');
  const orb3 = heroSection.querySelector('.hero-orb-3');
  const cyberGrid = heroSection.querySelector('.hero-cyber-grid');

  let targetX = 0;
  let targetY = 0;
  let currentX = 0;
  let currentY = 0;

  heroSection.addEventListener('mousemove', (e) => {
    const rect = heroSection.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    targetX = x * 32;
    targetY = y * 32;
  });

  heroSection.addEventListener('mouseleave', () => {
    targetX = 0;
    targetY = 0;
  });

  function updateHeroParallax() {
    currentX += (targetX - currentX) * 0.08;
    currentY += (targetY - currentY) * 0.08;

    if (orb1) orb1.style.transform = `translate(calc(-50% + ${currentX * 0.7}px), ${currentY * 0.7}px)`;
    if (orb2) orb2.style.transform = `translate(${currentX * -1.0}px, ${currentY * -1.0}px)`;
    if (orb3) orb3.style.transform = `translate(${currentX * 1.1}px, ${currentY * 1.1}px)`;
    if (cyberGrid) cyberGrid.style.transform = `perspective(650px) rotateX(55deg) translate3d(${currentX * 0.4}px, ${currentY * 0.25}px, 0)`;

    requestAnimationFrame(updateHeroParallax);
  }

  requestAnimationFrame(updateHeroParallax);
}

/* ==========================================================================
   3. SUBTLE 3D CARD TILT WITH EMERALD SPECULAR GLARE
   ========================================================================== */
function initTilt3D() {
  if (window.matchMedia('(pointer: coarse)').matches) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const tiltCards = document.querySelectorAll('.tilt-card');
  tiltCards.forEach((card) => {
    let glare = card.querySelector('.tilt-glare');
    if (!glare) {
      glare = document.createElement('div');
      glare.className = 'tilt-glare pointer-events-none absolute inset-0 rounded-2xl opacity-0 transition-opacity duration-300';
      glare.style.background = 'radial-gradient(circle 240px at 50% 50%, rgba(44, 212, 139, 0.14), transparent 70%)';
      card.appendChild(glare);
    }

    card.addEventListener('mousemove', (e) => {
      const rect = card.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const centerX = rect.width / 2;
      const centerY = rect.height / 2;

      const rotateX = ((y - centerY) / centerY) * -6;
      const rotateY = ((x - centerX) / centerX) * 6;

      card.style.transform = `perspective(1000px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translateY(-3px)`;
      glare.style.opacity = '1';
      glare.style.background = `radial-gradient(circle 250px at ${x}px ${y}px, rgba(44, 212, 139, 0.16), transparent 75%)`;
    });

    card.addEventListener('mouseleave', () => {
      card.style.transform = 'perspective(1000px) rotateX(0deg) rotateY(0deg) translateY(0px)';
      glare.style.opacity = '0';
    });
  });
}

/* ==========================================================================
   4. SCROLL REVEAL OBSERVER
   ========================================================================== */
function initScrollAnimations() {
  const elements = document.querySelectorAll('.reveal-on-scroll');
  if (!elements.length) return;

  if (!('IntersectionObserver' in window)) {
    elements.forEach((el) => el.classList.add('is-revealed'));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-revealed');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.1 }
  );
  elements.forEach((el) => observer.observe(el));
}

/* ==========================================================================
   4B. SLIM EMERALD TOP SCROLL PROGRESS INDICATOR BAR
   ========================================================================== */
function initScrollProgressBar() {
  const progressBar = document.getElementById('scrollProgressBar');
  if (!progressBar) return;

  let ticking = false;

  function updateProgress() {
    const scrollTop = window.pageYOffset || document.documentElement.scrollTop || document.body.scrollTop || 0;
    const scrollHeight = document.documentElement.scrollHeight || document.body.scrollHeight || 1;
    const clientHeight = window.innerHeight || document.documentElement.clientHeight || 1;
    const scrollableDistance = scrollHeight - clientHeight;

    const progress = scrollableDistance > 0 ? (scrollTop / scrollableDistance) * 100 : 0;
    const clamped = Math.min(Math.max(progress, 0), 100);

    progressBar.style.width = clamped + '%';
    ticking = false;
  }

  window.addEventListener('scroll', () => {
    if (!ticking) {
      window.requestAnimationFrame(updateProgress);
      ticking = true;
    }
  }, { passive: true });

  window.addEventListener('resize', () => {
    if (!ticking) {
      window.requestAnimationFrame(updateProgress);
      ticking = true;
    }
  }, { passive: true });

  updateProgress();
}

/* ==========================================================================
   5. MOBILE MENU TOGGLE
   ========================================================================== */
function initMobileNav() {
  const mobileBtn = document.getElementById('mobileMenuBtn');
  const mobileMenu = document.getElementById('mobileMenu');
  const menuIcon = document.getElementById('menuIcon');
  const mobileLinks = document.querySelectorAll('.mobile-nav-item');
  if (!mobileBtn || !mobileMenu) return;

  function setMenuState(open) {
    if (open) {
      mobileMenu.classList.remove('hidden');
      void mobileMenu.offsetWidth;
      mobileMenu.classList.add('mobile-menu-open');
      mobileBtn.setAttribute('aria-expanded', 'true');
      if (menuIcon) {
        menuIcon.classList.remove('fa-bars');
        menuIcon.classList.add('fa-xmark');
      }
    } else {
      mobileMenu.classList.remove('mobile-menu-open');
      mobileBtn.setAttribute('aria-expanded', 'false');
      if (menuIcon) {
        menuIcon.classList.remove('fa-xmark');
        menuIcon.classList.add('fa-bars');
      }
      setTimeout(() => {
        if (!mobileMenu.classList.contains('mobile-menu-open')) {
          mobileMenu.classList.add('hidden');
        }
      }, 300);
    }
  }

  mobileBtn.addEventListener('click', () => {
    const isOpen = mobileMenu.classList.contains('mobile-menu-open');
    setMenuState(!isOpen);
  });

  mobileLinks.forEach((link) => {
    link.addEventListener('click', () => setMenuState(false));
  });
}

/* ==========================================================================
   6. MINIMAL PRINT-PRODUCTION FAQ ACCORDION
   ========================================================================== */
function initFaqAccordion() {
  const accordion = document.querySelector('[data-faq-accordion]');
  if (!accordion) return;

  const items = Array.from(accordion.querySelectorAll('.faq-item'));

  function setItemState(item, open) {
    const trigger = item.querySelector('.faq-trigger');
    const panel = item.querySelector('.faq-panel');
    const icon = item.querySelector('.faq-icon');
    if (!trigger || !panel) return;

    trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
    panel.setAttribute('aria-hidden', open ? 'false' : 'true');

    if (open) {
      item.classList.add('border-[#2cd48b]');
      item.classList.remove('border-[#145b3f]');
      panel.classList.add('grid-rows-[1fr]');
      panel.classList.remove('grid-rows-[0fr]');
      if (icon) icon.classList.add('rotate-45', 'text-[#032215]', 'bg-[#2cd48b]', 'border-[#2cd48b]');
      if (icon) icon.classList.remove('text-[#5ceba9]', 'bg-[#063824]', 'border-[#145b3f]');
    } else {
      item.classList.remove('border-[#2cd48b]');
      item.classList.add('border-[#145b3f]');
      panel.classList.remove('grid-rows-[1fr]');
      panel.classList.add('grid-rows-[0fr]');
      if (icon) icon.classList.remove('rotate-45', 'text-[#032215]', 'bg-[#2cd48b]', 'border-[#2cd48b]');
      if (icon) icon.classList.add('text-[#5ceba9]', 'bg-[#063824]', 'border-[#145b3f]');
    }
  }

  items.forEach((item) => {
    const trigger = item.querySelector('.faq-trigger');
    if (!trigger) return;

    trigger.addEventListener('click', () => {
      const isCurrentlyOpen = trigger.getAttribute('aria-expanded') === 'true';
      items.forEach((other) => setItemState(other, false));
      if (!isCurrentlyOpen) {
        setItemState(item, true);
      }
    });
  });

  // Keep FAQ SearchAction JSON-LD target aligned with active origin and expand matching ?q= query
  const faqSchemaScript = document.getElementById('faqJsonLd');
  if (faqSchemaScript && typeof window !== 'undefined' && window.location.origin) {
    try {
      const schemaData = JSON.parse(faqSchemaScript.textContent || '{}');
      const baseUrl = window.location.origin + window.location.pathname;
      schemaData.url = `${baseUrl}#faq`;
      if (schemaData.potentialAction && schemaData.potentialAction.target) {
        schemaData.potentialAction.target.urlTemplate = `${baseUrl}?q={search_term_string}#faq`;
      }
      faqSchemaScript.textContent = JSON.stringify(schemaData, null, 2);
    } catch (_e) {
      // Ignore JSON-LD parse errors
    }
  }

  try {
    const params = new URLSearchParams(window.location.search);
    const q = (params.get('q') || '').trim().toLowerCase();
    if (q) {
      const match = items.find((item) => (item.textContent || '').toLowerCase().includes(q));
      if (match) {
        items.forEach((other) => setItemState(other, false));
        setItemState(match, true);
        match.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  } catch (_e) {
    // Ignore URL search parsing errors
  }
}

/* ==========================================================================
   7. BLUR-UP PROGRESSIVE LAZY-LOADED IMAGES
   ========================================================================== */
function initBlurUpImages() {
  const images = document.querySelectorAll('img.blur-up-img, .blur-up-container img');
  if (!images.length) return;

  images.forEach((img) => {
    const markLoaded = () => {
      img.classList.add('is-loaded');
      const container = img.closest('.blur-up-container');
      if (container) container.classList.add('is-loaded');
    };

    if (img.complete && img.naturalWidth > 0) {
      markLoaded();
    } else {
      img.addEventListener('load', markLoaded, { once: true });
      img.addEventListener(
        'error',
        () => {
          if (!img.dataset.retried) {
            img.dataset.retried = 'true';
            const originalSrc = img.getAttribute('src') || '';
            if (originalSrc.startsWith('/assets/')) {
              img.src = originalSrc.replace('/assets/', './assets/');
              return;
            }
          }
          markLoaded();
        },
        { once: true }
      );
    }
  });
}

/* ==========================================================================
   8. START DISCUSSION CTA SCROLL & FOCUS HANDLER
   ========================================================================== */
function initStartDiscussionActions() {
  const triggers = document.querySelectorAll('[data-start-discussion]');
  if (!triggers.length) return;

  triggers.forEach((trigger) => {
    trigger.addEventListener('click', (e) => {
      const contactSection = document.getElementById('contact');
      const nameInput = document.getElementById('clientNameInput');
      const descInput = document.getElementById('projectScopeDesc');
      if (!contactSection) return;

      e.preventDefault();
      contactSection.scrollIntoView({ behavior: 'smooth', block: 'start' });

      window.setTimeout(() => {
        if (nameInput && !nameInput.value.trim()) {
          nameInput.focus({ preventScroll: true });
        } else if (descInput) {
          descInput.focus({ preventScroll: true });
        }
      }, 450);
    });
  });
}

/* ==========================================================================
   9. SERVICE NEEDED DROPDOWN UI & SELECTION ENGINE
   ========================================================================== */
const STUDIO_SERVICES = [
  'Manual Vector Tracing',
  'Sublimation for Print',
  'AI generated to DTF',
  'Merchandise Design',
  'Custom Artwork',
  'Print Production Ready',
  'Seamless Pattern Design',
  'Color Separation',
  'Textile Artwork',
  'Artwork Cleanup',
  'Pending Confirmation'
];

function initServiceDropdown() {
  const dropdownWrappers = document.querySelectorAll('[data-service-dropdown]');
  if (!dropdownWrappers.length) return;

  dropdownWrappers.forEach((wrapper) => {
    if (wrapper.dataset.dropdownReady === 'true') return;
    wrapper.dataset.dropdownReady = 'true';

    const trigger = wrapper.querySelector('[data-service-trigger]');
    const menu = wrapper.querySelector('[data-service-menu]');
    const label = wrapper.querySelector('[data-service-label]');
    const chevron = wrapper.querySelector('[data-service-chevron]');
    const select = wrapper.querySelector('select');
    if (!trigger || !menu || !label || !select) return;

    // Ensure native select has the required options
    select.innerHTML = '';
    const defaultOpt = document.createElement('option');
    defaultOpt.value = '';
    defaultOpt.textContent = 'Select a service (optional)';
    select.appendChild(defaultOpt);

    STUDIO_SERVICES.forEach((srv) => {
      const opt = document.createElement('option');
      opt.value = srv;
      opt.textContent = srv;
      select.appendChild(opt);
    });

    // Populate the custom dropdown menu
    function renderMenu() {
      menu.innerHTML = '';

      // Default option
      const defaultLi = document.createElement('li');
      defaultLi.setAttribute('role', 'option');
      defaultLi.setAttribute('tabindex', '0');
      defaultLi.setAttribute('aria-selected', select.value === '' ? 'true' : 'false');
      defaultLi.className = `px-4 py-2.5 text-xs font-medium cursor-pointer transition-colors ${
        select.value === ''
          ? 'bg-[#eefaf3] text-[#0b7a4b] font-semibold'
          : 'text-[#567365] hover:bg-[#f4fbf7] hover:text-[#0f3325]'
      }`;
      defaultLi.textContent = 'Select a service (optional)';
      defaultLi.addEventListener('click', () => {
        selectService('');
      });
      defaultLi.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectService('');
        }
      });
      menu.appendChild(defaultLi);

      STUDIO_SERVICES.forEach((srv) => {
        const li = document.createElement('li');
        li.setAttribute('role', 'option');
        li.setAttribute('tabindex', '0');
        const isSelected = select.value === srv;
        li.setAttribute('aria-selected', isSelected ? 'true' : 'false');
        li.className = `px-4 py-2.5 text-xs font-medium cursor-pointer transition-colors flex items-center justify-between gap-2 ${
          isSelected
            ? 'bg-[#eefaf3] text-[#0b7a4b] font-semibold'
            : 'text-[#0f3325] hover:bg-[#eefaf3] hover:text-[#0b7a4b]'
        }`;

        const textSpan = document.createElement('span');
        textSpan.className = 'truncate';
        textSpan.textContent = srv;
        li.appendChild(textSpan);

        if (isSelected) {
          const checkIcon = document.createElement('i');
          checkIcon.className = 'fa-solid fa-check text-[11px] text-[#0b7a4b] shrink-0';
          checkIcon.setAttribute('aria-hidden', 'true');
          li.appendChild(checkIcon);
        }

        li.addEventListener('click', () => {
          selectService(srv);
        });
        li.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            selectService(srv);
          }
        });
        menu.appendChild(li);
      });
    }

    function selectService(val) {
      select.value = val;
      if (val) {
        label.textContent = val;
        label.classList.remove('text-[#6b8779]');
        label.classList.add('text-[#0f3325]');
      } else {
        label.textContent = 'Select a service (optional)';
        label.classList.remove('text-[#0f3325]');
        label.classList.add('text-[#6b8779]');
      }
      closeMenu();
      renderMenu();
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }

    function openMenu() {
      renderMenu();
      menu.classList.remove('hidden');
      trigger.setAttribute('aria-expanded', 'true');
      if (chevron) chevron.style.transform = 'rotate(180deg)';
    }

    function closeMenu() {
      menu.classList.add('hidden');
      trigger.setAttribute('aria-expanded', 'false');
      if (chevron) chevron.style.transform = 'rotate(0deg)';
    }

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = !menu.classList.contains('hidden');
      if (isOpen) {
        closeMenu();
      } else {
        openMenu();
      }
    });

    document.addEventListener('click', (e) => {
      if (!wrapper.contains(e.target)) {
        closeMenu();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !menu.classList.contains('hidden')) {
        closeMenu();
        trigger.focus();
      }
    });

    select.addEventListener('change', () => {
      const val = select.value;
      if (val) {
        label.textContent = val;
        label.classList.remove('text-[#6b8779]');
        label.classList.add('text-[#0f3325]');
      } else {
        label.textContent = 'Select a service (optional)';
        label.classList.remove('text-[#0f3325]');
        label.classList.add('text-[#6b8779]');
      }
      renderMenu();
    });

    const parentForm = select.closest('form');
    if (parentForm) {
      parentForm.addEventListener('reset', () => {
        setTimeout(() => {
          select.value = '';
          label.textContent = 'Select a service (optional)';
          label.classList.remove('text-[#0f3325]');
          label.classList.add('text-[#6b8779]');
          renderMenu();
        }, 30);
      });
    }

    renderMenu();
  });
}

/* ==========================================================================
   10. CLIENT INTERACTION FEEDBACK ENGINE (PRESSED, FOCUS, RIPPLE, DROPZONES)
   ========================================================================== */
function initInteractiveFeedback() {
  if (window.__PRA_INTERACTION_READY) return;
  window.__PRA_INTERACTION_READY = true;

  const prefersReducedMotion = () =>
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const CLICKABLE_SELECTOR = [
    'button',
    'a[href]',
    '[role="button"]',
    '[role="option"]',
    '[role="radio"]',
    '[role="menuitem"]',
    'summary',
    '#briefFileDropzone',
    '#modalBriefDropzone',
    'label[for="detailMessageAttachment"]',
    '#modalAcceptForm label',
    '#detailDeliverableFilesList > div > div.cursor-pointer'
  ].join(', ');

  function isElementDisabled(el) {
    if (!el || el.nodeType !== 1) return true;
    if (el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') return true;
    if (el.classList.contains('pointer-events-none')) return true;
    return false;
  }

  function findClickableTarget(rawTarget) {
    if (!rawTarget || typeof rawTarget.closest !== 'function') return null;
    const candidate = rawTarget.closest(CLICKABLE_SELECTOR);
    if (!candidate || isElementDisabled(candidate)) return null;
    // Do not intercept plain form labels above text inputs
    if (
      candidate.tagName === 'LABEL' &&
      !candidate.matches('#briefFileDropzone, #modalBriefDropzone, label[for="detailMessageAttachment"], #modalAcceptForm label, .cursor-pointer')
    ) {
      return null;
    }
    return candidate;
  }

  function shouldSpawnRipple(el) {
    if (!el || prefersReducedMotion()) return false;
    // Skip pure inline text links or tiny inline buttons without padding/pill background
    const cs = window.getComputedStyle(el);
    if (cs.display === 'inline') return false;
    const rect = el.getBoundingClientRect();
    if (rect.width < 18 || rect.height < 18) return false;
    // Skip inline text-only links inside paragraphs/footers/headers unless rounded pill/card/button
    if (
      el.tagName === 'A' &&
      !el.className.includes('rounded-') &&
      !el.classList.contains('btn-emerald-gradient') &&
      !el.classList.contains('mobile-nav-item') &&
      !el.closest('#detailReferenceFilesList')
    ) {
      return false;
    }
    if (
      el.tagName === 'BUTTON' &&
      !el.className.includes('rounded-') &&
      !el.classList.contains('btn-emerald-gradient') &&
      !el.classList.contains('faq-trigger') &&
      !el.closest('[data-portal-notif-slot] section') &&
      el.getAttribute('role') !== 'menuitem'
    ) {
      return false;
    }
    return true;
  }

  function spawnRipple(el, clientX, clientY, fromKeyboard) {
    if (!shouldSpawnRipple(el)) return;

    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const cs = window.getComputedStyle(el);
    const neededRelative = cs.position === 'static';
    if (neededRelative) {
      el.classList.add('pra-ripple-rel');
    }

    let layer = el.querySelector(':scope > .pra-ripple-layer');
    if (!layer) {
      layer = document.createElement('span');
      layer.className = 'pra-ripple-layer';
      layer.setAttribute('aria-hidden', 'true');
      el.appendChild(layer);
    }

    const x = fromKeyboard || typeof clientX !== 'number' ? rect.width / 2 : clientX - rect.left;
    const y = fromKeyboard || typeof clientY !== 'number' ? rect.height / 2 : clientY - rect.top;
    const maxDistX = Math.max(x, rect.width - x);
    const maxDistY = Math.max(y, rect.height - y);
    const radius = Math.hypot(maxDistX, maxDistY);
    const diameter = Math.max(radius * 2, 24);

    const wave = document.createElement('span');
    wave.className = 'pra-ripple-wave';
    wave.style.width = `${diameter}px`;
    wave.style.height = `${diameter}px`;
    wave.style.left = `${x}px`;
    wave.style.top = `${y}px`;

    const isEmeraldGradient = el.classList.contains('btn-emerald-gradient');
    const isDangerFill = el.id === 'proofRevisionSubmitBtn';
    if (isEmeraldGradient) {
      wave.style.background = 'radial-gradient(circle, rgba(255, 255, 255, 0.45) 0%, rgba(255, 255, 255, 0) 70%)';
    } else if (isDangerFill) {
      wave.style.background = 'radial-gradient(circle, rgba(255, 255, 255, 0.32) 0%, rgba(255, 255, 255, 0) 70%)';
    } else if (el.className.includes('border-[#fecdd3]') || el.className.includes('text-[#9b2828]')) {
      wave.style.background = 'radial-gradient(circle, rgba(225, 29, 72, 0.16) 0%, rgba(225, 29, 72, 0) 70%)';
    } else {
      wave.style.background = 'radial-gradient(circle, rgba(44, 212, 139, 0.24) 0%, rgba(44, 212, 139, 0) 70%)';
    }

    layer.appendChild(wave);

    window.setTimeout(() => {
      wave.remove();
      if (layer && layer.children.length === 0) {
        layer.remove();
        if (neededRelative) {
          el.classList.remove('pra-ripple-rel');
        }
      }
    }, 540);
  }

  let activePressedEl = null;
  let pressedAt = 0;
  let releaseTimer = null;

  function applyPressed(el) {
    if (!el) return;
    if (releaseTimer) {
      window.clearTimeout(releaseTimer);
      releaseTimer = null;
    }
    if (activePressedEl && activePressedEl !== el) {
      activePressedEl.classList.remove('pra-pressed');
    }
    activePressedEl = el;
    pressedAt = Date.now();
    if (!prefersReducedMotion()) {
      el.classList.add('pra-pressed');
    }
  }

  function releasePressed() {
    if (!activePressedEl) return;
    const target = activePressedEl;
    const elapsed = Date.now() - pressedAt;
    const remaining = Math.max(0, 95 - elapsed);
    releaseTimer = window.setTimeout(() => {
      target.classList.remove('pra-pressed');
      if (activePressedEl === target) {
        activePressedEl = null;
      }
      releaseTimer = null;
    }, remaining);
  }

  document.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      const target = findClickableTarget(e.target);
      if (!target) return;
      applyPressed(target);
      spawnRipple(target, e.clientX, e.clientY, false);
    },
    { passive: true }
  );

  ['pointerup', 'pointercancel', 'dragstart'].forEach((evt) => {
    document.addEventListener(evt, releasePressed, { passive: true });
  });
  window.addEventListener('blur', releasePressed, { passive: true });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const active = document.activeElement;
    if (!active || active.matches('input, textarea, select')) return;
    const target = findClickableTarget(active);
    if (!target) return;
    applyPressed(target);
    spawnRipple(target, null, null, true);
  });

  document.addEventListener('keyup', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      releasePressed();
    }
  });

  // Dropzone drag-over highlight animation
  const dropzoneSelector = '#briefFileDropzone, #modalBriefDropzone';
  document.addEventListener('dragenter', (e) => {
    const dz = e.target && typeof e.target.closest === 'function' ? e.target.closest(dropzoneSelector) : null;
    if (dz) dz.classList.add('pra-dropzone-active');
  });
  document.addEventListener('dragover', (e) => {
    const dz = e.target && typeof e.target.closest === 'function' ? e.target.closest(dropzoneSelector) : null;
    if (dz) dz.classList.add('pra-dropzone-active');
  });
  ['dragleave', 'drop'].forEach((evt) => {
    document.addEventListener(evt, (e) => {
      const dz = e.target && typeof e.target.closest === 'function' ? e.target.closest(dropzoneSelector) : null;
      if (!dz) return;
      if (evt === 'dragleave' && e.relatedTarget && dz.contains(e.relatedTarget)) return;
      dz.classList.remove('pra-dropzone-active');
    });
  });

  // Highlight active primary nav page link with aria-current="page" for underline indicator
  const navLinks = document.querySelectorAll('header nav[aria-label="Primary Navigation"] a');
  const currentPath = (window.location.pathname || '/').toLowerCase();
  navLinks.forEach((link) => {
    const href = (link.getAttribute('href') || '').toLowerCase();
    if (currentPath.endsWith('brief.html') && href.includes('brief.html')) {
      link.setAttribute('aria-current', 'page');
    }
  });
}


