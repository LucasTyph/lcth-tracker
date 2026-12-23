// Game rules. Pure functions only: no DOM, no storage, so node can test them.

export const SLOTS_PER_SHELF = 12;
export const SMALL_CUP_SLOTS = 2;
export const LIMITS = { fridges: [0, 2], cupboards: [2, 4], mediumCups: [0, 5], largeCups: [0, 72], teapots: [0, 4] };

export const MOODS = [
  { id: 'heart', label: 'Very happy (heart)', ratio: 1.1 },
  { id: 'happy', label: 'Happy', ratio: 1 },
  { id: 'rain', label: 'Gloomy', ratio: 0.9 },
  { id: 'broken', label: 'Broken heart', ratio: 0.6 },
  { id: 'wrong', label: 'Wrong order', ratio: 0.55 },
];
const RATIO = Object.fromEntries(MOODS.map((m) => [m.id, m.ratio]));

export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export function indexData(data) {
  const ing = new Map(data.ingredients.map((i) => [i.id, i]));
  const drink = new Map(data.drinks.map((d) => [d.id, d]));
  const madeBy = new Map();
  for (const p of data.processing) if (!madeBy.has(p.output)) madeBy.set(p.output, p);
  const grownFrom = new Map(data.seeds.filter((s) => s.output).map((s) => [s.output, s]));
  return { ...data, ing, drink, madeBy, grownFrom, process: new Map(data.processing.map((p) => [p.id, p])) };
}

export const isCold = (drink) => drink.recipe.includes('ice');

// ------------------------------------------------------------------- shelves

/** Where an ingredient may go: 'both', 'fridge' or 'none'. */
export function storageOf(ing, overrides = {}) {
  if (overrides[ing.id]) return overrides[ing.id];
  if (ing.cupboard) return 'both';
  return ing.fridge ? 'fridge' : 'none';
}

export function capacity({ fridges, cupboards }) {
  const fridge = fridges * SLOTS_PER_SHELF;
  const cupboard = cupboards * SLOTS_PER_SHELF;
  return { fridge, cupboard, total: fridge + cupboard };
}

/**
 * Puts cups, teapots and ingredients into slots. Fridge-only items take fridge
 * slots first; everything else fills cupboards, then leftover fridge slots.
 */
export function arrange(shelves, ix, overrides = {}) {
  const cap = capacity(shelves);
  const flexible = [];
  if (shelves.smallCup) for (let i = 0; i < SMALL_CUP_SLOTS; i++) flexible.push({ kind: 'cup', id: 'smallCup', name: 'Small cup' });
  for (let i = 0; i < shelves.mediumCups; i++) flexible.push({ kind: 'cup', id: 'mediumCups', name: 'Medium cup' });
  for (let i = 0; i < shelves.largeCups; i++) flexible.push({ kind: 'cup', id: 'largeCups', name: 'Large cup' });
  for (let i = 0; i < shelves.teapots; i++) flexible.push({ kind: 'water', id: 'teapots', name: 'Hot Water' });

  const cold = [];
  for (const id of shelves.placed) {
    const ing = ix.ing.get(id);
    if (!ing) continue;
    const slot = { kind: 'ingredient', id, name: ing.name, category: ing.category };
    (storageOf(ing, overrides) === 'fridge' ? cold : flexible).push(slot);
  }

  const fridge = cold.slice(0, cap.fridge);
  const cupboard = flexible.slice(0, cap.cupboard);
  const spill = flexible.slice(cap.cupboard);
  const room = cap.fridge - fridge.length;
  fridge.push(...spill.slice(0, room));
  const homeless = [...cold.slice(cap.fridge), ...spill.slice(room)];

  const chunk = (slots, count) =>
    Array.from({ length: count }, (_, i) =>
      Array.from({ length: SLOTS_PER_SHELF }, (_, j) => slots[i * SLOTS_PER_SHELF + j] ?? null));
  const used = cold.length + flexible.length;
  return {
    cap,
    used,
    free: cap.total - used,
    fridgeOnly: cold.length,
    fridgeOverflow: Math.max(0, cold.length - cap.fridge),
    homeless,
    fits: homeless.length === 0,
    fridges: chunk(fridge, shelves.fridges),
    cupboards: chunk(cupboard, shelves.cupboards),
  };
}

export function hasIngredient(shelves) {
  const placed = new Set(shelves.placed);
  return (id) => (id === 'ice' ? shelves.ice : id === 'hot-water' ? shelves.teapots > 0 : placed.has(id));
}

// ------------------------------------------------------------------- recipes

/**
 * Picks a concrete ingredient for every recipe slot. Group slots ("@fruit")
 * take the first option, by `rank`, that this drink does not use already, so
 * Mint-Mint Tea needs two different mints.
 */
export function resolveRecipe(drink, ix, has, rank = () => 0) {
  if (!drink.recipe.length || drink.incomplete) return null;
  const fixed = drink.recipe.filter((r) => !r.startsWith('@'));
  const used = new Set(fixed);
  const uses = [];
  const missing = [];
  let any = 0;
  for (const r of drink.recipe) {
    if (r === '@any') { any += 1; continue; }
    if (!r.startsWith('@')) {
      uses.push(r);
      if (!has(r)) missing.push([r]);
      continue;
    }
    const options = ix.groups[r.slice(1)].filter((o) => !used.has(o));
    const pick = options.filter(has).sort((a, b) => rank(a) - rank(b))[0];
    if (pick) { used.add(pick); uses.push(pick); } else missing.push(options);
  }
  return { uses, missing, any };
}

// --------------------------------------------------------------------- money

/** Average pieces out per piece in, from the player's own log. */
export function averageYield(entries, key) {
  let input = 0, output = 0;
  for (const e of entries) if (e.key === key) { input += e.input; output += e.output; }
  return input > 0 && output > 0 ? output / input : null;
}

/**
 * Cost of one use, as { dollars, hearts, items, basis }. Order of preference:
 * the player's own number, the sheet's standard cost, the player's Penguin
 * Store average, then seed price / harvest and raw cost / drying yield.
 */
export function unitCost(id, ix, saved = {}, depth = 0) {
  const { costs = {}, deals = [], yields = [] } = saved;
  const ing = ix.ing.get(id);
  if (Number.isFinite(costs[id])) return { dollars: costs[id], hearts: 0, items: 0, basis: 'yours' };
  if (ing?.unit === 'dollar' && ing.cost != null) return { dollars: ing.cost, hearts: 0, items: 0, basis: 'standard' };
  if (ing?.unit === 'heart' && ing.cost != null) return { dollars: 0, hearts: ing.cost, items: 0, basis: 'standard' };
  const deal = dealAverage(deals, id);
  if (deal != null) return { dollars: deal, hearts: 0, items: 0, basis: 'penguin' };
  if (depth < 6) {
    const seed = ix.grownFrom.get(id);
    const harvest = seed && averageYield(yields, `seed:${seed.id}`);
    if (harvest && seed.cost != null) {
      const each = seed.cost / harvest;
      return seed.currency === 'heart'
        ? { dollars: 0, hearts: each, items: 0, basis: 'garden' }
        : { dollars: each, hearts: 0, items: 0, basis: 'garden' };
    }
    const step = ix.madeBy.get(id);
    const factor = step && averageYield(yields, step.id);
    if (factor) {
      const raw = unitCost(step.input, ix, saved, depth + 1);
      if (!raw.items) return { dollars: raw.dollars / factor, hearts: raw.hearts / factor, items: 0, basis: 'garden' };
    }
  }
  return { dollars: 0, hearts: 0, items: 1, basis: 'item' };
}

/** Average dollars per piece over logged Penguin Store deals. */
export function dealAverage(deals, id) {
  let qty = 0, paid = 0;
  for (const d of deals) if (d.item === id && d.currency !== 'heart' && d.currency !== 'other') { qty += d.qty; paid += d.price; }
  return qty > 0 ? paid / qty : null;
}

export function recipeCost(uses, ix, saved) {
  const total = { dollars: 0, hearts: 0, items: [] };
  for (const id of uses) {
    const c = unitCost(id, ix, saved);
    total.dollars += c.dollars;
    total.hearts += c.hearts;
    if (c.items) total.items.push(id);
  }
  total.dollars = round2(total.dollars);
  total.hearts = round2(total.hearts);
  return total;
}

/** Selling price for a mood: { value, estimated } or null when unknown. */
export function sellPrice(drink, mood = 'heart', myPrices = {}) {
  const mine = myPrices[drink.id];
  if (Number.isFinite(mine)) {
    return { value: round2((mine / RATIO.heart) * RATIO[mood]), estimated: mood !== 'heart', mine: true };
  }
  if (drink.price[mood] != null) return { value: drink.price[mood], estimated: false };
  if (drink.price.heart == null) return null;
  return { value: round2((drink.price.heart / RATIO.heart) * RATIO[mood]), estimated: true };
}

// ----------------------------------------------------------- what can be made

const costRank = (ix, saved) => (id) => {
  const c = unitCost(id, ix, saved);
  return c.dollars + c.hearts * 10 + c.items * 5;
};

function priced(drink, uses, ix, saved, mood) {
  const cost = recipeCost(uses, ix, saved);
  const price = sellPrice(drink, mood, saved.prices);
  const profit = price ? round2(price.value - cost.dollars) : null;
  return { drink, uses, cost, price, profit, partial: cost.items.length > 0 || cost.hearts > 0 };
}

/** Every drink customers can order with these shelves. */
export function makeableDrinks(ix, shelves, saved = {}, mood = 'heart') {
  const has = hasIngredient(shelves);
  const rank = costRank(ix, saved);
  const out = [];
  for (const drink of ix.drinks) {
    if (drink.removed) continue;
    const r = resolveRecipe(drink, ix, has, rank);
    if (!r) continue;
    // Customers may ask for Water even with no teapot on the shelves.
    const orderOnly = drink.id === 'water' && r.missing.length > 0;
    if (r.missing.length && !orderOnly) continue;
    if (r.any && shelves.placed.length < r.any) continue;
    out.push({ ...priced(drink, r.uses, ix, saved, mood), any: r.any, orderOnly });
  }
  return out;
}

/** Ingredients that would each add the most drinks to the current shelves. */
export function bestAdditions(ix, shelves, saved = {}, mood = 'heart') {
  const has = hasIngredient(shelves);
  const gains = new Map();
  for (const drink of ix.drinks) {
    if (drink.removed) continue;
    const r = resolveRecipe(drink, ix, has);
    if (!r || r.any || r.missing.length !== 1) continue;
    for (const id of r.missing[0]) {
      if (!gains.has(id)) gains.set(id, []);
      gains.get(id).push(drink);
    }
  }
  return [...gains].map(([id, drinks]) => {
    const prices = drinks.map((d) => sellPrice(d, mood, saved.prices)?.value).filter((v) => v != null);
    return { id, drinks, avgPrice: prices.length ? prices.reduce((a, b) => a + b, 0) / prices.length : null };
  }).sort((a, b) => b.drinks.length - a.drinks.length || (b.avgPrice ?? 0) - (a.avgPrice ?? 0));
}

// ------------------------------------------------------------- shopping list

/** Group slots used by the listed drinks, e.g. { peppermints: 2 }. */
export function groupsNeeded(ix, items) {
  const need = {};
  for (const id of Object.keys(items)) {
    const count = {};
    for (const r of ix.drink.get(id)?.recipe ?? []) if (r.startsWith('@') && r !== '@any') count[r.slice(1)] = (count[r.slice(1)] ?? 0) + 1;
    for (const [g, n] of Object.entries(count)) need[g] = Math.max(need[g] ?? 0, n);
  }
  return need;
}

/**
 * Ingredients for the listed drinks. A group slot prefers the player's choice,
 * then something the list needs anyway, then something on the shelves, then
 * the cheapest option.
 */
export function shoppingList(ix, items, { choices = {}, shelves = null, saved = {} } = {}) {
  const listed = Object.entries(items).filter(([id, n]) => n > 0 && ix.drink.has(id));
  const wanted = new Set(listed.flatMap(([id]) => ix.drink.get(id).recipe.filter((r) => !r.startsWith('@'))));
  const onShelf = shelves ? hasIngredient(shelves) : () => false;
  const cheap = costRank(ix, saved);
  const chosen = new Set(Object.values(choices));
  const rank = (id) => (chosen.has(id) ? 0 : wanted.has(id) ? 1000 : onShelf(id) ? 2000 : 3000) + cheap(id);

  const rows = new Map();
  const unknown = [];
  let any = 0;
  for (const [id, qty] of listed) {
    const drink = ix.drink.get(id);
    const r = resolveRecipe(drink, ix, () => true, rank);
    if (!r) { unknown.push(drink); continue; }
    any += r.any * qty;
    for (const u of r.uses) {
      if (!rows.has(u)) rows.set(u, { id: u, ing: ix.ing.get(u), qty: 0, drinks: new Set() });
      const row = rows.get(u);
      row.qty += qty;
      row.drinks.add(drink);
    }
  }
  const stock = saved.stock ?? {};
  const list = [...rows.values()].map((row) => {
    const have = row.ing.unit === 'item' ? stock[row.id] ?? 0 : 0;
    return { ...row, drinks: [...row.drinks], have, get: Math.max(0, row.qty - have), cost: unitCost(row.id, ix, saved) };
  });
  return { rows: list, any, unknown };
}

/** Shelves with the needed ingredients on them; drops the rest if `replace`. */
export function placeForList(shelves, ids, replace = false) {
  const jars = ids.filter((id) => id !== 'ice' && id !== 'hot-water');
  return {
    ...shelves,
    ice: shelves.ice || ids.includes('ice'),
    teapots: ids.includes('hot-water') ? Math.max(1, shelves.teapots) : shelves.teapots,
    placed: [...new Set([...(replace ? [] : shelves.placed), ...jars])],
  };
}

/** Steps to produce an ingredient, e.g. seed -> dry -> dry. */
export function productionChain(id, ix) {
  const steps = [];
  let at = id;
  for (let guard = 0; guard < 6; guard++) {
    const step = ix.madeBy.get(at);
    if (!step) break;
    steps.unshift(step);
    at = step.input;
  }
  return { raw: at, seed: ix.grownFrom.get(at) ?? null, steps };
}

// ------------------------------------------------------------- Penguin Store

const HOUR = 3600e3;
/** Next midday or midnight in Korea (UTC+9, no daylight saving). */
export function nextStoreReset(now = Date.now()) {
  const half = 12 * HOUR;
  const kst = now + 9 * HOUR;
  return (Math.floor(kst / half) + 1) * half - 9 * HOUR;
}
export const lastStoreReset = (now = Date.now()) => nextStoreReset(now) - 12 * HOUR;
export const freeTabReadyAt = (pressedAt) => (pressedAt ? pressedAt + 24 * HOUR : null);

// -------------------------------------------------------------------- yields

const logFact = [0];
const lf = (n) => { for (let i = logFact.length; i <= n; i++) logFact[i] = logFact[i - 1] + Math.log(i); return logFact[n]; };

/** log P(output | input) when each leaf doubles with p2 and triples with p3. */
export function batchLogLik(input, output, p2, p3) {
  const extra = output - input;
  if (extra < 0 || extra > 2 * input) return -Infinity;
  const p1 = 1 - p2 - p3;
  let sum = 0;
  for (let t = Math.max(0, extra - input); 2 * t <= extra; t++) {
    const d = extra - 2 * t;
    const s = input - t - d;
    if ((d && !p2) || (t && !p3) || (s && p1 <= 0)) continue;
    sum += Math.exp(lf(input) - lf(t) - lf(d) - lf(s) + (d ? d * Math.log(p2) : 0) + (t ? t * Math.log(p3) : 0) + (s ? s * Math.log(p1) : 0));
  }
  return Math.log(sum);
}

/**
 * Summary of logged batches for one recipe: average multiplier with a 95%
 * range, and the most likely chance per leaf of doubling and tripling.
 */
export function yieldStats(batches) {
  const ok = batches.filter((b) => b.input > 0 && b.output > 0);
  const k = ok.length;
  if (!k) return null;
  const input = ok.reduce((a, b) => a + b.input, 0);
  const output = ok.reduce((a, b) => a + b.output, 0);
  const mean = output / input;
  let margin = null;
  if (k >= 3) {
    const ss = ok.reduce((a, b) => a + (b.output - mean * b.input) ** 2, 0);
    margin = (1.96 * Math.sqrt((ss * k) / (k - 1))) / input;
  }
  const ratios = ok.map((b) => b.output / b.input);
  const stats = { batches: k, input, output, mean, margin, min: Math.min(...ratios), max: Math.max(...ratios), odds: null };
  const plausible = ok.filter((b) => b.output >= b.input && b.output <= 3 * b.input);
  stats.outside = k - plausible.length;
  if (plausible.length >= 5) {
    const counts = new Map();
    for (const b of plausible) {
      const key = `${b.input}/${b.output}`;
      counts.set(key, { ...b, n: (counts.get(key)?.n ?? 0) + 1 });
    }
    const fit = (step, lo2, hi2, lo3, hi3) => {
      let best = { ll: -Infinity, p2: 0, p3: 0 };
      for (let p2 = lo2; p2 <= hi2 + 1e-9; p2 += step) {
        for (let p3 = lo3; p3 <= hi3 + 1e-9 && p2 + p3 <= 1 + 1e-9; p3 += step) {
          let ll = 0;
          for (const b of counts.values()) { ll += b.n * batchLogLik(b.input, b.output, p2, Math.min(p3, 1 - p2)); if (ll === -Infinity) break; }
          if (ll > best.ll) best = { ll, p2, p3 };
        }
      }
      return best;
    };
    const rough = fit(0.05, 0, 1, 0, 1);
    const fine = fit(0.01, Math.max(0, rough.p2 - 0.05), Math.min(1, rough.p2 + 0.05), Math.max(0, rough.p3 - 0.05), Math.min(1, rough.p3 + 0.05));
    const best = fine.ll >= rough.ll ? fine : rough;
    if (best.ll > -Infinity) stats.odds = { double: round2(best.p2), triple: round2(best.p3) };
  }
  return stats;
}

const plain = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Reads pasted rows such as "Oolong Tea Leaf, 9, 13" into yield entries. */
export function parseYieldPaste(text, ix, at = Date.now()) {
  const byOutput = new Map(ix.processing.map((p) => [plain(ix.ing.get(p.output).name), p.id]));
  for (const s of ix.seeds) byOutput.set(plain(s.name), `seed:${s.id}`);
  const entries = [], errors = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const cells = line.split(/\t|;|,/).map((c) => c.trim()).filter(Boolean);
    const [input, output] = cells.slice(-2).map(Number);
    const key = byOutput.get(plain(cells.slice(0, -2).join(' ')));
    if (cells.length >= 3 && !Number.isFinite(input) && !Number.isFinite(output) && i === 0) return; // header row
    if (cells.length < 3 || !(input > 0) || !(output >= 0)) errors.push(`Line ${i + 1}: needs a name and two numbers.`);
    else if (!key) errors.push(`Line ${i + 1}: "${cells.slice(0, -2).join(' ')}" is not a dried or roasted ingredient, or a seed.`);
    else entries.push({ key, input, output, at });
  });
  return { entries, errors };
}
