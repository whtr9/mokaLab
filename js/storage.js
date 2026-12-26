import { MOKA_SIZES } from './data.js?v=4.5';
import { state, updateState } from './state.js?v=4.5';
import { renderDrinkSelector, renderMokaSizeButtons, syncSlidersToSize, updateUI } from './ui.js?v=4.5';

const STORAGE_KEY = 'mokalab_aero_presets';

export function getSavedPresets() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  } catch {
    return [];
  }
}

export function openSavePresetModal() {
  document.getElementById('save-modal').classList.remove('hidden');
  document.getElementById('save-modal').classList.add('flex');
}

export function closeSavePresetModal() {
  document.getElementById('save-modal').classList.add('hidden');
  document.getElementById('save-modal').classList.remove('flex');
}

export function confirmSavePreset() {
  const nameInput = document.getElementById('preset-name-input');
  const name = nameInput.value.trim() || `Рецепт ${state.coffeeG}г / ${state.waterMl}мл`;
  const presets = getSavedPresets();
  presets.push({ ...state, name, id: Date.now() });
  localStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
  nameInput.value = '';
  closeSavePresetModal();
  renderSavedPresetsBar();
}

export function loadPreset(id) {
  const presets = getSavedPresets();
  const found = presets.find(p => p.id === id);
  if (!found) return;
  updateState(found);
  const filterCb = document.getElementById('paper-filter-checkbox');
  if (filterCb) filterCb.checked = !!state.usePaperFilter;
  renderDrinkSelector();
  renderMokaSizeButtons();
  syncSlidersToSize(state.mokaSize);
  updateUI();
}

export function deletePreset(id) {
  const presets = getSavedPresets().filter(p => p.id !== id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
  renderSavedPresetsBar();
}

export function renderSavedPresetsBar() {
  const bar = document.getElementById('saved-presets-bar');
  const presets = getSavedPresets();
  if (!presets.length) {
    bar.classList.add('hidden');
    return;
  }
  bar.classList.remove('hidden');
  bar.innerHTML = `
    <div class="presets-strip">
      <span class="meta-label">Мои рецепты:</span>
      ${presets.map(p => `
        <span class="preset-item">
          <button onclick="loadPreset(${p.id})" class="preset-load-btn">${p.name}</button>
          <button onclick="deletePreset(${p.id})" class="preset-delete-btn">×</button>
        </span>
      `).join('')}
    </div>
  `;
}

// ЭКСПОРТ / ИМПОРТ JSON
export function openJsonModal() {
  document.getElementById('json-textarea').value = JSON.stringify(state, null, 2);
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
  navigator.clipboard ? navigator.clipboard.writeText(textarea.value) : document.execCommand('copy');
}

export function importJsonConfig() {
  try {
    const parsed = JSON.parse(document.getElementById('json-textarea').value);
    if (parsed && parsed.mokaSize && MOKA_SIZES[parsed.mokaSize]) {
      updateState(parsed);
      const filterCb = document.getElementById('paper-filter-checkbox');
      if (filterCb) filterCb.checked = !!state.usePaperFilter;
      renderDrinkSelector();
      renderMokaSizeButtons();
      syncSlidersToSize(state.mokaSize);
      updateUI();
      closeJsonModal();
    }
  } catch (e) {
    alert('Некорректный формат JSON');
  }
}
