import { priced, resolveRecipe, sellPrice } from '../logic.js';
import { TYPES, h, matches, plural, recipeText, searchBox, segmented, select, swap } from '../ui.js';
import { drinkTable } from './drink-table.js';

export default function drinksView({ ix, store, openDrink }) {
  const ui = { find: '', type: 'all', kind: 'all', sort: 'name', desc: false, limit: 100 };
  const filters = h('div', { class: 'row' });
  const out = h('div');
  const el = h('section', { class: 'panel wide', 'aria-labelledby': 'book-h' }, h('h2', { id: 'book-h' }, 'Every drink in the spreadsheet'),
    h('div', { class: 'row' }, searchBox('Find a drink', 'Find a drink, ingredient or season', (v) => { ui.find = v; ui.limit = 100; draw(); }), filters), out);
  const packs = [...new Set(ix.drinks.map((d) => d.pack).filter(Boolean))];
  let state;

  const KIND = {
    all: () => true,
    noprice: (d) => !sellPrice(d, 'heart', state.prices),
    norecipe: (d) => !d.recipe.length || d.incomplete,
  };

  function draw() {
    const set = (k) => (v) => { ui[k] = v; ui.limit = 100; draw(); };
    swap(filters,
      segmented('Drink type', [['all', 'All'], ...Object.entries(TYPES)], ui.type, set('type'), 'type'),
      h('label', { class: 'inline' }, 'Show ', select({ 'data-key': 'kind', onchange: (e) => set('kind')(e.target.value) },
        [['all', 'Every drink'], ['noprice', 'Missing a price'], ['norecipe', 'Missing a recipe'], ...packs.map((p) => [`pack:${p}`, `Season: ${p}`])], ui.kind)));
    const byKind = ui.kind.startsWith('pack:') ? (d) => d.pack === ui.kind.slice(5) : KIND[ui.kind];
    const list = ix.drinks.filter((d) => byKind(d)
      && (ui.type === 'all' || d.type === ui.type)
      && (!ui.find.trim() || matches(`${d.name} ${recipeText(ix, d)} ${d.pack ?? ''}`, ui.find.trim())));
    const entries = list.map((drink) => {
      const r = resolveRecipe(drink, ix, () => true) ?? { uses: [], any: 0 };
      const e = { ...priced(drink, r.uses, ix, state, state.mood), any: r.any };
      return r.uses.length ? e : { ...e, profit: null };
    });
    // Sorting needs every row; the page only draws the first ones.
    swap(out, h('p', { class: 'hint' }, `${plural(entries.length, 'drink')}. Open one for its recipe, prices and customers.`),
      entries.length ? drinkTable({
        ix, entries, limit: ui.limit, sort: ui, onsort: draw, openDrink,
        extra: (e) => (e.drink.recipe.length && !e.drink.removed && !e.drink.incomplete ? h('button', {
          type: 'button', 'data-key': `list-${e.drink.id}`, 'aria-label': `Add ${e.drink.name} to the Shopping List`,
          onclick: () => store.setListed(e.drink.id, (store.get().list[e.drink.id] ?? 0) + 1),
        }, state.list[e.drink.id] ? `On list (${state.list[e.drink.id]})` : 'Add to list') : null),
      }) : h('p', { class: 'empty' }, 'No drinks match.'),
      entries.length > ui.limit ? h('button', { type: 'button', 'data-key': 'more', onclick: () => { ui.limit += 200; draw(); } }, `Show more (${entries.length - ui.limit} left)`) : null);
  }

  return { el, update() { state = store.get(); draw(); } };
}
