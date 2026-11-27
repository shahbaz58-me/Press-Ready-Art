export type ToastVariant = 'success' | 'info' | 'warning' | 'error';

export interface ToastAction {
  label: string;
  href?: string;
  onClick?: () => void;
}

export interface ToastOptions {
  id?: string;
  variant?: ToastVariant;
  title: string;
  message: string;
  durationMs?: number;
  action?: ToastAction;
}

const TOAST_STACK_ID = 'praToastNotificationStack';
const MAX_VISIBLE_TOASTS = 4;

interface VariantStyle {
  borderClass: string;
  iconBgClass: string;
  iconClass: string;
  kickerText: string;
  kickerColorClass: string;
  progressBarClass: string;
}

const VARIANT_STYLES: Record<ToastVariant, VariantStyle> = {
  success: {
    borderClass: 'border-[#17b978]',
    iconBgClass: 'bg-[#eefaf3] border-[#a7dfc0]',
    iconClass: 'fa-solid fa-circle-check text-[#0b7a4b]',
    kickerText: 'Brief Submitted',
    kickerColorClass: 'text-[#0b7a4b]',
    progressBarClass: 'bg-[#17b978]',
  },
  info: {
    borderClass: 'border-[#cde3d7]',
    iconBgClass: 'bg-[#f3faf6] border-[#cde3d7]',
    iconClass: 'fa-solid fa-circle-info text-[#0b7a4b]',
    kickerText: 'Update',
    kickerColorClass: 'text-[#0b7a4b]',
    progressBarClass: 'bg-[#2cd48b]',
  },
  warning: {
    borderClass: 'border-[#f59e0b]',
    iconBgClass: 'bg-[#fffbeb] border-[#fde68a]',
    iconClass: 'fa-solid fa-triangle-exclamation text-[#b45309]',
    kickerText: 'Notice',
    kickerColorClass: 'text-[#b45309]',
    progressBarClass: 'bg-[#f59e0b]',
  },
  error: {
    borderClass: 'border-[#ef4444]',
    iconBgClass: 'bg-[#fef2f2] border-[#fecaca]',
    iconClass: 'fa-solid fa-circle-exclamation text-[#dc2626]',
    kickerText: 'Action Failed',
    kickerColorClass: 'text-[#dc2626]',
    progressBarClass: 'bg-[#ef4444]',
  },
};

function ensureToastNotificationStack(): HTMLElement {
  let stack = document.getElementById(TOAST_STACK_ID);
  if (!stack) {
    stack = document.createElement('div');
    stack.id = TOAST_STACK_ID;
    stack.className =
      'fixed bottom-5 right-5 z-[999995] flex flex-col gap-3 w-[min(24rem,calc(100vw-2rem))] pointer-events-none';
    stack.setAttribute('aria-live', 'polite');
    stack.setAttribute('aria-atomic', 'false');
    document.body.appendChild(stack);
  }
  return stack;
}

/**
 * Renders and displays an accessible floating toast notification component.
 * Returns a handle allowing programmatic dismissal if needed.
 */
export function showToastNotification(options: ToastOptions): { dismiss: () => void } {
  const variant = options.variant || 'success';
  const style = VARIANT_STYLES[variant];
  const durationMs = typeof options.durationMs === 'number' ? options.durationMs : 6000;

  const stack = ensureToastNotificationStack();

  if (options.id) {
    const existing = stack.querySelector<HTMLElement>(`[data-toast-id="${options.id}"]`);
    if (existing) existing.remove();
  }

  while (stack.children.length >= MAX_VISIBLE_TOASTS && stack.firstElementChild) {
    stack.firstElementChild.remove();
  }

  const toast = document.createElement('div');
  toast.setAttribute('role', variant === 'error' ? 'alert' : 'status');
  if (options.id) toast.dataset.toastId = options.id;
  toast.className = `pointer-events-auto relative overflow-hidden rounded-2xl bg-white border ${style.borderClass} shadow-xl opacity-0 translate-y-3 transition-all duration-200 ease-out`;

  const inner = document.createElement('div');
  inner.className = 'flex items-start gap-3 p-4';

  const iconBox = document.createElement('div');
  iconBox.className = `w-9 h-9 rounded-xl border ${style.iconBgClass} flex items-center justify-center shrink-0 mt-0.5`;
  iconBox.innerHTML = `<i class="${style.iconClass} text-sm" aria-hidden="true"></i>`;

  const bodyCol = document.createElement('div');
  bodyCol.className = 'min-w-0 flex-1';

  const kickerEl = document.createElement('span');
  kickerEl.className = `block text-[10px] font-bold uppercase tracking-wider ${style.kickerColorClass}`;
  kickerEl.textContent = style.kickerText;

  const titleEl = document.createElement('p');
  titleEl.className = 'text-xs sm:text-sm font-bold text-[#0f3325] mt-0.5 leading-snug';
  titleEl.textContent = options.title;

  const msgEl = document.createElement('p');
  msgEl.className = 'text-xs text-[#3d5a4c] mt-1 leading-relaxed';
  msgEl.textContent = options.message;

  bodyCol.append(kickerEl, titleEl, msgEl);

  if (options.action) {
    const actionWrap = document.createElement('div');
    actionWrap.className = 'mt-2.5 flex items-center';

    if (options.action.href) {
      const actionLink = document.createElement('a');
      actionLink.href = options.action.href;
      actionLink.className =
        'inline-flex items-center gap-1.5 text-xs font-semibold text-[#0b7a4b] hover:text-[#065333] hover:underline focus-visible:outline-2 focus-visible:outline-[#17b978] rounded';
      actionLink.innerHTML = `<span></span><i class="fa-solid fa-arrow-right text-[10px]" aria-hidden="true"></i>`;
      const labelSpan = actionLink.querySelector('span');
      if (labelSpan) labelSpan.textContent = options.action.label;
      actionLink.addEventListener('click', () => {
        options.action?.onClick?.();
        dismiss();
      });
      actionWrap.appendChild(actionLink);
    } else {
      const actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      actionBtn.className =
        'inline-flex items-center gap-1.5 text-xs font-semibold text-[#0b7a4b] hover:text-[#065333] hover:underline cursor-pointer focus-visible:outline-2 focus-visible:outline-[#17b978] rounded';
      actionBtn.textContent = options.action.label;
      actionBtn.addEventListener('click', () => {
        options.action?.onClick?.();
        dismiss();
      });
      actionWrap.appendChild(actionBtn);
    }

    bodyCol.appendChild(actionWrap);
  }

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', 'Dismiss notification');
  closeBtn.className =
    'w-7 h-7 rounded-lg text-[#567365] hover:text-[#0f3325] hover:bg-[#f3faf6] flex items-center justify-center shrink-0 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#17b978]';
  closeBtn.innerHTML = '<i class="fa-solid fa-xmark text-xs" aria-hidden="true"></i>';

  inner.append(iconBox, bodyCol, closeBtn);
  toast.appendChild(inner);

  const progressTrack = document.createElement('div');
  progressTrack.className = 'h-[3px] w-full bg-[#edf7f1] overflow-hidden';
  const progressBar = document.createElement('div');
  progressBar.className = `h-full w-full origin-left ${style.progressBarClass}`;
  progressTrack.appendChild(progressBar);
  toast.appendChild(progressTrack);

  stack.appendChild(toast);

  // Trigger slide-in transition on the next frame
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      toast.classList.remove('opacity-0', 'translate-y-3');
      toast.classList.add('opacity-100', 'translate-y-0');
    });
  });

  let dismissed = false;
  let timerId: number | null = null;
  let remainingMs = durationMs;
  let startedAt = Date.now();

  function dismiss(): void {
    if (dismissed) return;
    dismissed = true;
    if (timerId !== null) {
      window.clearTimeout(timerId);
      timerId = null;
    }
    toast.classList.remove('opacity-100', 'translate-y-0');
    toast.classList.add('opacity-0', 'translate-y-2');
    window.setTimeout(() => {
      toast.remove();
    }, 220);
  }

  function startTimer(): void {
    if (durationMs <= 0 || dismissed) return;
    startedAt = Date.now();
    progressBar.style.transition = `transform ${remainingMs}ms linear`;
    window.requestAnimationFrame(() => {
      if (!dismissed) {
        progressBar.style.transform = 'scaleX(0)';
      }
    });
    timerId = window.setTimeout(dismiss, remainingMs);
  }

  function pauseTimer(): void {
    if (timerId !== null) {
      window.clearTimeout(timerId);
      timerId = null;
    }
    const elapsed = Date.now() - startedAt;
    remainingMs = Math.max(0, remainingMs - elapsed);
    const ratio = durationMs > 0 ? Math.max(0, Math.min(1, remainingMs / durationMs)) : 0;
    progressBar.style.transition = 'none';
    progressBar.style.transform = `scaleX(${ratio})`;
  }

  closeBtn.addEventListener('click', dismiss);
  toast.addEventListener('mouseenter', pauseTimer);
  toast.addEventListener('mouseleave', startTimer);

  startTimer();

  return { dismiss };
}
