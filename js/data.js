// 1. DEFAULT MOKA POT PROFILES (2 and 3 cups)
export const DEFAULT_MOKA_SIZES = {
  '2': {
    id: '2',
    cups: '2',
    name: '2 Cups',
    boilerMaxWaterMl: 100,
    defaultWaterMl: 70,
    defaultCoffeeG: 12.0,
    minCoffeeG: 9.0,
    maxCoffeeG: 15.0,
    minWaterMl: 35,
    isCustom: false
  },
  '3': {
    id: '3',
    cups: '3',
    name: '3 Cups',
    boilerMaxWaterMl: 150,
    defaultWaterMl: 105,
    defaultCoffeeG: 17.0,
    minCoffeeG: 13.0,
    maxCoffeeG: 20.0,
    minWaterMl: 55,
    isCustom: false
  }
};

const CUSTOM_MOKAS_STORAGE_KEY = 'mokalab_custom_mokas_v1';

export const MOKA_SIZES = { ...DEFAULT_MOKA_SIZES };

export function loadCustomMokasIntoCatalog() {
  Object.keys(MOKA_SIZES).forEach(k => delete MOKA_SIZES[k]);
  Object.assign(MOKA_SIZES, DEFAULT_MOKA_SIZES);

  try {
    const raw = localStorage.getItem(CUSTOM_MOKAS_STORAGE_KEY);
    if (!raw) return;
    const customList = JSON.parse(raw);
    if (Array.isArray(customList)) {
      customList.forEach(item => {
        MOKA_SIZES[item.id] = {
          ...item,
          name: item.name_en || item.name
        };
      });
    }
  } catch (e) {
    console.error('Error reading custom mokas:', e);
  }
}

export function saveCustomMokaToCatalog(name, coffeeG, boilerMaxWaterMl) {
  const id = 'custom_' + Date.now();
  const cleanCoffee = parseFloat(Number(coffeeG).toFixed(1));
  const cleanWater = Math.round(Number(boilerMaxWaterMl));

  const defaultWaterMl = cleanWater;
  const minCoffeeG = Math.max(4, parseFloat((cleanCoffee * 0.75).toFixed(1)));
  const maxCoffeeG = parseFloat((cleanCoffee * 1.25).toFixed(1));
  const minWaterMl = Math.max(20, Math.round(cleanWater * 0.45));

  const finalName = name.trim() || `Moka ${cleanCoffee}g`;

  const newMoka = {
    id,
    cups: id,
    name: finalName,
    boilerMaxWaterMl: cleanWater,
    defaultWaterMl,
    defaultCoffeeG: cleanCoffee,
    minCoffeeG,
    maxCoffeeG,
    minWaterMl,
    isCustom: true
  };

  try {
    const raw = localStorage.getItem(CUSTOM_MOKAS_STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    list.push(newMoka);
    localStorage.setItem(CUSTOM_MOKAS_STORAGE_KEY, JSON.stringify(list));
  } catch (e) {
    console.error('Error saving custom moka:', e);
  }

  loadCustomMokasIntoCatalog();
  return newMoka;
}

export function deleteCustomMokaFromCatalog(id) {
  try {
    const raw = localStorage.getItem(CUSTOM_MOKAS_STORAGE_KEY);
    if (!raw) return;
    const list = JSON.parse(raw).filter(item => item.id !== id);
    localStorage.setItem(CUSTOM_MOKAS_STORAGE_KEY, JSON.stringify(list));
  } catch (e) {
    console.error('Error deleting custom moka:', e);
  }
  loadCustomMokasIntoCatalog();
}

loadCustomMokasIntoCatalog();

// 2. COFFEE DRINK MATRIX
export const DEFAULT_DRINKS = {
  espresso: {
    id: 'espresso',
    name: 'Espresso (Moka)',
    shortDesc: 'Pure concentrate',
    coffeeRatio: 1,
    waterRatio: 0,
    milkRatio: 0,
    foamRatio: 0,
    modifierType: 'none',
    modifierRatio: 0,
    customFeature: '',
    isCustom: false
  },
  flatwhite: {
    id: 'flatwhite',
    name: 'Flat White',
    shortDesc: 'Milk 1:2 + microfoam',
    coffeeRatio: 1,
    waterRatio: 0,
    milkRatio: 2.0,
    foamRatio: 0.25,
    modifierType: 'milk',
    modifierRatio: 2.0,
    customFeature: '',
    isCustom: false
  },
  cappuccino: {
    id: 'cappuccino',
    name: 'Cappuccino',
    shortDesc: 'Milk 1:2 + rich foam',
    coffeeRatio: 1,
    waterRatio: 0,
    milkRatio: 2.0,
    foamRatio: 1.0,
    modifierType: 'milk',
    modifierRatio: 2.0,
    customFeature: '',
    isCustom: false
  },
  cortado: {
    id: 'cortado',
    name: 'Cortado',
    shortDesc: '1:1 coffee & milk balance',
    coffeeRatio: 1,
    waterRatio: 0,
    milkRatio: 1.0,
    foamRatio: 0.15,
    modifierType: 'milk',
    modifierRatio: 1.0,
    customFeature: '',
    isCustom: false
  },
  americano: {
    id: 'americano',
    name: 'Americano',
    shortDesc: 'Hot water 1:2',
    coffeeRatio: 1,
    waterRatio: 2.0,
    milkRatio: 0,
    foamRatio: 0,
    modifierType: 'water',
    modifierRatio: 2.0,
    customFeature: '',
    isCustom: false
  }
};

const CUSTOM_DRINKS_STORAGE_KEY = 'mokalab_custom_drinks_v1';

export const DRINKS = { ...DEFAULT_DRINKS };

export function loadCustomDrinksIntoCatalog() {
  Object.keys(DRINKS).forEach(k => delete DRINKS[k]);
  Object.assign(DRINKS, DEFAULT_DRINKS);

  try {
    const raw = localStorage.getItem(CUSTOM_DRINKS_STORAGE_KEY);
    if (!raw) return;
    const customList = JSON.parse(raw);
    if (Array.isArray(customList)) {
      customList.forEach(item => {
        DRINKS[item.id] = {
          ...item,
          name: item.name_en || item.name,
          shortDesc: item.shortDesc_en || item.shortDesc || ''
        };
      });
    }
  } catch (e) {
    console.error('Error reading custom drinks:', e);
  }
}

export function saveCustomDrinkToCatalog({ id, name, coffeeRatio, waterRatio, milkRatio, foamRatio, customFeature }) {
  const drinkId = id || ('custom_drink_' + Date.now());
  const c = Math.max(0.1, parseFloat(Number(coffeeRatio).toFixed(2)) || 1);
  const w = Math.max(0, parseFloat(Number(waterRatio).toFixed(2)) || 0);
  const m = Math.max(0, parseFloat(Number(milkRatio).toFixed(2)) || 0);
  const f = Math.max(0, parseFloat(Number(foamRatio).toFixed(2)) || 0);
  const feature = (customFeature || '').trim();
  const finalName = (name || '').trim() || 'Custom Drink';

  let modifierType = 'none';
  if (m > 0) modifierType = 'milk';
  else if (w > 0) modifierType = 'water';

  const newDrink = {
    id: drinkId,
    name: finalName,
    shortDesc: '',
    coffeeRatio: c,
    waterRatio: w,
    milkRatio: m,
    foamRatio: f,
    modifierType,
    modifierRatio: (w + m) / c,
    customFeature: feature,
    isCustom: true
  };

  try {
    const raw = localStorage.getItem(CUSTOM_DRINKS_STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const existingIdx = list.findIndex(item => item.id === drinkId);
    if (existingIdx >= 0) {
      list[existingIdx] = newDrink;
    } else {
      list.push(newDrink);
    }
    localStorage.setItem(CUSTOM_DRINKS_STORAGE_KEY, JSON.stringify(list));
  } catch (e) {
    console.error('Error saving custom drink:', e);
  }

  loadCustomDrinksIntoCatalog();
  return newDrink;
}

export function deleteCustomDrinkFromCatalog(id) {
  try {
    const raw = localStorage.getItem(CUSTOM_DRINKS_STORAGE_KEY);
    if (!raw) return;
    const list = JSON.parse(raw).filter(item => item.id !== id);
    localStorage.setItem(CUSTOM_DRINKS_STORAGE_KEY, JSON.stringify(list));
  } catch (e) {
    console.error('Error deleting custom drink:', e);
  }
  loadCustomDrinksIntoCatalog();
}

loadCustomDrinksIntoCatalog();

// 3. JOURNAL OPTIONS
export const TASTE_BALANCE_OPTIONS = [
  { id: 'sour', label: 'Sour / Under-extracted' },
  { id: 'balanced', label: 'Balanced / Sweet' },
  { id: 'bitter', label: 'Bitter / Over-extracted' },
  { id: 'watery', label: 'Watery' },
  { id: 'intense', label: 'Too Intense' }
];

export const CUP_TAG_OPTIONS = [
  { id: 'sweet', label: 'Sweet' },
  { id: 'chocolate_nutty', label: 'Chocolate / Nutty' },
  { id: 'fruity_bright', label: 'Fruity / Bright' },
  { id: 'smooth', label: 'Smooth' },
  { id: 'astringent', label: 'Burnt / Astringent' },
  { id: 'rich_body', label: 'Rich Body' }
];

export const STOVE_HEAT_OPTIONS = [
  { id: 'low', label: 'Low' },
  { id: 'med_low', label: 'Med-Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' }
];

export const ROAST_OPTIONS = [
  { id: 'light', label: 'Light' },
  { id: 'medium', label: 'Medium' },
  { id: 'dark', label: 'Dark' }
];

export const WATER_TEMP_PRESETS = [
  { temp: 20, label: '20° Cold' },
  { temp: 65, label: '65° Warm' },
  { temp: 75, label: '75° Hot' },
  { temp: 90, label: '90°' },
  { temp: 100, label: '100° Boiling' }
];
