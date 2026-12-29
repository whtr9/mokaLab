import { MOKA_SIZES, DRINKS } from './data.js?v=5.0';
import { state } from './state.js?v=5.0';

export function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function computeBrewMetrics() {
  const sizeObj = MOKA_SIZES[String(state.mokaSize)] || MOKA_SIZES['2'];
  const drinkObj = DRINKS[state.drinkId] || DRINKS.espresso;
  const sizeName = sizeObj.name;
  const drinkName = drinkObj.name;

  const ratio = state.waterMl / state.coffeeG;
  const absorbedWater = state.coffeeG * 1.9;
  const yieldMl = Math.max(10, Math.round(state.waterMl - absorbedWater));

  const coffeeParts = drinkObj.coffeeRatio || 1;
  const waterAddMl = Math.round(yieldMl * ((drinkObj.waterRatio || 0) / coffeeParts));
  const milkAddMl = Math.round(yieldMl * ((drinkObj.milkRatio || 0) / coffeeParts));
  const modifierMl = waterAddMl + milkAddMl;
  const foamMl = Math.round(yieldMl * ((drinkObj.foamRatio || 0) / coffeeParts));
  const totalDrinkMl = yieldMl + modifierMl + foamMl;

  return {
    sizeObj,
    drinkObj,
    sizeName,
    drinkName,
    ratio,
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

export function renderDrinkSelector() {
  const container = document.getElementById('drink-selector-grid');
  if (!container) return;

  const drinkCardsHtml = Object.values(DRINKS).map(d => {
    const active = d.id === state.drinkId ? 'active' : '';
    const name = escapeHtml(d.name);
    const shortDesc = escapeHtml(formatDrinkDesc(d));
    const featureHtml = d.customFeature
      ? `<span class="tile-feature">${escapeHtml(d.customFeature)}</span>`
      : '';
    const actionsHtml = d.isCustom
      ? `<span class="tile-actions">
           <span onclick="event.stopPropagation(); openCustomDrinkModal('${d.id}')"
                 title="Edit drink"
                 class="tile-action-icon">✎</span>
           <span onclick="event.stopPropagation(); removeCustomDrink('${d.id}')"
                 title="Delete drink"
                 class="tile-action-icon">✕</span>
         </span>`
      : '';

    return `
      <button onclick="selectDrink('${d.id}')" class="tile-btn ${active}">
        ${actionsHtml}
        <span class="tile-title">${name}</span>
        <span class="tile-sub">${shortDesc}</span>
        ${featureHtml}
      </button>
    `;
  }).join('');

  const addCustomDrinkHtml = `
    <button onclick="openCustomDrinkModal()" class="tile-btn">
      <span class="tile-title">+ Custom Drink</span>
      <span class="tile-sub">Ratios & feature</span>
    </button>
  `;

  container.innerHTML = drinkCardsHtml + addCustomDrinkHtml;
}

export function renderMokaSizeButtons() {
  const container = document.getElementById('moka-size-grid');
  if (!container) return;

  const sizeCardsHtml = Object.values(MOKA_SIZES).map(s => {
    const active = String(s.cups) === String(state.mokaSize) ? 'active' : '';
    const displayName = escapeHtml(s.name);
    const deleteBtnHtml = s.isCustom
      ? `<span onclick="event.stopPropagation(); removeCustomMoka('${s.id}')"
               title="Delete profile"
               class="tile-delete">✕</span>`
      : '';

    return `
      <button onclick="selectMokaSize('${s.cups}')" class="tile-btn ${active}">
        ${deleteBtnHtml}
        <span class="tile-title">${displayName}</span>
        <span class="tile-meta">Basket: ${s.defaultCoffeeG} g</span>
        <span class="tile-sub">Under valve: ${s.boilerMaxWaterMl} ml</span>
      </button>
    `;
  }).join('');

  const addCustomBtnHtml = `
    <button onclick="openCustomMokaModal()" class="tile-btn">
      <span class="tile-title">+ Custom Moka</span>
      <span class="tile-sub">Calibrate g / ml</span>
    </button>
  `;

  container.innerHTML = sizeCardsHtml + addCustomBtnHtml;
}

export function syncInputsToSize(cupsKey) {
  const sizeObj = MOKA_SIZES[String(cupsKey)] || MOKA_SIZES['2'];
  const cInput = document.getElementById('coffee-input');
  const wInput = document.getElementById('water-input');

  if (cInput) {
    cInput.min = sizeObj.minCoffeeG;
    cInput.max = sizeObj.maxCoffeeG;
    cInput.value = state.coffeeG;
  }

  if (wInput) {
    wInput.min = sizeObj.minWaterMl;
    wInput.max = Math.round(sizeObj.boilerMaxWaterMl * 1.15);
    wInput.value = state.waterMl;
  }

  const cMin = document.getElementById('coffee-min-label');
  const cMax = document.getElementById('coffee-max-label');
  const wMin = document.getElementById('water-min-label');
  const wValve = document.getElementById('water-valve-label');

  if (cMin) cMin.textContent = `${sizeObj.minCoffeeG} g`;
  if (cMax) cMax.textContent = `${sizeObj.maxCoffeeG} g`;
  if (wMin) wMin.textContent = `${sizeObj.minWaterMl} ml`;
  if (wValve) wValve.textContent = `${sizeObj.boilerMaxWaterMl} ml`;
}

export function syncRatioLockButton() {
  const lockBtn = document.getElementById('lock-ratio-btn');
  if (!lockBtn) return;
  if (state.ratioLocked) {
    lockBtn.textContent = `🔒 Ratio 1:${state.lockedRatioValue.toFixed(1)}`;
    lockBtn.className = 'action-link choice-pill is-accent';
  } else {
    lockBtn.textContent = '🔓 Free Ratio';
    lockBtn.className = 'action-link choice-pill';
  }
}

export function updateUI() {
  const {
    sizeObj,
    sizeName,
    drinkName,
    ratio,
    yieldMl,
    waterAddMl,
    milkAddMl,
    modifierMl,
    foamMl,
    totalDrinkMl
  } = computeBrewMetrics();

  document.getElementById('coffee-input').value = state.coffeeG;
  document.getElementById('water-input').value = state.waterMl;
  syncRatioLockButton();

  document.getElementById('summary-ratio').textContent = `1 : ${ratio.toFixed(1)}`;
  document.getElementById('summary-yield').textContent = `${yieldMl} ml`;
  document.getElementById('summary-total-drink').textContent = `${totalDrinkMl} ml`;

  // Update live snapshot inside Block 03 (Coffee Taste Journal)
  const snapDrink = document.getElementById('journal-snap-drink');
  const snapMetrics = document.getElementById('journal-snap-metrics');
  if (snapDrink) {
    snapDrink.textContent = `${drinkName} · ${sizeName}`;
  }
  if (snapMetrics) {
    snapMetrics.textContent =
      `${state.coffeeG} g coffee · ${state.waterMl} ml water · 1 : ${ratio.toFixed(1)} · ~${yieldMl} ml yield`;
  }

  // Valve safety color on SVG
  const valveIcon = document.getElementById('svg-valve-icon');
  if (valveIcon) {
    if (state.waterMl > sizeObj.boilerMaxWaterMl) {
      valveIcon.setAttribute('fill', '#d4604a');
      valveIcon.setAttribute('r', '4.2');
    } else {
      valveIcon.setAttribute('fill', '#d4a338');
      valveIcon.setAttribute('r', '3');
    }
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
  const upperHeightPx = Math.max(14, yieldRatio * maxUpperHeight);
  const upperTopY = upperBottomY - upperHeightPx;

  document.getElementById('svg-upper-coffee').setAttribute('y', upperTopY);
  document.getElementById('svg-upper-coffee').setAttribute('height', upperHeightPx);
  document.getElementById('svg-upper-crema').setAttribute('y', upperTopY - 3);
  document.getElementById('svg-yield-label').textContent = `BASE: ~${yieldMl} ML`;

  // 2. UPDATE CUP LAYERS SVG
  document.getElementById('cup-total-top').textContent = `IN CUP: ~${totalDrinkMl} ML`;

  const cupBottomY = 308;
  const cupMaxHeightPx = 215;
  const referenceScaleMaxMl = Math.max(totalDrinkMl * 1.12, yieldMl * 2.2, 120);
  const pxPerMl = cupMaxHeightPx / referenceScaleMaxMl;

  const coffeeH = Math.max(26, yieldMl * pxPerMl);
  const modH = modifierMl > 0 ? Math.max(24, modifierMl * pxPerMl) : 0;
  const foamH = foamMl > 0 ? Math.max(16, foamMl * pxPerMl) : 0;

  const coffeeY = cupBottomY - coffeeH;
  const modY = coffeeY - modH;
  const foamY = modY - foamH;

  document.getElementById('cup-layer-coffee').setAttribute('y', coffeeY);
  document.getElementById('cup-layer-coffee').setAttribute('height', coffeeH);
  document.getElementById('cup-layer-crema').setAttribute('y', coffeeY - 3);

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

  document.getElementById('cup-label-coffee').textContent = `COFFEE BASE: ${yieldMl} ML`;

  const modLabelGroup = document.getElementById('cup-label-mod-group');
  if (modifierMl > 0) {
    modLabelGroup.setAttribute('opacity', '1');
    const modCenterY = modY + modH / 2;
    modLabelGroup.querySelector('rect').setAttribute('y', modCenterY - 10);
    const textEl = document.getElementById('cup-label-mod');
    textEl.setAttribute('y', modCenterY + 3);
    if (milkAddMl > 0 && waterAddMl > 0) {
      textEl.textContent = `MILK ${milkAddMl} + WATER ${waterAddMl} ML`;
    } else if (waterAddMl > 0) {
      textEl.textContent = `HOT WATER: ${waterAddMl} ML`;
    } else {
      textEl.textContent = `MILK: ${milkAddMl} ML`;
    }
  } else {
    modLabelGroup.setAttribute('opacity', '0');
  }

  const foamLabelGroup = document.getElementById('cup-label-foam-group');
  if (foamMl > 0) {
    foamLabelGroup.setAttribute('opacity', '1');
    const foamCenterY = Math.max(84, foamY + foamH / 2);
    foamLabelGroup.querySelector('rect').setAttribute('y', foamCenterY - 9);
    const textEl = document.getElementById('cup-label-foam');
    textEl.setAttribute('y', foamCenterY + 3);
    textEl.textContent = `FOAM: ${foamMl} ML`;
  } else {
    foamLabelGroup.setAttribute('opacity', '0');
  }
}
