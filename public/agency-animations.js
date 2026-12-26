/**
 * Press Ready Art - Print & Prepress Production Studio UI & Motion Engine
 * Handles scroll progress bar, ambient particle canvas, magnetic cursor,
 * 3D card tilt, scroll reveal animations, mobile nav, and FAQ accordion.
 * All authenticated briefs, files, status workflows, and conversations are
 * powered by Supabase in /src/portal.ts.
 */

const STUDIO_SERVICES = [
  'Manual Vector Tracing',
  'Color Separation & Prepress',
  'Packaging Design',
  'Apparel & Merch Artwork',
  'POD Prepress & Vector Design',
  'Other / Not sure'
];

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
  initHeaderServicesDropdown();
  initFaqAccordion();
  initScrollProgressBar();
  initBlurUpImages();
  initBeforeAfterSlider();
  initStartDiscussionActions();
  initSubmitBriefCtaScroll();
  initServiceDropdown();
  initLegalRevealObserver();
  initLegalQuickModal();
  initTrustpilotWidget();
  initServicePriceCalculator();
  initRetainerPackages();
  initDynamicRelatedBlogs();
  // initGlobalLegalHider();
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
      ctx.fillStyle = `rgba(29, 191, 115, ${p.baseAlpha * 0.7})`;
      ctx.fill();

      for (let j = i + 1; j < particles.length; j++) {
        const p2 = particles[j];
        const d = Math.hypot(p.x - p2.x, p.y - p2.y);
        if (d < 105) {
          ctx.beginPath();
          ctx.strokeStyle = `rgba(29, 191, 115, ${0.07 * (1 - d / 105)})`;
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
  if (!orb1 && !orb2 && !orb3 && !cyberGrid) return;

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

  const tiltCards = document.querySelectorAll('.tilt-card, .pra-deliverable-card');
  tiltCards.forEach((card) => {
    let glare = card.querySelector('.tilt-glare');
    if (!glare) {
      glare = document.createElement('div');
      glare.className = 'tilt-glare pointer-events-none absolute inset-0 rounded-2xl opacity-0 transition-opacity duration-300';
      glare.style.background = 'radial-gradient(circle 240px at 50% 50%, rgba(29, 191, 115, 0.14), transparent 70%)';
      card.appendChild(glare);
    }

    card.addEventListener('mousemove', (e) => {
      const rect = card.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const centerX = rect.width / 2;
      const centerY = rect.height / 2;

      const rotateX = ((y - centerY) / centerY) * -5;
      const rotateY = ((x - centerX) / centerX) * 5;

      card.style.transform = `perspective(1000px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translateY(-5px) translateZ(8px)`;
      glare.style.opacity = '1';
      glare.style.background = `radial-gradient(circle 250px at ${x}px ${y}px, rgba(255, 255, 255, 0.16), transparent 75%)`;
    });

    card.addEventListener('mouseleave', () => {
      card.style.transform = '';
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
   5B. HEADER SERVICES DROPDOWN (DESKTOP & MOBILE SUBMENU)
   ========================================================================== */
function initHeaderServicesDropdown() {
  const wrapper = document.querySelector('[data-header-services-dropdown]');
  const trigger = document.getElementById('headerServicesBtn');
  const menu = document.getElementById('headerServicesMenu');
  if (wrapper && trigger && menu) {
    const chevron = trigger.querySelector('[data-nav-dropdown-chevron]');
    let hoverCloseTimer = null;

    function setOpen(open) {
      menu.classList.toggle('hidden', !open);
      trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (chevron) {
        chevron.style.transform = open ? 'rotate(180deg)' : 'rotate(0deg)';
      }
    }

    trigger.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      setOpen(menu.classList.contains('hidden'));
    });

    wrapper.addEventListener('mouseenter', () => {
      if (hoverCloseTimer) {
        clearTimeout(hoverCloseTimer);
        hoverCloseTimer = null;
      }
      setOpen(true);
    });

    wrapper.addEventListener('mouseleave', () => {
      if (hoverCloseTimer) clearTimeout(hoverCloseTimer);
      hoverCloseTimer = setTimeout(() => {
        setOpen(false);
      }, 140);
    });

    menu.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => setOpen(false));
    });

    document.addEventListener('click', (e) => {
      if (!wrapper.contains(e.target)) {
        setOpen(false);
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !menu.classList.contains('hidden')) {
        setOpen(false);
        trigger.focus();
      }
    });
  }

  const mobileBtn = document.getElementById('mobileServicesBtn');
  const mobileSubmenu = document.getElementById('mobileServicesSubmenu');
  const mobileChevron = document.getElementById('mobileServicesChevron');
  if (mobileBtn && mobileSubmenu) {
    mobileBtn.addEventListener('click', () => {
      const willOpen = mobileSubmenu.classList.contains('hidden');
      mobileSubmenu.classList.toggle('hidden', !willOpen);
      mobileBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      if (mobileChevron) {
        mobileChevron.style.transform = willOpen ? 'rotate(180deg)' : 'rotate(0deg)';
      }
    });
  }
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
      item.classList.add('border-[#18221D]');
      item.classList.remove('border-[#E2E8F0]', 'border-[#CFE3D4]');
      panel.classList.add('grid-rows-[1fr]');
      panel.classList.remove('grid-rows-[0fr]');
      if (icon) icon.classList.add('rotate-45', 'text-white', 'bg-[#25C079]', 'border-[#25C079]');
      if (icon) icon.classList.remove('text-[#1dbf73]', 'bg-[#e4fef1]', 'border-[#CFE3D4]');
    } else {
      item.classList.remove('border-[#18221D]', 'border-[#1dbf73]', 'shadow-sm');
      item.classList.add('border-[#E6EBE8]');
      panel.classList.remove('grid-rows-[1fr]');
      panel.classList.add('grid-rows-[0fr]');
      if (icon) icon.classList.remove('rotate-45', 'text-white', 'bg-[#25C079]', 'border-[#25C079]', 'bg-[#1dbf73]', 'border-[#1dbf73]');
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

  // Dynamically generate and synchronize FAQPage Schema.org JSON-LD from rendered FAQ DOM
  syncFaqSchemaFromDOM();

  // Keep structured data synchronized whenever FAQ DOM content is dynamically updated
  if (typeof MutationObserver === 'function' && accordion) {
    let debounceTimer = null;
    const faqObserver = new MutationObserver(() => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        syncFaqSchemaFromDOM();
      }, 100);
    });
    faqObserver.observe(accordion, {
      childList: true,
      subtree: true,
      characterData: true,
    });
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

/**
 * Dynamically generates and synchronizes FAQPage Schema.org JSON-LD from visible FAQ DOM elements.
 * Adheres strictly to Google Search Guidelines and Schema.org FAQPage specifications.
 */
function syncFaqSchemaFromDOM() {
  if (typeof document === 'undefined') return null;

  // Preserve static per-route @graph JSON-LD on dedicated service/about pages unless #faqJsonLd is explicitly present
  if (document.querySelector('script[data-page-jsonld]') && !document.getElementById('faqJsonLd')) {
    return null;
  }

  const accordion = document.querySelector('[data-faq-accordion]');
  if (!accordion) return null;

  const rawItems = Array.from(accordion.querySelectorAll('.faq-item'));
  const seenQuestions = new Set();
  const mainEntities = [];

  for (let i = 0; i < rawItems.length; i++) {
    const item = rawItems[i];

    // Exclude hidden or non-visible FAQ items
    if (
      item.hasAttribute('hidden') ||
      item.classList.contains('hidden') ||
      item.style.display === 'none' ||
      item.style.visibility === 'hidden'
    ) {
      continue;
    }

    // Extract Question text from trigger button
    const trigger = item.querySelector('.faq-trigger');
    if (!trigger) continue;

    // Clone trigger to extract clean text without icon content
    const triggerClone = trigger.cloneNode(true);
    const iconEl = triggerClone.querySelector('.faq-icon, i, svg');
    if (iconEl) iconEl.remove();

    const rawQuestion = triggerClone.textContent || '';
    const question = rawQuestion.replace(/\s+/g, ' ').trim();
    if (!question || question.length < 3) continue;

    // Deduplication check
    const normalizedKey = question.toLowerCase();
    if (seenQuestions.has(normalizedKey)) continue;

    // Extract complete Answer text from accordion panel
    const panel = item.querySelector('.faq-panel');
    if (!panel) continue;

    const paragraphs = Array.from(panel.querySelectorAll('p'));
    let answer = '';
    if (paragraphs.length > 0) {
      answer = paragraphs
        .map((p) => (p.textContent || '').replace(/\s+/g, ' ').trim())
        .filter(Boolean)
        .join('\n\n');
    } else {
      answer = (panel.textContent || '').replace(/\s+/g, ' ').trim();
    }

    // Skip incomplete or empty entries
    if (!answer || answer.length < 5) continue;

    seenQuestions.add(normalizedKey);
    mainEntities.push({
      '@type': 'Question',
      name: question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: answer,
      },
    });
  }

  // Ensure every question has one corresponding accepted answer
  if (!mainEntities.length) return null;

  // Locate or create the single FAQPage JSON-LD script, preventing duplicates
  let faqScript = document.getElementById('faqJsonLd');

  if (!faqScript) {
    const allJsonLd = document.querySelectorAll('script[type="application/ld+json"]');
    for (let j = 0; j < allJsonLd.length; j++) {
      const s = allJsonLd[j];
      if ((s.textContent || '').includes('"FAQPage"')) {
        faqScript = s;
        faqScript.id = 'faqJsonLd';
        break;
      }
    }
  }

  // Remove any duplicate FAQPage scripts if multiple were present
  const candidateScripts = document.querySelectorAll('script[type="application/ld+json"]');
  candidateScripts.forEach((s) => {
    if (s !== faqScript && (s.textContent || '').includes('"FAQPage"')) {
      s.remove();
    }
  });

  if (!faqScript) {
    faqScript = document.createElement('script');
    faqScript.id = 'faqJsonLd';
    faqScript.type = 'application/ld+json';
    const faqSection = document.getElementById('faq') || document.body || document.head;
    faqSection.appendChild(faqScript);
  } else {
    faqScript.type = 'application/ld+json';
  }

  const origin = (typeof window !== 'undefined' && window.location && window.location.origin)
    ? window.location.origin
    : 'https://pressreadyart.com';
  const pathname = (typeof window !== 'undefined' && window.location && window.location.pathname)
    ? window.location.pathname
    : '/';
  const cleanPath = (origin + pathname).replace(/\/+$/, '');
  const canonicalFaqUrl = `${cleanPath}#faq`;

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    '@id': canonicalFaqUrl,
    name: 'Frequently Asked Questions',
    url: canonicalFaqUrl,
    mainEntity: mainEntities,
  };

  // Safe JSON serialization escaping < to \u003c to prevent premature script tag breakout
  const safeJsonText = JSON.stringify(faqSchema, null, 2).replace(/</g, '\\u003c');
  faqScript.textContent = safeJsonText;

  return {
    detected: rawItems.length,
    included: mainEntities.length,
    schema: faqSchema,
  };
}

if (typeof window !== 'undefined') {
  window.syncFaqSchemaFromDOM = syncFaqSchemaFromDOM;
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
function scrollToQuickBriefSection() {
  const target =
    document.getElementById('order-form') ||
    document.getElementById('contact');
  if (!target) return false;
  target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  window.setTimeout(() => {
    const titleInput = document.getElementById('briefTitleInput');
    const nameInput = document.getElementById('clientNameInput');
    const descInput = document.getElementById('projectScopeDesc');
    if (titleInput && !titleInput.value.trim()) {
      titleInput.focus({ preventScroll: true });
    } else if (nameInput && !nameInput.value.trim()) {
      nameInput.focus({ preventScroll: true });
    } else if (descInput) {
      descInput.focus({ preventScroll: true });
    }
  }, 420);
  return true;
}

function initStartDiscussionActions() {
  const triggers = document.querySelectorAll('[data-start-discussion]');
  if (!triggers.length) return;

  triggers.forEach((trigger) => {
    trigger.addEventListener('click', (e) => {
      if (scrollToQuickBriefSection()) {
        e.preventDefault();
      }
    });
  });
}

function applyServiceParamPreselection() {
  if (typeof window === 'undefined' || !window.location) return;
  let serviceParam = null;
  try {
    const search = window.location.search || '';
    const match = search.match(/[?&]service=([^&#]+)/);
    if (match) {
      serviceParam = decodeURIComponent(match[1]);
    } else {
      const hash = window.location.hash || '';
      const hashMatch = hash.match(/[?&]service=([^&#]+)/);
      if (hashMatch) {
        serviceParam = decodeURIComponent(hashMatch[1]);
      }
    }
  } catch (e) {
    // ignore
  }
  if (!serviceParam) return;

  const SLUG_TO_NAME = {
    'manual-vector-tracing': 'Manual Vector Tracing',
    'color-separations': 'Color Separation & Prepress',
    'color-separation-prepress': 'Color Separation & Prepress',
    'custom-packaging-dieline-design': 'Packaging Design',
    'packaging-dielines': 'Packaging Design',
    'apparel-artwork': 'Apparel & Merch Artwork',
    'pod-prepress-vector-design': 'POD Prepress & Vector Design',
  };
  const targetServiceName = SLUG_TO_NAME[serviceParam] || serviceParam;

  const select = document.getElementById('briefProduct') || document.querySelector('select[name="service"]');
  if (select) {
    let matched = false;
    for (let i = 0; i < select.options.length; i++) {
      if (select.options[i].value.toLowerCase() === targetServiceName.toLowerCase() ||
          select.options[i].value.toLowerCase().includes(targetServiceName.toLowerCase())) {
        select.selectedIndex = i;
        matched = true;
        break;
      }
    }
    if (!matched) {
      const opt = document.createElement('option');
      opt.value = targetServiceName;
      opt.textContent = targetServiceName;
      select.appendChild(opt);
      select.value = targetServiceName;
    }
    select.dispatchEvent(new Event('change', { bubbles: true }));
    const label = document.querySelector('[data-service-label]');
    if (label) {
      label.textContent = select.value;
      label.classList.remove('text-[#64748B]', 'text-[#333333]');
      label.classList.add('text-[#111111]', 'font-semibold');
    }
  }
}

function selectRetainerPackageInBrief(packageKey, billingCycle) {
  if (typeof document === 'undefined') return;
  const PACKAGE_NAMES = {
    'packaging-design': 'Packaging Design',
    'manual-vector-art': 'Manual Vector Art',
    'color-separations': 'Color Separations',
    'apparel-merch': 'Apparel & Merch',
    'pod-prepress': 'POD Prepress',
  };
  const cleanKey = String(packageKey || '').trim().toLowerCase();
  const packageName = PACKAGE_NAMES[cleanKey] || String(packageKey || '').trim();
  if (!packageName) return;

  const billingText = billingCycle === 'bimonthly' ? '2-Month Billing (20% Off)' : 'Monthly';
  const fullPackageLabel = `${packageName} (${billingText})`;

  const hiddenInput = document.getElementById('briefSelectedPackageInput');
  if (hiddenInput) {
    hiddenInput.value = fullPackageLabel;
    hiddenInput.dispatchEvent(new Event('input', { bubbles: true }));
  }

  const banner = document.getElementById('selectedPackageBanner');
  const labelEl = document.getElementById('selectedPackageLabel');
  if (labelEl) {
    labelEl.textContent = fullPackageLabel;
  }
  if (banner) {
    banner.classList.remove('hidden');
  }

  const turnaroundSelect = document.getElementById('briefTurnaround');
  if (turnaroundSelect) {
    turnaroundSelect.value = 'Monthly Retainer Queue';
    turnaroundSelect.dispatchEvent(new Event('change', { bubbles: true }));
  }

  const titleInput = document.getElementById('briefTitleInput');
  if (titleInput && (!titleInput.value.trim() || titleInput.value.startsWith('Monthly Retainer Inquiry — '))) {
    titleInput.value = `Monthly Retainer Inquiry — ${packageName}`;
    titleInput.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

function applyPackageParamPreselection() {
  if (typeof window === 'undefined' || !window.location) return;
  let packageParam = null;
  let billingParam = 'monthly';
  try {
    const search = window.location.search || '';
    const match = search.match(/[?&]package=([^&#]+)/);
    if (match) {
      packageParam = decodeURIComponent(match[1]);
    } else {
      const hash = window.location.hash || '';
      const hashMatch = hash.match(/[?&]package=([^&#]+)/);
      if (hashMatch) {
        packageParam = decodeURIComponent(hashMatch[1]);
      }
    }
    const billingMatch = (search + '&' + (window.location.hash || '')).match(/[?&]billing=([^&#]+)/);
    if (billingMatch && decodeURIComponent(billingMatch[1]).toLowerCase() === 'bimonthly') {
      billingParam = 'bimonthly';
    }
  } catch (e) {
    // ignore
  }
  if (!packageParam) return;
  selectRetainerPackageInBrief(packageParam, billingParam);
}

function initSubmitBriefCtaScroll() {
  const triggers = document.querySelectorAll('[data-submit-brief-cta]');
  triggers.forEach((trigger) => {
    trigger.addEventListener('click', (e) => {
      const href = trigger.getAttribute('href') || '';
      if (href.startsWith('#') || href.startsWith('/#')) {
        if (scrollToQuickBriefSection()) {
          e.preventDefault();
        }
      }
    });
  });

  const clearPkgBtn = document.getElementById('clearSelectedPackageBtn');
  if (clearPkgBtn) {
    clearPkgBtn.addEventListener('click', () => {
      const hiddenInput = document.getElementById('briefSelectedPackageInput');
      if (hiddenInput) {
        hiddenInput.value = '';
        hiddenInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const banner = document.getElementById('selectedPackageBanner');
      if (banner) banner.classList.add('hidden');
      const turnaroundSelect = document.getElementById('briefTurnaround');
      if (turnaroundSelect) {
        turnaroundSelect.value = 'Standard (12 Hours)';
        turnaroundSelect.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
  }

  applyServiceParamPreselection();
  applyPackageParamPreselection();

  const hash = (typeof window !== 'undefined' && window.location && window.location.hash) || '';
  const search = (typeof window !== 'undefined' && window.location && window.location.search) || '';
  const isBriefHash = hash.startsWith('#order-form');
  const hasServiceParam = search.includes('service=') || hash.includes('service=');
  const hasPackageParam = search.includes('package=') || hash.includes('package=');

  if (isBriefHash || hasServiceParam || hasPackageParam) {
    window.setTimeout(() => {
      applyServiceParamPreselection();
      applyPackageParamPreselection();
      scrollToQuickBriefSection();
    }, 120);
  }
}

/* ==========================================================================
   9. SERVICE NEEDED DROPDOWN UI & SELECTION ENGINE
   ========================================================================== */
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

    const defaultService = (select.dataset.defaultService || '').trim();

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

    if (defaultService) {
      if (!STUDIO_SERVICES.includes(defaultService)) {
        const customOpt = document.createElement('option');
        customOpt.value = defaultService;
        customOpt.textContent = defaultService;
        select.appendChild(customOpt);
      }
      select.value = defaultService;
    }

    function syncLabelUI(val) {
      if (val) {
        label.textContent = val;
        label.classList.remove('text-[#64748B]', 'text-[#6b8779]', 'text-[#4B5563]');
        label.classList.add('text-[#111827]', 'font-medium');
      } else {
        label.textContent = 'Select a service (optional)';
        label.classList.remove('text-[#111827]', 'text-[#0f3325]', 'font-medium');
        label.classList.add('text-[#64748B]');
      }
    }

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
          ? 'bg-[#e4fef1] text-[#148f55] font-semibold'
          : 'text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#111827]'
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
            ? 'bg-[#e4fef1] text-[#148f55] font-semibold'
            : 'text-[#333333] hover:bg-[#e4fef1] hover:text-[#148f55]'
        }`;

        const textSpan = document.createElement('span');
        textSpan.className = 'truncate';
        textSpan.textContent = srv;
        li.appendChild(textSpan);

        if (isSelected) {
          const checkIcon = document.createElement('i');
          checkIcon.className = 'fa-solid fa-check text-[11px] text-[#148f55] shrink-0';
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
      syncLabelUI(val);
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
      syncLabelUI(select.value);
      renderMenu();
    });

    const parentForm = select.closest('form');
    if (parentForm) {
      parentForm.addEventListener('reset', () => {
        setTimeout(() => {
          select.value = defaultService;
          syncLabelUI(defaultService);
          renderMenu();
        }, 30);
      });
    }

    syncLabelUI(select.value || defaultService);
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
      wave.style.background = 'radial-gradient(circle, rgba(29, 191, 115, 0.22) 0%, rgba(29, 191, 115, 0) 70%)';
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
  const navLinks = document.querySelectorAll('header nav[aria-label="Primary Navigation"] a, header a[href="/your-order"]');
  const currentPath = (window.location.pathname || '/').replace(/\/+$/, '').toLowerCase() || '/';
  navLinks.forEach((link) => {
    const href = (link.getAttribute('href') || '').replace(/\/+$/, '').toLowerCase();
    if (!href) return;
    if ((currentPath === '/brief.html' || currentPath === '/brief' || currentPath === '/your-order') && (href.includes('your-order') || href.includes('brief.html'))) {
      link.setAttribute('aria-current', 'page');
    } else if (currentPath.startsWith('/about') && href === '/about') {
      link.setAttribute('aria-current', 'page');
    } else if (currentPath.startsWith('/blog') && href === '/blog') {
      link.setAttribute('aria-current', 'page');
    } else if (currentPath.startsWith('/services/') && href === currentPath) {
      link.setAttribute('aria-current', 'page');
    } else if (currentPath.includes('privacy') && href.includes('privacy')) {
      link.setAttribute('aria-current', 'page');
    } else if (currentPath.includes('terms-of-service') && href.includes('terms-of-service')) {
      link.setAttribute('aria-current', 'page');
    }
  });
}

/* ==========================================================================
   11. INTERSECTION OBSERVER LEGAL REVEAL (ENTRY / EXIT ANIMATIONS)
   ========================================================================== */
function initLegalRevealObserver() {
  const targets = document.querySelectorAll('.pra-legal-reveal');
  if (!targets || !targets.length) return;

  const prefersReduced =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (prefersReduced || typeof IntersectionObserver !== 'function') {
    targets.forEach((el) => {
      el.classList.add('is-visible');
      el.classList.remove('is-exited');
    });
    return;
  }

  document.documentElement.setAttribute('data-pra-observer', 'ready');

  const observer = new IntersectionObserver(
    (entries) => {
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        const el = entry.target;
        if (entry.isIntersecting) {
          el.classList.add('is-visible');
          el.classList.remove('is-exited');
        } else if (entry.boundingClientRect.top < 0) {
          el.classList.remove('is-visible');
          el.classList.add('is-exited');
        } else {
          el.classList.remove('is-visible', 'is-exited');
        }
      }
    },
    {
      threshold: [0, 0.08],
      rootMargin: '0px 0px -28px 0px',
    }
  );

  targets.forEach((el) => observer.observe(el));
}

/* ==========================================================================
   12. GLOBAL OPTIMIZED PRIVACY POLICY & TERMS OF SERVICE HIDER
   ========================================================================== */
function initGlobalLegalHider() {
  if (!document.body || typeof document.createElement !== 'function') return;
  if (document.getElementById('praGlobalLegalHider')) return;

  const DISMISS_STORAGE_KEY = 'pra_legal_hider_dismissed';
  const currentPath = ((window.location && window.location.pathname) || '/').toLowerCase();
  const isPrivacyPage = currentPath.includes('privacy');
  const isTermsPage = currentPath.includes('terms-of-service');

  const readDismissed = () => {
    try {
      return window.sessionStorage && window.sessionStorage.getItem(DISMISS_STORAGE_KEY) === 'true';
    } catch (_e) {
      return false;
    }
  };

  const writeDismissed = (val) => {
    try {
      if (window.sessionStorage) {
        if (val) window.sessionStorage.setItem(DISMISS_STORAGE_KEY, 'true');
        else window.sessionStorage.removeItem(DISMISS_STORAGE_KEY);
      }
    } catch (_e) {
      // Ignore storage restrictions
    }
  };

  const hider = document.createElement('aside');
  hider.id = 'praGlobalLegalHider';
  hider.setAttribute('aria-label', 'Privacy Policy and Terms of Service quick bar');
  hider.className = 'is-hider-hidden';

  const shell = document.createElement('div');
  shell.className = 'pra-hider-shell';

  const shieldIcon = document.createElement('i');
  shieldIcon.className = 'fa-solid fa-shield-halved text-[#679773] text-xs shrink-0';
  shieldIcon.setAttribute('aria-hidden', 'true');

  const privacyLink = document.createElement('a');
  privacyLink.href = '/privacy-policy';
  privacyLink.className = 'pra-hider-link';
  privacyLink.textContent = 'Privacy Policy';
  if (isPrivacyPage) privacyLink.setAttribute('aria-current', 'page');

  const dotSep = document.createElement('span');
  dotSep.className = 'text-[#719280] select-none';
  dotSep.setAttribute('aria-hidden', 'true');
  dotSep.textContent = '·';

  const termsLink = document.createElement('a');
  termsLink.href = '/terms-of-service';
  termsLink.className = 'pra-hider-link';
  termsLink.textContent = 'Terms of Service';
  if (isTermsPage) termsLink.setAttribute('aria-current', 'page');

  const quickBtn = document.createElement('button');
  quickBtn.type = 'button';
  quickBtn.className = 'pra-hider-btn pra-hider-quick';
  quickBtn.setAttribute('data-open-legal-modal', isTermsPage ? 'terms' : 'privacy');
  quickBtn.setAttribute('aria-label', 'Summary — quick view Privacy Policy and Terms of Service');
  quickBtn.textContent = 'Summary';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'pra-hider-btn pra-hider-close';
  closeBtn.setAttribute('aria-label', 'Hide legal bar');
  closeBtn.title = 'Hide';
  closeBtn.innerHTML = '<i class="fa-solid fa-xmark text-[10px]" aria-hidden="true"></i>';

  shell.appendChild(shieldIcon);
  shell.appendChild(privacyLink);
  shell.appendChild(dotSep);
  shell.appendChild(termsLink);
  shell.appendChild(quickBtn);
  shell.appendChild(closeBtn);
  hider.appendChild(shell);
  document.body.appendChild(hider);

  let isFooterVisible = false;
  let isDismissed = readDismissed();

  function syncHiderVisibility() {
    const shouldHide = isDismissed || isFooterVisible;
    hider.classList.toggle('is-hider-hidden', shouldHide);
    hider.classList.toggle('is-hider-visible', !shouldHide);
    hider.setAttribute('aria-hidden', shouldHide ? 'true' : 'false');
  }

  closeBtn.addEventListener('click', () => {
    isDismissed = true;
    writeDismissed(true);
    syncHiderVisibility();
  });

  const footer = document.querySelector('footer');
  if (footer && typeof IntersectionObserver === 'function') {
    const footerObserver = new IntersectionObserver(
      (entries) => {
        for (let i = 0; i < entries.length; i++) {
          isFooterVisible = Boolean(entries[i].isIntersecting);
        }
        syncHiderVisibility();
      },
      { threshold: 0.04 }
    );
    footerObserver.observe(footer);
  }

  syncHiderVisibility();

  initLegalQuickModal();
}

function initLegalQuickModal() {
  if (typeof document === 'undefined' || !document.body) return;
  if (window.__PRA_LEGAL_MODAL_BOUND) return;
  window.__PRA_LEGAL_MODAL_BOUND = true;

  // Lightweight Quick-View Modal for Privacy Policy & Terms of Service on any page
  let legalModal = null;

  function ensureLegalModal() {
    if (legalModal) return legalModal;

    legalModal = document.createElement('div');
    legalModal.id = 'praLegalQuickModal';
    legalModal.setAttribute('role', 'dialog');
    legalModal.setAttribute('aria-modal', 'true');
    legalModal.setAttribute('aria-labelledby', 'praLegalModalTitle');
    legalModal.className =
      'fixed inset-0 z-[999999] flex items-center justify-center p-3 sm:p-4 bg-[#0F172A]/60 backdrop-blur-sm';

    legalModal.innerHTML = `
      <div class="pra-legal-modal-card relative w-full max-w-2xl max-h-[88dvh] overflow-hidden bg-white border border-[#E2E8F0] rounded-3xl shadow-2xl flex flex-col text-[#111827]">
        <div class="px-5 sm:px-7 py-4 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between gap-3 shrink-0">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-9 h-9 rounded-xl bg-[#1dbf73] text-white flex items-center justify-center shrink-0">
              <i class="fa-solid fa-shield-halved text-sm text-white" aria-hidden="true"></i>
            </span>
            <div class="min-w-0">
              <h3 id="praLegalModalTitle" class="font-display text-base sm:text-lg font-bold truncate text-[#111827]">Studio Legal &amp; Data Protection</h3>
              <p class="text-[11px] text-[#64748B] truncate">Press Ready Art &middot; Privacy Policy &amp; Terms of Service</p>
            </div>
          </div>
          <button type="button" id="praCloseLegalModalBtn" class="w-9 h-9 rounded-xl bg-white hover:bg-[#e4fef1] border border-[#E2E8F0] text-[#111827] flex items-center justify-center cursor-pointer transition-colors shrink-0" aria-label="Close legal summary">
            <i class="fa-solid fa-xmark text-sm" aria-hidden="true"></i>
          </button>
        </div>

        <div class="px-5 sm:px-7 pt-3.5 pb-2 border-b border-[#E2E8F0] flex items-center gap-2 shrink-0 bg-white" role="tablist">
          <button type="button" role="tab" data-legal-tab="privacy" aria-selected="true" class="px-4 py-2 rounded-full text-xs font-semibold cursor-pointer transition-colors bg-[#1dbf73] text-white">
            Privacy Policy
          </button>
          <button type="button" role="tab" data-legal-tab="terms" aria-selected="false" class="px-4 py-2 rounded-full text-xs font-semibold cursor-pointer transition-colors bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0]">
            Terms of Service
          </button>
        </div>

        <div class="p-5 sm:p-7 overflow-y-auto overscroll-contain space-y-4 font-sans font-normal text-[15px] text-[#333333] leading-relaxed">
          <div data-legal-panel="privacy" class="space-y-3">
            <div class="p-4 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5">
              <p class="font-bold text-[#111827]">1. Strict Account &amp; Storage Isolation</p>
              <p>Project briefs, artwork references, and messages are stored in Supabase PostgreSQL with Row Level Security (<code>client_id = auth.uid()</code>) and private storage buckets accessible only via short-lived signed URLs.</p>
            </div>
            <div class="p-4 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5">
              <p class="font-bold text-[#111827]">2. Artwork Confidentiality &amp; NDA</p>
              <p>Your source graphics, vector files, and dielines are protected under strict confidentiality and are never sold, published, or used to train public AI models. Files are handled solely to fulfill your order.</p>
            </div>
            <div class="p-4 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5">
              <p class="font-bold text-[#111827]">3. Billing &amp; Deletion Control</p>
              <p>Invoices &amp; Secure Payment Links (Payoneer / Stripe / PayPal) are sent after quote approval. You can delete recent briefs within the portal or request permanent data removal via <a href="mailto:shahbaz@PressReadyArt.com" class="text-[#148f55] font-semibold hover:underline">shahbaz@PressReadyArt.com</a>.</p>
            </div>
          </div>

          <div data-legal-panel="terms" class="hidden space-y-3">
            <div class="p-4 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5">
              <p class="font-bold text-[#111827]">1. Quote-to-Pay Production Workflow</p>
              <p>Quotes in 1 hour. 12-hour turnaround applies to standard jobs; complex timelines are confirmed with the price. Invoices &amp; Secure Payment Links (Payoneer / Stripe / PayPal) are sent after quote approval before production begins.</p>
            </div>
            <div class="p-4 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5">
              <p class="font-bold text-[#111827]">2. Proof Preview &amp; Revisions</p>
              <p>Watermarked proofs are shared for inspection. Approving delivery unlocks final print-ready masters (.AI, .EPS, .SVG, .PDF, .PNG), and included revision rounds cover scope refinements.</p>
            </div>
            <div class="p-4 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5">
              <p class="font-bold text-[#111827]">3. 100% Commercial Ownership</p>
              <p>Upon verified payment and delivery acceptance, you retain full commercial ownership of your completed deliverables with zero ongoing royalties.</p>
            </div>
          </div>
        </div>

        <div class="px-5 sm:px-7 py-3.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div class="flex items-center gap-3 text-xs">
            <a href="/privacy-policy" class="text-[#148f55] font-semibold hover:underline">Full Privacy Policy</a>
            <span class="text-[#CBD5E1]">&middot;</span>
            <a href="/terms-of-service" class="text-[#148f55] font-semibold hover:underline">Full Terms of Service</a>
          </div>
          <button type="button" id="praDismissLegalModalBtn" class="px-4 py-2 rounded-full btn-emerald-gradient text-xs font-semibold cursor-pointer">
            Done
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(legalModal);

    const closeModal = () => {
      legalModal.classList.remove('is-open');
    };

    const setActiveTab = (tabName) => {
      const targetTab = tabName === 'terms' ? 'terms' : 'privacy';
      const tabs = legalModal.querySelectorAll('[data-legal-tab]');
      const panels = legalModal.querySelectorAll('[data-legal-panel]');

      tabs.forEach((btn) => {
        const active = btn.getAttribute('data-legal-tab') === targetTab;
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
        btn.className = active
          ? 'px-4 py-2 rounded-full text-xs font-semibold cursor-pointer transition-colors bg-[#1dbf73] text-white'
          : 'px-4 py-2 rounded-full text-xs font-semibold cursor-pointer transition-colors bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0]';
      });

      panels.forEach((panel) => {
        const active = panel.getAttribute('data-legal-panel') === targetTab;
        panel.classList.toggle('hidden', !active);
      });
    };

    legalModal._setActiveTab = setActiveTab;

    legalModal.querySelectorAll('[data-legal-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setActiveTab(btn.getAttribute('data-legal-tab') || 'privacy');
      });
    });

    const closeX = legalModal.querySelector('#praCloseLegalModalBtn');
    const doneBtn = legalModal.querySelector('#praDismissLegalModalBtn');
    if (closeX) closeX.addEventListener('click', closeModal);
    if (doneBtn) doneBtn.addEventListener('click', closeModal);

    legalModal.addEventListener('click', (e) => {
      if (e.target === legalModal) closeModal();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && legalModal.classList.contains('is-open')) {
        closeModal();
      }
    });

    return legalModal;
  }

  document.addEventListener('click', (e) => {
    const trigger =
      e.target && typeof e.target.closest === 'function'
        ? e.target.closest('[data-open-legal-modal]')
        : null;
    if (!trigger) return;
    e.preventDefault();
    const modal = ensureLegalModal();
    const tab = trigger.getAttribute('data-open-legal-modal') || 'privacy';
    if (typeof modal._setActiveTab === 'function') {
      modal._setActiveTab(tab);
    }
    modal.classList.add('is-open');
  });
}





/* ==========================================================================
   HERO BEFORE / AFTER SLIDER (AUTO-LOOP + POINTER / TOUCH / KEYBOARD)
   ========================================================================== */
function initBeforeAfterSlider() {
  const sliders = document.querySelectorAll('[data-before-after-slider]');
  if (!sliders.length) return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  sliders.forEach((slider) => {
    if (slider.dataset.praSliderReady === 'true') return;
    slider.dataset.praSliderReady = 'true';

    const handle = slider.querySelector('.pra-before-after__handle');
    if (!handle) return;

    const parseNum = (val, fallback) => {
      const n = Number(val);
      return Number.isFinite(n) ? n : fallback;
    };
    const minPos = Math.min(100, Math.max(0, parseNum(slider.dataset.sliderMin, 10)));
    const maxPos = Math.min(100, Math.max(minPos, parseNum(slider.dataset.sliderMax, 90)));
    const halfDuration = Math.max(600, parseNum(slider.dataset.sliderDuration, 2400));
    let position = Math.min(100, Math.max(0, parseNum(slider.dataset.sliderStart, 50)));
    let direction = parseNum(slider.dataset.sliderDir, 1) < 0 ? -1 : 1;
    let dragging = false;
    let pointerDownActive = false;
    let keyboardFocused = false;
    let frameId = 0;
    let previousTime = 0;
    let lastInteraction = 0;

    const span = Math.max(0.001, maxPos - minPos);
    const easeInOut = (t) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, t)));
    const invEaseInOut = (v) => {
      const clampedV = Math.min(1, Math.max(0, v));
      return Math.acos(1 - 2 * clampedV) / Math.PI;
    };
    const progressFromPosition = (pos, dir) => {
      const frac = Math.min(1, Math.max(0, (pos - minPos) / span));
      return dir === 1 ? invEaseInOut(frac) : invEaseInOut(1 - frac);
    };
    let progress = progressFromPosition(position, direction);

    const clamp = (value) => Math.min(100, Math.max(0, value));
    const render = () => {
      slider.style.setProperty('--pra-compare-position', position + '%');
      handle.setAttribute('aria-valuenow', String(Math.round(position)));
      handle.setAttribute(
        'aria-valuetext',
        Math.round(position) + ' percent before, ' + (100 - Math.round(position)) + ' percent after'
      );
    };
    const pauseAuto = () => dragging || keyboardFocused || document.hidden || reducedMotion.matches;
    const updateFromPointer = (event) => {
      const rect = slider.getBoundingClientRect();
      if (!rect.width) return;
      position = clamp(((event.clientX - rect.left) / rect.width) * 100);
      progress = progressFromPosition(position, direction);
      render();
    };
    const stopDrag = (event) => {
      pointerDownActive = false;
      if (!dragging) return;
      dragging = false;
      slider.classList.remove('is-dragging');
      if (handle.hasPointerCapture && handle.hasPointerCapture(event.pointerId)) {
        handle.releasePointerCapture(event.pointerId);
      }
      lastInteraction = performance.now();
    };

    handle.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      pointerDownActive = true;
      keyboardFocused = false;
      dragging = true;
      slider.classList.add('is-dragging');
      lastInteraction = performance.now();
      updateFromPointer(event);
      if (handle.setPointerCapture) {
        try { handle.setPointerCapture(event.pointerId); } catch {}
      }
      event.preventDefault();
    });
    window.addEventListener('pointermove', (event) => {
      if (dragging) updateFromPointer(event);
    });
    window.addEventListener('pointerup', stopDrag);
    window.addEventListener('pointercancel', stopDrag);
    handle.addEventListener('lostpointercapture', () => {
      pointerDownActive = false;
      dragging = false;
      slider.classList.remove('is-dragging');
    });

    handle.addEventListener('focus', () => {
      if (!pointerDownActive) keyboardFocused = true;
    });
    handle.addEventListener('blur', () => {
      keyboardFocused = false;
      pointerDownActive = false;
    });

    handle.addEventListener('keydown', (event) => {
      let next = position;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next -= 2;
      else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next += 2;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = 100;
      else return;
      event.preventDefault();
      keyboardFocused = true;
      position = clamp(next);
      direction = position >= maxPos ? -1 : position <= minPos ? 1 : direction;
      progress = progressFromPosition(position, direction);
      render();
      lastInteraction = performance.now();
    });

    const animate = (time) => {
      if (!slider.isConnected) return;
      if (!previousTime) previousTime = time;
      const delta = Math.min(time - previousTime, 40);
      previousTime = time;

      if (!pauseAuto() && time - lastInteraction > 900) {
        if (delta > 0) {
          progress += delta / halfDuration;
          if (progress >= 1) {
            position = direction === 1 ? maxPos : minPos;
            direction = direction === 1 ? -1 : 1;
            progress = 0;
          } else {
            const eased = easeInOut(progress);
            position = direction === 1
              ? minPos + span * eased
              : maxPos - span * eased;
          }
          render();
        }
      }
      frameId = window.requestAnimationFrame(animate);
    };

    const onMotionPreferenceChange = () => {
      if (reducedMotion.matches) {
        if (frameId) window.cancelAnimationFrame(frameId);
        frameId = 0;
      } else if (!frameId) {
        previousTime = 0;
        frameId = window.requestAnimationFrame(animate);
      }
    };
    if (typeof reducedMotion.addEventListener === 'function') {
      reducedMotion.addEventListener('change', onMotionPreferenceChange);
    } else if (typeof reducedMotion.addListener === 'function') {
      reducedMotion.addListener(onMotionPreferenceChange);
    }
    document.addEventListener('visibilitychange', () => { previousTime = 0; });
    if (!reducedMotion.matches) frameId = window.requestAnimationFrame(animate);
    render();
  });
}

/* ==========================================================================
   INTERACTIVE SERVICE PRICE CALCULATOR
   ========================================================================== */
function computeCardMonthlyRange(baseMin, baseMax, items) {
  if (!items || items.length === 0) return { min: 0, max: 0 };
  const safeBaseMin = Math.max(0, Number(baseMin) || 0);
  const safeBaseMax = Math.max(safeBaseMin, Number(baseMax) || safeBaseMin);
  let addMinSum = 0;
  let addMaxSum = 0;
  items.forEach((item) => {
    const aMin = Math.max(0, Number(item.addMin) || 0);
    const aMax = Math.max(aMin, Number(item.addMax) || aMin);
    addMinSum += aMin;
    addMaxSum += aMax;
  });
  return {
    min: safeBaseMin + addMinSum,
    max: safeBaseMax + addMaxSum
  };
}

function computeMonthlyEstimateRange(cardEntries) {
  if (!cardEntries || cardEntries.length === 0) return { min: 0, max: 0 };
  let totalMin = 0;
  let totalMax = 0;
  cardEntries.forEach((entry) => {
    const range = computeCardMonthlyRange(entry.baseMin, entry.baseMax, entry.items);
    totalMin += range.min;
    totalMax += range.max;
  });
  return { min: totalMin, max: totalMax };
}

function applyBillingCycleToRange(range, billingCycle) {
  const safeMin = Math.max(0, Number(range && range.min) || 0);
  const safeMax = Math.max(safeMin, Number(range && range.max) || safeMin);
  if (billingCycle === 'bimonthly') {
    const regularMin = safeMin * 2;
    const regularMax = safeMax * 2;
    const min = Math.round(regularMin * 0.8);
    const max = Math.round(regularMax * 0.8);
    return {
      min,
      max,
      regularMin,
      regularMax,
      monthlyEqMin: Math.round(min / 2),
      monthlyEqMax: Math.round(max / 2),
      unit: '/ 2 mos',
      isDiscounted: true
    };
  }
  return {
    min: safeMin,
    max: safeMax,
    regularMin: safeMin,
    regularMax: safeMax,
    monthlyEqMin: safeMin,
    monthlyEqMax: safeMax,
    unit: '/ mo',
    isDiscounted: false
  };
}

function initServicePriceCalculator() {
  const container = document.getElementById('packages');
  if (!container) return;

  const checkboxes = container.querySelectorAll('.pra-calc-checkbox');
  const cards = container.querySelectorAll('.pra-calc-card');
  const billingBtns = container.querySelectorAll('[data-billing-btn]');
  const sharedScopeNote = document.getElementById('calcSharedScopeNote');
  const sharedWaBtn = document.getElementById('calcSharedWhatsAppBtn');
  const floatingBar = document.getElementById('calcFloatingBar');
  const floatingSummary = document.getElementById('calcFloatingSummary');
  const floatingSublabel = document.getElementById('calcFloatingSublabel');
  const floatingWaBtn = document.getElementById('calcFloatingWhatsAppBtn');
  const floatingClearBtn = document.getElementById('calcFloatingClearBtn');

  let billingCycle = 'monthly';
  let isSectionVisible = false;
  let isBottomCtaVisible = false;
  let lastSelectedCount = 0;

  function syncFloatingVisibility() {
    if (!floatingBar) return;
    const shouldShow = lastSelectedCount > 0 && isSectionVisible && !isBottomCtaVisible;
    floatingBar.classList.toggle('hidden', !shouldShow);
  }

  function syncBillingButtons() {
    billingBtns.forEach((btn) => {
      const active = btn.dataset.billingBtn === billingCycle;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function readCheckboxItem(cb) {
    const card = typeof cb.closest === 'function' ? cb.closest('.pra-calc-card') : null;
    const row = typeof cb.closest === 'function' ? cb.closest('.pra-calc-row') : null;
    const labelText = row && typeof row.querySelector === 'function'
      ? (row.querySelector('span')?.textContent || '').trim()
      : '';
    return {
      category: cb.dataset.categoryTitle || (card && card.dataset && card.dataset.packageName) || 'Production Service',
      name: cb.dataset.name || labelText,
      addMin: parseFloat(cb.dataset.addMin || '60'),
      addMax: parseFloat(cb.dataset.addMax || '90')
    };
  }

  function collectCardEntries() {
    const entries = [];
    cards.forEach((card) => {
      const checkedBoxes = Array.from(card.querySelectorAll('.pra-calc-checkbox:checked'));
      entries.push({
        card,
        packageName: card.dataset.packageName || 'Production Service',
        baseMin: parseFloat(card.dataset.baseMin || '140'),
        baseMax: parseFloat(card.dataset.baseMax || '210'),
        minMonthly: parseFloat(card.dataset.minMonthly || '200'),
        items: checkedBoxes.map(readCheckboxItem)
      });
    });
    return entries;
  }

  function updateCardSummaries(cardEntries) {
    const isBimonthly = billingCycle === 'bimonthly';

    cardEntries.forEach((entry) => {
      const { card, baseMin, baseMax, minMonthly, items } = entry;
      const priceEl = card.querySelector('.pra-card-price');
      const priceLabelEl = card.querySelector('.pra-card-price-label');
      const discountBadgeEl = card.querySelector('.pra-card-discount-badge');
      const metaEl = card.querySelector('.pra-card-meta');
      const countEl = card.querySelector('.pra-card-count');
      const baseRange = computeCardMonthlyRange(baseMin, baseMax, items);
      const billedRange = applyBillingCycleToRange(baseRange, billingCycle);

      if (discountBadgeEl) {
        discountBadgeEl.classList.toggle('is-active', isBimonthly);
        discountBadgeEl.textContent = isBimonthly ? 'Save 20% on 2-Mo' : '';
      }

      if (priceLabelEl) {
        priceLabelEl.textContent = isBimonthly
          ? 'Estimated 2-Month Price (20% Off)'
          : 'Estimated Monthly Price';
      }

      if (metaEl && countEl) {
        if (items.length === 0) {
          metaEl.classList.add('hidden');
          metaEl.classList.remove('flex');
        } else {
          countEl.textContent = `${items.length} selected`;
          metaEl.classList.remove('hidden');
          metaEl.classList.add('flex');
        }
      }

      if (priceEl) {
        if (items.length === 0) {
          const minBilled = applyBillingCycleToRange({ min: minMonthly, max: minMonthly }, billingCycle);
          priceEl.className = 'pra-card-price font-display text-lg sm:text-xl font-bold text-[#111111] tracking-tight tabular-nums';
          if (isBimonthly) {
            priceEl.innerHTML = `<span class="text-sm font-medium text-[#64748B] line-through mr-1.5">$${minBilled.regularMin}</span>From $${minBilled.min} <span class="font-sans text-xs font-bold text-[#4B5563] align-middle">/ 2 mos</span>`;
          } else {
            priceEl.innerHTML = `From $${minMonthly} <span class="font-sans text-xs font-bold text-[#4B5563] align-middle">/ mo</span>`;
          }
        } else {
          priceEl.className = 'pra-card-price font-display text-xl sm:text-2xl font-bold text-[#111111] tracking-tight tabular-nums';
          if (isBimonthly) {
            priceEl.innerHTML = `<span class="text-sm font-medium text-[#64748B] line-through mr-1.5">$${billedRange.regularMin}&ndash;$${billedRange.regularMax}</span>$${billedRange.min} &ndash; $${billedRange.max} <span class="font-sans text-xs font-bold text-[#4B5563] align-middle">/ 2 mos</span>`;
          } else {
            priceEl.innerHTML = `$${billedRange.min} &ndash; $${billedRange.max} <span class="font-sans text-xs font-bold text-[#4B5563] align-middle">/ mo</span>`;
          }
        }
      }
    });
  }

  function updateSharedCTA(cardEntries) {
    const isBimonthly = billingCycle === 'bimonthly';
    const activeEntries = cardEntries.filter((e) => e.items.length > 0);
    const selectedItems = activeEntries.flatMap((e) => e.items);
    lastSelectedCount = selectedItems.length;
    const baseRange = computeMonthlyEstimateRange(activeEntries);
    const billedRange = applyBillingCycleToRange(baseRange, billingCycle);
    const formattedRange = `$${billedRange.min} – $${billedRange.max} ${billedRange.unit}`;

    if (sharedScopeNote) {
      if (selectedItems.length === 0) {
        sharedScopeNote.textContent = '';
        sharedScopeNote.className = 'hidden font-sans font-normal text-[15px] text-[#4B5563] leading-relaxed mb-4';
      } else {
        const countLabel = selectedItems.length === 1 ? '1 service selected' : `${selectedItems.length} services selected`;
        if (isBimonthly) {
          sharedScopeNote.innerHTML = `<span class="text-[#111827] font-bold">${countLabel}</span> &middot; 2-Month Plan (20% Off): <span class="text-[#148f55] font-bold">$${billedRange.min} &ndash; $${billedRange.max} / 2 mos</span> ($${billedRange.monthlyEqMin}&ndash;$${billedRange.monthlyEqMax}/mo equiv.) &middot; Price confirmed based on workload &amp; requirements.`;
        } else {
          sharedScopeNote.innerHTML = `<span class="text-[#111827] font-bold">${countLabel}</span> &middot; Estimated Monthly Price: <span class="text-[#148f55] font-bold">$${billedRange.min} &ndash; $${billedRange.max} / mo</span> &middot; Price confirmed based on workload &amp; requirements.`;
        }
        sharedScopeNote.className = 'font-sans font-normal text-[15px] text-[#4B5563] leading-relaxed mb-4';
      }
    }

    if (floatingSummary) {
      if (selectedItems.length > 0) {
        const countLabel = selectedItems.length === 1 ? '1 selected' : `${selectedItems.length} selected`;
        floatingSummary.innerHTML = `${countLabel} &middot; <span class="text-[#148f55]">$${billedRange.min} &ndash; $${billedRange.max} ${billedRange.unit}</span>`;
      } else {
        floatingSummary.textContent = '';
      }
    }

    if (floatingSublabel) {
      floatingSublabel.textContent = isBimonthly
        ? '2-Month Billing (20% Off) · Confirmed by workload & requirements'
        : 'Estimated Monthly · Confirmed by workload & requirements';
    }

    const defaultPlanWord = isBimonthly ? '2-month%20(20%25%20off)%20production%20package' : 'monthly%20production%20package';
    let waUrl = `https://api.whatsapp.com/send?phone=923100666795&text=Hello%20PressReadyArt%2C%20I%20would%20like%20to%20discuss%20a%20${defaultPlanWord}.`;
    if (activeEntries.length > 0) {
      const packageBlocks = activeEntries
        .map((entry) => {
          const cardBaseRange = computeCardMonthlyRange(entry.baseMin, entry.baseMax, entry.items);
          const cardBilledRange = applyBillingCycleToRange(cardBaseRange, billingCycle);
          const subLines = entry.items
            .map((i) => `  • ${i.name}`)
            .join('\n');
          return `*${entry.packageName}* ($${cardBilledRange.min} – $${cardBilledRange.max} ${cardBilledRange.unit})\n${subLines}`;
        })
        .join('\n\n');

      const billingHeading = isBimonthly
        ? '2-Month Billing Package (20% Discount Applied)'
        : 'Monthly Production Package';
      const estimateLine = isBimonthly
        ? `Estimated 2-Month Price (20% Off): ${formattedRange} USD (regular $${billedRange.regularMin} – $${billedRange.regularMax})`
        : `Estimated Monthly Price: ${formattedRange} (USD)`;

      const msg = `Hello PressReadyArt,\n\nI would like to inquire about a ${billingHeading} with the following selected services:\n\n${packageBlocks}\n\n${estimateLine}\nNote: Final price will be confirmed according to workload and project requirements.\n\nPlease let me know the next steps to share my artwork files and workload details.`;
      waUrl = `https://api.whatsapp.com/send?phone=923100666795&text=${encodeURIComponent(msg)}`;
    }

    if (sharedWaBtn) sharedWaBtn.href = waUrl;
    if (floatingWaBtn) floatingWaBtn.href = waUrl;
    syncFloatingVisibility();
  }

  function calculate() {
    checkboxes.forEach((cb) => {
      const row = cb.closest('.pra-calc-row');
      if (row) row.classList.toggle('is-selected', cb.checked);
    });

    syncBillingButtons();
    const cardEntries = collectCardEntries();
    updateCardSummaries(cardEntries);
    updateSharedCTA(cardEntries);

    const orderLinks = container.querySelectorAll('[data-package-order-link]');
    orderLinks.forEach((link) => {
      const baseUrl = link.getAttribute('data-base-order-url');
      if (!baseUrl) return;
      if (billingCycle === 'bimonthly' && baseUrl.includes('#order-form')) {
        link.setAttribute('href', baseUrl.replace('#order-form', '&billing=bimonthly#order-form'));
      } else {
        link.setAttribute('href', baseUrl);
      }
    });
  }

  billingBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextCycle = btn.dataset.billingBtn === 'bimonthly' ? 'bimonthly' : 'monthly';
      if (nextCycle === billingCycle) return;
      billingCycle = nextCycle;
      calculate();
    });
  });

  checkboxes.forEach((cb) => {
    cb.addEventListener('change', () => {
      calculate();
    });
  });

  cards.forEach((card) => {
    const clearBtn = card.querySelector('.pra-card-clear');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        card.querySelectorAll('.pra-calc-checkbox:checked').forEach((cb) => {
          cb.checked = false;
        });
        calculate();
      });
    }
  });

  if (floatingClearBtn) {
    floatingClearBtn.addEventListener('click', () => {
      checkboxes.forEach((cb) => {
        cb.checked = false;
      });
      calculate();
    });
  }

  if (typeof window.IntersectionObserver === 'function') {
    const sectionObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.target === container) isSectionVisible = entry.isIntersecting;
          if (entry.target === sharedWaBtn) isBottomCtaVisible = entry.isIntersecting;
        });
        syncFloatingVisibility();
      },
      { threshold: 0.05 }
    );
    sectionObserver.observe(container);
    if (sharedWaBtn) sectionObserver.observe(sharedWaBtn);
  }

  calculate();
}

function initRetainerPackages() {
  const grid = document.getElementById('retainerPackagesGrid');
  const container = document.getElementById('packages');
  if (!grid || !container) return;

  const billingBtns = container.querySelectorAll('[data-billing-btn]');
  const packageCards = grid.querySelectorAll('.pra-package-card');
  const selectBtns = grid.querySelectorAll('[data-select-package]');
  let activeBilling = 'monthly';

  function renderPackagesBillingState() {
    const isQuarterly = activeBilling === 'quarterly';

    billingBtns.forEach((btn) => {
      const isMatch = btn.dataset.billingBtn === activeBilling;
      btn.classList.toggle('is-active', isMatch);
      btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
    });

    packageCards.forEach((card) => {
      const monthlyPrice = Number(card.dataset.monthlyPrice || '0');
      const quarterlyMonthlyPrice = Number(card.dataset.quarterlyMonthlyPrice || '0');
      const quarterlyTotal = Number(card.dataset.quarterlyTotal || '0');
      const priceEl = card.querySelector('.pra-pkg-price');
      const noteEl = card.querySelector('.pra-pkg-billing-note');
      const savingsBadge = card.querySelector('.pra-pkg-savings-badge');

      if (priceEl) {
        priceEl.textContent = '$' + (isQuarterly ? quarterlyMonthlyPrice : monthlyPrice).toLocaleString('en-US');
      }
      if (noteEl) {
        noteEl.textContent = isQuarterly
          ? `Billed $${quarterlyTotal.toLocaleString('en-US')} quarterly · Save 15%`
          : 'Billed monthly · Cancel or scale anytime';
      }
      if (savingsBadge) {
        savingsBadge.classList.toggle('hidden', !isQuarterly);
      }
    });
  }

  billingBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.billingBtn === 'quarterly' ? 'quarterly' : 'monthly';
      if (next === activeBilling) return;
      activeBilling = next;
      renderPackagesBillingState();
    });
  });

  selectBtns.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const slug = btn.dataset.selectPackage || '';
      selectRetainerPackageInBrief(slug, activeBilling);
      scrollToQuickBriefSection();
    });
  });

  renderPackagesBillingState();
}

/* ==========================================================================
   TRUSTPILOT TRUSTBOX WIDGET INITIALIZATION
   ========================================================================== */
function initTrustpilotWidget() {
  const widgetEl = document.querySelector('.trustpilot-widget');
  if (!widgetEl) return;
  if (window.Trustpilot && typeof window.Trustpilot.loadFromElement === 'function') {
    try {
      window.Trustpilot.loadFromElement(widgetEl);
    } catch (_e) {}
  }
}

function initDynamicRelatedBlogs() {
  const containers = document.querySelectorAll('[data-dynamic-related-blogs]');
  if (!containers.length || typeof window.fetch !== 'function') return;

  const SUPABASE_URL = 'https://gjafmjbsnkkoofxhybky.supabase.co';
  const SUPABASE_ANON_KEY =
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdqYWZtamJzbmtrb29meGh5Ymt5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMjczMjgsImV4cCI6MjExMTcwMzMyOH0.PCGIqdRXkyy85nAjLCBy1RKQ371fs2Nap-d24wLQPNg';

  const endpoint =
    SUPABASE_URL +
    '/rest/v1/blog_posts?select=title,slug,featured_image_url,category,tags&status=eq.published&order=published_at.desc&limit=30';

  fetch(endpoint, {
    method: 'GET',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: 'Bearer ' + SUPABASE_ANON_KEY,
      Accept: 'application/json',
    },
  })
    .then((res) => (res.ok ? res.json() : []))
    .then((posts) => {
      if (!Array.isArray(posts) || !posts.length) return;
      containers.forEach((container) => {
        const topic = (container.getAttribute('data-dynamic-related-blogs') || '').toLowerCase();
        const topicTerms =
          topic === 'packaging'
            ? ['packaging', 'dieline', 'paper bag', 'paper-bag', 'box', 'carton', 'bleed', 'prepress']
            : topic === 'apparel' || topic === 'apparel-artwork' || topic === 'dtf'
            ? ['dtf', 'transparent png', 'png', 'halo', 'seamless', 'pattern', 'sublimation', 'apparel', 'textile', 'print-ready', 'merch', 'garment', 't shirt']
            : [topic];

        const relevant = posts
          .filter((post) => {
            if (!post || !post.slug || !post.title || !post.featured_image_url) return false;
            const tagsText = Array.isArray(post.tags) ? post.tags.join(' ') : '';
            const haystack = [post.title, post.slug, post.category || '', tagsText]
              .join(' ')
              .toLowerCase();
            return topicTerms.some((term) => term && haystack.includes(term));
          })
          .slice(0, 3);

        if (!relevant.length) return;

        container.replaceChildren();
        relevant.forEach((post) => {
          const link = document.createElement('a');
          link.href = '/blog/' + encodeURIComponent(post.slug);
          link.className = 'group block';

          const mediaWrap = document.createElement('div');
          mediaWrap.className =
            'rounded-xl overflow-hidden bg-[#e4fef1] border border-[#CFE3D4] aspect-[16/10] mb-3 pra-image-placeholder';

          const img = document.createElement('img');
          img.src = post.featured_image_url;
          img.alt = post.title;
          img.loading = 'lazy';
          img.decoding = 'async';
          img.width = 600;
          img.height = 375;
          img.className =
            'w-full h-full object-cover';
          mediaWrap.appendChild(img);

          const titleEl = document.createElement('h3');
          titleEl.className =
            'font-display text-base font-bold text-[#111827] group-hover:text-[#1dbf73] transition-colors leading-snug';
          titleEl.textContent = post.title;

          link.appendChild(mediaWrap);
          link.appendChild(titleEl);
          container.appendChild(link);
        });
      });
    })
    .catch(() => {
      // Retain server-rendered links if network fetch fails
    });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', runStudioMotionBootstrap);
} else {
  runStudioMotionBootstrap();
}

