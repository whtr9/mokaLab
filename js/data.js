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

export const CUSTOM_MOKAS_STORAGE_KEY = 'mokalab_custom_mokas_v1';

export const MOKA_SIZES = { ...DEFAULT_MOKA_SIZES };

export function sanitizeCustomMoka(item, fallbackIdx = 0) {
  if (!item || typeof item !== 'object') return null;
  const rawId = String(item.id || item.cups || '').trim();
  if (!rawId || DEFAULT_MOKA_SIZES[rawId]) return null;

  const rawCoffee = Number(item.defaultCoffeeG);
  const rawBoilerMax = Number(item.boilerMaxWaterMl);
  if (!Number.isFinite(rawCoffee) || rawCoffee < 4 || rawCoffee > 65) return null;
  if (!Number.isFinite(rawBoilerMax) || rawBoilerMax < 25 || rawBoilerMax > 550) return null;

  const cleanCoffee = parseFloat(rawCoffee.toFixed(1));
  const cleanBoilerMax = Math.round(rawBoilerMax);
  const minCoffeeG = Number.isFinite(Number(item.minCoffeeG)) && Number(item.minCoffeeG) >= 4
    ? Math.min(cleanCoffee, parseFloat(Number(item.minCoffeeG).toFixed(1)))
    : Math.max(4, parseFloat((cleanCoffee * 0.75).toFixed(1)));
  const maxCoffeeG = Number.isFinite(Number(item.maxCoffeeG)) && Number(item.maxCoffeeG) >= cleanCoffee
    ? Math.min(80, parseFloat(Number(item.maxCoffeeG).toFixed(1)))
    : parseFloat((cleanCoffee * 1.25).toFixed(1));
  const minWaterMl = Number.isFinite(Number(item.minWaterMl)) && Number(item.minWaterMl) >= 15
    ? Math.min(cleanBoilerMax, Math.round(Number(item.minWaterMl)))
    : Math.max(20, Math.round(cleanBoilerMax * 0.45));

  const rawDefaultWater = Number(item.defaultWaterMl);
  const defaultWaterMl = Number.isFinite(rawDefaultWater) && rawDefaultWater > 0
    ? Math.max(minWaterMl, Math.min(cleanBoilerMax, Math.round(rawDefaultWater)))
    : Math.max(minWaterMl, Math.round(cleanBoilerMax * 0.75));

  const name = String(item.name_en || item.name || '').trim() || `Moka ${cleanCoffee}g #${fallbackIdx + 1}`;

  return {
    id: rawId,
    cups: rawId,
    name,
    boilerMaxWaterMl: cleanBoilerMax,
    defaultWaterMl,
    defaultCoffeeG: cleanCoffee,
    minCoffeeG,
    maxCoffeeG,
    minWaterMl,
    isCustom: true
  };
}

export function getCustomMokasList() {
  try {
    const raw = localStorage.getItem(CUSTOM_MOKAS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item, i) => sanitizeCustomMoka(item, i)).filter(Boolean);
  } catch (e) {
    console.error('Error reading custom mokas:', e);
    return [];
  }
}

export function replaceCustomMokas(list) {
  const cleanList = Array.isArray(list)
    ? list.map((item, i) => sanitizeCustomMoka(item, i)).filter(Boolean)
    : [];
  try {
    localStorage.setItem(CUSTOM_MOKAS_STORAGE_KEY, JSON.stringify(cleanList));
  } catch (e) {
    console.error('Error saving custom mokas:', e);
  }
  loadCustomMokasIntoCatalog();
  return cleanList;
}

export function loadCustomMokasIntoCatalog() {
  Object.keys(MOKA_SIZES).forEach(k => delete MOKA_SIZES[k]);
  Object.assign(MOKA_SIZES, DEFAULT_MOKA_SIZES);

  const customList = getCustomMokasList();
  customList.forEach(item => {
    MOKA_SIZES[item.id] = { ...item };
  });
}

export function saveCustomMokaToCatalog(name, coffeeG, boilerMaxWaterMl, customDefaultWaterMl = null) {
  const id = 'custom_' + Date.now();
  const cleanCoffee = Math.max(4, Math.min(65, parseFloat(Number(coffeeG).toFixed(1))));
  const cleanWater = Math.max(25, Math.min(550, Math.round(Number(boilerMaxWaterMl))));

  const minCoffeeG = Math.max(4, parseFloat((cleanCoffee * 0.75).toFixed(1)));
  const maxCoffeeG = parseFloat((cleanCoffee * 1.25).toFixed(1));
  const minWaterMl = Math.max(20, Math.round(cleanWater * 0.45));

  const parsedDefaultWater = customDefaultWaterMl === null || customDefaultWaterMl === ''
    ? NaN
    : Number(customDefaultWaterMl);
  const defaultWaterMl = Number.isFinite(parsedDefaultWater) && parsedDefaultWater > 0
    ? Math.max(minWaterMl, Math.min(cleanWater, Math.round(parsedDefaultWater)))
    : Math.max(minWaterMl, Math.round(cleanWater * 0.75));

  const finalName = String(name || '').trim() || `Moka ${cleanCoffee}g`;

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

  const list = getCustomMokasList();
  list.push(newMoka);
  replaceCustomMokas(list);
  return newMoka;
}

export function restoreCustomMokaToCatalog(mokaObj) {
  const clean = sanitizeCustomMoka(mokaObj);
  if (!clean) return null;
  const list = getCustomMokasList().filter(item => item.id !== clean.id);
  list.push(clean);
  replaceCustomMokas(list);
  return clean;
}

export function deleteCustomMokaFromCatalog(id) {
  const list = getCustomMokasList();
  const removed = list.find(item => item.id === id) || null;
  replaceCustomMokas(list.filter(item => item.id !== id));
  return removed;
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

export const CUSTOM_DRINKS_STORAGE_KEY = 'mokalab_custom_drinks_v1';

export const DRINKS = { ...DEFAULT_DRINKS };

export function sanitizeCustomDrink(item, fallbackIdx = 0) {
  if (!item || typeof item !== 'object') return null;
  const rawId = String(item.id || '').trim();
  if (!rawId || DEFAULT_DRINKS[rawId]) return null;

  const rawC = Number(item.coffeeRatio);
  const c = Number.isFinite(rawC) && rawC > 0 ? Math.min(10, Math.max(0.1, parseFloat(rawC.toFixed(2)))) : 1;
  const rawW = Number(item.waterRatio);
  const w = Number.isFinite(rawW) && rawW >= 0 ? Math.min(10, parseFloat(rawW.toFixed(2))) : 0;
  const rawM = Number(item.milkRatio);
  const m = Number.isFinite(rawM) && rawM >= 0 ? Math.min(10, parseFloat(rawM.toFixed(2))) : 0;
  const rawF = Number(item.foamRatio);
  const f = Number.isFinite(rawF) && rawF >= 0 ? Math.min(10, parseFloat(rawF.toFixed(2))) : 0;

  let modifierType = 'none';
  if (m > 0) modifierType = 'milk';
  else if (w > 0) modifierType = 'water';

  return {
    id: rawId,
    name: String(item.name_en || item.name || '').trim() || `Custom Drink #${fallbackIdx + 1}`,
    shortDesc: String(item.shortDesc_en || item.shortDesc || ''),
    coffeeRatio: c,
    waterRatio: w,
    milkRatio: m,
    foamRatio: f,
    modifierType,
    modifierRatio: (w + m) / c,
    customFeature: String(item.customFeature || '').trim(),
    isCustom: true
  };
}

export function getCustomDrinksList() {
  try {
    const raw = localStorage.getItem(CUSTOM_DRINKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item, i) => sanitizeCustomDrink(item, i)).filter(Boolean);
  } catch (e) {
    console.error('Error reading custom drinks:', e);
    return [];
  }
}

export function replaceCustomDrinks(list) {
  const cleanList = Array.isArray(list)
    ? list.map((item, i) => sanitizeCustomDrink(item, i)).filter(Boolean)
    : [];
  try {
    localStorage.setItem(CUSTOM_DRINKS_STORAGE_KEY, JSON.stringify(cleanList));
  } catch (e) {
    console.error('Error saving custom drinks:', e);
  }
  loadCustomDrinksIntoCatalog();
  return cleanList;
}

export function loadCustomDrinksIntoCatalog() {
  Object.keys(DRINKS).forEach(k => delete DRINKS[k]);
  Object.assign(DRINKS, DEFAULT_DRINKS);

  const customList = getCustomDrinksList();
  customList.forEach(item => {
    DRINKS[item.id] = { ...item };
  });
}

export function saveCustomDrinkToCatalog({ id, name, coffeeRatio, waterRatio, milkRatio, foamRatio, customFeature }) {
  const drinkId = id || ('custom_drink_' + Date.now());
  const c = Math.max(0.1, Math.min(10, parseFloat(Number(coffeeRatio).toFixed(2)) || 1));
  const w = Math.max(0, Math.min(10, parseFloat(Number(waterRatio).toFixed(2)) || 0));
  const m = Math.max(0, Math.min(10, parseFloat(Number(milkRatio).toFixed(2)) || 0));
  const f = Math.max(0, Math.min(10, parseFloat(Number(foamRatio).toFixed(2)) || 0));
  const feature = String(customFeature || '').trim();
  const finalName = String(name || '').trim() || 'Custom Drink';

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

  const list = getCustomDrinksList();
  const existingIdx = list.findIndex(item => item.id === drinkId);
  if (existingIdx >= 0) {
    list[existingIdx] = newDrink;
  } else {
    list.push(newDrink);
  }
  replaceCustomDrinks(list);
  return newDrink;
}

export function restoreCustomDrinkToCatalog(drinkObj) {
  const clean = sanitizeCustomDrink(drinkObj);
  if (!clean) return null;
  const list = getCustomDrinksList().filter(item => item.id !== clean.id);
  list.push(clean);
  replaceCustomDrinks(list);
  return clean;
}

export function deleteCustomDrinkFromCatalog(id) {
  const list = getCustomDrinksList();
  const removed = list.find(item => item.id === id) || null;
  replaceCustomDrinks(list.filter(item => item.id !== id));
  return removed;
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

export const DIAL_IN_TIPS = {
  sour: 'Dial-in tip: Under-extracted — try 1–2 clicks finer, hotter starting water (75–90°C), or slightly more boiler water.',
  balanced: 'Dial-in tip: Sweet spot reached — save this brew to lock in your grind, temperature, and dosage.',
  bitter: 'Dial-in tip: Over-extracted — try 1–2 clicks coarser, lower stove heat, cooler starting water (65°C), or cut heat earlier before sputtering.',
  watery: 'Dial-in tip: Weak body — increase coffee dose toward basket max, reduce boiler water for a tighter ratio, or grind slightly finer.',
  intense: 'Dial-in tip: Very concentrated — increase boiler water (up to the valve), slightly reduce coffee dose, or dilute with hot water/milk.'
};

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
