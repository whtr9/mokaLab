import { MOKA_SIZES, DRINKS, saveCustomMokaToCatalog, deleteCustomMokaFromCatalog, saveCustomDrinkToCatalog, deleteCustomDrinkFromCatalog } from './data.js?v=4.5';
import { state, resetState } from './state.js?v=4.5';
import { applyStaticTranslations, renderDrinkSelector, renderMokaSizeButtons, syncSlidersToSize, updateUI } from './ui.js?v=4.5';
import { currentLang, setLanguage, t } from './i18n.js?v=4.5';
import * as storage from './storage.js?v=4.5';
import { initPWA } from './pwa.js?v=4.5';

const THEME_STORAGE_KEY = 'mokalab_theme';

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

function toggleLanguage() {
  const nextLang = currentLang === 'ru' ? 'en' : 'ru';
  setLanguage(nextLang);
  applyStaticTranslations();
  renderDrinkSelector();
  renderMokaSizeButtons();
  syncSlidersToSize(state.mokaSize);
  updateUI();
  storage.renderSavedPresetsBar();
}

function selectDrink(drinkId) {
  state.drinkId = drinkId;
  renderDrinkSelector();
  updateUI();
}

function selectMokaSize(cupsKey) {
  const sizeObj = MOKA_SIZES[cupsKey];
  if (!sizeObj) return;
  state.mokaSize = sizeObj.cups;
  state.coffeeG = sizeObj.defaultCoffeeG;
  state.waterMl = sizeObj.defaultWaterMl;
  state.lockedRatioValue = state.waterMl / state.coffeeG;
  renderMokaSizeButtons();
  syncSlidersToSize(state.mokaSize);
  updateUI();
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
    ? t('customDrinkModalEditTitle')
    : t('customDrinkModalCreateTitle');
  document.getElementById('custom-drink-submit-btn').textContent = existing
    ? t('saveDrinkBtn')
    : t('addDrinkBtn');

  const modal = document.getElementById('custom-drink-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeCustomDrinkModal() {
  editingCustomDrinkId = null;
  const modal = document.getElementById('custom-drink-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function confirmSaveCustomDrink() {
  const name = document.getElementById('custom-drink-name').value;
  const coffeeRatio = parseFloat(document.getElementById('custom-drink-coffee').value);
  const waterRatio = parseFloat(document.getElementById('custom-drink-water').value) || 0;
  const milkRatio = parseFloat(document.getElementById('custom-drink-milk').value) || 0;
  const foamRatio = parseFloat(document.getElementById('custom-drink-foam').value) || 0;
  const customFeature = document.getElementById('custom-drink-feature').value;

  if (isNaN(coffeeRatio) || coffeeRatio <= 0) {
    alert(t('alertInvalidDrinkCoffee'));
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

  closeCustomDrinkModal();
  selectDrink(saved.id);
}

function removeCustomDrink(id) {
  deleteCustomDrinkFromCatalog(id);
  if (state.drinkId === id) {
    selectDrink('espresso');
  } else {
    renderDrinkSelector();
  }
}

function openCustomMokaModal() {
  document.getElementById('custom-moka-name').value = '';
  document.getElementById('custom-moka-coffee').value = '';
  document.getElementById('custom-moka-water').value = '';
  const modal = document.getElementById('custom-moka-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeCustomMokaModal() {
  const modal = document.getElementById('custom-moka-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function confirmAddCustomMoka() {
  const name = document.getElementById('custom-moka-name').value;
  const coffeeVal = parseFloat(document.getElementById('custom-moka-coffee').value);
  const waterVal = parseInt(document.getElementById('custom-moka-water').value, 10);

  if (isNaN(coffeeVal) || coffeeVal < 4 || coffeeVal > 65) {
    alert(t('alertInvalidCoffee'));
    return;
  }
  if (isNaN(waterVal) || waterVal < 25 || waterVal > 550) {
    alert(t('alertInvalidWater'));
    return;
  }

  const created = saveCustomMokaToCatalog(name, coffeeVal, waterVal);
  closeCustomMokaModal();
  selectMokaSize(created.id);
}

function removeCustomMoka(id) {
  deleteCustomMokaFromCatalog(id);
  if (String(state.mokaSize) === String(id)) {
    selectMokaSize('2');
  } else {
    renderMokaSizeButtons();
  }
}

function toggleRatioLock() {
  state.ratioLocked = !state.ratioLocked;
  state.lockedRatioValue = state.waterMl / state.coffeeG;
  const btn = document.getElementById('lock-ratio-btn');
  if (state.ratioLocked) {
    btn.textContent = `${t('ratioLocked')} 1:${state.lockedRatioValue.toFixed(1)}`;
    btn.className = 'action-link choice-pill is-accent';
  } else {
    btn.textContent = t('ratioFree');
    btn.className = 'action-link choice-pill';
  }
}

function handleCoffeeSlider(val) {
  state.coffeeG = parseFloat(val);
  if (state.ratioLocked) {
    state.waterMl = Math.round(state.coffeeG * state.lockedRatioValue);
  }
  updateUI();
}

function handleManualCoffeeInput(val) {
  const num = parseFloat(val);
  if (isNaN(num) || num <= 0) return;
  state.coffeeG = num;
  if (state.ratioLocked) {
    state.waterMl = Math.round(state.coffeeG * state.lockedRatioValue);
  }
  updateUI();
}

function stepCoffee(delta) {
  const sizeObj = MOKA_SIZES[state.mokaSize] || MOKA_SIZES['2'];
  const next = Math.min(sizeObj.maxCoffeeG, Math.max(sizeObj.minCoffeeG, parseFloat((state.coffeeG + delta).toFixed(1))));
  handleManualCoffeeInput(next);
}

function setCoffeeToAnchor(which) {
  const sizeObj = MOKA_SIZES[state.mokaSize] || MOKA_SIZES['2'];
  const target = which === 'min' ? sizeObj.minCoffeeG : sizeObj.maxCoffeeG;
  handleManualCoffeeInput(target);
}

function handleWaterSlider(val) {
  state.waterMl = parseInt(val, 10);
  if (state.ratioLocked) {
    state.coffeeG = parseFloat((state.waterMl / state.lockedRatioValue).toFixed(1));
  }
  updateUI();
}

function handleManualWaterInput(val) {
  const num = parseInt(val, 10);
  if (isNaN(num) || num <= 0) return;
  state.waterMl = num;
  if (state.ratioLocked) {
    state.coffeeG = parseFloat((state.waterMl / state.lockedRatioValue).toFixed(1));
  }
  updateUI();
}

function stepWater(delta) {
  const sizeObj = MOKA_SIZES[state.mokaSize] || MOKA_SIZES['2'];
  const maxWater = Math.round(sizeObj.boilerMaxWaterMl * 1.15);
  const next = Math.min(maxWater, Math.max(sizeObj.minWaterMl, Math.round(state.waterMl + delta)));
  handleManualWaterInput(next);
}

function setWaterToAnchor(which) {
  const sizeObj = MOKA_SIZES[state.mokaSize] || MOKA_SIZES['2'];
  const target = which === 'min' ? sizeObj.minWaterMl : sizeObj.boilerMaxWaterMl;
  handleManualWaterInput(target);
}

function handleGrinderChange(val) {
  state.grinderId = val;
  updateUI();
}

function handleRoastChange(val) {
  state.roastId = val;
  updateUI();
}

function togglePaperFilter(checked) {
  state.usePaperFilter = checked;
  updateUI();
}

function resetToDefaultStandard() {
  resetState();
  const filterCb = document.getElementById('paper-filter-checkbox');
  if (filterCb) filterCb.checked = false;
  applyStaticTranslations();
  renderDrinkSelector();
  renderMokaSizeButtons();
  syncSlidersToSize('2');
  updateUI();
}

function init() {
  const savedTheme = localStorage.getItem(THEME_STORAGE_KEY) || 'dark';
  applyTheme(savedTheme);

  if (!MOKA_SIZES[state.mokaSize]) {
    state.mokaSize = '2';
  }
  if (!DRINKS[state.drinkId]) {
    state.drinkId = 'espresso';
  }
  applyStaticTranslations();
  renderDrinkSelector();
  renderMokaSizeButtons();
  syncSlidersToSize(state.mokaSize);
  updateUI();
  storage.renderSavedPresetsBar();
  initPWA();
}

Object.assign(window, {
  toggleTheme,
  toggleLanguage,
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
  handleCoffeeSlider,
  handleManualCoffeeInput,
  stepCoffee,
  setCoffeeToAnchor,
  handleWaterSlider,
  handleManualWaterInput,
  stepWater,
  setWaterToAnchor,
  handleGrinderChange,
  handleRoastChange,
  togglePaperFilter,
  resetToDefaultStandard,
  openSavePresetModal: storage.openSavePresetModal,
  closeSavePresetModal: storage.closeSavePresetModal,
  confirmSavePreset: storage.confirmSavePreset,
  loadPreset: storage.loadPreset,
  deletePreset: storage.deletePreset,
  openJsonModal: storage.openJsonModal,
  closeJsonModal: storage.closeJsonModal,
  copyJsonToClipboard: storage.copyJsonToClipboard,
  importJsonConfig: storage.importJsonConfig
});

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
