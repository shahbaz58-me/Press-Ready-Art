import {
  ARTWORK_COMPLEXITY_OPTIONS,
  normalizeArtworkComplexity,
} from './briefFormShared';
import { initFilePreflightChecker } from './site/filePreflightChecker';

const CLIENT_AUTH_STORAGE_KEY = 'pra-client-auth-v2';

type PortalModule = typeof import('./portal');

let portalModulePromise: Promise<PortalModule> | null = null;
let portalModuleLoaded = false;

function loadPortalModule(): Promise<PortalModule> {
  if (!portalModulePromise) {
    portalModulePromise = import('./portal').then((mod) => {
      portalModuleLoaded = true;
      return mod;
    });
  }
  return portalModulePromise;
}

function hasPersistedClientSession(): boolean {
  try {
    const raw = window.localStorage.getItem(CLIENT_AUTH_STORAGE_KEY);
    if (!raw || raw.length < 16) return false;
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== 'object') return false;
    if (typeof parsed.access_token === 'string' && parsed.access_token.length > 0) {
      return true;
    }
    const currentSession = parsed.currentSession as Record<string, unknown> | undefined;
    return Boolean(
      currentSession &&
        typeof currentSession === 'object' &&
        typeof currentSession.access_token === 'string' &&
        currentSession.access_token.length > 0
    );
  } catch {
    return false;
  }
}

function hasAuthCallbackInUrl(): boolean {
  try {
    const combined = `${window.location.search || ''}&${window.location.hash || ''}`;
    return /(?:^|[?#&])(code|access_token|refresh_token|error|error_code|token_hash)=/.test(
      combined
    );
  } catch {
    return false;
  }
}

function renderSignedOutHeaderAuthSlot(): void {
  const slots = document.querySelectorAll<HTMLElement>('[data-portal-auth-slot]');
  slots.forEach((slot) => {
    if (slot.childElementCount > 0) return;
    const signInBtn = document.createElement('button');
    signInBtn.type = 'button';
    signInBtn.className =
      'inline-flex items-center gap-2 px-4 h-10 rounded-[5px] bg-white hover:bg-[#e4fef1] border border-[#cde3d7] text-xs font-semibold text-[#0f3325] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#1dbf73]';
    signInBtn.innerHTML =
      '<i class="fa-solid fa-right-to-bracket text-[#0b7a4b]" aria-hidden="true"></i><span>Sign in</span>';
    signInBtn.addEventListener('click', () => {
      void loadPortalModule().then((mod) => {
        mod.showAuthModal();
      });
    });
    slot.appendChild(signInBtn);
  });
}

function bindLightweightComplexityButtons(): void {
  const complexitySelect = document.getElementById(
    'briefArtworkComplexity'
  ) as HTMLSelectElement | null;
  const complexityButtonsWrap = document.getElementById('briefComplexityButtons');
  if (!complexitySelect || !complexityButtonsWrap || complexityButtonsWrap.childElementCount > 0) {
    return;
  }

  const syncButtons = (): void => {
    if (portalModuleLoaded) return;
    const selected = normalizeArtworkComplexity(complexitySelect.value);
    complexityButtonsWrap.innerHTML = '';

    ARTWORK_COMPLEXITY_OPTIONS.forEach((level) => {
      const isSelected = selected === level;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', String(isSelected));
      btn.dataset.complexityValue = level;
      btn.textContent = level;
      btn.className = `w-full px-2 sm:px-2.5 py-2.5 min-h-[44px] rounded-lg border text-xs sm:text-sm text-center whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1dbf73] ${
        isSelected
          ? 'bg-[#e4fef1] border-[#1dbf73] text-[#111111] font-semibold'
          : 'bg-white border-[#CFE3D4] text-[#333333] hover:bg-[#e4fef1] hover:text-[#111111] font-medium'
      }`;
      btn.addEventListener('click', () => {
        complexitySelect.value = level;
        syncButtons();
        void loadPortalModule();
      });
      complexityButtonsWrap.appendChild(btn);
    });
  };

  syncButtons();
}

function bindDeferredBriefFormActivation(): void {
  const form = document.getElementById('projectBriefForm') as HTMLFormElement | null;
  if (!form) return;
  const startedAtInput = document.getElementById('briefFormStartedAt') as HTMLInputElement | null;
  if (startedAtInput && !startedAtInput.value) {
    startedAtInput.value = String(Date.now());
  }

  bindLightweightComplexityButtons();

  const warmPortal = (): void => {
    if (portalModuleLoaded) return;
    void loadPortalModule();
  };

  ['pointerdown', 'focusin', 'input', 'change'].forEach((evtName) => {
    form.addEventListener(evtName, warmPortal, { once: true, passive: true });
  });

  form.addEventListener('submit', (e) => {
    if (portalModuleLoaded) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const submitBtn = document.getElementById('submitBriefBtn') as HTMLButtonElement | null;
    if (submitBtn) submitBtn.disabled = true;
    void loadPortalModule().then(() => {
      if (submitBtn) submitBtn.disabled = false;
      form.requestSubmit();
    });
  });
}

function hasSavedBriefDraft(): boolean {
  try {
    if (!document.getElementById('projectBriefForm')) return false;
    const raw = window.localStorage.getItem('press_ready_art_brief_autosave');
    if (!raw || raw.length < 4) return false;
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    return Boolean(
      parsed &&
        typeof parsed === 'object' &&
        (parsed.title || parsed.description || parsed.clientName || parsed.service)
    );
  } catch {
    return false;
  }
}

function initPublicPortalEntry(): void {
  initFilePreflightChecker();
  if (hasPersistedClientSession() || hasAuthCallbackInUrl() || hasSavedBriefDraft()) {
    void loadPortalModule();
    return;
  }

  renderSignedOutHeaderAuthSlot();
  bindDeferredBriefFormActivation();

  document.addEventListener('click', (e) => {
    if (portalModuleLoaded) return;
    const target = e.target as Element | null;
    const authTrigger = target?.closest?.('[data-open-auth-modal]');
    if (!authTrigger) return;
    e.preventDefault();
    void loadPortalModule().then((mod) => {
      mod.showAuthModal();
    });
  });

  window.addEventListener('storage', (e) => {
    if (e.key === CLIENT_AUTH_STORAGE_KEY && e.newValue) {
      void loadPortalModule();
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initPublicPortalEntry);
} else {
  initPublicPortalEntry();
}
