import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as Shelf from '../js/layout.js';
import * as L from '../js/logic.js';

const ix = L.indexData(JSON.parse(readFileSync(new URL('../data/lcth.json', import.meta.url), 'utf8')));
const shelves = (o = {}) => ({ fridges: 1, cupboards: 2, smallCup: false, mediumCups: 0, largeCups: 0, teapots: 1, ice: true, placed: [], ...o });
const names = (s, saved) => L.makeableDrinks(ix, s, saved).map((e) => e.drink.name);

test('drinks need every ingredient, and ice needs the ice machine', () => {
  const s = shelves({ placed: ['black-tea-leaf'] });
  assert.ok(names(s).includes('Black Tea'));
  assert.ok(names(s).includes('Iced Black Tea'));
  assert.ok(!names(s).includes('Milk Tea'));
  assert.ok(!names({ ...s, ice: false }).includes('Iced Black Tea'));
});

test('Water stays orderable without a kettle, and only Water does', () => {
  const list = L.makeableDrinks(ix, shelves({ teapots: 0, ice: false }));
  assert.deepEqual(list.map((e) => [e.drink.id, e.orderOnly]), [['water', true]]);
});

test('sweetener slots take sugar or honey, whichever is cheaper', () => {
  const find = (placed) => L.makeableDrinks(ix, shelves({ placed })).find((e) => e.drink.id === 'mango-juice');
  assert.equal(find(['mango']), undefined);
  assert.deepEqual(find(['mango', 'honey']).uses, ['mango', 'honey']);
  assert.deepEqual(find(['mango', 'honey', 'sugar']).uses, ['mango', 'sugar']);
});

test('Mint-Mint Tea needs two different mints', () => {
  assert.ok(!names(shelves({ placed: ['fresh-peppermint'] })).includes('Mint-Mint Tea'));
  assert.ok(names(shelves({ placed: ['fresh-peppermint', 'dried-peppermint'] })).includes('Mint-Mint Tea'));
});

test('drinks with unknown, incomplete or removed recipes are never listed', () => {
  const all = shelves({ fridges: 2, cupboards: 4, placed: ix.ingredients.map((i) => i.id) });
  const got = new Set(L.makeableDrinks(ix, all).map((e) => e.drink.id));
  for (const id of ['amacha', 'iced-pansy-pineapple-tea', 'fruit-juice']) assert.ok(!got.has(id), id);
  const expected = ix.drinks.filter((d) => d.recipe.length && !d.incomplete && !d.removed).length;
  assert.equal(got.size, expected);
});

test('cost adds dollars and keeps unpriced items separate', () => {
  const e = L.makeableDrinks(ix, shelves({ placed: ['black-tea-leaf', 'milk'] })).find((x) => x.drink.id === 'iced-milk-tea');
  assert.equal(e.cost.dollars, 1.9);
  assert.deepEqual(e.cost.items, ['black-tea-leaf']);
  assert.equal(e.price.value, 10.67);
  assert.equal(e.profit, 8.77);
  assert.equal(e.before, 'items');
});

test('own costs, deals, pots and logged yields fill in unpriced items', () => {
  assert.equal(L.unitCost('oolong-tea-leaf', ix, { costs: { 'oolong-tea-leaf': 0.4 } }).dollars, 0.4);
  const deals = [{ item: 'blueberry', qty: 10, price: 12, currency: 'dollar' }, { item: 'blueberry', qty: 10, price: 0, currency: 'ad' }];
  assert.equal(L.unitCost('blueberry', ix, { deals }).dollars, 0.6);
  const garden = { small: 0, medium: 0, large: 6, bonus: 0 };
  const yields = [{ key: 'drying:fresh-tea-leaf', input: 10, output: 15 }, { key: 'drying:oolong-tea-leaf', input: 10, output: 20 }];
  assert.ok(Math.abs(L.unitCost('oolong-tea-leaf', ix, { yields, garden }).dollars - 1 / 1.5) < 1e-9);
  assert.ok(Math.abs(L.unitCost('black-tea-leaf', ix, { yields, garden }).dollars - 1 / 3) < 1e-9);
  assert.equal(L.unitCost('black-tea-leaf', ix, { yields }).items, 1);
  const most = L.unitCost('black-tea-leaf', ix, { yields: yields.slice(0, 1), garden });
  assert.ok(most.most && Math.abs(most.dollars - 1 / 1.5) < 1e-9);
  assert.equal(L.unitCost('black-tea-leaf', ix, { yields, garden }).most, false);
});

test('pots give 1, 2 or 3 teas per seed, and Bonus Soil one more', () => {
  assert.deepEqual(L.gardenYield({ small: 1, medium: 1, large: 1, bonus: 0 }), { pots: 3, teas: 6, perSeed: 2 });
  assert.equal(L.gardenYield({ small: 0, medium: 0, large: 2, bonus: 2 }).teas, 8);
  assert.equal(L.gardenYield({ small: 0, medium: 0, large: 0, bonus: 0 }), null);
  const garden = { small: 0, medium: 6, large: 0, bonus: 0 };
  assert.deepEqual(L.seedsNeeded('oolong-tea-leaf', 9, ix, { garden }), { seeds: 5, most: true });
  assert.deepEqual(L.seedsNeeded('oolong-tea-leaf', 9, ix, { garden, yields: [{ key: 'drying:fresh-tea-leaf', input: 10, output: 15 }] }), { seeds: 3, most: false });
  assert.equal(L.seedsNeeded('milk', 9, ix, { garden }), null);
});

test('selling prices use the sheet first, then the mood ratio', () => {
  const dream = ix.drink.get('daily-dream-tea');
  assert.deepEqual(L.sellPrice(dream, 'rain'), { value: 8.46, estimated: false });
  const black = ix.drink.get('black-tea');
  assert.deepEqual(L.sellPrice(black, 'happy'), { value: 9, estimated: true });
  assert.equal(L.sellPrice(ix.drink.get('bravery-tea'), 'heart'), null);
  assert.equal(L.sellPrice(ix.drink.get('bravery-tea'), 'rain', { 'bravery-tea': 11 }).value, 9);
});

test('the best addition unlocks drinks that miss exactly one ingredient', () => {
  const best = L.bestAdditions(ix, shelves({ placed: ['coffee-bean'] }));
  const milk = best.find((b) => b.id === 'milk');
  assert.ok(milk.drinks.some((d) => d.id === 'cafe-latte'));
  assert.ok(!milk.drinks.some((d) => d.id === 'cappuccino'));
});

test('shopping list multiplies, merges and subtracts stock', () => {
  const l = L.shoppingList(ix, { 'milk-tea': 3, 'iced-milk-tea': 2 }, { saved: { stock: { 'black-tea-leaf': 4 } } });
  const by = Object.fromEntries(l.rows.map((r) => [r.id, r]));
  assert.equal(by['black-tea-leaf'].qty, 5);
  assert.equal(by['black-tea-leaf'].get, 1);
  assert.equal(by.milk.qty, 5);
  assert.equal(by.ice.qty, 2);
});

test('shopping list honours a chosen sweetener and reuses listed ingredients', () => {
  const ids = (items, o) => L.shoppingList(ix, items, o).rows.map((r) => r.id);
  assert.ok(ids({ 'mango-juice': 1 }).includes('sugar'));
  assert.ok(ids({ 'mango-juice': 1, 'honey-tea': 1 }).includes('honey'));
  assert.ok(!ids({ 'mango-juice': 1, 'honey-tea': 1 }).includes('sugar'));
  assert.ok(ids({ 'mango-juice': 1, 'honey-tea': 1 }, { choices: { sweeteners: 'sugar' } }).includes('sugar'));
  assert.equal(new Set(ids({ 'mint-mint-tea': 1 }, { choices: { peppermints: 'roasted-peppermint' } })).size, 3);
});

test('a list sent to the shelves can make every listed drink', () => {
  const items = { 'iced-milk-tea': 1, 'mint-mint-tea': 1, 'fairy-garden': 1, 'mango-juice': 2 };
  const ids = L.shoppingList(ix, items).rows.map((r) => r.id);
  const s = L.placeForList(shelves({ teapots: 0, ice: false, placed: ['cacao'] }), ids);
  assert.ok(s.placed.includes('cacao') && !s.placed.includes('ice') && !s.placed.includes('hot-water'));
  const got = L.makeableDrinks(ix, s).map((e) => e.drink.id);
  for (const id of Object.keys(items)) assert.ok(got.includes(id), id);
  assert.ok(!L.placeForList(s, ids, true).placed.includes('cacao'));
});

test('production chain runs from seed to final leaf', () => {
  const c = L.productionChain('pu-er-tea-leaf', ix);
  assert.equal(c.seed.name, 'Tea Tree Seed');
  assert.deepEqual(c.steps.map((s) => s.output), ['oolong-tea-leaf', 'black-tea-leaf', 'pu-er-tea-leaf']);
  assert.deepEqual(L.productionChain('dried-sinceritea-leaf', ix).steps.map((s) => s.id), ['roasting:fresh-sinceritea-leaf', 'drying:roasted-sinceritea-leaf']);
});

test('store resets fall on midday and midnight in Korea', () => {
  assert.equal(new Date(L.nextStoreReset(Date.parse('2026-12-23T02:59:59Z'))).toISOString(), '2026-12-23T03:00:00.000Z');
  assert.equal(new Date(L.nextStoreReset(Date.parse('2026-12-23T03:00:00Z'))).toISOString(), '2026-12-23T15:00:00.000Z');
});

test('batch odds sum to one', () => {
  let total = 0;
  for (let out = 9; out <= 27; out++) total += Math.exp(L.batchLogLik(9, out, 0.3, 0.1));
  assert.ok(Math.abs(total - 1) < 1e-9);
});

test('yield stats recover known odds from simulated batches', () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  const batches = Array.from({ length: 300 }, () => {
    let output = 0;
    for (let i = 0; i < 9; i++) { const r = rnd(); output += r < 0.1 ? 3 : r < 0.4 ? 2 : 1; }
    return { input: 9, output };
  });
  const s = L.yieldStats(batches);
  assert.ok(Math.abs(s.mean - 1.5) < 0.05, `mean ${s.mean}`);
  assert.ok(Math.abs(s.odds.double - 0.3) < 0.08 && Math.abs(s.odds.triple - 0.1) < 0.05, JSON.stringify(s.odds));
  assert.equal(L.yieldStats([]), null);
});

test('pasted yield rows are read, and bad rows explained', () => {
  const { entries, errors } = L.parseYieldPaste("Leaf,In,Out\nOolong Tea Leaf\t9\t13\nPu'er Tea Leaf, 6, 9\nTea Tree Seed;6;18\nMystery, 1, 2\nOolong Tea Leaf, x, 2", ix, 1);
  assert.deepEqual(entries.map((e) => e.key), ['drying:fresh-tea-leaf', 'drying:black-tea-leaf']);
  assert.equal(errors.length, 3);
});
