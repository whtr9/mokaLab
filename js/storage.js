import {
  MOKA_SIZES,
  DRINKS,
  TASTE_BALANCE_OPTIONS,
  DIAL_IN_TIPS,
  CUP_TAG_OPTIONS,
  STOVE_HEAT_OPTIONS,
  ROAST_OPTIONS,
  WATER_TEMP_PRESETS,
  getCustomMokasList,
  replaceCustomMokas,
  getCustomDrinksList,
  replaceCustomDrinks
} from './data.js?v=5.1';
import { state, updateState, persistState, parseWaterTemp } from './state.js?v=5.1';
import {
  renderDrinkSelector,
  renderMokaSizeButtons,
  syncInputsToSize,
  updateUI,
  computeBrewMetrics,
  escapeHtml,
  formatDuration
} from './ui.js?v=5.1';
import { showToast } from './toast.js?v=5.1';

const JOURNAL_STORAGE_KEY = 'mokalab_taste_journal_v1';
const JOURNAL_PREFS_KEY = 'mokalab_journal_prefs_v1';
const LEGACY_PRESETS_KEY = 'mokalab_aero_presets';
const PRESETS_MIGRATED_KEY = 'mokalab_presets_migrated_v1';
const THEME_STORAGE_KEY = 'mokalab_theme';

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

const journalFilter = {
  query: '',
  minRating: 0,
  drinkId: 'all',
  sort: 'newest'
};

let editingEntryId = null;
let onThemeAppliedCallback = null;
let getTimerSecondsCallback = () => 0;
let resetTimerCallback = () => {};
let onOpenJsonModalCallback = null;
let onCloseJsonModalCallback = null;
let journalDelegationBound = false;

export function registerStorageCallbacks({
  onThemeApplied,
  getTimerSeconds,
  resetTimer,
  onOpenJsonModal,
  onCloseJsonModal
} = {}) {
  if (typeof onThemeApplied === 'function') onThemeAppliedCallback = onThemeApplied;
  if (typeof getTimerSeconds === 'function') getTimerSecondsCallback = getTimerSeconds;
  if (typeof resetTimer === 'function') resetTimerCallback = resetTimer;
  if (typeof onOpenJsonModal === 'function') onOpenJsonModalCallback = onOpenJsonModal;
  if (typeof onCloseJsonModal === 'function') onCloseJsonModalCallback = onCloseJsonModal;
}

function sanitizePrefs(rawPrefs) {
  const src = rawPrefs && typeof rawPrefs === 'object' ? rawPrefs : {};
  const validHeat = STOVE_HEAT_OPTIONS.some(o => o.id === src.stoveHeat) ? src.stoveHeat : DEFAULT_PREFS.stoveHeat;
  const validRoast = ROAST_OPTIONS.some(o => o.id === src.roastLevel) ? src.roastLevel : DEFAULT_PREFS.roastLevel;

  return {
    waterTempC: parseWaterTemp(src.waterTempC, DEFAULT_PREFS.waterTempC),
    grinderClicks: src.grinderClicks !== undefined && src.grinderClicks !== null
      ? String(src.grinderClicks).slice(0, 32)
      : DEFAULT_PREFS.grinderClicks,
    grinderName: typeof src.grinderName === 'string' ? src.grinderName.slice(0, 80) : DEFAULT_PREFS.grinderName,
    stoveHeat: validHeat,
    roastLevel: validRoast,
    beanName: typeof src.beanName === 'string' ? src.beanName.slice(0, 100) : DEFAULT_PREFS.beanName
  };
}

function loadPrefs() {
  try {
    const raw = localStorage.getItem(JOURNAL_PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    return sanitizePrefs(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePrefs() {
  try {
    localStorage.setItem(
      JOURNAL_PREFS_KEY,
      JSON.stringify({
        waterTempC: parseWaterTemp(journalDraft.waterTempC, DEFAULT_PREFS.waterTempC),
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

function sanitizeJournalEntry(raw, index = 0, usedIds = new Set()) {
  if (!raw || typeof raw !== 'object') return null;

  let id = Number(raw.id);
  if (!Number.isSafeInteger(id) || id <= 0 || usedIds.has(id)) {
    id = Date.now() - index;
    while (usedIds.has(id)) id += 1;
  }
  usedIds.add(id);

  const mokaKey = String(raw.mokaSize ?? '2');
  const mokaObj = MOKA_SIZES[mokaKey] || MOKA_SIZES['2'];
  const drinkKey = String(raw.drinkId ?? 'espresso');
  const drinkObj = DRINKS[drinkKey] || DRINKS.espresso;

  const rawCoffee = Number(raw.coffeeG);
  const coffeeG = Number.isFinite(rawCoffee) && rawCoffee > 0
    ? parseFloat(Math.min(80, Math.max(4, rawCoffee)).toFixed(1))
    : mokaObj.defaultCoffeeG;

  const rawWater = Number(raw.waterMl);
  const waterMl = Number.isFinite(rawWater) && rawWater > 0
    ? Math.round(Math.min(700, Math.max(15, rawWater)))
    : mokaObj.defaultWaterMl;

  const ratio = Number((waterMl / coffeeG).toFixed(1));
  const rawYield = waterMl - coffeeG * 1.9;
  const computedYield = rawYield <= 0 ? 0 : Math.max(1, Math.round(rawYield));
  const yieldMl = Number.isFinite(Number(raw.yieldMl)) && Number(raw.yieldMl) >= 0
    ? Math.round(Number(raw.yieldMl))
    : computedYield;

  const waterTempC = parseWaterTemp(raw.waterTempC, 65);
  const ratingNum = Number(raw.rating);
  const rating = Number.isFinite(ratingNum) ? Math.max(0, Math.min(5, Math.round(ratingNum))) : 0;

  const validBalance = TASTE_BALANCE_OPTIONS.some(o => o.id === raw.balance) ? raw.balance : '';
  const validTagIds = new Set(CUP_TAG_OPTIONS.map(o => o.id));
  const tags = Array.isArray(raw.tags)
    ? [...new Set(raw.tags.map(String).filter(t => validTagIds.has(t)))]
    : [];
  const stoveHeat = STOVE_HEAT_OPTIONS.some(o => o.id === raw.stoveHeat) ? raw.stoveHeat : '';
  const roastLevel = ROAST_OPTIONS.some(o => o.id === raw.roastLevel) ? raw.roastLevel : '';

  const parsedDate = raw.createdAt ? new Date(raw.createdAt) : null;
  const createdAt = parsedDate && !isNaN(parsedDate.getTime())
    ? parsedDate.toISOString()
    : new Date(id).toISOString();

  const rawBrewTime = Number(raw.brewTimeSec);
  const brewTimeSec = Number.isFinite(rawBrewTime) && rawBrewTime > 0 ? Math.round(rawBrewTime) : 0;

  const title = String(raw.title || '').trim().slice(0, 140)
    || `${String(raw.drinkName || drinkObj.name)} · ${coffeeG}g / ${waterMl}ml`;

  return {
    id,
    createdAt,
    title,
    drinkId: drinkObj.id,
    drinkName: String(raw.drinkName || drinkObj.name).slice(0, 80),
    mokaSize: mokaObj.cups,
    mokaName: String(raw.mokaName || mokaObj.name).slice(0, 80),
    coffeeG,
    waterMl,
    ratio,
    yieldMl,
    totalDrinkMl: Number.isFinite(Number(raw.totalDrinkMl)) && Number(raw.totalDrinkMl) >= 0
      ? Math.round(Number(raw.totalDrinkMl))
      : yieldMl,
    waterTempC,
    grinderClicks: raw.grinderClicks !== undefined && raw.grinderClicks !== null
      ? String(raw.grinderClicks).trim().slice(0, 32)
      : '',
    grinderName: typeof raw.grinderName === 'string' ? raw.grinderName.trim().slice(0, 80) : '',
    stoveHeat,
    roastLevel,
    beanName: typeof raw.beanName === 'string' ? raw.beanName.trim().slice(0, 100) : '',
    usePaperFilter: !!raw.usePaperFilter,
    brewTimeSec,
    rating,
    balance: validBalance,
    tags,
    notes: typeof raw.notes === 'string' ? raw.notes.trim().slice(0, 500) : ''
  };
}

export function getJournalEntries() {
  try {
    const raw = localStorage.getItem(JOURNAL_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    const usedIds = new Set();
    return parsed.map((entry, idx) => sanitizeJournalEntry(entry, idx, usedIds)).filter(Boolean);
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
    const usedIds = new Set(existing.map(e => e.id));
    const migrated = legacyPresets.map((p, idx) => sanitizeJournalEntry({
      id: Number(p.id) || Date.now() - idx,
      createdAt: new Date(Number(p.id) || Date.now()).toISOString(),
      title: (p.name || '').trim(),
      drinkId: p.drinkId,
      mokaSize: p.mokaSize,
      coffeeG: p.coffeeG,
      waterMl: p.waterMl,
      waterTempC: 65,
      stoveHeat: 'med_low',
      roastLevel: mapLegacyRoast(p.roastId),
      usePaperFilter: !!p.usePaperFilter,
      notes: 'Migrated from saved recipes'
    }, idx, usedIds)).filter(Boolean);

    saveJournalEntries([...migrated.reverse(), ...existing]);
    localStorage.setItem(PRESETS_MIGRATED_KEY, '1');
  } catch (e) {
    console.error('Error migrating legacy presets:', e);
  }
}

function bindJournalDelegation() {
  if (journalDelegationBound) return;
  journalDelegationBound = true;

  const listEl = document.getElementById('journal-entries-list');
  if (listEl) {
    listEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      if (action === 'clear-filters') {
        clearJournalFilters();
        return;
      }
      const entryId = Number(btn.dataset.entryId);
      if (!Number.isSafeInteger(entryId)) return;
      if (action === 'load') {
        loadJournalEntry(entryId, btn);
      } else if (action === 'edit') {
        startEditJournalEntry(entryId);
      } else if (action === 'delete') {
        deleteJournalEntry(entryId);
      }
    });
  }

  const beansEl = document.getElementById('journal-bean-suggestions');
  if (beansEl) {
    beansEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-bean]');
      if (!btn) return;
      selectJournalBean(btn.dataset.bean || '');
    });
  }
}

export function initJournal(hasPersistedState = false) {
  migrateLegacyPresetsIfNeeded();
  bindJournalDelegation();

  const prefs = loadPrefs();
  Object.assign(journalDraft, {
    waterTempC: hasPersistedState ? parseWaterTemp(state.waterTempC, prefs.waterTempC) : prefs.waterTempC,
    grinderClicks: prefs.grinderClicks,
    grinderName: prefs.grinderName,
    stoveHeat: prefs.stoveHeat,
    roastLevel: prefs.roastLevel,
    beanName: prefs.beanName
  });

  // Preserve 0°C properly using parseWaterTemp (B-05)
  state.waterTempC = parseWaterTemp(journalDraft.waterTempC, 65);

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

  const saveBtn = document.getElementById('journal-save-btn');
  if (saveBtn) {
    saveBtn.textContent = editingEntryId !== null
      ? 'Update Brew Entry'
      : 'Save Brew Report & Recipe';
  }

  const editBanner = document.getElementById('journal-edit-banner');
  if (editBanner) {
    editBanner.classList.toggle('hidden', editingEntryId === null);
  }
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

  // 2. Taste balance pills + Contextual Dial-In Guidance (Suggestion 4)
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

  const dialInTipEl = document.getElementById('journal-dialin-tip');
  if (dialInTipEl) {
    const tip = DIAL_IN_TIPS[journalDraft.balance];
    if (tip) {
      dialInTipEl.textContent = tip;
      dialInTipEl.classList.remove('hidden');
    } else {
      dialInTipEl.textContent = '';
      dialInTipEl.classList.add('hidden');
    }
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
    const activeTemp = parseWaterTemp(journalDraft.waterTempC, 65);
    tempPresetsContainer.innerHTML = WATER_TEMP_PRESETS.map(p => {
      const active = activeTemp === p.temp ? 'active' : '';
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
    const safeBean = escapeHtml(bean);
    return `
      <button type="button" data-bean="${safeBean}" class="pill-btn pill-compact ${active}">
        ${safeBean}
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
  if (val === '' || val === null || val === undefined) return;
  const num = parseInt(val, 10);
  if (!Number.isFinite(num)) return;
  const clamped = Math.max(0, Math.min(100, num));
  journalDraft.waterTempC = clamped;
  state.waterTempC = clamped;
  const input = document.getElementById('journal-water-temp');
  if (input && Number(input.value) !== clamped) {
    input.value = clamped;
  }
  savePrefs();
  persistState();
  renderJournalControls();
  updateUI();
}

export function finalizeJournalWaterTemp() {
  const input = document.getElementById('journal-water-temp');
  if (!input) return;
  if (input.value === '' || !Number.isFinite(Number(input.value))) {
    input.value = journalDraft.waterTempC;
  } else {
    setJournalWaterTemp(input.value);
  }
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

// Edit existing entry (Suggestion 3)
export function startEditJournalEntry(id) {
  const entries = getJournalEntries();
  const entry = entries.find(item => item.id === id);
  if (!entry) return;

  editingEntryId = entry.id;
  journalDraft.rating = entry.rating || 0;
  journalDraft.balance = entry.balance || '';
  journalDraft.tags = Array.isArray(entry.tags) ? [...entry.tags] : [];
  journalDraft.waterTempC = parseWaterTemp(entry.waterTempC, 65);
  journalDraft.grinderClicks = entry.grinderClicks !== undefined && entry.grinderClicks !== null
    ? String(entry.grinderClicks)
    : '';
  journalDraft.grinderName = typeof entry.grinderName === 'string' ? entry.grinderName : '';
  journalDraft.stoveHeat = entry.stoveHeat || DEFAULT_PREFS.stoveHeat;
  journalDraft.roastLevel = entry.roastLevel || DEFAULT_PREFS.roastLevel;
  journalDraft.beanName = typeof entry.beanName === 'string' ? entry.beanName : '';
  journalDraft.title = entry.title || '';
  journalDraft.notes = entry.notes || '';

  const editLabel = document.getElementById('journal-edit-label');
  if (editLabel) {
    editLabel.textContent = `Editing: ${entry.title}`;
  }

  syncJournalFormInputs();
  renderJournalControls();
  renderBeanSuggestions();

  const section = document.getElementById('taste-journal-section');
  if (section && typeof section.scrollIntoView === 'function') {
    section.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

export function cancelEditJournalEntry() {
  editingEntryId = null;
  journalDraft.rating = 0;
  journalDraft.balance = '';
  journalDraft.tags = [];
  journalDraft.title = '';
  journalDraft.notes = '';

  const prefs = loadPrefs();
  journalDraft.waterTempC = prefs.waterTempC;
  journalDraft.grinderClicks = prefs.grinderClicks;
  journalDraft.grinderName = prefs.grinderName;
  journalDraft.stoveHeat = prefs.stoveHeat;
  journalDraft.roastLevel = prefs.roastLevel;
  journalDraft.beanName = prefs.beanName;

  syncJournalFormInputs();
  renderJournalControls();
  renderBeanSuggestions();
}

export function saveJournalEntry() {
  const entries = getJournalEntries();
  const cleanTitle = journalDraft.title.trim();
  const cleanClicks = String(journalDraft.grinderClicks || '').trim();
  const cleanBean = journalDraft.beanName.trim();
  const safeWaterTempC = parseWaterTemp(journalDraft.waterTempC, parseWaterTemp(state.waterTempC, 65));

  if (editingEntryId !== null) {
    const idx = entries.findIndex(item => item.id === editingEntryId);
    if (idx >= 0) {
      const existing = entries[idx];
      const fallbackTitle = `${existing.drinkName} · ${existing.coffeeG}g / ${existing.waterMl}ml`;
      entries[idx] = {
        ...existing,
        title: cleanTitle || fallbackTitle,
        waterTempC: safeWaterTempC,
        grinderClicks: cleanClicks,
        grinderName: journalDraft.grinderName.trim(),
        stoveHeat: journalDraft.stoveHeat,
        roastLevel: journalDraft.roastLevel,
        beanName: cleanBean,
        rating: journalDraft.rating,
        balance: journalDraft.balance,
        tags: [...journalDraft.tags],
        notes: journalDraft.notes.trim()
      };
      saveJournalEntries(entries);
    }

    editingEntryId = null;
    journalDraft.rating = 0;
    journalDraft.balance = '';
    journalDraft.tags = [];
    journalDraft.title = '';
    journalDraft.notes = '';

    syncJournalFormInputs();
    renderJournalControls();
    renderBeanSuggestions();
    renderJournalList();
    showToast('Brew entry updated ✓');
    return;
  }

  const metrics = computeBrewMetrics();
  const defaultTitleParts = [
    metrics.drinkName,
    `${state.coffeeG}g / ${state.waterMl}ml`
  ];
  if (cleanClicks) defaultTitleParts.push(`${cleanClicks} clicks`);

  const brewTimeSec = Math.max(0, Math.round(Number(getTimerSecondsCallback()) || 0));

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
    waterTempC: safeWaterTempC,
    grinderClicks: cleanClicks,
    grinderName: journalDraft.grinderName.trim(),
    stoveHeat: journalDraft.stoveHeat,
    roastLevel: journalDraft.roastLevel,
    beanName: cleanBean,
    usePaperFilter: !!state.usePaperFilter,
    brewTimeSec,
    rating: journalDraft.rating,
    balance: journalDraft.balance,
    tags: [...journalDraft.tags],
    notes: journalDraft.notes.trim()
  };

  entries.unshift(entry);
  saveJournalEntries(entries);
  savePrefs();

  if (brewTimeSec > 0) {
    resetTimerCallback();
  }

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
      if (editingEntryId === null) {
        saveBtn.textContent = original;
      }
    }, 1600);
  }
}

export function loadJournalEntry(id, btnEl = null) {
  const entries = getJournalEntries();
  const entry = entries.find(item => item.id === id);
  if (!entry) return;

  if (editingEntryId !== null) {
    editingEntryId = null;
  }

  const targetMoka = MOKA_SIZES[String(entry.mokaSize)] ? String(entry.mokaSize) : state.mokaSize;
  const targetDrink = DRINKS[entry.drinkId] ? entry.drinkId : state.drinkId;
  const waterTempC = parseWaterTemp(entry.waterTempC, 65);

  updateState({
    mokaSize: targetMoka,
    drinkId: targetDrink,
    coffeeG: Number(entry.coffeeG) || state.coffeeG,
    waterMl: Number(entry.waterMl) || state.waterMl,
    ratioLocked: false,
    waterTempC,
    usePaperFilter: !!entry.usePaperFilter
  });

  // Consistently sync ALL recipe fields so stale values never leak across brews (B-17)
  journalDraft.waterTempC = waterTempC;
  journalDraft.grinderClicks = entry.grinderClicks !== undefined && entry.grinderClicks !== null
    ? String(entry.grinderClicks)
    : '';
  journalDraft.grinderName = typeof entry.grinderName === 'string' ? entry.grinderName : '';
  journalDraft.stoveHeat = STOVE_HEAT_OPTIONS.some(o => o.id === entry.stoveHeat)
    ? entry.stoveHeat
    : DEFAULT_PREFS.stoveHeat;
  journalDraft.roastLevel = ROAST_OPTIONS.some(o => o.id === entry.roastLevel)
    ? entry.roastLevel
    : DEFAULT_PREFS.roastLevel;
  journalDraft.beanName = typeof entry.beanName === 'string' ? entry.beanName : '';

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
      if (btnEl.isConnected) {
        btnEl.textContent = 'Load into Calculator';
      }
    }, 1500);
  }
}

export function deleteJournalEntry(id) {
  const entries = getJournalEntries();
  const idx = entries.findIndex(item => item.id === id);
  if (idx < 0) return;

  const [removed] = entries.splice(idx, 1);
  if (editingEntryId === id) {
    editingEntryId = null;
    syncJournalFormInputs();
  }

  saveJournalEntries(entries);
  renderBeanSuggestions();
  renderJournalList();

  showToast(`Deleted "${removed.title}"`, {
    actionLabel: 'Undo',
    onAction: () => {
      const current = getJournalEntries();
      const insertAt = Math.min(idx, current.length);
      current.splice(insertAt, 0, removed);
      saveJournalEntries(current);
      renderBeanSuggestions();
      renderJournalList();
      showToast('Brew entry restored ✓', { durationMs: 2200 });
    }
  });
}

// Search, filter & sort handlers (Suggestion 3)
export function setJournalSearch(query) {
  journalFilter.query = String(query || '');
  renderJournalList();
}

export function toggleJournalHighRatingFilter() {
  journalFilter.minRating = journalFilter.minRating === 4 ? 0 : 4;
  const btn = document.getElementById('journal-filter-4plus-btn');
  if (btn) {
    btn.classList.toggle('active', journalFilter.minRating === 4);
    btn.setAttribute('aria-pressed', journalFilter.minRating === 4 ? 'true' : 'false');
  }
  renderJournalList();
}

export function setJournalDrinkFilter(drinkId) {
  journalFilter.drinkId = String(drinkId || 'all');
  renderJournalList();
}

export function setJournalSort(sortMode) {
  journalFilter.sort = String(sortMode || 'newest');
  renderJournalList();
}

export function clearJournalFilters() {
  journalFilter.query = '';
  journalFilter.minRating = 0;
  journalFilter.drinkId = 'all';
  journalFilter.sort = 'newest';

  const searchInput = document.getElementById('journal-search-input');
  if (searchInput) searchInput.value = '';
  const ratingBtn = document.getElementById('journal-filter-4plus-btn');
  if (ratingBtn) {
    ratingBtn.classList.remove('active');
    ratingBtn.setAttribute('aria-pressed', 'false');
  }
  const drinkSelect = document.getElementById('journal-filter-drink');
  if (drinkSelect) drinkSelect.value = 'all';
  const sortSelect = document.getElementById('journal-sort-select');
  if (sortSelect) sortSelect.value = 'newest';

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

function syncDrinkFilterDropdown(entries) {
  const select = document.getElementById('journal-filter-drink');
  if (!select) return;

  const drinksMap = new Map();
  entries.forEach(e => {
    if (e.drinkId && !drinksMap.has(e.drinkId)) {
      drinksMap.set(e.drinkId, e.drinkName || e.drinkId);
    }
  });

  if (journalFilter.drinkId !== 'all' && !drinksMap.has(journalFilter.drinkId)) {
    journalFilter.drinkId = 'all';
  }

  const optionsHtml = ['<option value="all">All Drinks</option>'];
  drinksMap.forEach((name, id) => {
    const selected = journalFilter.drinkId === id ? 'selected' : '';
    optionsHtml.push(`<option value="${escapeHtml(id)}" ${selected}>${escapeHtml(name)}</option>`);
  });
  select.innerHTML = optionsHtml.join('');
}

export function renderJournalList() {
  const container = document.getElementById('journal-entries-list');
  const countBadge = document.getElementById('journal-count-badge');
  const toolbar = document.getElementById('journal-toolbar');
  const filterStatus = document.getElementById('journal-filter-status');
  if (!container) return;

  const allEntries = getJournalEntries();
  if (countBadge) {
    countBadge.textContent = allEntries.length === 1 ? '1 entry' : `${allEntries.length} entries`;
  }

  if (toolbar) {
    toolbar.classList.toggle('hidden', allEntries.length === 0);
  }
  syncDrinkFilterDropdown(allEntries);

  if (!allEntries.length) {
    if (filterStatus) filterStatus.classList.add('hidden');
    container.innerHTML = `
      <p class="note journal-empty">
        No brews logged yet. Dial in your cup above and save your first taste report or recipe.
      </p>
    `;
    return;
  }

  const q = journalFilter.query.trim().toLowerCase();
  let filtered = allEntries.filter(entry => {
    if (journalFilter.minRating > 0 && (entry.rating || 0) < journalFilter.minRating) {
      return false;
    }
    if (journalFilter.drinkId !== 'all' && entry.drinkId !== journalFilter.drinkId) {
      return false;
    }
    if (q) {
      const haystack = [
        entry.title,
        entry.drinkName,
        entry.mokaName,
        entry.beanName,
        entry.grinderName,
        entry.notes
      ].join(' ').toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  if (journalFilter.sort === 'rating') {
    filtered = [...filtered].sort((a, b) => (b.rating || 0) - (a.rating || 0) || b.id - a.id);
  } else if (journalFilter.sort === 'oldest') {
    filtered = [...filtered].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  } else {
    filtered = [...filtered].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  const isFiltered = Boolean(q || journalFilter.minRating > 0 || journalFilter.drinkId !== 'all');
  if (filterStatus) {
    if (isFiltered) {
      filterStatus.textContent = `Showing ${filtered.length} of ${allEntries.length} entries`;
      filterStatus.classList.remove('hidden');
    } else {
      filterStatus.textContent = '';
      filterStatus.classList.add('hidden');
    }
  }

  if (!filtered.length) {
    container.innerHTML = `
      <div class="journal-empty journal-empty-filtered">
        <p class="note">No saved brews match the active filter.</p>
        <button type="button" data-action="clear-filters" class="action-link choice-pill is-accent">
          Clear filters
        </button>
      </div>
    `;
    return;
  }

  container.innerHTML = filtered.map(entry => {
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
      entry.yieldMl !== undefined ? `~${entry.yieldMl} ml yield` : ''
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
    if (entry.brewTimeSec > 0) methodParts.push(`${formatDuration(entry.brewTimeSec)} brew`);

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
          <div class="entry-actions-left">
            <button type="button" data-action="load" data-entry-id="${entry.id}" class="action-link choice-pill is-accent">
              Load into Calculator
            </button>
            <button type="button" data-action="edit" data-entry-id="${entry.id}" class="action-link choice-pill">
              Edit
            </button>
          </div>
          <button type="button" data-action="delete" data-entry-id="${entry.id}" class="action-link entry-delete-btn" title="Delete entry">
            Delete
          </button>
        </div>
      </article>
    `;
  }).join('');
}

// EXPORT / IMPORT JSON (B-03, B-04, B-12, Suggestion 2)
function setJsonModalError(message = '') {
  const errEl = document.getElementById('json-modal-error');
  if (!errEl) return;
  if (message) {
    errEl.textContent = message;
    errEl.classList.remove('hidden');
  } else {
    errEl.textContent = '';
    errEl.classList.add('hidden');
  }
}

export function buildExportPayload() {
  const currentTheme = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    theme: currentTheme,
    state: {
      mokaSize: state.mokaSize,
      drinkId: state.drinkId,
      coffeeG: state.coffeeG,
      waterMl: state.waterMl,
      ratioLocked: state.ratioLocked,
      lockedRatioValue: state.lockedRatioValue,
      waterTempC: state.waterTempC,
      usePaperFilter: state.usePaperFilter
    },
    journalPrefs: loadPrefs(),
    customMokas: getCustomMokasList(),
    customDrinks: getCustomDrinksList(),
    journal: getJournalEntries()
  };
}

export function openJsonModal() {
  setJsonModalError('');
  const textarea = document.getElementById('json-textarea');
  if (textarea) {
    textarea.value = JSON.stringify(buildExportPayload(), null, 2);
  }
  if (onOpenJsonModalCallback) {
    onOpenJsonModalCallback();
  } else {
    const modal = document.getElementById('json-modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }
}

export function closeJsonModal() {
  setJsonModalError('');
  if (onCloseJsonModalCallback) {
    onCloseJsonModalCallback();
  } else {
    const modal = document.getElementById('json-modal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

export async function copyJsonToClipboard() {
  const textarea = document.getElementById('json-textarea');
  const copyBtn = document.getElementById('copy-json-btn');
  if (!textarea) return;

  const setBtnFeedback = (text) => {
    if (!copyBtn) return;
    copyBtn.textContent = text;
    setTimeout(() => {
      if (copyBtn.isConnected) copyBtn.textContent = 'Copy JSON';
    }, 1600);
  };

  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(textarea.value);
    } else {
      textarea.select();
      const ok = document.execCommand('copy');
      if (!ok) throw new Error('execCommand copy returned false');
    }
    setBtnFeedback('Copied ✓');
    showToast('JSON copied to clipboard ✓', { durationMs: 2200 });
  } catch {
    try {
      textarea.select();
      const ok = document.execCommand('copy');
      if (ok) {
        setBtnFeedback('Copied ✓');
        showToast('JSON copied to clipboard ✓', { durationMs: 2200 });
        return;
      }
    } catch {
      // ignore fallback error
    }
    setBtnFeedback('Copy failed');
    showToast('Could not access clipboard. Select and copy manually.', { tone: 'error' });
  }
}

export function downloadJsonBackup() {
  const textarea = document.getElementById('json-textarea');
  const content = textarea && textarea.value.trim()
    ? textarea.value
    : JSON.stringify(buildExportPayload(), null, 2);

  try {
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `mokalab-backup-${dateStamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Downloaded mokalab-backup-${dateStamp}.json ✓`, { durationMs: 2800 });
  } catch {
    showToast('Download failed. Use Copy JSON instead.', { tone: 'error' });
  }
}

export function triggerJsonFileImport() {
  const fileInput = document.getElementById('json-file-input');
  if (fileInput) {
    fileInput.value = '';
    fileInput.click();
  }
}

export async function handleJsonFileSelected(fileList) {
  const file = fileList && fileList[0];
  if (!file) return;
  try {
    const text = await file.text();
    const textarea = document.getElementById('json-textarea');
    if (textarea) textarea.value = text;
    importJsonConfig();
  } catch {
    setJsonModalError('Could not read the selected file.');
  }
}

export function importJsonConfig() {
  setJsonModalError('');
  const textarea = document.getElementById('json-textarea');
  if (!textarea) return;

  let parsed;
  try {
    parsed = JSON.parse(textarea.value);
  } catch {
    setJsonModalError('Invalid JSON syntax. Please check commas, quotes, and brackets.');
    return;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    setJsonModalError('JSON must be an object containing MokaLab configuration.');
    return;
  }

  const hasRecognizedKey = (
    'state' in parsed ||
    'journal' in parsed ||
    'customMokas' in parsed ||
    'customDrinks' in parsed ||
    'journalPrefs' in parsed ||
    'theme' in parsed ||
    'mokaSize' in parsed ||
    'coffeeG' in parsed ||
    'waterMl' in parsed
  );

  if (!hasRecognizedKey) {
    setJsonModalError('Unrecognized JSON structure. Expected MokaLab backup fields (state, journal, customDrinks, customMokas).');
    return;
  }

  // Validate state numbers before mutating anything (B-03)
  const incomingState = parsed.state && typeof parsed.state === 'object'
    ? parsed.state
    : (('mokaSize' in parsed || 'coffeeG' in parsed || 'waterMl' in parsed) ? parsed : null);

  if (incomingState) {
    if (incomingState.coffeeG !== undefined) {
      const c = Number(incomingState.coffeeG);
      if (!Number.isFinite(c) || c <= 0) {
        setJsonModalError('Invalid state: coffeeG must be a positive number.');
        return;
      }
    }
    if (incomingState.waterMl !== undefined) {
      const w = Number(incomingState.waterMl);
      if (!Number.isFinite(w) || w <= 0) {
        setJsonModalError('Invalid state: waterMl must be a positive number.');
        return;
      }
    }
    if (incomingState.waterTempC !== undefined) {
      const t = Number(incomingState.waterTempC);
      if (!Number.isFinite(t) || t < 0 || t > 100) {
        setJsonModalError('Invalid state: waterTempC must be between 0 and 100.');
        return;
      }
    }
  }

  if (parsed.journal !== undefined && !Array.isArray(parsed.journal)) {
    setJsonModalError('Invalid journal field: expected an array of entries.');
    return;
  }

  const notices = [];

  // 1. Restore custom mokas & custom drinks FIRST so state & journal can reference them (B-04)
  if (Array.isArray(parsed.customMokas)) {
    replaceCustomMokas(parsed.customMokas);
  }
  if (Array.isArray(parsed.customDrinks)) {
    replaceCustomDrinks(parsed.customDrinks);
  }

  // 2. Restore theme if provided
  if (parsed.theme === 'light' || parsed.theme === 'dark') {
    localStorage.setItem(THEME_STORAGE_KEY, parsed.theme);
    if (onThemeAppliedCallback) {
      onThemeAppliedCallback(parsed.theme);
    }
  }

  // 3. Restore journal prefs if provided
  if (parsed.journalPrefs && typeof parsed.journalPrefs === 'object') {
    const cleanPrefs = sanitizePrefs(parsed.journalPrefs);
    Object.assign(journalDraft, cleanPrefs);
    savePrefs();
  }

  // 4. Restore active state with safe fallbacks for missing custom moka/drink
  if (incomingState) {
    const requestedMoka = incomingState.mokaSize !== undefined ? String(incomingState.mokaSize) : state.mokaSize;
    const requestedDrink = incomingState.drinkId !== undefined ? String(incomingState.drinkId) : state.drinkId;
    const mokaExists = Boolean(MOKA_SIZES[requestedMoka]);
    const drinkExists = Boolean(DRINKS[requestedDrink]);

    if (!mokaExists) notices.push(`unknown moka "${requestedMoka}" reset to 2 Cups`);
    if (!drinkExists) notices.push(`unknown drink "${requestedDrink}" reset to Espresso`);

    updateState({
      ...incomingState,
      mokaSize: mokaExists ? requestedMoka : '2',
      drinkId: drinkExists ? requestedDrink : 'espresso'
    });

    if (incomingState.waterTempC !== undefined) {
      journalDraft.waterTempC = parseWaterTemp(incomingState.waterTempC, journalDraft.waterTempC);
      savePrefs();
    }
  }

  // 5. Restore & sanitize journal entries
  if (Array.isArray(parsed.journal)) {
    const usedIds = new Set();
    const cleanJournal = parsed.journal
      .map((entry, idx) => sanitizeJournalEntry(entry, idx, usedIds))
      .filter(Boolean);
    saveJournalEntries(cleanJournal);
  }

  editingEntryId = null;
  renderDrinkSelector();
  renderMokaSizeButtons();
  syncInputsToSize(state.mokaSize);
  syncJournalFormInputs();
  renderJournalControls();
  renderBeanSuggestions();
  renderJournalList();
  updateUI();

  closeJsonModal();
  const suffix = notices.length ? ` (${notices.join('; ')})` : '';
  showToast(`Configuration imported ✓${suffix}`, { durationMs: 3600 });
}
