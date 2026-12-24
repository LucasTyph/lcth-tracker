import { hasIngredient, resolveRecipe } from '../logic.js';
import { TYPES, h, matches, plural, recipeText, searchBox, segmented, select, swap } from '../ui.js';
import { typeTag } from './drink-table.js';

export default function customersView({ ix, store, openDrink }) {
  const ui = { find: '', who: '', type: 'all', mine: false };
  const out = h('div');
  const filters = h('div', { class: 'row' });
  const who = select({ 'aria-label': 'Customer', onchange: (e) => { ui.who = e.target.value; draw(); } }, [['', 'Any customer'], ...ix.customers.map((c) => [c.name, c.name])], '');

  const buyers = new Map();
  for (const c of ix.customers) for (const id of c.drinks) buyers.set(id, [...(buyers.get(id) ?? []), c.name]);
  const drinks = [...buyers.keys()].map((id) => ix.drink.get(id)).sort((a, b) => a.name.localeCompare(b.name));

  const orders = ix.orders.reduce((m, o) => m.set(o.drink, [...(m.get(o.drink) ?? []), o]), new Map());

  const el = h('div', { class: 'split' },
    h('section', { class: 'panel', 'aria-labelledby': 'who-h' }, h('h2', { id: 'who-h' }, 'Who orders what'),
      h('p', { class: 'hint' }, 'From orders players have written down. It shows that a customer asks for a drink, not how often. A missing name may only mean nobody recorded it.'),
      h('div', { class: 'row' }, searchBox('Find a drink', 'Find a drink or ingredient', (v) => { ui.find = v; draw(); })),
      h('div', { class: 'row' }, h('label', { class: 'inline' }, 'Ordered by ', who),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: (e) => { ui.mine = e.target.checked; draw(); } }), h('span', null, 'Only drinks my shelves make'))),
      filters, out),
    h('div', { class: 'stack' },
      h('section', { class: 'panel', 'aria-labelledby': 'cust-h' }, h('h2', { id: 'cust-h' }, 'Different drinks each customer asks for'),
        h('table', null, h('thead', null, h('tr', null, ['Customer', ...Object.values(TYPES), 'Total'].map((t, i) => h('th', { scope: 'col', class: i ? 'num' : '' }, t)))),
          h('tbody', null, ix.customers.map((c) => h('tr', null,
            h('th', { scope: 'row' }, h('button', { type: 'button', class: 'link', onclick: () => { who.value = ui.who = c.name; draw(); } }, c.name)),
            Object.keys(TYPES).map((t) => h('td', { class: 'num' }, String(c.drinks.filter((id) => ix.drink.get(id).type === t).length))),
            h('td', { class: 'num' }, String(c.drinks.length))))))),
      h('section', { class: 'panel', 'aria-labelledby': 'orders-h' }, h('h2', { id: 'orders-h' }, 'Orders that do not name the drink'),
        h('p', { class: 'hint' }, 'Only drinks with one ingredient are still ordered this way. Everything else is ordered by name.'),
        [...orders].map(([id, list]) => h('details', null, h('summary', null, `${ix.drink.get(id).name} (${list.length})`),
          h('ul', { class: 'quotes' }, list.map((o) => h('li', null, o.text, h('small', null, o.who.join(', ') || 'Anyone')))))))));
  let state;

  function draw() {
    swap(filters, segmented('Drink type', [['all', 'All'], ...Object.entries(TYPES)], ui.type, (v) => { ui.type = v; draw(); }, 'type'));
    const has = hasIngredient(state.shelves);
    const q = ui.find.trim();
    const found = drinks.filter((d) => (!ui.who || buyers.get(d.id).includes(ui.who)) && (ui.type === 'all' || d.type === ui.type)
      && (!q || matches(`${d.name} ${recipeText(ix, d)}`, q)) && (!ui.mine || resolveRecipe(d, ix, has)?.missing.length === 0));
    swap(out, found.length ? [h('p', { class: 'hint' }, `${plural(found.length, 'drink')}${found.length > 80 ? '. Showing the first 80.' : ''}`),
      h('ul', { class: 'lines' }, found.slice(0, 80).map((d) => h('li', null, h('div', null,
        h('button', { type: 'button', class: 'link', onclick: () => openDrink(d.id) }, d.name), ' ', typeTag(d),
        h('small', null, buyers.get(d.id).join(', '))))))]
      : h('p', { class: 'empty' }, 'No recorded orders match.'));
  }

  return { el, update() { state = store.get(); draw(); } };
}
