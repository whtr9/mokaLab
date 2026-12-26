import { MOKA_SIZES, DRINKS, GRINDERS } from './data.js?v=4.5';
import { state } from './state.js?v=4.5';
import { t, currentLang, localizeItem } from './i18n.js?v=4.5';

export function applyStaticTranslations() {
  document.title = t('pageTitle');

  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    el.textContent = t(key);
  });

  document.querySelectorAll('[data-i18n-html]').forEach(el => {
    const key = el.getAttribute('data-i18n-html');
    el.innerHTML = t(key);
  });

  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    const key = el.getAttribute('data-i18n-placeholder');
    el.setAttribute('placeholder', t(key));
  });

  const langBtn = document.getElementById('lang-toggle-btn');
  if (langBtn) {
    langBtn.textContent = currentLang === 'ru' ? 'EN' : 'RU';
  }

  const lockBtn = document.getElementById('lock-ratio-btn');
  if (lockBtn) {
    if (state.ratioLocked) {
      lockBtn.textContent = `${t('ratioLocked')} 1:${state.lockedRatioValue.toFixed(1)}`;
      lockBtn.className = 'action-link choice-pill is-accent';
    } else {
      lockBtn.textContent = t('ratioFree');
      lockBtn.className = 'action-link choice-pill';
    }
  }
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDrinkDesc(d) {
  if (!d.isCustom) return localizeItem(d, 'shortDesc');
  const parts = [`${d.coffeeRatio} ${t('ratioCoffeeShort')}`];
  if (d.waterRatio > 0) parts.push(`${d.waterRatio} ${t('ratioWaterShort')}`);
  if (d.milkRatio > 0) parts.push(`${d.milkRatio} ${t('ratioMilkShort')}`);
  if (d.foamRatio > 0) parts.push(`${d.foamRatio} ${t('ratioFoamShort')}`);
  return parts.join(' · ');
}

export function renderDrinkSelector() {
  const container = document.getElementById('drink-selector-grid');
  const drinkCardsHtml = Object.values(DRINKS).map(d => {
    const active = d.id === state.drinkId ? 'active' : '';
    const name = escapeHtml(localizeItem(d, 'name'));
    const shortDesc = escapeHtml(formatDrinkDesc(d));
    const featureHtml = d.customFeature
      ? `<span class="tile-feature">${escapeHtml(d.customFeature)}</span>`
      : '';
    const actionsHtml = d.isCustom
      ? `<span class="tile-actions">
           <span onclick="event.stopPropagation(); openCustomDrinkModal('${d.id}')"
                 title="${t('editDrinkTitle')}"
                 class="tile-action-icon">✎</span>
           <span onclick="event.stopPropagation(); removeCustomDrink('${d.id}')"
                 title="${t('deleteDrinkTitle')}"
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
      <span class="tile-title">+ ${t('customDrinkTileTitle')}</span>
      <span class="tile-sub">${t('customDrinkTileSub')}</span>
    </button>
  `;

  container.innerHTML = drinkCardsHtml + addCustomDrinkHtml;
}

export function renderMokaSizeButtons() {
  const container = document.getElementById('moka-size-grid');
  const unitG = t('unitG');
  const unitMl = t('unitMl');

  const sizeCardsHtml = Object.values(MOKA_SIZES).map(s => {
    const active = String(s.cups) === String(state.mokaSize) ? 'active' : '';
    const displayName = localizeItem(s, 'name');
    const deleteBtnHtml = s.isCustom
      ? `<span onclick="event.stopPropagation(); removeCustomMoka('${s.id}')"
               title="${t('deleteProfileTitle')}"
               class="tile-delete">✕</span>`
      : '';

    return `
      <button onclick="selectMokaSize('${s.cups}')" class="tile-btn ${active}">
        ${deleteBtnHtml}
        <span class="tile-title">${displayName}</span>
        <span class="tile-meta">${t('funnelWord')}: ${s.defaultCoffeeG} ${unitG}</span>
        <span class="tile-sub">${t('boilerWord')}: ${s.boilerMaxWaterMl} ${unitMl}</span>
      </button>
    `;
  }).join('');

  const addCustomBtnHtml = `
    <button onclick="openCustomMokaModal()" class="tile-btn">
      <span class="tile-title">+ ${t('customMokaTileTitle')}</span>
      <span class="tile-sub">${t('customMokaTileSub')}</span>
    </button>
  `;

  container.innerHTML = sizeCardsHtml + addCustomBtnHtml;
}

export function syncSlidersToSize(cupsKey) {
  const sizeObj = MOKA_SIZES[cupsKey] || MOKA_SIZES['2'];
  const cInput = document.getElementById('coffee-input');
  const wInput = document.getElementById('water-input');
  const unitG = t('unitG');
  const unitMl = t('unitMl');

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

  document.getElementById('coffee-min-label').textContent = `${sizeObj.minCoffeeG} ${unitG}`;
  document.getElementById('coffee-max-label').textContent = `${sizeObj.maxCoffeeG} ${unitG}`;
  document.getElementById('water-min-label').textContent = `${sizeObj.minWaterMl} ${unitMl}`;
  document.getElementById('water-valve-label').textContent = `${sizeObj.boilerMaxWaterMl} ${unitMl}`;
}

export function updateUI() {
  const sizeObj = MOKA_SIZES[state.mokaSize] || MOKA_SIZES['2'];
  const drinkObj = DRINKS[state.drinkId] || DRINKS.espresso;
  const sizeName = localizeItem(sizeObj, 'name');
  const drinkName = localizeItem(drinkObj, 'name');
  const unitG = t('unitG');
  const unitMl = t('unitMl');

  document.getElementById('coffee-input').value = state.coffeeG;
  document.getElementById('water-input').value = state.waterMl;

  const selectedDrinkBadge = document.getElementById('selected-drink-badge');
  if (selectedDrinkBadge) selectedDrinkBadge.textContent = drinkName;

  const protocolDrinkBadge = document.getElementById('protocol-drink-badge');
  if (protocolDrinkBadge) protocolDrinkBadge.textContent = drinkName;

  const mokaCapacityBadge = document.getElementById('moka-capacity-badge');
  if (mokaCapacityBadge) {
    mokaCapacityBadge.textContent =
      `${t('funnelWord')}: ${sizeObj.defaultCoffeeG} ${unitG} | ${t('valveWord')}: ${sizeObj.boilerMaxWaterMl} ${unitMl}`;
  }

  const ratio = state.waterMl / state.coffeeG;
  const absorbedWater = state.coffeeG * 1.9;
  const yieldMl = Math.max(10, Math.round(state.waterMl - absorbedWater));

  const coffeeParts = drinkObj.coffeeRatio || 1;
  const waterAddMl = Math.round(yieldMl * ((drinkObj.waterRatio || 0) / coffeeParts));
  const milkAddMl = Math.round(yieldMl * ((drinkObj.milkRatio || 0) / coffeeParts));
  const modifierMl = waterAddMl + milkAddMl;
  const foamMl = Math.round(yieldMl * ((drinkObj.foamRatio || 0) / coffeeParts));
  const totalDrinkMl = yieldMl + modifierMl + foamMl;

  document.getElementById('summary-ratio').textContent = `1 : ${ratio.toFixed(1)}`;
  document.getElementById('summary-yield').textContent = `${yieldMl} ${unitMl}`;
  document.getElementById('summary-total-drink').textContent = `${totalDrinkMl} ${unitMl}`;

  const activePresetPill = document.getElementById('active-preset-pill');
  if (activePresetPill) {
    activePresetPill.textContent = `${sizeName}: ${state.coffeeG} ${unitG} / ${state.waterMl} ${unitMl}`;
  }

  // 1. КОНТРОЛЬ ЗАПОЛНЕНИЯ КОРЗИНЫ
  const fillPercent = Math.round((state.coffeeG / sizeObj.defaultCoffeeG) * 100);
  const basketBadge = document.getElementById('basket-fill-badge');
  const basketHint = document.getElementById('basket-headspace-hint');

  if (basketBadge && basketHint) {
    if (fillPercent < 90) {
      basketBadge.className = 'status-line';
      basketBadge.textContent = t('basketUnderfillBadge', fillPercent);
      basketHint.innerHTML = t('basketUnderfillHint', sizeObj.defaultCoffeeG);
    } else if (fillPercent <= 108) {
      basketBadge.className = 'status-line';
      basketBadge.textContent = t('basketOptimalBadge', fillPercent);
      basketHint.textContent = t('basketOptimalHint');
    } else {
      basketBadge.className = 'status-line';
      basketBadge.textContent = t('basketOverfillBadge', fillPercent);
      basketHint.innerHTML = t('basketOverfillHint');
    }
  }

  // 2. КОНТРОЛЬ КЛАПАНА И ТЕРМОДИНАМИКИ
  const safetyBadge = document.getElementById('safety-badge');
  const valveIcon = document.getElementById('svg-valve-icon');
  const tempBadge = document.getElementById('water-temp-profile-badge');
  const waterFillRatio = state.waterMl / sizeObj.boilerMaxWaterMl;

  if (state.waterMl > sizeObj.boilerMaxWaterMl) {
    if (safetyBadge) {
      safetyBadge.className = 'status-line';
      safetyBadge.textContent = t('safetyAboveValve', state.waterMl - sizeObj.boilerMaxWaterMl);
    }
    if (valveIcon) {
      valveIcon.setAttribute('fill', '#d4604a');
      valveIcon.setAttribute('r', '4.2');
    }
  } else {
    if (safetyBadge) {
      safetyBadge.className = 'status-line';
      safetyBadge.textContent = t('safetyBelowValve');
    }
    if (valveIcon) {
      valveIcon.setAttribute('fill', '#d4a338');
      valveIcon.setAttribute('r', '3');
    }
  }

  if (tempBadge) {
    if (waterFillRatio < 0.78) {
      tempBadge.textContent = t('tempCool');
      tempBadge.className = 'value-highlight';
    } else if (waterFillRatio <= 0.94) {
      tempBadge.textContent = t('tempBalanced');
      tempBadge.className = 'value-highlight';
    } else {
      tempBadge.textContent = t('tempHot');
      tempBadge.className = 'value-highlight';
    }
  }

  // 3. РАСЧЕТ ЩЕЛЧКОВ КОФЕМОЛКИ
  const grinder = GRINDERS[state.grinderId];
  const grinderUnit = localizeItem(grinder, 'unit');
  let recommendedClicks = grinder.baseClicks;
  if (state.roastId === 'light_arabica') recommendedClicks -= 1;
  if (state.roastId === 'dark_italian') recommendedClicks += 1;
  if (sizeObj.defaultCoffeeG >= 24) recommendedClicks += 1;

  document.getElementById('grinder-clicks-Main').textContent =
    t('grinderClicksText', recommendedClicks, grinderUnit, recommendedClicks - 1, recommendedClicks + 1);
  const grindMicronBadge = document.getElementById('grind-micron-badge');
  if (grindMicronBadge) grindMicronBadge.textContent = t('micronNoFilter');

  // 4. ОБНОВЛЕНИЕ SVG-РАЗРЕЗА МОКИ
  const svgMokaTitleBadge = document.getElementById('svg-moka-title-badge');
  if (svgMokaTitleBadge) {
    svgMokaTitleBadge.textContent =
      `${sizeName} (${sizeObj.defaultCoffeeG} ${unitG} / ${sizeObj.boilerMaxWaterMl} ${unitMl})`;
  }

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
  document.getElementById('svg-water-label').textContent = t('svgWaterLabel', state.waterMl);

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
  document.getElementById('svg-coffee-label').textContent = t('svgCoffeeLabel', state.coffeeG.toFixed(1));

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
  document.getElementById('svg-yield-label').textContent = t('svgYieldBase', yieldMl);

  // 5. ОБНОВЛЕНИЕ SVG-РАЗРЕЗА ИТОГОВОЙ ЧАШКИ
  const svgCupTitleBadge = document.getElementById('svg-cup-title-badge');
  if (svgCupTitleBadge) svgCupTitleBadge.textContent = drinkName;
  document.getElementById('cup-total-top').textContent = t('svgCupTotalTop', totalDrinkMl);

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

  document.getElementById('cup-label-coffee').textContent = t('svgCupCoffeeBase', yieldMl);

  const modLabelGroup = document.getElementById('cup-label-mod-group');
  if (modifierMl > 0) {
    modLabelGroup.setAttribute('opacity', '1');
    const modCenterY = modY + modH / 2;
    modLabelGroup.querySelector('rect').setAttribute('y', modCenterY - 10);
    const textEl = document.getElementById('cup-label-mod');
    textEl.setAttribute('y', modCenterY + 3);
    if (milkAddMl > 0 && waterAddMl > 0) {
      textEl.textContent = t('svgCupMilkWater', milkAddMl, waterAddMl);
    } else if (waterAddMl > 0) {
      textEl.textContent = t('svgCupHotWater', waterAddMl);
    } else {
      textEl.textContent = t('svgCupMilk', milkAddMl);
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
    textEl.textContent = t('svgCupFoam', foamMl);
  } else {
    foamLabelGroup.setAttribute('opacity', '0');
  }

  // 6. РЕНДЕР ПОШАГОВОГО ПРОТОКОЛА
  renderProtocolSteps(sizeObj, drinkObj, yieldMl, waterAddMl, milkAddMl, foamMl, recommendedClicks, grinderUnit);
}

export function renderProtocolSteps(sizeObj, drinkObj, yieldMl, waterAddMl, milkAddMl, foamMl, clicks, unit) {
  const container = document.getElementById('protocol-steps-container');
  const drinkName = escapeHtml(localizeItem(drinkObj, 'name'));
  const filterStepText = state.usePaperFilter ? t('step2FilterOn') : t('step2FilterOff');

  const steps = [
    {
      title: t('step1Title'),
      desc: t('step1Desc', state.waterMl)
    },
    {
      title: t('step2Title'),
      desc: t('step2Desc', state.coffeeG.toFixed(1), clicks, unit, filterStepText)
    },
    {
      title: t('step3Title'),
      desc: t('step3Desc', yieldMl)
    }
  ];

  if (waterAddMl > 0) {
    steps.push({
      title: t('step4WaterTitle'),
      desc: t('step4WaterDesc', waterAddMl, yieldMl)
    });
  }

  if (milkAddMl > 0 || foamMl > 0) {
    steps.push({
      title: t('step4MilkTitle', drinkName),
      desc: t('step4MilkDesc', milkAddMl, foamMl, yieldMl)
    });
  }

  if (drinkObj.customFeature) {
    steps.push({
      title: t('stepCustomFeatureTitle'),
      desc: escapeHtml(drinkObj.customFeature)
    });
  }

  container.innerHTML = steps.map((s, idx) => `
    <div class="protocol-step">
      <span class="protocol-num">0${idx + 1}</span>
      <div class="protocol-content">
        <div class="protocol-title">${s.title}</div>
        <div class="protocol-desc">${s.desc}</div>
      </div>
    </div>
  `).join('');
}
