// Player data, kept in this browser only.
import { LIMITS } from './logic.js';

const KEY = 'lcth-tracker';

export const defaults = () => ({
  version: 1,
  shelves: { fridges: 1, cupboards: 2, smallCup: true, mediumCups: 1, largeCups: 0, teapots: 1, ice: true, placed: [] },
  mood: 'heart',
  list: {},        // drink id -> cups
  choices: {},     // group -> ingredient id
  prices: {},      // drink id -> "very happy" price seen by the player
  costs: {},       // ingredient id -> dollars per use
  stock: {},       // ingredient id -> pieces owned
  storage: {},     // ingredient id -> 'both' | 'fridge'
  deals: [],       // Penguin Store purchases
  yields: [],      // harvests and drying / roasting batches
  penguin: { claimed: {}, bought: {}, freeReset: null },
});

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Fits unknown JSON to the expected shape; anything malformed is dropped. */
export function normalize(raw) {
  const base = defaults();
  if (!isObject(raw)) return base;
  const out = { ...base };
  if (isObject(raw.shelves)) {
    const s = raw.shelves;
    for (const [k, [lo, hi]] of Object.entries(LIMITS)) {
      if (Number.isFinite(s[k])) out.shelves[k] = Math.min(hi, Math.max(lo, Math.round(s[k])));
    }
    for (const k of ['smallCup', 'ice']) if (typeof s[k] === 'boolean') out.shelves[k] = s[k];
    if (Array.isArray(s.placed)) out.shelves.placed = [...new Set(s.placed.filter((x) => typeof x === 'string'))];
  }
  if (typeof raw.mood === 'string') out.mood = raw.mood;
  for (const k of ['list', 'prices', 'costs', 'stock']) {
    if (isObject(raw[k])) out[k] = Object.fromEntries(Object.entries(raw[k]).filter(([, v]) => Number.isFinite(v) && v >= 0));
  }
  for (const k of ['choices', 'storage']) {
    if (isObject(raw[k])) out[k] = Object.fromEntries(Object.entries(raw[k]).filter(([, v]) => typeof v === 'string'));
  }
  if (Array.isArray(raw.deals)) out.deals = raw.deals.filter((d) => isObject(d) && d.qty > 0 && d.price >= 0 && typeof d.item === 'string');
  if (Array.isArray(raw.yields)) out.yields = raw.yields.filter((y) => isObject(y) && y.input > 0 && y.output >= 0 && typeof y.key === 'string');
  if (isObject(raw.penguin)) {
    out.penguin = {
      claimed: isObject(raw.penguin.claimed) ? raw.penguin.claimed : {},
      bought: isObject(raw.penguin.bought) ? raw.penguin.bought : {},
      freeReset: Number.isFinite(raw.penguin.freeReset) ? raw.penguin.freeReset : null,
    };
  }
  return out;
}

export function createStore(storage = globalThis.localStorage) {
  let state;
  try { state = normalize(JSON.parse(storage.getItem(KEY))); } catch { state = defaults(); }
  const listeners = new Set();
  let queued = false;
  const store = {
    saveFailed: false,
    get: () => state,
    /** Shallow-merges a patch, or the result of patch(state). */
    set(patch) {
      state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
      try { storage.setItem(KEY, JSON.stringify(state)); store.saveFailed = false; } catch { store.saveFailed = true; }
      // Redraw after the browser has moved focus, so tabbing between fields works.
      if (!queued) {
        queued = true;
        setTimeout(() => { queued = false; listeners.forEach((fn) => fn(state)); }, 0);
      }
    },
    setShelves: (patch) => store.set((s) => ({ shelves: { ...s.shelves, ...patch } })),
    togglePlaced: (id) => store.set((s) => {
      const placed = s.shelves.placed.includes(id) ? s.shelves.placed.filter((x) => x !== id) : [...s.shelves.placed, id];
      return { shelves: { ...s.shelves, placed } };
    }),
    setListed: (id, n) => store.set((s) => {
      const list = { ...s.list };
      if (n > 0) list[id] = Math.min(999, n); else delete list[id];
      return { list };
    }),
    /** Sets or clears one entry of a lookup such as costs or stock. */
    setEntry: (field, id, value) => store.set((s) => {
      const next = { ...s[field] };
      if (value === null || value === undefined || Number.isNaN(value)) delete next[id]; else next[id] = value;
      return { [field]: next };
    }),
    replace: (raw) => store.set(normalize(raw)),
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
  return store;
}
