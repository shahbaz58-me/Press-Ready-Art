export type ArtworkComplexityLevel = 'Basic' | 'Medium' | 'Premium';

export const ARTWORK_COMPLEXITY_OPTIONS: readonly ArtworkComplexityLevel[] = [
  'Basic',
  'Medium',
  'Premium',
] as const;

export const MAX_BRIEF_ITEMS = 100000;

export function isValidArtworkComplexity(value: unknown): value is ArtworkComplexityLevel {
  return value === 'Basic' || value === 'Medium' || value === 'Premium';
}

export function normalizeArtworkComplexity(value: unknown): ArtworkComplexityLevel | '' {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  return isValidArtworkComplexity(trimmed) ? trimmed : '';
}

export function parsePositiveWholeNumber(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value >= 1 && value <= MAX_BRIEF_ITEMS ? value : null;
  }
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!/^[1-9]\d*$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) && parsed >= 1 && parsed <= MAX_BRIEF_ITEMS ? parsed : null;
}

export function validateNumberOfItemsInput(input: HTMLInputElement | null): {
  valid: boolean;
  value: number | null;
  error: string;
} {
  if (!input) {
    return { valid: false, value: null, error: 'Number of Items is required.' };
  }
  if (input.validity?.badInput) {
    return {
      valid: false,
      value: null,
      error: 'Please enter a valid positive whole number (e.g., 1, 2, 5).',
    };
  }
  const raw = input.value.trim();
  if (!raw) {
    return { valid: false, value: null, error: 'Please enter the number of items (minimum 1).' };
  }
  if (raw.includes('.') || raw.includes(',') || /[eE+-]/.test(raw.slice(1)) || raw.startsWith('-')) {
    return {
      valid: false,
      value: null,
      error: 'Number of Items must be a positive whole number without decimals or negatives.',
    };
  }
  const parsed = parsePositiveWholeNumber(raw);
  if (parsed === null) {
    return {
      valid: false,
      value: null,
      error: 'Please enter a positive whole number of 1 or more.',
    };
  }
  return { valid: true, value: parsed, error: '' };
}

export function validateArtworkComplexityInput(select: HTMLSelectElement | null): {
  valid: boolean;
  value: ArtworkComplexityLevel | null;
  error: string;
} {
  if (!select) {
    return { valid: false, value: null, error: 'Please select an artwork complexity level.' };
  }
  const normalized = normalizeArtworkComplexity(select.value);
  if (!normalized) {
    return { valid: false, value: null, error: 'Please select an artwork complexity level.' };
  }
  return { valid: true, value: normalized, error: '' };
}

export interface BriefSubmissionFieldsInput {
  clientUid: string;
  clientName: string;
  clientEmail: string;
  title: string;
  description: string;
  serviceCategory: string;
  printMethod?: string;
  specs?: string;
  numberOfItems: number;
  artworkComplexity: ArtworkComplexityLevel;
}

export function buildBriefPayload(
  input: BriefSubmissionFieldsInput
): Omit<BriefSubmissionFieldsInput, 'printMethod' | 'specs'> & {
  userId: string;
  clientEmailLower: string;
  printMethod: string;
  specs: string;
  status: 'Brief Submitted';
  lastUpdateSummary: string;
} {
  const safeClientUid = input.clientUid.trim();
  const safeClientName = input.clientName.trim().slice(0, 120) || 'Client';
  const safeClientEmail = input.clientEmail.trim().toLowerCase().slice(0, 180);
  return {
    clientUid: safeClientUid,
    userId: safeClientUid,
    clientName: safeClientName,
    clientEmail: safeClientEmail,
    clientEmailLower: safeClientEmail,
    title: input.title.trim().slice(0, 160),
    description: input.description.trim().slice(0, 3000),
    serviceCategory: input.serviceCategory.trim().slice(0, 120),
    printMethod: (input.printMethod || '').trim().slice(0, 120),
    specs: (input.specs || '').trim().slice(0, 500),
    numberOfItems: input.numberOfItems,
    artworkComplexity: input.artworkComplexity,
    status: 'Brief Submitted',
    lastUpdateSummary: `Brief submitted (${input.numberOfItems} ${
      input.numberOfItems === 1 ? 'item' : 'items'
    }, ${input.artworkComplexity} complexity).`,
  };
}

export function buildSupabaseBriefInsertPayload(
  id: string,
  input: BriefSubmissionFieldsInput
): {
  id: string;
  client_id: string;
  client_email: string;
  client_name: string;
  status: 'Brief Submitted';
  brief_data: {
    title: string;
    description: string;
    serviceCategory: string;
    printMethod: string;
    specs: string;
    numberOfItems: number;
    artworkComplexity: ArtworkComplexityLevel;
    lastUpdateSummary: string;
    referenceFiles: Array<Record<string, string | number | boolean | null>>;
  };
} {
  const normalized = buildBriefPayload(input);
  return {
    id,
    client_id: normalized.clientUid,
    client_email: normalized.clientEmail,
    client_name: normalized.clientName,
    status: 'Brief Submitted',
    brief_data: {
      title: normalized.title,
      description: normalized.description,
      serviceCategory: normalized.serviceCategory,
      printMethod: normalized.printMethod,
      specs: normalized.specs,
      numberOfItems: normalized.numberOfItems,
      artworkComplexity: normalized.artworkComplexity,
      lastUpdateSummary: normalized.lastUpdateSummary,
      referenceFiles: [],
    },
  };
}

export function formatBriefSummaryWithSpecs(
  title: string,
  clientName: string,
  numberOfItems: number,
  artworkComplexity: ArtworkComplexityLevel
): string {
  const itemWord = numberOfItems === 1 ? 'item' : 'items';
  return `“${title}” submitted by ${clientName} (${numberOfItems} ${itemWord}, ${artworkComplexity} complexity).`;
}

export interface SharedBriefOrderFieldsController {
  validateItems: () => number | null;
  validateComplexity: () => ArtworkComplexityLevel | null;
  clearErrors: () => void;
  resetDefaults: () => void;
  syncComplexityButtons: () => void;
}

export function bindSharedBriefOrderFields(params: {
  itemsInput: HTMLInputElement | null;
  itemsErrorEl: HTMLElement | null;
  complexitySelect: HTMLSelectElement | null;
  complexityErrorEl: HTMLElement | null;
  complexityButtonsWrapEl: HTMLElement | null;
  setFieldError: (input: HTMLElement | null, errorEl: HTMLElement | null, message: string) => void;
  clearFieldError: (input: HTMLElement | null, errorEl: HTMLElement | null) => void;
}): SharedBriefOrderFieldsController {
  const {
    itemsInput,
    itemsErrorEl,
    complexitySelect,
    complexityErrorEl,
    complexityButtonsWrapEl,
    setFieldError,
    clearFieldError,
  } = params;

  if (complexitySelect) {
    const currentValue = complexitySelect.value;
    complexitySelect.innerHTML = '';

    const placeholderOpt = document.createElement('option');
    placeholderOpt.value = '';
    placeholderOpt.textContent = 'Select';
    complexitySelect.appendChild(placeholderOpt);

    ARTWORK_COMPLEXITY_OPTIONS.forEach((level) => {
      const optionEl = document.createElement('option');
      optionEl.value = level;
      optionEl.textContent = level;
      complexitySelect.appendChild(optionEl);
    });

    if (isValidArtworkComplexity(currentValue)) {
      complexitySelect.value = currentValue;
    }
  }

  const setButtonsGroupError = (hasError: boolean): void => {
    if (!complexityButtonsWrapEl) return;
    complexityButtonsWrapEl.classList.toggle('ring-1', hasError);
    complexityButtonsWrapEl.classList.toggle('ring-[#ef4444]/40', hasError);
    complexityButtonsWrapEl.classList.toggle('rounded-lg', hasError);
  };

  const syncComplexityButtons = (): void => {
    if (!complexityButtonsWrapEl) return;
    const selected = normalizeArtworkComplexity(complexitySelect?.value || '');
    complexityButtonsWrapEl.innerHTML = '';

    ARTWORK_COMPLEXITY_OPTIONS.forEach((level) => {
      const isSelected = selected === level;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', String(isSelected));
      btn.dataset.complexityValue = level;
      btn.textContent = level;
      btn.className = `w-full px-2 sm:px-2.5 py-2.5 min-h-[44px] rounded-lg border text-xs sm:text-sm text-center whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1DBF73] ${
        isSelected
          ? 'bg-[#f4fbf7] border-[#1DBF73] text-[#1DBF73] font-semibold'
          : 'bg-white border-[#cde3d7] text-[#3d5a4c] hover:bg-[#f4fbf7] hover:border-[#8ccaa9] hover:text-[#0f3325] font-medium'
      }`;

      btn.addEventListener('click', () => {
        if (!complexitySelect) return;
        complexitySelect.value = level;
        complexitySelect.dispatchEvent(new Event('change', { bubbles: true }));
      });

      complexityButtonsWrapEl.appendChild(btn);
    });
  };

  const validateItems = (): number | null => {
    const res = validateNumberOfItemsInput(itemsInput);
    if (!res.valid) {
      setFieldError(itemsInput, itemsErrorEl, res.error);
      return null;
    }
    clearFieldError(itemsInput, itemsErrorEl);
    return res.value;
  };

  const validateComplexity = (): ArtworkComplexityLevel | null => {
    const res = validateArtworkComplexityInput(complexitySelect);
    if (!res.valid) {
      setFieldError(null, complexityErrorEl, res.error);
      setButtonsGroupError(true);
      return null;
    }
    clearFieldError(null, complexityErrorEl);
    setButtonsGroupError(false);
    return res.value;
  };

  const clearErrors = (): void => {
    clearFieldError(itemsInput, itemsErrorEl);
    clearFieldError(null, complexityErrorEl);
    setButtonsGroupError(false);
  };

  const resetDefaults = (): void => {
    if (itemsInput) {
      itemsInput.value = '1';
    }
    if (complexitySelect) {
      complexitySelect.value = '';
    }
    clearErrors();
    syncComplexityButtons();
  };

  if (itemsInput) {
    if (!itemsInput.value.trim()) {
      itemsInput.value = '1';
    }
    ['input', 'change', 'blur'].forEach((evt) => {
      itemsInput.addEventListener(evt, () => {
        validateItems();
      });
    });
  }

  if (complexitySelect) {
    ['change', 'blur'].forEach((evt) => {
      complexitySelect.addEventListener(evt, () => {
        syncComplexityButtons();
        if (evt === 'change' || complexitySelect.value) {
          validateComplexity();
        }
      });
    });
  }

  syncComplexityButtons();

  return {
    validateItems,
    validateComplexity,
    clearErrors,
    resetDefaults,
    syncComplexityButtons,
  };
}

function readNestedField(source: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    if (key in source && source[key] !== undefined && source[key] !== null) {
      const val = source[key];
      if (typeof val !== 'string' || val.trim() !== '') {
        return val;
      }
    }
  }
  const nestedContainers = ['adminReview', 'review', 'orderDetails'];
  for (const containerKey of nestedContainers) {
    const nested = source[containerKey];
    if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
      const nestedRec = nested as Record<string, unknown>;
      for (const key of keys) {
        if (key in nestedRec && nestedRec[key] !== undefined && nestedRec[key] !== null) {
          const val = nestedRec[key];
          if (typeof val !== 'string' || val.trim() !== '') {
            return val;
          }
        }
      }
    }
  }
  return undefined;
}

export function resolveBriefOrderNumber(
  briefId: string,
  docData: Record<string, unknown>
): string {
  const raw = readNestedField(docData, [
    'orderNumber',
    'orderNo',
    'orderCode',
    'praOrderNumber',
  ]);
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return `PRA-${String(Math.floor(raw)).padStart(4, '0')}`;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed) {
      const praMatch = trimmed.match(/^PRA[-_\s]*([A-Za-z0-9-]+)$/i);
      if (praMatch) {
        return `PRA-${praMatch[1].toUpperCase()}`;
      }
      if (/^\d+$/.test(trimmed)) {
        return `PRA-${trimmed.padStart(4, '0')}`;
      }
      return `PRA-${trimmed.toUpperCase()}`;
    }
  }

  let hash = 2166136261;
  for (let i = 0; i < briefId.length; i += 1) {
    hash ^= briefId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const num = 1000 + ((hash >>> 0) % 9000);
  return `PRA-${num}`;
}

export function resolveBriefDeliveryTime(docData: Record<string, unknown>): string {
  const raw = readNestedField(docData, [
    'deliveryTime',
    'turnaroundTime',
    'estimatedDelivery',
    'deliveryWindow',
    'deliveryEta',
  ]);
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    const rounded = Math.round(raw);
    return `${rounded} ${rounded === 1 ? 'day' : 'days'}`;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim().slice(0, 120);
    if (!trimmed || trimmed.toLowerCase() === 'pending confirmation') {
      return '';
    }
    return trimmed;
  }
  return '';
}

export function resolveBriefNumberOfRevisions(docData: Record<string, unknown>): string {
  const raw = readNestedField(docData, [
    'numberOfRevisions',
    'revisions',
    'revisionLimit',
    'revisionsIncluded',
    'revisionCount',
    'maxRevisions',
  ]);
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) {
    return String(Math.floor(raw));
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim().slice(0, 60);
    if (!trimmed || trimmed.toLowerCase() === 'pending confirmation') {
      return '';
    }
    return trimmed;
  }
  return '';
}

export const TURNAROUND_WINDOW_MS = 24 * 60 * 60 * 1000;

export interface TurnaroundCountdownState {
  isActiveOrder: boolean;
  exceeded: boolean;
  startMs: number;
  remainingMs: number;
  hours: number;
  minutes: number;
  badgeText: string;
}

export function isActiveTurnaroundOrderStatus(status: string | undefined | null): boolean {
  const s = (status || '').trim();
  return s !== 'Order Completed' && s !== 'Completed';
}

export function computeTurnaroundCountdownState(
  startMs: number,
  nowMs: number = Date.now()
): TurnaroundCountdownState {
  if (!Number.isFinite(startMs) || startMs <= 0) {
    return {
      isActiveOrder: true,
      exceeded: false,
      startMs: nowMs,
      remainingMs: TURNAROUND_WINDOW_MS,
      hours: 24,
      minutes: 0,
      badgeText: '24h 00m left',
    };
  }
  const elapsedMs = Math.max(0, nowMs - startMs);
  const remainingMs = TURNAROUND_WINDOW_MS - elapsedMs;
  if (remainingMs <= 0) {
    return {
      isActiveOrder: true,
      exceeded: true,
      startMs,
      remainingMs: 0,
      hours: 0,
      minutes: 0,
      badgeText: 'In Final QA',
    };
  }
  const totalMinutes =
    remainingMs >= TURNAROUND_WINDOW_MS
      ? 24 * 60
      : Math.max(1, Math.floor(remainingMs / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return {
    isActiveOrder: true,
    exceeded: false,
    startMs,
    remainingMs,
    hours,
    minutes,
    badgeText: `${hours}h ${String(minutes).padStart(2, '0')}m left`,
  };
}

export function applyTurnaroundBadgeElement(
  el: HTMLElement,
  startMs: number,
  nowMs: number = Date.now()
): void {
  const state = computeTurnaroundCountdownState(startMs, nowMs);
  el.setAttribute('data-turnaround-timer', 'true');
  el.setAttribute('data-start-ms', String(state.startMs));

  if (state.exceeded) {
    el.className =
      'px-2 py-0.5 rounded-full border border-[#fde68a] bg-[#fffbeb] text-[#92400e] text-[10px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0';
    el.innerHTML =
      '<i class="fa-solid fa-shield-halved text-[9px] text-[#d97706]" aria-hidden="true"></i><span>In Final QA</span>';
    el.title = '24-hour turnaround window exceeded — order is in Final QA';
  } else {
    el.className =
      'px-2 py-0.5 rounded-full border border-[#86d5ab] bg-[#eefaf3] text-[#095d39] text-[10px] font-mono font-semibold tabular-nums inline-flex items-center gap-1 whitespace-nowrap shrink-0';
    el.innerHTML = `<i class="fa-regular fa-clock text-[9px] text-[#17b978]" aria-hidden="true"></i><span>${state.badgeText}</span>`;
    el.title = `24-hour turnaround timer: ${state.badgeText}`;
  }
}

export function refreshLiveTurnaroundTimers(root: ParentNode = document): void {
  const nowMs = Date.now();
  root.querySelectorAll<HTMLElement>('[data-turnaround-timer="true"]').forEach((el) => {
    const rawStart = Number(el.getAttribute('data-start-ms') || '0');
    applyTurnaroundBadgeElement(el, rawStart, nowMs);
  });
}
