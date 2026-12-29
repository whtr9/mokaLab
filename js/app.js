import {
  MOKA_SIZES,
  DRINKS,
  saveCustomMokaToCatalog,
  deleteCustomMokaFromCatalog,
  saveCustomDrinkToCatalog,
  deleteCustomDrinkFromCatalog
} from './data.js?v=5.0';
import { state, resetState } from './state.js?v=5.0';
import {
  renderDrinkSelector,
  renderMokaSizeButtons,
  syncInputsToSize,
  syncRatioLockButton,
  updateUI
} from './ui.js?v=5.0';
import * as storage from './storage.js?v=5.0';
import { initPWA } from './pwa.js?v=5.0';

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

function selectDrink(drinkId) {
  state.drinkId = drinkId;
  renderDrinkSelector();
  updateUI();
}

function selectMokaSize(cupsKey) {
  const sizeObj = MOKA_SIZES[String(cupsKey)];
  if (!sizeObj) return;
  state.mokaSize = sizeObj.cups;
  state.coffeeG = sizeObj.defaultCoffeeG;
  state.waterMl = sizeObj.defaultWaterMl;
  state.lockedRatioValue = state.waterMl / state.coffeeG;
  renderMokaSizeButtons();
  syncInputsToSize(state.mokaSize);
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
    ? 'Edit Custom Drink'
    : 'Create Custom Drink';
  document.getElementById('custom-drink-submit-btn').textContent = existing
    ? 'Save Changes'
    : 'Add Drink';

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
    alert('Please enter a coffee ratio greater than 0 (e.g., 1).');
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
    alert('Please enter a valid basket capacity in grams (between 4 and 65 g).');
    return;
  }
  if (isNaN(waterVal) || waterVal < 25 || waterVal > 550) {
    alert('Please enter a valid water level right under the safety valve in milliliters (between 25 and 550 ml).');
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
  syncRatioLockButton();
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
  const sizeObj = MOKA_SIZES[String(state.mokaSize)] || MOKA_SIZES['2'];
  const next = Math.min(sizeObj.maxCoffeeG, Math.max(sizeObj.minCoffeeG, parseFloat((state.coffeeG + delta).toFixed(1))));
  handleManualCoffeeInput(next);
}

function setCoffeeToAnchor(which) {
  const sizeObj = MOKA_SIZES[String(state.mokaSize)] || MOKA_SIZES['2'];
  const target = which === 'min' ? sizeObj.minCoffeeG : sizeObj.maxCoffeeG;
  handleManualCoffeeInput(target);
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
  const sizeObj = MOKA_SIZES[String(state.mokaSize)] || MOKA_SIZES['2'];
  const maxWater = Math.round(sizeObj.boilerMaxWaterMl * 1.15);
  const next = Math.min(maxWater, Math.max(sizeObj.minWaterMl, Math.round(state.waterMl + delta)));
  handleManualWaterInput(next);
}

function setWaterToAnchor(which) {
  const sizeObj = MOKA_SIZES[String(state.mokaSize)] || MOKA_SIZES['2'];
  const target = which === 'min' ? sizeObj.minWaterMl : sizeObj.boilerMaxWaterMl;
  handleManualWaterInput(target);
}

function togglePaperFilter(checked) {
  state.usePaperFilter = !!checked;
  updateUI();
}

function resetToDefaultStandard() {
  resetState();
  const filterCb = document.getElementById('paper-filter-checkbox');
  if (filterCb) filterCb.checked = false;
  storage.journalDraft.waterTempC = state.waterTempC;
  renderDrinkSelector();
  renderMokaSizeButtons();
  syncInputsToSize('2');
  storage.syncJournalFormInputs();
  storage.renderJournalControls();
  updateUI();
}

function init() {
  const savedTheme = localStorage.getItem(THEME_STORAGE_KEY) || 'dark';
  applyTheme(savedTheme);

  if (!MOKA_SIZES[String(state.mokaSize)]) {
    state.mokaSize = '2';
  }
  if (!DRINKS[state.drinkId]) {
    state.drinkId = 'espresso';
  }

  storage.initJournal();
  renderDrinkSelector();
  renderMokaSizeButtons();
  syncInputsToSize(state.mokaSize);
  updateUI();
  initPWA();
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
  stepCoffee,
  setCoffeeToAnchor,
  handleManualWaterInput,
  stepWater,
  setWaterToAnchor,
  togglePaperFilter,
  resetToDefaultStandard,
  setJournalRating: storage.setJournalRating,
  setJournalBalance: storage.setJournalBalance,
  toggleJournalTag: storage.toggleJournalTag,
  setJournalWaterTemp: storage.setJournalWaterTemp,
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
  loadJournalEntry: storage.loadJournalEntry,
  deleteJournalEntry: storage.deleteJournalEntry,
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
