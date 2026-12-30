import { MOKA_SIZES, DRINKS } from './data.js?v=5.1';
import { state, getPotBounds } from './state.js?v=5.1';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatDuration(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function computeBrewMetrics() {
  const sizeObj = MOKA_SIZES[String(state.mokaSize)] || MOKA_SIZES['2'];
  const drinkObj = DRINKS[state.drinkId] || DRINKS.espresso;
  const sizeName = sizeObj.name;
  const drinkName = drinkObj.name;

  const safeCoffeeG = Number.isFinite(state.coffeeG) && state.coffeeG > 0 ? state.coffeeG : sizeObj.defaultCoffeeG;
  const safeWaterMl = Number.isFinite(state.waterMl) && state.waterMl > 0 ? state.waterMl : sizeObj.defaultWaterMl;

  const ratio = safeWaterMl / safeCoffeeG;
  const absorbedWater = safeCoffeeG * 1.9;
  const rawYield = safeWaterMl - absorbedWater;
  const insufficientWater = rawYield <= 0;
  const yieldMl = insufficientWater ? 0 : Math.max(1, Math.round(rawYield));
  const isOverValve = safeWaterMl > sizeObj.boilerMaxWaterMl;

  const coffeeParts = drinkObj.coffeeRatio || 1;
  const waterAddMl = yieldMl > 0 ? Math.round(yieldMl * ((drinkObj.waterRatio || 0) / coffeeParts)) : 0;
  const milkAddMl = yieldMl > 0 ? Math.round(yieldMl * ((drinkObj.milkRatio || 0) / coffeeParts)) : 0;
  const modifierMl = waterAddMl + milkAddMl;
  const foamMl = yieldMl > 0 ? Math.round(yieldMl * ((drinkObj.foamRatio || 0) / coffeeParts)) : 0;
  const totalDrinkMl = yieldMl + modifierMl + foamMl;

  return {
    sizeObj,
    drinkObj,
    sizeName,
    drinkName,
    ratio,
    absorbedWater,
    insufficientWater,
    isOverValve,
    yieldMl,
    waterAddMl,
    milkAddMl,
    modifierMl,
    foamMl,
    totalDrinkMl
  };
}

function formatDrinkDesc(d) {
  if (!d.isCustom) return d.shortDesc || '';
  const parts = [`${d.coffeeRatio} coffee`];
  if (d.waterRatio > 0) parts.push(`${d.waterRatio} water`);
  if (d.milkRatio > 0) parts.push(`${d.milkRatio} milk`);
  if (d.foamRatio > 0) parts.push(`${d.foamRatio} foam`);
  return parts.join(' · ');
}

let selectorHandlers = null;
let delegationBound = false;

export function bindSelectorDelegation(handlers) {
  selectorHandlers = handlers;
  if (delegationBound) return;
  delegationBound = true;

  const drinkContainer = document.getElementById('drink-selector-grid');
  if (drinkContainer) {
    drinkContainer.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn || !selectorHandlers) return;
      const action = btn.dataset.action;
      const id = btn.dataset.id || '';
      if (action === 'select-drink') selectorHandlers.onSelectDrink(id);
      else if (action === 'edit-drink') selectorHandlers.onEditDrink(id);
      else if (action === 'delete-drink') selectorHandlers.onDeleteDrink(id);
      else if (action === 'add-drink') selectorHandlers.onAddDrink();
    });
  }

  const mokaContainer = document.getElementById('moka-size-grid');
  if (mokaContainer) {
    mokaContainer.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn || !selectorHandlers) return;
      const action = btn.dataset.action;
      const id = btn.dataset.id || '';
      if (action === 'select-moka') selectorHandlers.onSelectMoka(id);
      else if (action === 'delete-moka') selectorHandlers.onDeleteMoka(id);
      else if (action === 'add-moka') selectorHandlers.onAddMoka();
    });
  }
}

export function renderDrinkSelector() {
  const container = document.getElementById('drink-selector-grid');
  if (!container) return;

  const drinkCardsHtml = Object.values(DRINKS).map(d => {
    const active = d.id === state.drinkId ? 'active' : '';
    const safeId = escapeHtml(d.id);
    const name = escapeHtml(d.name);
    const shortDesc = escapeHtml(formatDrinkDesc(d));
    const featureHtml = d.customFeature
      ? `<span class="tile-feature">${escapeHtml(d.customFeature)}</span>`
      : '';
    const actionsHtml = d.isCustom
      ? `<div class="tile-actions">
           <button type="button" data-action="edit-drink" data-id="${safeId}"
                   title="Edit ${name}" aria-label="Edit ${name}"
                   class="tile-action-icon">✎</button>
           <button type="button" data-action="delete-drink" data-id="${safeId}"
                   title="Delete ${name}" aria-label="Delete ${name}"
                   class="tile-action-icon">✕</button>
         </div>`
      : '';

    return `
      <div class="tile-wrap ${d.isCustom ? 'has-actions' : ''}">
        <button type="button" data-action="select-drink" data-id="${safeId}" class="tile-btn ${active}">
          <span class="tile-title">${name}</span>
          <span class="tile-sub">${shortDesc}</span>
          ${featureHtml}
        </button>
        ${actionsHtml}
      </div>
    `;
  }).join('');

  const addCustomDrinkHtml = `
    <div class="tile-wrap">
      <button type="button" data-action="add-drink" class="tile-btn">
        <span class="tile-title">+ Custom Drink</span>
        <span class="tile-sub">Ratios &amp; feature</span>
      </button>
    </div>
  `;

  container.innerHTML = drinkCardsHtml + addCustomDrinkHtml;
}

export function renderMokaSizeButtons() {
  const container = document.getElementById('moka-size-grid');
  if (!container) return;

  const sizeCardsHtml = Object.values(MOKA_SIZES).map(s => {
    const active = String(s.cups) === String(state.mokaSize) ? 'active' : '';
    const safeId = escapeHtml(s.id);
    const safeCups = escapeHtml(s.cups);
    const displayName = escapeHtml(s.name);
    const deleteBtnHtml = s.isCustom
      ? `<div class="tile-actions">
           <button type="button" data-action="delete-moka" data-id="${safeId}"
                   title="Delete ${displayName}" aria-label="Delete ${displayName}"
                   class="tile-delete">✕</button>
         </div>`
      : '';

    return `
      <div class="tile-wrap ${s.isCustom ? 'has-single-action' : ''}">
        <button type="button" data-action="select-moka" data-id="${safeCups}" class="tile-btn ${active}">
          <span class="tile-title">${displayName}</span>
          <span class="tile-meta">Basket: ${s.defaultCoffeeG} g</span>
          <span class="tile-sub">Under valve: ${s.boilerMaxWaterMl} ml</span>
        </button>
        ${deleteBtnHtml}
      </div>
    `;
  }).join('');

  const addCustomBtnHtml = `
    <div class="tile-wrap">
      <button type="button" data-action="add-moka" class="tile-btn">
        <span class="tile-title">+ Custom Moka</span>
        <span class="tile-sub">Calibrate g / ml</span>
      </button>
    </div>
  `;

  container.innerHTML = sizeCardsHtml + addCustomBtnHtml;
}

export function syncInputsToSize(cupsKey) {
  const sizeObj = MOKA_SIZES[String(cupsKey)] || MOKA_SIZES['2'];
  const bounds = getPotBounds(sizeObj);
  const cInput = document.getElementById('coffee-input');
  const wInput = document.getElementById('water-input');

  if (cInput) {
    cInput.min = bounds.minCoffee;
    cInput.max = bounds.maxCoffee;
    cInput.value = state.coffeeG;
    cInput.classList.remove('is-invalid');
  }

  if (wInput) {
    wInput.min = bounds.minWater;
    wInput.max = bounds.maxWater;
    wInput.value = state.waterMl;
    wInput.classList.remove('is-invalid');
  }

  setFieldHint('coffee', '');
  setFieldHint('water', '');

  const cMin = document.getElementById('coffee-min-label');
  const cMax = document.getElementById('coffee-max-label');
  const wMin = document.getElementById('water-min-label');
  const wValve = document.getElementById('water-valve-label');

  if (cMin) cMin.textContent = `${bounds.minCoffee} g`;
  if (cMax) cMax.textContent = `${bounds.maxCoffee} g`;
  if (wMin) wMin.textContent = `${bounds.minWater} ml`;
  if (wValve) wValve.textContent = `${bounds.valveWater} ml`;
}

export function setFieldHint(field, message = '', isError = false) {
  const hintEl = document.getElementById(`${field}-field-hint`);
  const inputEl = document.getElementById(`${field}-input`);
  if (hintEl) {
    if (message) {
      hintEl.textContent = message;
      hintEl.classList.remove('hidden');
      hintEl.classList.toggle('is-error', isError);
    } else {
      hintEl.textContent = '';
      hintEl.classList.add('hidden');
      hintEl.classList.remove('is-error');
    }
  }
  if (inputEl) {
    inputEl.classList.toggle('is-invalid', isError);
  }
}

let noticeTimer = null;
export function setBlock02Notice(message = '') {
  const el = document.getElementById('block02-notice');
  if (!el) return;
  if (noticeTimer) {
    clearTimeout(noticeTimer);
    noticeTimer = null;
  }
  if (!message) {
    el.textContent = '';
    el.classList.add('hidden');
    return;
  }
  el.textContent = message;
  el.classList.remove('hidden');
  noticeTimer = setTimeout(() => {
    el.textContent = '';
    el.classList.add('hidden');
    noticeTimer = null;
  }, 4000);
}

export function syncRatioLockButton() {
  const lockBtn = document.getElementById('lock-ratio-btn');
  if (!lockBtn) return;
  if (state.ratioLocked) {
    lockBtn.textContent = `🔒 Ratio 1:${state.lockedRatioValue.toFixed(1)}`;
    lockBtn.className = 'action-link choice-pill is-accent';
    lockBtn.setAttribute('aria-pressed', 'true');
  } else {
    lockBtn.textContent = '🔓 Free Ratio';
    lockBtn.className = 'action-link choice-pill';
    lockBtn.setAttribute('aria-pressed', 'false');
  }
}

export function updateUI(options = {}) {
  const { skipCoffeeInputSync = false, skipWaterInputSync = false } = options;
  const {
    sizeObj,
    sizeName,
    drinkName,
    ratio,
    absorbedWater,
    insufficientWater,
    isOverValve,
    yieldMl,
    waterAddMl,
    milkAddMl,
    modifierMl,
    foamMl,
    totalDrinkMl
  } = computeBrewMetrics();

  const coffeeInput = document.getElementById('coffee-input');
  if (coffeeInput && !skipCoffeeInputSync) {
    if (document.activeElement !== coffeeInput || parseFloat(coffeeInput.value) !== state.coffeeG) {
      coffeeInput.value = state.coffeeG;
    }
  }

  const waterInput = document.getElementById('water-input');
  if (waterInput && !skipWaterInputSync) {
    if (document.activeElement !== waterInput || parseInt(waterInput.value, 10) !== state.waterMl) {
      waterInput.value = state.waterMl;
    }
  }

  syncRatioLockButton();

  document.getElementById('summary-ratio').textContent = `1 : ${ratio.toFixed(1)}`;
  document.getElementById('summary-yield').textContent = `${yieldMl} ml`;
  document.getElementById('summary-total-drink').textContent = `${totalDrinkMl} ml`;

  // Inline Block 02 safety warnings (B-06 & B-15)
  const warningsContainer = document.getElementById('block02-warnings');
  if (warningsContainer) {
    const warnings = [];
    if (isOverValve) {
      warnings.push({
        tone: 'danger',
        text: `Safety warning: Water (${state.waterMl} ml) exceeds the safety valve (${sizeObj.boilerMaxWaterMl} ml max). Never fill above the valve.`
      });
    }
    if (insufficientWater) {
      warnings.push({
        tone: 'warn',
        text: `Not enough water for extraction: ${state.coffeeG} g coffee absorbs ~${Math.round(absorbedWater)} ml. Increase water above ${Math.ceil(absorbedWater)} ml or reduce coffee.`
      });
    }
    if (warnings.length) {
      warningsContainer.classList.remove('hidden');
      warningsContainer.innerHTML = warnings
        .map(w => `<div class="inline-warning is-${w.tone}" role="alert">${escapeHtml(w.text)}</div>`)
        .join('');
    } else {
      warningsContainer.classList.add('hidden');
      warningsContainer.innerHTML = '';
    }
  }

  // Update live snapshot inside Block 03 (Coffee Taste Journal)
  const snapDrink = document.getElementById('journal-snap-drink');
  const snapMetrics = document.getElementById('journal-snap-metrics');
  if (snapDrink) {
    snapDrink.textContent = `${drinkName} · ${sizeName}`;
  }
  if (snapMetrics) {
    snapMetrics.textContent = insufficientWater
      ? `${state.coffeeG} g coffee · ${state.waterMl} ml water · 1 : ${ratio.toFixed(1)} · 0 ml yield (low water)`
      : `${state.coffeeG} g coffee · ${state.waterMl} ml water · 1 : ${ratio.toFixed(1)} · ~${yieldMl} ml yield`;
  }

  // Valve safety color & label on SVG (B-06)
  const valveIcon = document.getElementById('svg-valve-icon');
  const valveLabel = document.getElementById('svg-valve-label');
  if (valveIcon) {
    if (isOverValve) {
      valveIcon.setAttribute('fill', '#d4604a');
      valveIcon.setAttribute('r', '4.4');
    } else {
      valveIcon.setAttribute('fill', '#d4a338');
      valveIcon.setAttribute('r', '3');
    }
  }
  if (valveLabel) {
    valveLabel.textContent = isOverValve ? 'OVER VALVE!' : 'MAX VALVE';
    valveLabel.setAttribute('font-weight', isOverValve ? '700' : '400');
  }

  // 1. UPDATE MOKA POT CUTAWAY SVG
  const boilerBottomY = 328;
  const valveLineY = 229;
  const maxDrawableWaterHeight = boilerBottomY - valveLineY;
  const waterHeightPx = Math.min(114, Math.max(12, (state.waterMl / sizeObj.boilerMaxWaterMl) * maxDrawableWaterHeight));
  const waterTopY = boilerBottomY - waterHeightPx;

  const boilerWaterRect = document.getElementById('svg-boiler-water');
  const waterSurfaceLine = document.getElementById('svg-water-surface');
  boilerWaterRect.setAttribute('y', waterTopY);
  boilerWaterRect.setAttribute('height', waterHeightPx);
  waterSurfaceLine.setAttribute('y1', waterTopY);
  waterSurfaceLine.setAttribute('y2', waterTopY);
  document.getElementById('svg-water-label').textContent = `${state.waterMl} ML (${state.waterTempC}°C)`;

  const basketBottomY = 238;
  const maxBasketHeight = 54;
  const coffeeFillRatio = Math.min(1, state.coffeeG / sizeObj.defaultCoffeeG);
  const coffeeHeightPx = Math.max(14, Math.round(coffeeFillRatio * maxBasketHeight));
  const coffeeTopY = basketBottomY - coffeeHeightPx;
  const voidHeightPx = Math.max(0, maxBasketHeight - coffeeHeightPx);

  document.getElementById('svg-coffee-grounds-solid').setAttribute('y', coffeeTopY);
  document.getElementById('svg-coffee-grounds-solid').setAttribute('height', coffeeHeightPx);
  document.getElementById('svg-coffee-grounds').setAttribute('y', coffeeTopY);
  document.getElementById('svg-coffee-grounds').setAttribute('height', coffeeHeightPx);
  document.getElementById('svg-headspace-void').setAttribute('height', voidHeightPx);
  document.getElementById('svg-coffee-label').textContent = `${state.coffeeG.toFixed(1)} G COFFEE`;

  const paperFilterSvg = document.getElementById('svg-paper-filter');
  if (state.usePaperFilter) {
    paperFilterSvg.classList.remove('hidden');
  } else {
    paperFilterSvg.classList.add('hidden');
  }

  const upperBottomY = 182;
  const maxUpperHeight = 86;
  const yieldRatio = Math.min(1.0, yieldMl / (sizeObj.boilerMaxWaterMl * 0.85));
  const upperHeightPx = yieldMl > 0 ? Math.max(14, yieldRatio * maxUpperHeight) : 0;
  const upperTopY = upperBottomY - upperHeightPx;

  document.getElementById('svg-upper-coffee').setAttribute('y', upperTopY);
  document.getElementById('svg-upper-coffee').setAttribute('height', upperHeightPx);
  document.getElementById('svg-upper-crema').setAttribute('y', upperTopY - (yieldMl > 0 ? 3 : 0));
  document.getElementById('svg-upper-crema').setAttribute('height', yieldMl > 0 ? 4 : 0);
  document.getElementById('svg-yield-label').textContent = `BASE: ~${yieldMl} ML`;

  // 2. UPDATE CUP LAYERS SVG (B-07 & B-14 & B-15)
  document.getElementById('cup-total-top').textContent = `IN CUP: ~${totalDrinkMl} ML`;

  const cupBottomY = 308;
  const cupMaxHeightPx = 215;
  const referenceScaleMaxMl = Math.max(totalDrinkMl * 1.12, yieldMl * 2.2, 120);
  const pxPerMl = cupMaxHeightPx / referenceScaleMaxMl;

  const hasBothMods = milkAddMl > 0 && waterAddMl > 0;
  let coffeeH = yieldMl > 0 ? Math.max(28, yieldMl * pxPerMl) : 0;
  let modH = modifierMl > 0 ? Math.max(hasBothMods ? 34 : 24, modifierMl * pxPerMl) : 0;
  let foamH = foamMl > 0 ? Math.max(22, foamMl * pxPerMl) : 0;

  const totalLayerH = coffeeH + modH + foamH;
  if (totalLayerH > cupMaxHeightPx && totalLayerH > 0) {
    const scale = cupMaxHeightPx / totalLayerH;
    coffeeH *= scale;
    modH *= scale;
    foamH *= scale;
  }

  const coffeeY = cupBottomY - coffeeH;
  const modY = coffeeY - modH;
  const foamY = modY - foamH;

  document.getElementById('cup-layer-coffee').setAttribute('y', coffeeY);
  document.getElementById('cup-layer-coffee').setAttribute('height', coffeeH);
  document.getElementById('cup-layer-crema').setAttribute('y', coffeeY - (yieldMl > 0 ? 3 : 0));
  document.getElementById('cup-layer-crema').setAttribute('height', yieldMl > 0 ? 4 : 0);

  const modLayer = document.getElementById('cup-layer-modifier');
  const modLayerBg = document.getElementById('cup-layer-modifier-bg');
  modLayer.setAttribute('y', modY);
  modLayer.setAttribute('height', modH);
  modLayerBg.setAttribute('y', modY);
  modLayerBg.setAttribute('height', modH);

  if (waterAddMl > 0 && milkAddMl === 0) {
    modLayerBg.setAttribute('fill', '#4aa8d8');
    modLayerBg.setAttribute('fill-opacity', '0.45');
    modLayer.setAttribute('fill-opacity', '0');
  } else {
    modLayerBg.setAttribute('fill', '#f2ead8');
    modLayerBg.setAttribute('fill-opacity', '0.94');
    modLayer.setAttribute('fill-opacity', '1');
  }

  const foamLayer = document.getElementById('cup-layer-foam');
  foamLayer.setAttribute('y', foamY);
  foamLayer.setAttribute('height', foamH);

  const foamLine = document.getElementById('cup-layer-foam-line');
  if (foamLine) {
    if (foamH > 0) {
      foamLine.setAttribute('y1', foamY + foamH);
      foamLine.setAttribute('y2', foamY + foamH);
      foamLine.setAttribute('opacity', '1');
    } else {
      foamLine.setAttribute('opacity', '0');
    }
  }

  // Dynamically vertically center COFFEE BASE label inside the coffee band (B-07)
  const coffeeLabelGroup = document.getElementById('cup-label-coffee-group');
  const coffeeLabelRect = coffeeLabelGroup ? coffeeLabelGroup.querySelector('rect') : null;
  const coffeeLabelText = document.getElementById('cup-label-coffee');
  if (coffeeLabelGroup && coffeeLabelRect && coffeeLabelText) {
    const coffeeCenterY = yieldMl > 0
      ? Math.min(cupBottomY - 14, Math.max(coffeeY + 11, coffeeY + coffeeH / 2))
      : cupBottomY - 22;
    coffeeLabelRect.setAttribute('x', '66');
    coffeeLabelRect.setAttribute('width', '108');
    coffeeLabelRect.setAttribute('height', '18');
    coffeeLabelRect.setAttribute('y', coffeeCenterY - 9);
    coffeeLabelText.setAttribute('y', coffeeCenterY + 3);
    coffeeLabelText.setAttribute('font-size', '8.2');
    coffeeLabelText.textContent = `COFFEE BASE: ${yieldMl} ML`;
  }

  // Modifier label with 2-line wrapping for combined milk+water (B-07)
  const modLabelGroup = document.getElementById('cup-label-mod-group');
  if (modLabelGroup) {
    if (modifierMl > 0) {
      modLabelGroup.setAttribute('opacity', '1');
      const modCenterY = modY + modH / 2;
      const rectEl = modLabelGroup.querySelector('rect');
      const textEl = document.getElementById('cup-label-mod');

      if (hasBothMods) {
        rectEl.setAttribute('x', '64');
        rectEl.setAttribute('width', '112');
        rectEl.setAttribute('height', '26');
        rectEl.setAttribute('y', modCenterY - 13);
        textEl.setAttribute('y', modCenterY - 2);
        textEl.setAttribute('font-size', '7.8');
        textEl.innerHTML = `<tspan x="120" dy="0">MILK: ${milkAddMl} ML</tspan><tspan x="120" dy="10">+ WATER: ${waterAddMl} ML</tspan>`;
      } else {
        rectEl.setAttribute('x', '62');
        rectEl.setAttribute('width', '116');
        rectEl.setAttribute('height', '18');
        rectEl.setAttribute('y', modCenterY - 9);
        textEl.setAttribute('y', modCenterY + 3);
        textEl.setAttribute('font-size', '8.5');
        textEl.textContent = waterAddMl > 0 ? `HOT WATER: ${waterAddMl} ML` : `MILK: ${milkAddMl} ML`;
      }
    } else {
      modLabelGroup.setAttribute('opacity', '0');
    }
  }

  // Foam label
  const foamLabelGroup = document.getElementById('cup-label-foam-group');
  if (foamLabelGroup) {
    if (foamMl > 0) {
      foamLabelGroup.setAttribute('opacity', '1');
      const foamCenterY = Math.max(86, foamY + foamH / 2);
      const rectEl = foamLabelGroup.querySelector('rect');
      rectEl.setAttribute('x', '68');
      rectEl.setAttribute('width', '104');
      rectEl.setAttribute('height', '17');
      rectEl.setAttribute('y', foamCenterY - 8.5);
      const textEl = document.getElementById('cup-label-foam');
      textEl.setAttribute('y', foamCenterY + 3);
      textEl.textContent = `FOAM: ${foamMl} ML`;
    } else {
      foamLabelGroup.setAttribute('opacity', '0');
    }
  }
}
