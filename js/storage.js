import {
  MOKA_SIZES,
  DRINKS,
  TASTE_BALANCE_OPTIONS,
  CUP_TAG_OPTIONS,
  STOVE_HEAT_OPTIONS,
  ROAST_OPTIONS,
  WATER_TEMP_PRESETS
} from './data.js?v=5.0';
import { state, updateState } from './state.js?v=5.0';
import {
  renderDrinkSelector,
  renderMokaSizeButtons,
  syncInputsToSize,
  updateUI,
  computeBrewMetrics,
  escapeHtml
} from './ui.js?v=5.0';

const JOURNAL_STORAGE_KEY = 'mokalab_taste_journal_v1';
const JOURNAL_PREFS_KEY = 'mokalab_journal_prefs_v1';
const LEGACY_PRESETS_KEY = 'mokalab_aero_presets';
const PRESETS_MIGRATED_KEY = 'mokalab_presets_migrated_v1';

const DEFAULT_PREFS = {
  waterTempC: 65,
  grinderClicks: '15',
  grinderName: '',
  stoveHeat: 'med_low',
  roastLevel: 'medium',
  beanName: ''
};

export const journalDraft = {
  rating: 0,
  balance: '',
  tags: [],
  waterTempC: DEFAULT_PREFS.waterTempC,
  grinderClicks: DEFAULT_PREFS.grinderClicks,
  grinderName: DEFAULT_PREFS.grinderName,
  stoveHeat: DEFAULT_PREFS.stoveHeat,
  roastLevel: DEFAULT_PREFS.roastLevel,
  beanName: DEFAULT_PREFS.beanName,
  title: '',
  notes: ''
};

function loadPrefs() {
  try {
    const raw = localStorage.getItem(JOURNAL_PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

function savePrefs() {
  try {
    localStorage.setItem(
      JOURNAL_PREFS_KEY,
      JSON.stringify({
        waterTempC: journalDraft.waterTempC,
        grinderClicks: journalDraft.grinderClicks,
        grinderName: journalDraft.grinderName,
        stoveHeat: journalDraft.stoveHeat,
        roastLevel: journalDraft.roastLevel,
        beanName: journalDraft.beanName
      })
    );
  } catch (e) {
    console.error('Error saving journal prefs:', e);
  }
}

export function getJournalEntries() {
  try {
    const raw = localStorage.getItem(JOURNAL_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveJournalEntries(entries) {
  try {
    localStorage.setItem(JOURNAL_STORAGE_KEY, JSON.stringify(entries));
  } catch (e) {
    console.error('Error saving journal entries:', e);
  }
}

function mapLegacyRoast(roastId) {
  if (roastId === 'light_arabica') return 'light';
  if (roastId === 'dark_italian') return 'dark';
  return 'medium';
}

function migrateLegacyPresetsIfNeeded() {
  try {
    if (localStorage.getItem(PRESETS_MIGRATED_KEY)) return;
    const rawLegacy = localStorage.getItem(LEGACY_PRESETS_KEY);
    if (!rawLegacy) {
      localStorage.setItem(PRESETS_MIGRATED_KEY, '1');
      return;
    }

    const legacyPresets = JSON.parse(rawLegacy);
    if (!Array.isArray(legacyPresets) || !legacyPresets.length) {
      localStorage.setItem(PRESETS_MIGRATED_KEY, '1');
      return;
    }

    const existing = getJournalEntries();
    const migrated = legacyPresets.map((p, idx) => {
      const mokaKey = String(p.mokaSize || '2');
      const mokaObj = MOKA_SIZES[mokaKey] || MOKA_SIZES['2'];
      const drinkObj = DRINKS[p.drinkId] || DRINKS.espresso;
      const coffeeG = Number(p.coffeeG) || mokaObj.defaultCoffeeG;
      const waterMl = Number(p.waterMl) || mokaObj.defaultWaterMl;
      const ratio = waterMl / coffeeG;
      const yieldMl = Math.max(10, Math.round(waterMl - coffeeG * 1.9));

      return {
        id: Number(p.id) || Date.now() - idx,
        createdAt: new Date(Number(p.id) || Date.now()).toISOString(),
        title: (p.name || '').trim() || `${drinkObj.name} · ${coffeeG}g / ${waterMl}ml`,
        drinkId: drinkObj.id,
        drinkName: drinkObj.name,
        mokaSize: mokaObj.cups,
        mokaName: mokaObj.name,
        coffeeG,
        waterMl,
        ratio: Number(ratio.toFixed(1)),
        yieldMl,
        waterTempC: 65,
        grinderClicks: '',
        grinderName: '',
        stoveHeat: 'med_low',
        roastLevel: mapLegacyRoast(p.roastId),
        beanName: '',
        usePaperFilter: !!p.usePaperFilter,
        rating: 0,
        balance: '',
        tags: [],
        notes: 'Migrated from saved recipes'
      };
    });

    saveJournalEntries([...migrated.reverse(), ...existing]);
    localStorage.setItem(PRESETS_MIGRATED_KEY, '1');
  } catch (e) {
    console.error('Error migrating legacy presets:', e);
  }
}

export function initJournal() {
  migrateLegacyPresetsIfNeeded();
  const prefs = loadPrefs();
  Object.assign(journalDraft, {
    waterTempC: prefs.waterTempC,
    grinderClicks: prefs.grinderClicks,
    grinderName: prefs.grinderName,
    stoveHeat: prefs.stoveHeat,
    roastLevel: prefs.roastLevel,
    beanName: prefs.beanName
  });
  state.waterTempC = Number(journalDraft.waterTempC) || 65;

  syncJournalFormInputs();
  renderJournalControls();
  renderBeanSuggestions();
  renderJournalList();
}

export function syncJournalFormInputs() {
  const tempInput = document.getElementById('journal-water-temp');
  if (tempInput) tempInput.value = journalDraft.waterTempC;

  const clicksInput = document.getElementById('journal-grinder-clicks');
  if (clicksInput) clicksInput.value = journalDraft.grinderClicks;

  const grinderNameInput = document.getElementById('journal-grinder-name');
  if (grinderNameInput) grinderNameInput.value = journalDraft.grinderName;

  const beanInput = document.getElementById('journal-bean-name');
  if (beanInput) beanInput.value = journalDraft.beanName;

  const titleInput = document.getElementById('journal-title-input');
  if (titleInput) titleInput.value = journalDraft.title;

  const notesInput = document.getElementById('journal-notes-input');
  if (notesInput) notesInput.value = journalDraft.notes;

  const filterCb = document.getElementById('paper-filter-checkbox');
  if (filterCb) filterCb.checked = !!state.usePaperFilter;
}

export function renderJournalControls() {
  // 1. Rating buttons (1-5)
  const ratingContainer = document.getElementById('journal-rating-group');
  if (ratingContainer) {
    ratingContainer.innerHTML = [1, 2, 3, 4, 5].map(score => {
      const active = journalDraft.rating === score ? 'active' : '';
      const filled = score <= journalDraft.rating ? 'is-filled' : '';
      return `
        <button type="button" onclick="setJournalRating(${score})" class="rating-btn ${active} ${filled}" aria-label="Rate ${score} out of 5">
          <span class="rating-star">★</span>
          <span class="rating-num">${score}</span>
        </button>
      `;
    }).join('');
  }

  // 2. Taste balance pills
  const balanceContainer = document.getElementById('journal-balance-group');
  if (balanceContainer) {
    balanceContainer.innerHTML = TASTE_BALANCE_OPTIONS.map(opt => {
      const active = journalDraft.balance === opt.id ? 'active' : '';
      return `
        <button type="button" onclick="setJournalBalance('${opt.id}')" class="pill-btn ${active}">
          ${escapeHtml(opt.label)}
        </button>
      `;
    }).join('');
  }

  // 3. Cup tags (multi-select)
  const tagsContainer = document.getElementById('journal-tags-group');
  if (tagsContainer) {
    tagsContainer.innerHTML = CUP_TAG_OPTIONS.map(opt => {
      const active = journalDraft.tags.includes(opt.id) ? 'active' : '';
      return `
        <button type="button" onclick="toggleJournalTag('${opt.id}')" class="pill-btn ${active}">
          ${escapeHtml(opt.label)}
        </button>
      `;
    }).join('');
  }

  // 4. Water temperature quick presets
  const tempPresetsContainer = document.getElementById('journal-temp-presets');
  if (tempPresetsContainer) {
    tempPresetsContainer.innerHTML = WATER_TEMP_PRESETS.map(p => {
      const active = Number(journalDraft.waterTempC) === p.temp ? 'active' : '';
      return `
        <button type="button" onclick="setJournalWaterTemp(${p.temp})" class="pill-btn pill-compact ${active}">
          ${escapeHtml(p.label)}
        </button>
      `;
    }).join('');
  }

  // 5. Stove heat level pills
  const heatContainer = document.getElementById('journal-heat-group');
  if (heatContainer) {
    heatContainer.innerHTML = STOVE_HEAT_OPTIONS.map(opt => {
      const active = journalDraft.stoveHeat === opt.id ? 'active' : '';
      return `
        <button type="button" onclick="setJournalStoveHeat('${opt.id}')" class="pill-btn ${active}">
          ${escapeHtml(opt.label)}
        </button>
      `;
    }).join('');
  }

  // 6. Roast level pills
  const roastContainer = document.getElementById('journal-roast-group');
  if (roastContainer) {
    roastContainer.innerHTML = ROAST_OPTIONS.map(opt => {
      const active = journalDraft.roastLevel === opt.id ? 'active' : '';
      return `
        <button type="button" onclick="setJournalRoast('${opt.id}')" class="pill-btn ${active}">
          ${escapeHtml(opt.label)}
        </button>
      `;
    }).join('');
  }
}

export function renderBeanSuggestions() {
  const container = document.getElementById('journal-bean-suggestions');
  if (!container) return;

  const entries = getJournalEntries();
  const uniqueBeans = [];
  const seen = new Set();

  entries.forEach(entry => {
    const clean = (entry.beanName || '').trim();
    const key = clean.toLowerCase();
    if (clean && !seen.has(key)) {
      seen.add(key);
      uniqueBeans.push(clean);
    }
  });

  if (!uniqueBeans.length) {
    container.classList.add('hidden');
    container.innerHTML = '';
    return;
  }

  container.classList.remove('hidden');
  container.innerHTML = uniqueBeans.slice(0, 6).map(bean => {
    const active = journalDraft.beanName.trim().toLowerCase() === bean.toLowerCase() ? 'active' : '';
    const safeAttr = encodeURIComponent(bean);
    return `
      <button type="button" onclick="selectJournalBean(decodeURIComponent('${safeAttr}'))" class="pill-btn pill-compact ${active}">
        ${escapeHtml(bean)}
      </button>
    `;
  }).join('');
}

// Form field handlers
export function setJournalRating(score) {
  journalDraft.rating = journalDraft.rating === score ? 0 : score;
  renderJournalControls();
}

export function setJournalBalance(balanceId) {
  journalDraft.balance = journalDraft.balance === balanceId ? '' : balanceId;
  renderJournalControls();
}

export function toggleJournalTag(tagId) {
  const idx = journalDraft.tags.indexOf(tagId);
  if (idx >= 0) {
    journalDraft.tags.splice(idx, 1);
  } else {
    journalDraft.tags.push(tagId);
  }
  renderJournalControls();
}

export function setJournalWaterTemp(val) {
  const num = parseInt(val, 10);
  if (isNaN(num)) return;
  const clamped = Math.max(0, Math.min(100, num));
  journalDraft.waterTempC = clamped;
  state.waterTempC = clamped;
  const input = document.getElementById('journal-water-temp');
  if (input && Number(input.value) !== clamped) {
    input.value = clamped;
  }
  savePrefs();
  renderJournalControls();
  updateUI();
}

export function handleJournalGrinderClicksInput(val) {
  journalDraft.grinderClicks = String(val);
  savePrefs();
}

export function stepJournalGrinderClicks(delta) {
  const raw = String(journalDraft.grinderClicks || '').trim();
  const parsed = parseFloat(raw);
  let next;
  if (isNaN(parsed)) {
    next = Math.max(0, 15 + delta);
  } else {
    const decimals = raw.includes('.') ? raw.split('.')[1].length : 0;
    next = Math.max(0, parsed + delta);
    next = decimals > 0 ? Number(next.toFixed(decimals)) : Math.round(next);
  }
  journalDraft.grinderClicks = String(next);
  const input = document.getElementById('journal-grinder-clicks');
  if (input) input.value = journalDraft.grinderClicks;
  savePrefs();
}

export function handleJournalGrinderNameInput(val) {
  journalDraft.grinderName = String(val);
  savePrefs();
}

export function setJournalStoveHeat(heatId) {
  journalDraft.stoveHeat = heatId;
  savePrefs();
  renderJournalControls();
}

export function setJournalRoast(roastId) {
  journalDraft.roastLevel = roastId;
  savePrefs();
  renderJournalControls();
}

export function handleJournalBeanInput(val) {
  journalDraft.beanName = String(val);
  savePrefs();
  renderBeanSuggestions();
}

export function selectJournalBean(beanName) {
  journalDraft.beanName = beanName;
  const input = document.getElementById('journal-bean-name');
  if (input) input.value = beanName;
  savePrefs();
  renderBeanSuggestions();
}

export function handleJournalTitleInput(val) {
  journalDraft.title = String(val);
}

export function handleJournalNotesInput(val) {
  journalDraft.notes = String(val);
}

export function saveJournalEntry() {
  const metrics = computeBrewMetrics();
  const cleanTitle = journalDraft.title.trim();
  const cleanClicks = String(journalDraft.grinderClicks || '').trim();
  const cleanBean = journalDraft.beanName.trim();

  const defaultTitleParts = [
    metrics.drinkName,
    `${state.coffeeG}g / ${state.waterMl}ml`
  ];
  if (cleanClicks) defaultTitleParts.push(`${cleanClicks} clicks`);

  const entry = {
    id: Date.now(),
    createdAt: new Date().toISOString(),
    title: cleanTitle || defaultTitleParts.join(' · '),
    drinkId: metrics.drinkObj.id,
    drinkName: metrics.drinkName,
    mokaSize: metrics.sizeObj.cups,
    mokaName: metrics.sizeName,
    coffeeG: state.coffeeG,
    waterMl: state.waterMl,
    ratio: Number(metrics.ratio.toFixed(1)),
    yieldMl: metrics.yieldMl,
    totalDrinkMl: metrics.totalDrinkMl,
    waterTempC: Number(journalDraft.waterTempC) || state.waterTempC || 65,
    grinderClicks: cleanClicks,
    grinderName: journalDraft.grinderName.trim(),
    stoveHeat: journalDraft.stoveHeat,
    roastLevel: journalDraft.roastLevel,
    beanName: cleanBean,
    usePaperFilter: !!state.usePaperFilter,
    rating: journalDraft.rating,
    balance: journalDraft.balance,
    tags: [...journalDraft.tags],
    notes: journalDraft.notes.trim()
  };

  const entries = getJournalEntries();
  entries.unshift(entry);
  saveJournalEntries(entries);
  savePrefs();

  // Clear per-brew ephemeral fields while keeping hardware/bag defaults
  journalDraft.rating = 0;
  journalDraft.balance = '';
  journalDraft.tags = [];
  journalDraft.title = '';
  journalDraft.notes = '';

  syncJournalFormInputs();
  renderJournalControls();
  renderBeanSuggestions();
  renderJournalList();

  const saveBtn = document.getElementById('journal-save-btn');
  if (saveBtn) {
    const original = saveBtn.textContent;
    saveBtn.textContent = 'Saved to Journal ✓';
    setTimeout(() => {
      saveBtn.textContent = original;
    }, 1600);
  }
}

export function loadJournalEntry(id, btnEl = null) {
  const entries = getJournalEntries();
  const entry = entries.find(item => item.id === id);
  if (!entry) return;

  const targetMoka = MOKA_SIZES[String(entry.mokaSize)] ? String(entry.mokaSize) : state.mokaSize;
  const targetDrink = DRINKS[entry.drinkId] ? entry.drinkId : state.drinkId;
  const waterTempC = typeof entry.waterTempC === 'number' ? entry.waterTempC : 65;

  updateState({
    mokaSize: targetMoka,
    drinkId: targetDrink,
    coffeeG: Number(entry.coffeeG) || state.coffeeG,
    waterMl: Number(entry.waterMl) || state.waterMl,
    ratioLocked: false,
    waterTempC,
    usePaperFilter: !!entry.usePaperFilter
  });

  // Pre-fill journal controls with this recipe's settings for easy repeat or ±1 tweaking
  journalDraft.waterTempC = waterTempC;
  if (entry.grinderClicks !== undefined && entry.grinderClicks !== '') {
    journalDraft.grinderClicks = String(entry.grinderClicks);
  }
  if (entry.grinderName) {
    journalDraft.grinderName = entry.grinderName;
  }
  if (entry.stoveHeat) {
    journalDraft.stoveHeat = entry.stoveHeat;
  }
  if (entry.roastLevel) {
    journalDraft.roastLevel = entry.roastLevel;
  }
  if (entry.beanName !== undefined) {
    journalDraft.beanName = entry.beanName;
  }

  savePrefs();
  renderDrinkSelector();
  renderMokaSizeButtons();
  syncInputsToSize(state.mokaSize);
  syncJournalFormInputs();
  renderJournalControls();
  renderBeanSuggestions();
  updateUI();

  if (btnEl) {
    btnEl.textContent = 'Loaded ✓';
    setTimeout(() => {
      btnEl.textContent = 'Load into Calculator';
    }, 1500);
  }
}

export function deleteJournalEntry(id) {
  const entries = getJournalEntries().filter(item => item.id !== id);
  saveJournalEntries(entries);
  renderBeanSuggestions();
  renderJournalList();
}

function formatEntryDate(iso) {
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric'
    }) + ' · ' + d.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
  } catch {
    return '';
  }
}

function labelFromList(list, id) {
  const found = list.find(item => item.id === id);
  return found ? found.label : '';
}

function renderStars(rating) {
  if (!rating || rating < 1) return '';
  const filled = '★'.repeat(rating);
  const empty = '☆'.repeat(5 - rating);
  return `<span class="entry-rating" aria-label="Rated ${rating} of 5">${filled}<span class="entry-rating-dim">${empty}</span> ${rating}/5</span>`;
}

export function renderJournalList() {
  const container = document.getElementById('journal-entries-list');
  const countBadge = document.getElementById('journal-count-badge');
  if (!container) return;

  const entries = getJournalEntries();
  if (countBadge) {
    countBadge.textContent = entries.length === 1 ? '1 entry' : `${entries.length} entries`;
  }

  if (!entries.length) {
    container.innerHTML = `
      <p class="note journal-empty">
        No brews logged yet. Dial in your cup above and save your first taste report or recipe.
      </p>
    `;
    return;
  }

  container.innerHTML = entries.map(entry => {
    const dateStr = formatEntryDate(entry.createdAt);
    const balanceLabel = labelFromList(TASTE_BALANCE_OPTIONS, entry.balance);
    const heatLabel = labelFromList(STOVE_HEAT_OPTIONS, entry.stoveHeat);
    const roastLabel = labelFromList(ROAST_OPTIONS, entry.roastLevel);
    const tagLabels = (entry.tags || [])
      .map(id => labelFromList(CUP_TAG_OPTIONS, id))
      .filter(Boolean);

    const specParts = [
      entry.mokaName,
      `${entry.coffeeG} g / ${entry.waterMl} ml`,
      entry.ratio ? `1 : ${Number(entry.ratio).toFixed(1)}` : '',
      entry.yieldMl ? `~${entry.yieldMl} ml yield` : ''
    ].filter(Boolean);

    const methodParts = [];
    if (typeof entry.waterTempC === 'number') methodParts.push(`${entry.waterTempC}°C water`);
    if (entry.grinderClicks) {
      const grinderSuffix = entry.grinderName ? ` (${entry.grinderName})` : '';
      methodParts.push(`${entry.grinderClicks} clicks${grinderSuffix}`);
    }
    if (heatLabel) methodParts.push(`${heatLabel} heat`);
    if (roastLabel) methodParts.push(`${roastLabel} roast`);
    if (entry.usePaperFilter) methodParts.push('Paper filter');

    const beanHtml = entry.beanName
      ? `<div class="entry-bean"><span class="meta-label">Bean:</span> ${escapeHtml(entry.beanName)}</div>`
      : '';

    const tasteChipsHtml = (balanceLabel || tagLabels.length)
      ? `<div class="entry-chips">
           ${balanceLabel ? `<span class="entry-chip is-balance">${escapeHtml(balanceLabel)}</span>` : ''}
           ${tagLabels.map(lbl => `<span class="entry-chip">${escapeHtml(lbl)}</span>`).join('')}
         </div>`
      : '';

    const notesHtml = entry.notes
      ? `<p class="note entry-notes">${escapeHtml(entry.notes)}</p>`
      : '';

    return `
      <article class="journal-entry">
        <div class="entry-header">
          <div class="entry-title-block">
            <div class="entry-title">${escapeHtml(entry.title)}</div>
            <div class="meta-label">${escapeHtml(dateStr)}</div>
          </div>
          ${renderStars(entry.rating)}
        </div>

        <div class="entry-specs">${escapeHtml(specParts.join(' · '))}</div>
        ${methodParts.length ? `<div class="entry-method">${escapeHtml(methodParts.join(' · '))}</div>` : ''}
        ${beanHtml}
        ${tasteChipsHtml}
        ${notesHtml}

        <div class="entry-actions">
          <button type="button" onclick="loadJournalEntry(${entry.id}, this)" class="action-link choice-pill is-accent">
            Load into Calculator
          </button>
          <button type="button" onclick="deleteJournalEntry(${entry.id})" class="action-link entry-delete-btn" title="Delete entry">
            Delete
          </button>
        </div>
      </article>
    `;
  }).join('');
}

// EXPORT / IMPORT JSON
export function openJsonModal() {
  const payload = {
    state,
    journal: getJournalEntries()
  };
  document.getElementById('json-textarea').value = JSON.stringify(payload, null, 2);
  document.getElementById('json-modal').classList.remove('hidden');
  document.getElementById('json-modal').classList.add('flex');
}

export function closeJsonModal() {
  document.getElementById('json-modal').classList.add('hidden');
  document.getElementById('json-modal').classList.remove('flex');
}

export function copyJsonToClipboard() {
  const textarea = document.getElementById('json-textarea');
  textarea.select();
  if (navigator.clipboard) {
    navigator.clipboard.writeText(textarea.value);
  } else {
    document.execCommand('copy');
  }
}

export function importJsonConfig() {
  try {
    const parsed = JSON.parse(document.getElementById('json-textarea').value);
    if (!parsed || typeof parsed !== 'object') {
      alert('Invalid JSON format.');
      return;
    }

    const incomingState = parsed.state || parsed;
    if (incomingState && incomingState.mokaSize && MOKA_SIZES[String(incomingState.mokaSize)]) {
      updateState(incomingState);
      if (typeof incomingState.waterTempC === 'number') {
        journalDraft.waterTempC = incomingState.waterTempC;
      }
      renderDrinkSelector();
      renderMokaSizeButtons();
      syncInputsToSize(state.mokaSize);
      syncJournalFormInputs();
      renderJournalControls();
      updateUI();
    }

    if (Array.isArray(parsed.journal)) {
      saveJournalEntries(parsed.journal);
      renderBeanSuggestions();
      renderJournalList();
    }

    closeJsonModal();
  } catch {
    alert('Invalid JSON format.');
  }
}
