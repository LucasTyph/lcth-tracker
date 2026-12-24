// What stands where: cups, kettles and ingredients in shelf slots.
// Pure functions, like logic.js.

export const SLOTS_PER_SHELF = 12;
export const LIMITS = { fridges: [0, 2], cupboards: [2, 4], mediumCups: [0, 5], largeCups: [0, 72], teapots: [0, 6] };

/** `holds` is how many ingredients fit in the cup, counting water and ice. */
export const CUPS = [
  { id: 'smallCup', name: 'Small cup', holds: 2 },
  { id: 'mediumCups', name: 'Medium cup', holds: 3 },
  { id: 'largeCups', name: 'Large cup', holds: 4 },
];
/** Ingredients that fit in the biggest cup on the shelves, 0 without cups. */
export const biggestCup = (shelves) => Math.max(0, ...CUPS.filter((c) => Number(shelves[c.id]) > 0).map((c) => c.holds));
/** The smallest cup that can hold a drink. */
export const cupFor = (drink) => CUPS.find((c) => c.holds >= drink.recipe.length);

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

/** Everything that needs a slot. Cups and kettles are numbered: "teapots#0". */
function itemsOn(shelves, ix, overrides) {
  const items = [];
  for (const cup of CUPS) {
    for (let i = 0; i < Number(shelves[cup.id]); i++) items.push({ key: `${cup.id}#${i}`, kind: 'cup', id: cup.id, name: cup.name });
  }
  for (let i = 0; i < shelves.teapots; i++) items.push({ key: `teapots#${i}`, kind: 'water', id: 'teapots', name: 'Hot Water' });
  for (const id of shelves.placed) {
    const ing = ix.ing.get(id);
    if (ing) items.push({ key: id, kind: 'ingredient', id, name: ing.name, category: ing.category, fridgeOnly: storageOf(ing, overrides) === 'fridge' });
  }
  return items;
}

const allowed = (item, unit) => !item.fridgeOnly || unit.kind === 'fridge';
const hasKettle = (unit) => unit.slots.some((s) => s?.kind === 'water');
const at = (unit, i) => `${unit.id}:${i}`;

/** Moves something that can go elsewhere out of a full unit. Returns the freed index, or -1. */
function makeRoom(unit, units) {
  for (let i = unit.slots.length - 1; i >= 0; i--) {
    const item = unit.slots[i];
    if (!item || item.kind === 'water') continue;
    const other = units.find((u) => u !== unit && allowed(item, u) && u.slots.includes(null));
    if (!other) continue;
    other.slots[other.slots.indexOf(null)] = item;
    unit.slots[i] = null;
    return i;
  }
  return -1;
}

/**
 * Lays out the shelves. Items keep the slot in `shelves.positions` when it
 * still exists; new ones take the first good free slot. Fridge-only items may
 * push something else into a cupboard. Kettles prefer a shelf without one.
 */
export function arrange(shelves, ix, overrides = {}) {
  const cap = capacity(shelves);
  const unit = (kind, letter) => (_, n) => ({ id: `${letter}${n}`, kind, slots: Array(SLOTS_PER_SHELF).fill(null) });
  const fridges = Array.from({ length: shelves.fridges }, unit('fridge', 'f'));
  const cupboards = Array.from({ length: shelves.cupboards }, unit('cupboard', 'c'));
  const units = [...fridges, ...cupboards];
  const items = itemsOn(shelves, ix, overrides);

  const waiting = [];
  for (const item of items) {
    const [id, i] = (shelves.positions?.[item.key] ?? '').split(':');
    const home = units.find((u) => u.id === id);
    if (home && home.slots[i] === null && allowed(item, home)) home.slots[i] = item;
    else waiting.push(item);
  }

  const seat = (item) => {
    const order = item.fridgeOnly ? [...fridges] : [...cupboards, ...fridges];
    if (item.kind === 'water') order.sort((a, b) => hasKettle(a) - hasKettle(b));
    const free = order.find((u) => u.slots.includes(null));
    if (free) { free.slots[free.slots.indexOf(null)] = item; return true; }
    for (const u of item.fridgeOnly ? fridges : []) {
      const i = makeRoom(u, cupboards);
      if (i >= 0) { u.slots[i] = item; return true; }
    }
    return false;
  };
  const homeless = [...waiting.filter((i) => i.fridgeOnly), ...waiting.filter((i) => !i.fridgeOnly)].filter((i) => !seat(i));

  const where = new Map();
  for (const u of units) for (const s of u.slots) if (s?.kind === 'ingredient') where.set(s.id, u.id);
  const fridgeOnly = items.filter((i) => i.fridgeOnly).length;
  return {
    cap, units, homeless, where,
    kettles: new Set(units.filter(hasKettle).map((u) => u.id)),
    used: items.length,
    free: cap.total - items.length,
    fits: homeless.length === 0,
    fridgeOverflow: Math.max(0, fridgeOnly - cap.fridge),
  };
}

function readPositions(units) {
  const positions = {};
  for (const u of units) u.slots.forEach((s, i) => { if (s) positions[s.key] = at(u, i); });
  return positions;
}

/** The same shelves with every item's slot written down, so nothing shifts later. */
export const settle = (shelves, ix, overrides) => ({ ...shelves, positions: readPositions(arrange(shelves, ix, overrides).units) });

/** Moves an item to a slot, swapping with what is there. Returns { shelves } or { error }. */
export function moveItem(shelves, key, to, ix, overrides) {
  const { units, homeless } = arrange(shelves, ix, overrides);
  const positions = readPositions(units);
  const unitAt = (pos) => units.find((u) => u.id === pos.split(':')[0]);
  const target = unitAt(to);
  const item = [...units.flatMap((u) => u.slots), ...homeless].find((s) => s?.key === key);
  if (!target || !item || to === positions[key]) return { shelves };
  const from = positions[key];
  const other = target.slots[Number(to.split(':')[1])];
  if (!allowed(item, target)) return { error: `${item.name} only goes in a refrigerator.` };
  if (other && from && !allowed(other, unitAt(from))) return { error: `${other.name} only goes in a refrigerator, so they cannot swap.` };
  positions[key] = to;
  if (other && from) positions[other.key] = from;
  else if (other) delete positions[other.key];
  return { shelves: { ...shelves, positions } };
}

/** Takes one item off; the other cups or kettles of its kind stay where they are. */
export function removeItem(shelves, key) {
  const positions = { ...shelves.positions };
  const [id, n] = key.split('#');
  if (n === undefined) {
    delete positions[key];
    return { ...shelves, positions, placed: shelves.placed.filter((x) => x !== id) };
  }
  const last = Number(shelves[id]) - 1;
  for (let i = Number(n); i < last; i++) positions[`${id}#${i}`] = positions[`${id}#${i + 1}`];
  delete positions[`${id}#${last}`];
  return { ...shelves, positions, [id]: id === 'smallCup' ? false : last };
}

/** Exactly one kettle on every shelf that can take one, moving things over if a shelf is full. */
export function kettlePerShelf(shelves, ix, overrides) {
  const { units } = arrange(shelves, ix, overrides);
  let count = 0;
  for (const u of units) {
    u.slots.forEach((s, i) => { if (s?.kind === 'water' && u.slots.findIndex((x) => x?.kind === 'water') !== i) u.slots[i] = null; });
  }
  for (const u of units) {
    let i = u.slots.findIndex((s) => s?.kind === 'water');
    if (i < 0) i = u.slots.indexOf(null);
    if (i < 0) i = makeRoom(u, units);
    if (i >= 0) u.slots[i] = { key: `teapots#${count++}`, kind: 'water' };
  }
  return { ...shelves, teapots: count, positions: readPositions(units) };
}

/** How many shelves you open to make a drink. Ice is separate; any kettle will do. */
export function shelvesNeeded(uses, layout) {
  const open = new Set();
  for (const id of uses) {
    if (id === 'ice' || id === 'hot-water') continue;
    if (!layout.where.has(id)) return null;
    open.add(layout.where.get(id));
  }
  if (uses.includes('hot-water')) {
    if (!layout.kettles.size) return null;
    if (![...open].some((u) => layout.kettles.has(u))) return open.size + 1;
  }
  return open.size;
}
