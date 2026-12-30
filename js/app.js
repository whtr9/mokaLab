import {
  MOKA_SIZES,
  DRINKS,
  saveCustomMokaToCatalog,
  restoreCustomMokaToCatalog,
  deleteCustomMokaFromCatalog,
  saveCustomDrinkToCatalog,
  restoreCustomDrinkToCatalog,
  deleteCustomDrinkFromCatalog
} from './data.js?v=5.1';
import {
  state,
  resetState,
  persistState,
  loadPersistedState,
  getPotBounds
} from './state.js?v=5.1';
import {
  bindSelectorDelegation,
  renderDrinkSelector,
  renderMokaSizeButtons,
  syncInputsToSize,
  syncRatioLockButton,
  setFieldHint,
  setBlock02Notice,
  formatDuration,
  updateUI
} from './ui.js?v=5.1';
import * as storage from './storage.js?v=5.1';
import { showToast } from './toast.js?v=5.1';
import { initPWA } from './pwa.js?v=5.1';

const THEME_STORAGE_KEY = 'mokalab_theme';

// =========================================================
// THEME
// =========================================================
function applyTheme(theme) {
  const isLight = theme === 'light';
  if (isLight) {
    document.documentElement.setAttribute('data-theme', 'light');
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
  const btn = document.getElementById('theme-toggle-btn');
  if (btn) {
    btn.textContent = isLight ? 'Dark' : 'Light';
  }
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', isLight ? '#f7f6f2' : '#02060c');
  }
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  const next = current === 'light' ? 'dark' : 'light';
  localStorage.setItem(THEME_STORAGE_KEY, next);
  applyTheme(next);
}

// =========================================================
// MODAL MANAGER (B-11: Escape, backdrop click, focus return)
// =========================================================
let activeModalId = null;
let lastFocusedElement = null;

function openModal(modalId, focusSelector = null) {
  const modal = document.getElementById(modalId);
  if (!modal) return;

  if (activeModalId && activeModalId !== modalId) {
    closeModal(activeModalId, { restoreFocus: false });
  }

  lastFocusedElement = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  activeModalId = modalId;
  modal.classList.remove('hidden');
  modal.classList.add('flex');

  requestAnimationFrame(() => {
    const target = focusSelector ? modal.querySelector(focusSelector) : modal.querySelector('input, textarea, button');
    if (target && typeof target.focus === 'function') {
      target.focus();
    }
  });
}

function closeModal(modalId, { restoreFocus = true } = {}) {
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
  if (activeModalId === modalId) {
    activeModalId = null;
  }
  if (restoreFocus && lastFocusedElement && lastFocusedElement.isConnected) {
    lastFocusedElement.focus();
  }
  if (restoreFocus) {
    lastFocusedElement = null;
  }
}

function setModalInlineError(elId, message = '') {
  const el = document.getElementById(elId);
  if (!el) return;
  if (message) {
    el.textContent = message;
    el.classList.remove('hidden');
  } else {
    el.textContent = '';
    el.classList.add('hidden');
  }
}

function initModalDismissal() {
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && activeModalId) {
      e.preventDefault();
      if (activeModalId === 'custom-drink-modal') closeCustomDrinkModal();
      else if (activeModalId === 'custom-moka-modal') closeCustomMokaModal();
      else if (activeModalId === 'json-modal') storage.closeJsonModal();
      else closeModal(activeModalId);
    }
  });

  ['custom-drink-modal', 'custom-moka-modal', 'json-modal'].forEach(id => {
    const overlay = document.getElementById(id);
    if (!overlay) return;
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        if (id === 'custom-drink-modal') closeCustomDrinkModal();
        else if (id === 'custom-moka-modal') closeCustomMokaModal();
        else if (id === 'json-modal') storage.closeJsonModal();
      }
    });
  });
}

// =========================================================
// BLOCK 01: DRINKS & MOKA PROFILES
// =========================================================
function selectDrink(drinkId) {
  if (!DRINKS[drinkId]) return;
  state.drinkId = drinkId;
  persistState();
  renderDrinkSelector();
  updateUI();
}

function selectMokaSize(cupsKey) {
  const sizeObj = MOKA_SIZES[String(cupsKey)];
  if (!sizeObj) return;
  const wasLocked = state.ratioLocked;

  state.mokaSize = sizeObj.cups;
  state.coffeeG = sizeObj.defaultCoffeeG;
  state.waterMl = sizeObj.defaultWaterMl;
  // Explicitly unlock ratio lock on pot change (B-01)
  state.ratioLocked = false;
  state.lockedRatioValue = state.waterMl / state.coffeeG;

  persistState();
  setBlock02Notice('');
  renderMokaSizeButtons();
  syncInputsToSize(state.mokaSize);
  updateUI();

  if (wasLocked) {
    showToast(`Ratio lock released for ${sizeObj.name}`, { durationMs: 2800 });
  }
}

let editingCustomDrinkId = null;

function openCustomDrinkModal(editId = null) {
  const existing = editId && DRINKS[editId] && DRINKS[editId].isCustom ? DRINKS[editId] : null;
  editingCustomDrinkId = existing ? existing.id : null;

  document.getElementById('custom-drink-name').value = existing ? existing.name : '';
  document.getElementById('custom-drink-coffee').value = existing ? existing.coffeeRatio : 1;
  document.getElementById('custom-drink-water').value = existing ? existing.waterRatio : 0;
  document.getElementById('custom-drink-milk').value = existing ? existing.milkRatio : 0;
  document.getElementById('custom-drink-foam').value = existing ? existing.foamRatio : 0;
  document.getElementById('custom-drink-feature').value = existing ? (existing.customFeature || '') : '';

  document.getElementById('custom-drink-modal-title').textContent = existing
    ? 'Edit Custom Drink'
    : 'Create Custom Drink';
  document.getElementById('custom-drink-submit-btn').textContent = existing
    ? 'Save Changes'
    : 'Add Drink';

  setModalInlineError('custom-drink-error', '');
  openModal('custom-drink-modal', '#custom-drink-name');
}

function closeCustomDrinkModal() {
  editingCustomDrinkId = null;
  setModalInlineError('custom-drink-error', '');
  closeModal('custom-drink-modal');
}

function confirmSaveCustomDrink() {
  const name = document.getElementById('custom-drink-name').value;
  const coffeeRatio = parseFloat(document.getElementById('custom-drink-coffee').value);
  const waterRaw = document.getElementById('custom-drink-water').value;
  const milkRaw = document.getElementById('custom-drink-milk').value;
  const foamRaw = document.getElementById('custom-drink-foam').value;
  const waterRatio = waterRaw === '' ? 0 : parseFloat(waterRaw);
  const milkRatio = milkRaw === '' ? 0 : parseFloat(milkRaw);
  const foamRatio = foamRaw === '' ? 0 : parseFloat(foamRaw);
  const customFeature = document.getElementById('custom-drink-feature').value;

  if (!Number.isFinite(coffeeRatio) || coffeeRatio <= 0 || coffeeRatio > 10) {
    setModalInlineError('custom-drink-error', 'Enter a coffee ratio between 0.1 and 10 (e.g., 1).');
    return;
  }
  if ([waterRatio, milkRatio, foamRatio].some(v => !Number.isFinite(v) || v < 0 || v > 10)) {
    setModalInlineError('custom-drink-error', 'Water, milk, and foam parts must be between 0 and 10.');
    return;
  }

  const saved = saveCustomDrinkToCatalog({
    id: editingCustomDrinkId,
    name,
    coffeeRatio,
    waterRatio,
    milkRatio,
    foamRatio,
    customFeature
  });

  const wasEdit = Boolean(editingCustomDrinkId);
  closeCustomDrinkModal();
  selectDrink(saved.id);
  showToast(wasEdit ? `Updated "${saved.name}" ✓` : `Added "${saved.name}" ✓`, { durationMs: 2400 });
}

function removeCustomDrink(id) {
  const wasActive = state.drinkId === id;
  const removed = deleteCustomDrinkFromCatalog(id);
  if (!removed) return;

  if (wasActive) {
    selectDrink('espresso');
  } else {
    renderDrinkSelector();
  }

  showToast(`Deleted "${removed.name}"`, {
    actionLabel: 'Undo',
    onAction: () => {
      const restored = restoreCustomDrinkToCatalog(removed);
      if (!restored) return;
      if (wasActive) {
        selectDrink(restored.id);
      } else {
        renderDrinkSelector();
      }
      showToast(`Restored "${restored.name}" ✓`, { durationMs: 2200 });
    }
  });
}

function openCustomMokaModal() {
  document.getElementById('custom-moka-name').value = '';
  document.getElementById('custom-moka-coffee').value = '';
  document.getElementById('custom-moka-water').value = '';
  const defaultWaterEl = document.getElementById('custom-moka-default-water');
  if (defaultWaterEl) defaultWaterEl.value = '';
  setModalInlineError('custom-moka-error', '');
  openModal('custom-moka-modal', '#custom-moka-name');
}

function closeCustomMokaModal() {
  setModalInlineError('custom-moka-error', '');
  closeModal('custom-moka-modal');
}

function confirmAddCustomMoka() {
  const name = document.getElementById('custom-moka-name').value;
  const coffeeVal = parseFloat(document.getElementById('custom-moka-coffee').value);
  const waterVal = parseInt(document.getElementById('custom-moka-water').value, 10);
  const defaultWaterEl = document.getElementById('custom-moka-default-water');
  const defaultWaterRaw = defaultWaterEl ? defaultWaterEl.value.trim() : '';

  if (!Number.isFinite(coffeeVal) || coffeeVal < 4 || coffeeVal > 65) {
    setModalInlineError('custom-moka-error', 'Enter a valid basket capacity between 4 and 65 g.');
    return;
  }
  if (!Number.isFinite(waterVal) || waterVal < 25 || waterVal > 550) {
    setModalInlineError('custom-moka-error', 'Enter a valid water level under the safety valve between 25 and 550 ml.');
    return;
  }

  let defaultWaterVal = null;
  if (defaultWaterRaw !== '') {
    const parsedDef = parseInt(defaultWaterRaw, 10);
    const minWater = Math.max(20, Math.round(waterVal * 0.45));
    if (!Number.isFinite(parsedDef) || parsedDef < minWater || parsedDef > waterVal) {
      setModalInlineError(
        'custom-moka-error',
        `Default water fill must be between ${minWater} and ${waterVal} ml (or leave blank for ~75%).`
      );
      return;
    }
    defaultWaterVal = parsedDef;
  }

  const created = saveCustomMokaToCatalog(name, coffeeVal, waterVal, defaultWaterVal);
  closeCustomMokaModal();
  selectMokaSize(created.id);
  showToast(`Added "${created.name}" ✓`, { durationMs: 2400 });
}

function removeCustomMoka(id) {
  const wasActive = String(state.mokaSize) === String(id);
  const prevStateSnapshot = wasActive ? { ...state } : null;
  const removed = deleteCustomMokaFromCatalog(id);
  if (!removed) return;

  if (wasActive) {
    selectMokaSize('2');
  } else {
    renderMokaSizeButtons();
  }

  showToast(`Deleted "${removed.name}"`, {
    actionLabel: 'Undo',
    onAction: () => {
      const restored = restoreCustomMokaToCatalog(removed);
      if (!restored) return;
      if (wasActive && prevStateSnapshot) {
        state.mokaSize = restored.cups;
        state.coffeeG = prevStateSnapshot.coffeeG;
        state.waterMl = prevStateSnapshot.waterMl;
        state.ratioLocked = prevStateSnapshot.ratioLocked;
        state.lockedRatioValue = prevStateSnapshot.lockedRatioValue;
        persistState();
        renderMokaSizeButtons();
        syncInputsToSize(state.mokaSize);
        updateUI();
      } else {
        renderMokaSizeButtons();
      }
      showToast(`Restored "${restored.name}" ✓`, { durationMs: 2200 });
    }
  });
}

// =========================================================
// BLOCK 02: DOSAGE, WATER & RATIO LOCK (B-01 & B-02)
// =========================================================
function toggleRatioLock() {
  state.ratioLocked = !state.ratioLocked;
  state.lockedRatioValue = state.waterMl / state.coffeeG;
  persistState();
  syncRatioLockButton();
  setBlock02Notice(
    state.ratioLocked
      ? `Ratio locked at 1 : ${state.lockedRatioValue.toFixed(1)} (clamped to basket & safety valve limits).`
      : ''
  );
}

function applyCoffeeValue(rawNum) {
  const sizeObj = MOKA_SIZES[String(state.mokaSize)] || MOKA_SIZES['2'];
  const bounds = getPotBounds(sizeObj);
  let targetCoffee = parseFloat(Math.min(bounds.maxCoffee, Math.max(bounds.minCoffee, rawNum)).toFixed(1));
  let notice = '';

  if (state.ratioLocked) {
    const ratio = state.lockedRatioValue;
    let linkedWater = Math.round(targetCoffee * ratio);

    if (linkedWater > bounds.valveWater) {
      linkedWater = bounds.valveWater;
      targetCoffee = parseFloat(
        Math.min(bounds.maxCoffee, Math.max(bounds.minCoffee, linkedWater / ratio)).toFixed(1)
      );
      notice = `Ratio lock capped at safety valve (${bounds.valveWater} ml → ${targetCoffee} g).`;
    } else if (linkedWater < bounds.minWater) {
      linkedWater = bounds.minWater;
      targetCoffee = parseFloat(
        Math.min(bounds.maxCoffee, Math.max(bounds.minCoffee, linkedWater / ratio)).toFixed(1)
      );
      notice = `Ratio lock capped at min water (${bounds.minWater} ml → ${targetCoffee} g).`;
    }
    state.waterMl = linkedWater;
  }

  state.coffeeG = targetCoffee;
  persistState();
  setBlock02Notice(notice);
  updateUI();
}

function applyWaterValue(rawNum) {
  const sizeObj = MOKA_SIZES[String(state.mokaSize)] || MOKA_SIZES['2'];
  const bounds = getPotBounds(sizeObj);
  const effectiveMaxWater = state.ratioLocked ? bounds.valveWater : bounds.maxWater;
  let targetWater = Math.round(Math.min(effectiveMaxWater, Math.max(bounds.minWater, rawNum)));
  let notice = '';

  if (state.ratioLocked) {
    if (rawNum > bounds.valveWater) {
      notice = `Ratio lock capped at safety valve (${bounds.valveWater} ml).`;
    }
    const ratio = state.lockedRatioValue;
    let linkedCoffee = parseFloat((targetWater / ratio).toFixed(1));

    if (linkedCoffee > bounds.maxCoffee) {
      linkedCoffee = bounds.maxCoffee;
      targetWater = Math.round(
        Math.min(bounds.valveWater, Math.max(bounds.minWater, linkedCoffee * ratio))
      );
      notice = `Ratio lock capped at basket max (${bounds.maxCoffee} g → ${targetWater} ml).`;
    } else if (linkedCoffee < bounds.minCoffee) {
      linkedCoffee = bounds.minCoffee;
      targetWater = Math.round(
        Math.min(bounds.valveWater, Math.max(bounds.minWater, linkedCoffee * ratio))
      );
      notice = `Ratio lock capped at basket min (${bounds.minCoffee} g → ${targetWater} ml).`;
    }
    state.coffeeG = linkedCoffee;
  }

  state.waterMl = targetWater;
  persistState();
  setBlock02Notice(notice);
  updateUI();
}

function handleManualCoffeeInput(val) {
  const sizeObj = MOKA_SIZES[String(state.mokaSize)] || MOKA_SIZES['2'];
  const bounds = getPotBounds(sizeObj);
  const raw = String(val ?? '').trim();

  if (raw === '') {
    setFieldHint('coffee', `Enter ${bounds.minCoffee}–${bounds.maxCoffee} g`, true);
    return;
  }

  const num = parseFloat(raw);
  if (!Number.isFinite(num) || num <= 0) {
    setFieldHint('coffee', `Enter ${bounds.minCoffee}–${bounds.maxCoffee} g`, true);
    return;
  }

  if (num > bounds.maxCoffee) {
    setFieldHint('coffee', `Clamped to max ${bounds.maxCoffee} g for ${sizeObj.name}`, false);
    applyCoffeeValue(bounds.maxCoffee);
    const inputEl = document.getElementById('coffee-input');
    if (inputEl) inputEl.value = state.coffeeG;
    return;
  }

  if (num < bounds.minCoffee) {
    setFieldHint('coffee', `Min for ${sizeObj.name} is ${bounds.minCoffee} g`, true);
    return;
  }

  setFieldHint('coffee', '');
  applyCoffeeValue(num);
}

function handleCoffeeBlur() {
  const sizeObj = MOKA_SIZES[String(state.mokaSize)] || MOKA_SIZES['2'];
  const bounds = getPotBounds(sizeObj);
  const inputEl = document.getElementById('coffee-input');
  if (!inputEl) return;

  const raw = inputEl.value.trim();
  const num = parseFloat(raw);

  if (raw === '' || !Number.isFinite(num) || num <= 0) {
    inputEl.value = state.coffeeG;
    setFieldHint('coffee', '');
    return;
  }

  if (num < bounds.minCoffee) {
    setFieldHint('coffee', `Adjusted to min ${bounds.minCoffee} g for ${sizeObj.name}`, false);
    applyCoffeeValue(bounds.minCoffee);
    inputEl.value = state.coffeeG;
    return;
  }

  if (num > bounds.maxCoffee) {
    setFieldHint('coffee', `Adjusted to max ${bounds.maxCoffee} g for ${sizeObj.name}`, false);
    applyCoffeeValue(bounds.maxCoffee);
    inputEl.value = state.coffeeG;
    return;
  }

  setFieldHint('coffee', '');
  applyCoffeeValue(num);
  inputEl.value = state.coffeeG;
}

function stepCoffee(delta) {
  const sizeObj = MOKA_SIZES[String(state.mokaSize)] || MOKA_SIZES['2'];
  const bounds = getPotBounds(sizeObj);
  const next = Math.min(bounds.maxCoffee, Math.max(bounds.minCoffee, parseFloat((state.coffeeG + delta).toFixed(1))));
  setFieldHint('coffee', '');
  applyCoffeeValue(next);
}

function setCoffeeToAnchor(which) {
  const sizeObj = MOKA_SIZES[String(state.mokaSize)] || MOKA_SIZES['2'];
  const bounds = getPotBounds(sizeObj);
  const target = which === 'min' ? bounds.minCoffee : bounds.maxCoffee;
  setFieldHint('coffee', '');
  applyCoffeeValue(target);
}

function handleManualWaterInput(val) {
  const sizeObj = MOKA_SIZES[String(state.mokaSize)] || MOKA_SIZES['2'];
  const bounds = getPotBounds(sizeObj);
  const raw = String(val ?? '').trim();

  if (raw === '') {
    setFieldHint('water', `Enter ${bounds.minWater}–${bounds.maxWater} ml`, true);
    return;
  }

  const num = parseInt(raw, 10);
  if (!Number.isFinite(num) || num <= 0) {
    setFieldHint('water', `Enter ${bounds.minWater}–${bounds.maxWater} ml`, true);
    return;
  }

  if (num > bounds.maxWater) {
    setFieldHint('water', `Clamped to max ${bounds.maxWater} ml for ${sizeObj.name}`, false);
    applyWaterValue(bounds.maxWater);
    const inputEl = document.getElementById('water-input');
    if (inputEl) inputEl.value = state.waterMl;
    return;
  }

  if (num < bounds.minWater) {
    setFieldHint('water', `Min for ${sizeObj.name} is ${bounds.minWater} ml`, true);
    return;
  }

  setFieldHint('water', '');
  applyWaterValue(num);
}

function handleWaterBlur() {
  const sizeObj = MOKA_SIZES[String(state.mokaSize)] || MOKA_SIZES['2'];
  const bounds = getPotBounds(sizeObj);
  const inputEl = document.getElementById('water-input');
  if (!inputEl) return;

  const raw = inputEl.value.trim();
  const num = parseInt(raw, 10);

  if (raw === '' || !Number.isFinite(num) || num <= 0) {
    inputEl.value = state.waterMl;
    setFieldHint('water', '');
    return;
  }

  if (num < bounds.minWater) {
    setFieldHint('water', `Adjusted to min ${bounds.minWater} ml for ${sizeObj.name}`, false);
    applyWaterValue(bounds.minWater);
    inputEl.value = state.waterMl;
    return;
  }

  if (num > bounds.maxWater) {
    setFieldHint('water', `Adjusted to max ${bounds.maxWater} ml for ${sizeObj.name}`, false);
    applyWaterValue(bounds.maxWater);
    inputEl.value = state.waterMl;
    return;
  }

  setFieldHint('water', '');
  applyWaterValue(num);
  inputEl.value = state.waterMl;
}

function stepWater(delta) {
  const sizeObj = MOKA_SIZES[String(state.mokaSize)] || MOKA_SIZES['2'];
  const bounds = getPotBounds(sizeObj);
  const next = Math.min(bounds.maxWater, Math.max(bounds.minWater, Math.round(state.waterMl + delta)));
  setFieldHint('water', '');
  applyWaterValue(next);
}

function setWaterToAnchor(which) {
  const sizeObj = MOKA_SIZES[String(state.mokaSize)] || MOKA_SIZES['2'];
  const bounds = getPotBounds(sizeObj);
  const target = which === 'min' ? bounds.minWater : bounds.valveWater;
  setFieldHint('water', '');
  applyWaterValue(target);
}

function togglePaperFilter(checked) {
  state.usePaperFilter = !!checked;
  persistState();
  updateUI();
}

// =========================================================
// OPTIONAL BREW TIMER (Suggestion 4)
// =========================================================
let timerRunning = false;
let timerStartedAt = 0;
let timerAccumulatedMs = 0;
let timerIntervalId = null;

function getBrewTimerSeconds() {
  const elapsedMs = timerRunning
    ? timerAccumulatedMs + (Date.now() - timerStartedAt)
    : timerAccumulatedMs;
  return Math.floor(elapsedMs / 1000);
}

function renderBrewTimer() {
  const displayEl = document.getElementById('brew-timer-display');
  const toggleBtn = document.getElementById('brew-timer-toggle-btn');
  const resetBtn = document.getElementById('brew-timer-reset-btn');
  const seconds = getBrewTimerSeconds();

  if (displayEl) {
    displayEl.textContent = formatDuration(seconds);
  }
  if (toggleBtn) {
    toggleBtn.textContent = timerRunning ? 'Pause' : (seconds > 0 ? 'Resume' : 'Start');
    toggleBtn.classList.toggle('is-accent', timerRunning);
  }
  if (resetBtn) {
    resetBtn.disabled = !timerRunning && seconds === 0;
  }
}

function toggleBrewTimer() {
  if (timerRunning) {
    timerAccumulatedMs += Date.now() - timerStartedAt;
    timerRunning = false;
    if (timerIntervalId) {
      clearInterval(timerIntervalId);
      timerIntervalId = null;
    }
  } else {
    timerStartedAt = Date.now();
    timerRunning = true;
    timerIntervalId = setInterval(renderBrewTimer, 250);
  }
  renderBrewTimer();
}

function resetBrewTimer() {
  timerRunning = false;
  timerStartedAt = 0;
  timerAccumulatedMs = 0;
  if (timerIntervalId) {
    clearInterval(timerIntervalId);
    timerIntervalId = null;
  }
  renderBrewTimer();
}

// =========================================================
// RESET TO DEFAULT (B-08)
// =========================================================
function resetToDefaultStandard() {
  resetState();
  resetBrewTimer();
  const filterCb = document.getElementById('paper-filter-checkbox');
  if (filterCb) filterCb.checked = false;

  storage.journalDraft.waterTempC = state.waterTempC;
  storage.savePrefs();

  setBlock02Notice('');
  renderDrinkSelector();
  renderMokaSizeButtons();
  syncInputsToSize('2');
  storage.syncJournalFormInputs();
  storage.renderJournalControls();
  updateUI();
  showToast('Reset to default (2 Cups · 12 g / 70 ml · 65°C)', { durationMs: 2600 });
}

// =========================================================
// INIT
// =========================================================
function init() {
  const savedTheme = localStorage.getItem(THEME_STORAGE_KEY) || 'dark';
  applyTheme(savedTheme);

  const hasPersistedState = loadPersistedState();

  if (!MOKA_SIZES[String(state.mokaSize)]) {
    state.mokaSize = '2';
  }
  if (!DRINKS[state.drinkId]) {
    state.drinkId = 'espresso';
  }

  storage.registerStorageCallbacks({
    onThemeApplied: applyTheme,
    getTimerSeconds: getBrewTimerSeconds,
    resetTimer: resetBrewTimer,
    onOpenJsonModal: () => openModal('json-modal', '#json-textarea'),
    onCloseJsonModal: () => closeModal('json-modal')
  });

  bindSelectorDelegation({
    onSelectDrink: selectDrink,
    onEditDrink: openCustomDrinkModal,
    onDeleteDrink: removeCustomDrink,
    onAddDrink: () => openCustomDrinkModal(null),
    onSelectMoka: selectMokaSize,
    onDeleteMoka: removeCustomMoka,
    onAddMoka: openCustomMokaModal
  });

  initModalDismissal();
  storage.initJournal(hasPersistedState);
  renderDrinkSelector();
  renderMokaSizeButtons();
  syncInputsToSize(state.mokaSize);
  renderBrewTimer();
  updateUI();
  initPWA();
  dismissSplashScreen();
}

function dismissSplashScreen() {
  const splash = document.getElementById('app-splash');
  if (!splash) return;

  const hide = () => {
    splash.classList.add('is-hidden');
    window.setTimeout(() => {
      splash.remove();
    }, 400);
  };

  requestAnimationFrame(() => {
    window.setTimeout(hide, 320);
  });
}

Object.assign(window, {
  toggleTheme,
  selectDrink,
  selectMokaSize,
  openCustomDrinkModal,
  closeCustomDrinkModal,
  confirmSaveCustomDrink,
  removeCustomDrink,
  openCustomMokaModal,
  closeCustomMokaModal,
  confirmAddCustomMoka,
  removeCustomMoka,
  toggleRatioLock,
  handleManualCoffeeInput,
  handleCoffeeBlur,
  stepCoffee,
  setCoffeeToAnchor,
  handleManualWaterInput,
  handleWaterBlur,
  stepWater,
  setWaterToAnchor,
  togglePaperFilter,
  toggleBrewTimer,
  resetBrewTimer,
  resetToDefaultStandard,
  setJournalRating: storage.setJournalRating,
  setJournalBalance: storage.setJournalBalance,
  toggleJournalTag: storage.toggleJournalTag,
  setJournalWaterTemp: storage.setJournalWaterTemp,
  finalizeJournalWaterTemp: storage.finalizeJournalWaterTemp,
  handleJournalGrinderClicksInput: storage.handleJournalGrinderClicksInput,
  stepJournalGrinderClicks: storage.stepJournalGrinderClicks,
  handleJournalGrinderNameInput: storage.handleJournalGrinderNameInput,
  setJournalStoveHeat: storage.setJournalStoveHeat,
  setJournalRoast: storage.setJournalRoast,
  handleJournalBeanInput: storage.handleJournalBeanInput,
  selectJournalBean: storage.selectJournalBean,
  handleJournalTitleInput: storage.handleJournalTitleInput,
  handleJournalNotesInput: storage.handleJournalNotesInput,
  saveJournalEntry: storage.saveJournalEntry,
  cancelEditJournalEntry: storage.cancelEditJournalEntry,
  loadJournalEntry: storage.loadJournalEntry,
  deleteJournalEntry: storage.deleteJournalEntry,
  setJournalSearch: storage.setJournalSearch,
  toggleJournalHighRatingFilter: storage.toggleJournalHighRatingFilter,
  setJournalDrinkFilter: storage.setJournalDrinkFilter,
  setJournalSort: storage.setJournalSort,
  clearJournalFilters: storage.clearJournalFilters,
  openJsonModal: storage.openJsonModal,
  closeJsonModal: storage.closeJsonModal,
  copyJsonToClipboard: storage.copyJsonToClipboard,
  downloadJsonBackup: storage.downloadJsonBackup,
  triggerJsonFileImport: storage.triggerJsonFileImport,
  handleJsonFileSelected: storage.handleJsonFileSelected,
  importJsonConfig: storage.importJsonConfig
});

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
