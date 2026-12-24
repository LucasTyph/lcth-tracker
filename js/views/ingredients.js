import { storageOf } from '../layout.js';
import { dealAverage, unitCost } from '../logic.js';
import { h, matches, money, plural, searchBox, select, swap } from '../ui.js';

const BASIS = { yours: 'your number', penguin: 'your Penguin Store average', garden: 'from your pots and drying log' };

export default function ingredientsView({ ix, store }) {
  const ui = { find: '', cat: 'all' };
  const used = new Map();
  for (const d of ix.drinks) for (const id of new Set(d.recipe)) used.set(id, (used.get(id) ?? 0) + 1);
  const out = h('div');
  const el = h('section', { class: 'panel wide', 'aria-labelledby': 'ing-h' },
    h('h2', { id: 'ing-h' }, 'Ingredient costs and stock'),
    h('p', { class: 'hint' }, 'The spreadsheet only has costs for ingredients you pay for per use. Set your own cost for the rest, or set up your pots and log your drying under Garden & Drying. A cost with ≤ is the most it can be, because drying and roasting may give extra.'),
    h('div', { class: 'row' }, searchBox('Find an ingredient', 'Find an ingredient or season', (v) => { ui.find = v; draw(); }),
      h('label', { class: 'inline' }, 'Show ', select({ onchange: (e) => { ui.cat = e.target.value; draw(); } },
        [['all', 'All'], ['Tea leaves', 'Tea leaves'], ['Fruit', 'Fruit'], ['Other', 'Other'], ['Season', 'Season'], ['nocost', 'Missing a cost']], 'all'))), out);
  let state;

  const cost = (id) => {
    const c = unitCost(id, ix, state);
    if (c.items) return h('span', { class: 'unknown' }, 'not set');
    const text = c.hearts ? plural(Math.round(c.hearts * 100) / 100, 'heart') : money(c.dollars);
    return [c.most ? `≤${text}` : c.basis === 'garden' ? `≈${text}` : text, BASIS[c.basis] ? h('small', null, BASIS[c.basis]) : null];
  };

  function row(i) {
    const std = i.cost != null ? (i.unit === 'heart' ? plural(i.cost, 'heart') : money(i.cost)) : '–';
    const deal = dealAverage(state.deals, i.id);
    const where = storageOf(i, state.storage);
    const field = (f, value, props) => h('input', { type: 'number', min: '0', class: 'tiny', 'data-key': `${f}-${i.id}`, value: value === undefined ? '' : String(value), ...props });
    return h('tr', null,
      h('th', { scope: 'row' }, i.name, h('small', null, [i.pack ? `Season: ${i.pack}` : i.source, used.get(i.id) ? plural(used.get(i.id), 'drink') : null].filter(Boolean).join(', '))),
      h('td', { class: 'num' }, std, deal != null ? h('small', null, `Penguin avg ${money(deal)}`) : null),
      h('td', { class: 'num' }, field('costs', state.costs[i.id], { step: '0.01', inputmode: 'decimal', 'aria-label': `Your cost for ${i.name}`, onchange: (e) => store.setEntry('costs', i.id, e.target.value === '' ? null : Math.max(0, e.target.valueAsNumber)) })),
      h('td', { class: 'num' }, cost(i.id)),
      h('td', { class: 'num' }, i.unit === 'item' ? field('stock', state.stock[i.id], { inputmode: 'numeric', 'aria-label': `${i.name} in stock`, onchange: (e) => store.setEntry('stock', i.id, e.target.valueAsNumber > 0 ? Math.round(e.target.valueAsNumber) : null) }) : '–'),
      h('td', null, where === 'none' ? h('small', null, i.id === 'ice' ? 'Ice machine' : 'Not placeable')
        : select({ 'aria-label': `Where ${i.name} goes`, 'data-key': `storage-${i.id}`, onchange: (e) => store.setEntry('storage', i.id, e.target.value === storageOf(i) ? null : e.target.value) },
          [['both', 'Cupboard or refrigerator'], ['fridge', 'Refrigerator only']], where)));
  }

  function draw() {
    const list = ix.ingredients.filter((i) => (ui.cat === 'all' || i.category === ui.cat || (ui.cat === 'nocost' && unitCost(i.id, ix, state).items > 0))
      && (!ui.find.trim() || matches(`${i.name} ${i.pack ?? ''}`, ui.find.trim()))).sort((a, b) => a.name.localeCompare(b.name));
    swap(out, list.length ? h('div', { class: 'scroll' }, h('table', { class: 'ingredients' },
      h('thead', null, h('tr', null, [['Ingredient', ''], ['Standard', 'num'], ['Your cost', 'num'], ['Used in totals', 'num'], ['In stock', 'num'], ['Goes in', '']].map(([t, c]) => h('th', { scope: 'col', class: c }, t)))),
      h('tbody', null, list.map(row)))) : h('p', { class: 'empty' }, 'No ingredients match.'));
  }

  return { el, update() { state = store.get(); draw(); } };
}
