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

export function updateState(patch) {
  if (!patch || typeof patch !== 'object') return;
  if (patch.mokaSize !== undefined) state.mokaSize = String(patch.mokaSize);
  if (patch.drinkId !== undefined) state.drinkId = String(patch.drinkId);
  if (typeof patch.coffeeG === 'number' && !isNaN(patch.coffeeG)) state.coffeeG = patch.coffeeG;
  if (typeof patch.waterMl === 'number' && !isNaN(patch.waterMl)) state.waterMl = patch.waterMl;
  if (typeof patch.ratioLocked === 'boolean') state.ratioLocked = patch.ratioLocked;
  if (typeof patch.lockedRatioValue === 'number' && !isNaN(patch.lockedRatioValue)) {
    state.lockedRatioValue = patch.lockedRatioValue;
  } else {
    state.lockedRatioValue = state.waterMl / state.coffeeG;
  }
  if (typeof patch.waterTempC === 'number' && !isNaN(patch.waterTempC)) {
    state.waterTempC = patch.waterTempC;
  }
  if (typeof patch.usePaperFilter === 'boolean') {
    state.usePaperFilter = patch.usePaperFilter;
  }
}

export function resetState() {
  Object.assign(state, DEFAULT_STATE);
}
