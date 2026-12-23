import { hasIngredient, isCold, recipeCost, resolveRecipe, round2, sellPrice } from '../logic.js';
import { h, matches, plural, recipeText, searchBox, segmented, select, swap } from '../ui.js';
import { drinkTable } from './drink-table.js';

export default function drinksView({ ix, store, openDrink }) {
  const ui = { find: '', temp: 'all', kind: 'regular', sort: 'name', desc: false, limit: 100 };
  const filters = h('div', { class: 'row' });
  const out = h('div');
  const el = h('section', { class: 'panel wide', 'aria-labelledby': 'book-h' }, h('h2', { id: 'book-h' }, 'Every drink in the spreadsheet'),
    h('div', { class: 'row' }, searchBox('Find a drink', 'Find a drink, ingredient or season', (v) => { ui.find = v; ui.limit = 100; draw(); }), filters), out);
  const packs = [...new Set(ix.drinks.map((d) => d.pack).filter(Boolean))];
  let state;

  const KIND = {
    regular: (d) => !d.pack && !d.removed,
    all: () => true,
    noprice: (d) => !sellPrice(d, 'heart', state.prices),
    norecipe: (d) => !d.recipe.length || d.incomplete,
  };

  function draw() {
    const set = (k) => (v) => { ui[k] = v; ui.limit = 100; draw(); };
    swap(filters,
      segmented('With or without ice', [['all', 'All'], ['hot', 'No ice'], ['cold', 'Iced']], ui.temp, set('temp'), 'temp'),
      h('label', { class: 'inline' }, 'Show ', select({ 'data-key': 'kind', onchange: (e) => set('kind')(e.target.value) },
        [['regular', 'Regular drinks'], ['all', 'Regular and season'], ['noprice', 'Missing a price'], ['norecipe', 'Missing a recipe'], ...packs.map((p) => [`pack:${p}`, `Season: ${p}`])], ui.kind)));
    const has = hasIngredient(state.shelves);
    const byKind = ui.kind.startsWith('pack:') ? (d) => d.pack === ui.kind.slice(5) : KIND[ui.kind];
    const list = ix.drinks.filter((d) => byKind(d)
      && (ui.temp === 'all' || (d.recipe.length > 0 && isCold(d) === (ui.temp === 'cold')))
      && (!ui.find.trim() || matches(`${d.name} ${recipeText(ix, d)} ${d.pack ?? ''}`, ui.find.trim())));
    const entries = list.map((drink) => {
      const r = resolveRecipe(drink, ix, () => true) ?? { uses: [], any: 0 };
      const cost = recipeCost(r.uses, ix, state);
      const price = sellPrice(drink, state.mood, state.prices);
      const ready = resolveRecipe(drink, ix, has)?.missing.length === 0;
      return { drink, any: r.any, cost, price, ready, profit: price && r.uses.length ? round2(price.value - cost.dollars) : null, partial: cost.items.length > 0 || cost.hearts > 0 };
    });
    // Sorting needs every row; the page only draws the first ones.
    swap(out, h('p', { class: 'hint' }, `${plural(entries.length, 'drink')}. Open one for its recipe, prices and order hints.`),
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
