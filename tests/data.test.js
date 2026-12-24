import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const data = JSON.parse(readFileSync(new URL('../data/lcth.json', import.meta.url), 'utf8'));
const ids = new Set(data.ingredients.map((i) => i.id));

test('ids are unique', () => {
  assert.equal(ids.size, data.ingredients.length);
  assert.equal(new Set(data.drinks.map((d) => d.id)).size, data.drinks.length);
});

test('every recipe slot is a known ingredient or group', () => {
  for (const d of data.drinks) {
    assert.ok(d.recipe.length <= 4, d.name);
    for (const r of d.recipe) assert.ok(r === '@any' || (r[0] === '@' ? data.groups[r.slice(1)] : ids.has(r)), `${d.name}: ${r}`);
  }
});

test('every recipe ingredient can be placed or is ice', () => {
  const by = new Map(data.ingredients.map((i) => [i.id, i]));
  for (const d of data.drinks) for (const r of d.recipe) {
    if (r[0] === '@' || r === 'ice') continue;
    assert.ok(by.get(r).cupboard || by.get(r).fridge, `${d.name}: ${r}`);
  }
});

test('groups, conversions, seeds, customers and orders point at real entries', () => {
  for (const g of Object.values(data.groups)) for (const i of g) assert.ok(ids.has(i), i);
  for (const p of data.processing) assert.ok(ids.has(p.input) && ids.has(p.output), p.id);
  for (const s of data.seeds) assert.ok(s.output === null || ids.has(s.output), s.id);
  const drinks = new Set(data.drinks.map((d) => d.id));
  for (const c of data.customers) for (const d of c.drinks) assert.ok(drinks.has(d), d);
  for (const o of data.orders) assert.ok(drinks.has(o.drink), o.text);
});

test('drink types follow the game: season first, then ice', () => {
  const pack = new Map(data.ingredients.map((i) => [i.id, i.pack]));
  for (const d of data.drinks) {
    const season = d.pack || d.recipe.some((r) => pack.get(r));
    assert.equal(d.type, season ? 'season' : d.recipe.includes('ice') ? 'cold' : 'basic', d.name);
  }
});

test('only the one-ingredient drinks keep written orders', () => {
  assert.deepEqual([...new Set(data.orders.map((o) => o.drink))].sort(), ['espresso', 'ice', 'milk', 'water']);
});

test('no two drinks share a full recipe', () => {
  const seen = new Map();
  for (const d of data.drinks) {
    if (!d.recipe.length || d.incomplete) continue;
    const key = [...d.recipe].sort().join('+');
    assert.ok(!seen.has(key), `${d.name} = ${seen.get(key)}`);
    seen.set(key, d.name);
  }
});

test('contributor names from the spreadsheet are not published', () => {
  assert.deepEqual(Object.keys(data).sort(), ['customers', 'drinks', 'groups', 'ingredients', 'orders', 'processing', 'seeds', 'teapots']);
});
