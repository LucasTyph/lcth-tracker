import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as S from '../js/layout.js';
import { indexData } from '../js/logic.js';

const ix = indexData(JSON.parse(readFileSync(new URL('../data/lcth.json', import.meta.url), 'utf8')));
const shelves = (o = {}) => ({ fridges: 1, cupboards: 2, smallCup: false, mediumCups: 0, largeCups: 0, teapots: 0, ice: true, placed: [], positions: {}, ...o });
const settled = (o) => S.settle(shelves(o), ix);

test('each shelf holds 12, and every cup and kettle takes one slot', () => {
  const a = S.arrange(shelves({ smallCup: true, mediumCups: 3, largeCups: 2, teapots: 2, placed: ['black-tea-leaf'] }), ix);
  assert.equal(a.cap.total, 36);
  assert.equal(a.used, 1 + 3 + 2 + 2 + 1);
  assert.equal(a.free, 27);
  assert.ok(a.fits);
});

test('cups hold 2, 3 or any number of ingredients', () => {
  const size = (id) => S.cupFor(ix.drink.get(id)).id;
  assert.equal(size('water'), 'smallCup');
  assert.equal(size('black-tea'), 'smallCup');
  assert.equal(size('iced-milk-tea'), 'mediumCups');
  for (const d of ix.drinks) assert.ok(S.cupFor(d), d.name);
  assert.equal(S.biggestCup(shelves()), 0);
  assert.equal(S.biggestCup(shelves({ smallCup: true })), 2);
  assert.equal(S.biggestCup(shelves({ smallCup: true, mediumCups: 1 })), 3);
  assert.equal(S.biggestCup(shelves({ largeCups: 1 })), 4);
});

test('fridge-only ingredients need a fridge', () => {
  const a = S.arrange(shelves({ fridges: 0, placed: ['milk', 'black-tea-leaf'] }), ix);
  assert.equal(a.fits, false);
  assert.deepEqual(a.homeless.map((s) => s.id), ['milk']);
  assert.equal(a.fridgeOverflow, 1);
});

test('cupboard ingredients spill into spare fridge slots', () => {
  const a = S.arrange(shelves({ largeCups: 24, placed: ['milk', 'sugar', 'honey'] }), ix);
  assert.ok(a.fits);
  assert.deepEqual(a.units[0].slots.filter(Boolean).map((s) => s.id), ['milk', 'sugar', 'honey']);
});

test('a storage override moves an ingredient to the cupboard', () => {
  assert.ok(S.arrange(shelves({ fridges: 0, placed: ['pretzel'] }), ix, { pretzel: 'both' }).fits);
});

test('settled items stay put when others come and go', () => {
  const s = settled({ placed: ['black-tea-leaf', 'sugar', 'honey'] });
  const later = S.settle({ ...s, placed: ['sugar', 'honey', 'milk', 'coffee-bean'] }, ix);
  assert.equal(later.positions.honey, s.positions.honey);
  assert.equal(later.positions['black-tea-leaf'], undefined);
  assert.equal(new Set(Object.values(later.positions)).size, 4);
});

test('moving to a free slot, and swapping with a used one', () => {
  const s = settled({ placed: ['sugar', 'honey'] });
  assert.equal(S.moveItem(s, 'sugar', 'c1:7', ix).shelves.positions.sugar, 'c1:7');
  const swapped = S.moveItem(s, 'sugar', s.positions.honey, ix).shelves.positions;
  assert.equal(swapped.sugar, s.positions.honey);
  assert.equal(swapped.honey, s.positions.sugar);
});

test('fridge-only ingredients cannot be moved or swapped into a cupboard', () => {
  const s = settled({ placed: ['milk', 'sugar'] });
  assert.match(S.moveItem(s, 'milk', 'c0:5', ix).error, /Milk only goes in a refrigerator/);
  assert.match(S.moveItem(s, 'sugar', s.positions.milk, ix).error, /cannot swap/);
  assert.equal(S.moveItem(s, 'sugar', 'f0:9', ix).shelves.positions.sugar, 'f0:9');
});

test('a new fridge-only ingredient pushes something else out of a full fridge', () => {
  const placed = ix.ingredients.filter((i) => i.cupboard && i.id !== 'hot-water').slice(0, 12).map((i) => i.id);
  const positions = Object.fromEntries(placed.map((id, i) => [id, `f0:${i}`]));
  const a = S.arrange(shelves({ placed: [...placed, 'milk'], positions }), ix);
  assert.ok(a.fits);
  assert.equal(a.where.get('milk'), 'f0');
});

test('taking one cup off leaves the others where they are', () => {
  const s = settled({ largeCups: 3 });
  const next = S.settle(S.removeItem(s, 'largeCups#1'), ix);
  assert.equal(next.largeCups, 2);
  assert.deepEqual(Object.values(next.positions).sort(), [s.positions['largeCups#0'], s.positions['largeCups#2']].sort());
  assert.equal(S.removeItem(settled({ smallCup: true }), 'smallCup#0').smallCup, false);
  assert.deepEqual(S.removeItem(settled({ placed: ['sugar'] }), 'sugar').placed, []);
});

test('one kettle goes on every shelf, even a full one', () => {
  const s = S.settle(S.kettlePerShelf(settled({ teapots: 3, largeCups: 24, positions: { 'teapots#0': 'f0:0', 'teapots#1': 'f0:1' } }), ix), ix);
  const a = S.arrange(s, ix);
  assert.equal(s.teapots, 3);
  assert.equal(a.kettles.size, 3);
  assert.equal(a.used, 27);
  assert.ok(a.fits);
});

test('shelves needed counts tabs, with a kettle on the way when there is one', () => {
  const at = (positions, teapots = 1) => S.arrange(shelves({ teapots, placed: ['milk', 'sugar'], positions }), ix);
  assert.equal(S.shelvesNeeded(['milk', 'sugar', 'ice'], at({ milk: 'f0:0', sugar: 'f0:1' })), 1);
  assert.equal(S.shelvesNeeded(['milk', 'sugar'], at({ milk: 'f0:0', sugar: 'c0:1' })), 2);
  assert.equal(S.shelvesNeeded(['milk', 'hot-water'], at({ milk: 'f0:0', 'teapots#0': 'c0:0' })), 2);
  assert.equal(S.shelvesNeeded(['milk', 'hot-water'], at({ milk: 'f0:0', 'teapots#0': 'f0:4' })), 1);
  assert.equal(S.shelvesNeeded(['hot-water'], at({}, 0)), null);
});
