import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore, defaults, normalize } from '../js/store.js';

const fakeStorage = (initial) => {
  const m = new Map(initial ? [['lcth-tracker', initial]] : []);
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), raw: () => m.get('lcth-tracker') };
};

test('a save survives a round trip', () => {
  const storage = fakeStorage();
  const a = createStore(storage);
  a.togglePlaced('milk');
  a.togglePlaced('sugar');
  a.togglePlaced('milk');
  a.setListed('milk-tea', 3);
  a.setEntry('costs', 'blueberry', 0.5);
  a.setShelves({ fridges: 2, smallCup: false });
  const b = createStore(storage);
  assert.deepEqual(b.get(), a.get());
  assert.deepEqual(b.get().shelves.placed, ['sugar']);
  assert.equal(b.get().shelves.smallCup, false);
});

test('clearing an entry removes it', () => {
  const s = createStore(fakeStorage());
  s.setEntry('prices', 'black-tea', 10);
  s.setEntry('prices', 'black-tea', null);
  s.setListed('black-tea', 0);
  assert.deepEqual(s.get().prices, {});
  assert.deepEqual(s.get().list, {});
});

test('broken or hostile saves fall back to safe values', () => {
  assert.deepEqual(createStore(fakeStorage('{nope')).get(), defaults());
  assert.deepEqual(normalize([1, 2]), defaults());
  const n = normalize({
    shelves: { fridges: 99, cupboards: 0, mediumCups: 'x', placed: ['milk', 'milk', 5] },
    garden: { small: 3.4, large: -2, bonus: 'x' },
    list: { a: -1, b: 2, c: 'x' }, deals: [{ item: 'x' }, null, { item: 'lemon', qty: 1, price: 0 }], yields: 'no', penguin: 4,
  });
  assert.equal(n.shelves.fridges, 2);
  assert.equal(n.shelves.cupboards, 2);
  assert.equal(n.shelves.mediumCups, 1);
  assert.deepEqual(n.shelves.placed, ['milk']);
  assert.deepEqual(n.garden, { small: 3, medium: 0, large: 0, bonus: 0 });
  assert.deepEqual(normalize({ shelves: { positions: { milk: 'f0:3', sugar: 'x9:1', honey: 4 } } }).shelves.positions, { milk: 'f0:3' });
  assert.deepEqual(n.list, { b: 2 });
  assert.equal(n.deals.length, 1);
  assert.deepEqual(n.yields, []);
  assert.deepEqual(n.penguin, defaults().penguin);
});

test('slots are settled when shelves change, and only then', () => {
  let calls = 0;
  const s = createStore(fakeStorage(), (shelves) => { calls += 1; return { ...shelves, positions: { milk: 'f0:0' } }; });
  s.setListed('milk-tea', 1);
  assert.equal(calls, 1);
  s.togglePlaced('milk');
  assert.equal(calls, 2);
  assert.deepEqual(s.get().shelves.positions, { milk: 'f0:0' });
});

test('a full browser storage is reported, not thrown', () => {
  const s = createStore({ getItem: () => null, setItem: () => { throw new Error('quota'); } });
  s.togglePlaced('milk');
  assert.equal(s.saveFailed, true);
  assert.deepEqual(s.get().shelves.placed, ['milk']);
});
