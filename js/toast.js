let dismissTimer = null;

export function dismissToast() {
  if (dismissTimer) {
    clearTimeout(dismissTimer);
    dismissTimer = null;
  }
  const container = document.getElementById('toast-container');
  if (!container) return;
  container.innerHTML = '';
  container.classList.add('hidden');
}

export function showToast(message, options = {}) {
  const {
    actionLabel = '',
    onAction = null,
    tone = 'info',
    durationMs = actionLabel ? 6000 : 3200
  } = options;

  const container = document.getElementById('toast-container');
  if (!container) return;

  if (dismissTimer) {
    clearTimeout(dismissTimer);
    dismissTimer = null;
  }

  container.innerHTML = '';

  const toastEl = document.createElement('div');
  toastEl.className = `toast-item toast-${tone}`;
  toastEl.setAttribute('role', tone === 'error' ? 'alert' : 'status');

  const textEl = document.createElement('span');
  textEl.className = 'toast-message';
  textEl.textContent = String(message || '');
  toastEl.appendChild(textEl);

  if (actionLabel && typeof onAction === 'function') {
    const actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    actionBtn.className = 'toast-action';
    actionBtn.textContent = actionLabel;
    actionBtn.addEventListener('click', () => {
      dismissToast();
      onAction();
    });
    toastEl.appendChild(actionBtn);
  }

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'toast-close';
  closeBtn.setAttribute('aria-label', 'Dismiss notification');
  closeBtn.textContent = '✕';
  closeBtn.addEventListener('click', dismissToast);
  toastEl.appendChild(closeBtn);

  container.appendChild(toastEl);
  container.classList.remove('hidden');

  if (durationMs > 0) {
    dismissTimer = setTimeout(dismissToast, durationMs);
  }
}
