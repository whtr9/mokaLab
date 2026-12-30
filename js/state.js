import { MOKA_SIZES, DRINKS } from './data.js?v=5.1';

export const ACTIVE_STATE_STORAGE_KEY = 'mokalab_active_state_v1';

export const DEFAULT_STATE = {
  mokaSize: '2',
  drinkId: 'espresso',
  coffeeG: 12.0,
  waterMl: 70,
  ratioLocked: false,
  lockedRatioValue: 70 / 12.0,
  waterTempC: 65,
  usePaperFilter: false
};

export const state = { ...DEFAULT_STATE };

export function parseWaterTemp(val, fallback = 65) {
  if (val === '' || val === null || val === undefined) return fallback;
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function getPotBounds(sizeObj) {
  const pot = sizeObj || MOKA_SIZES[String(state.mokaSize)] || MOKA_SIZES['2'];
  return {
    minCoffee: pot.minCoffeeG,
    maxCoffee: pot.maxCoffeeG,
    minWater: pot.minWaterMl,
    valveWater: pot.boilerMaxWaterMl,
    maxWater: Math.round(pot.boilerMaxWaterMl * 1.15)
  };
}

export function persistState() {
  try {
    localStorage.setItem(ACTIVE_STATE_STORAGE_KEY, JSON.stringify({
      mokaSize: state.mokaSize,
      drinkId: state.drinkId,
      coffeeG: state.coffeeG,
      waterMl: state.waterMl,
      ratioLocked: state.ratioLocked,
      lockedRatioValue: state.lockedRatioValue,
      waterTempC: state.waterTempC,
      usePaperFilter: state.usePaperFilter
    }));
  } catch (e) {
    console.error('Error saving active state:', e);
  }
}

export function updateState(patch, options = {}) {
  const { persist = true } = options;
  if (!patch || typeof patch !== 'object') return;

  if (patch.mokaSize !== undefined) {
    const key = String(patch.mokaSize);
    state.mokaSize = MOKA_SIZES[key] ? MOKA_SIZES[key].cups : '2';
  }
  if (!MOKA_SIZES[String(state.mokaSize)]) {
    state.mokaSize = '2';
  }

  if (patch.drinkId !== undefined) {
    const dKey = String(patch.drinkId);
    state.drinkId = DRINKS[dKey] ? dKey : 'espresso';
  }
  if (!DRINKS[state.drinkId]) {
    state.drinkId = 'espresso';
  }

  const bounds = getPotBounds(MOKA_SIZES[String(state.mokaSize)]);

  if (patch.coffeeG !== undefined) {
    const c = Number(patch.coffeeG);
    if (Number.isFinite(c) && c > 0) {
      state.coffeeG = parseFloat(Math.min(bounds.maxCoffee, Math.max(bounds.minCoffee, c)).toFixed(1));
    }
  }

  if (patch.waterMl !== undefined) {
    const w = Number(patch.waterMl);
    if (Number.isFinite(w) && w > 0) {
      state.waterMl = Math.round(Math.min(bounds.maxWater, Math.max(bounds.minWater, w)));
    }
  }

  if (typeof patch.ratioLocked === 'boolean') {
    state.ratioLocked = patch.ratioLocked;
  }

  if (patch.lockedRatioValue !== undefined) {
    const r = Number(patch.lockedRatioValue);
    if (Number.isFinite(r) && r > 0) {
      state.lockedRatioValue = r;
    } else {
      state.lockedRatioValue = state.waterMl / state.coffeeG;
    }
  } else {
    state.lockedRatioValue = state.waterMl / state.coffeeG;
  }

  if (patch.waterTempC !== undefined) {
    state.waterTempC = parseWaterTemp(patch.waterTempC, state.waterTempC);
  }

  if (typeof patch.usePaperFilter === 'boolean') {
    state.usePaperFilter = patch.usePaperFilter;
  }

  if (persist) {
    persistState();
  }
}

export function loadPersistedState() {
  try {
    const raw = localStorage.getItem(ACTIVE_STATE_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return false;
    updateState(parsed, { persist: false });
    return true;
  } catch (e) {
    console.error('Error loading persisted state:', e);
    return false;
  }
}

export function resetState() {
  Object.assign(state, DEFAULT_STATE);
  persistState();
}
