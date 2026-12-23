import { hasIngredient, resolveRecipe } from '../logic.js';
import { h, matches, plural, recipeText, searchBox, select, swap } from '../ui.js';

export default function hintsView({ ix, store, openDrink, loadHints }) {
  const ui = { find: '', who: '', mine: false };
  const list = h('div');
  const who = select({ 'aria-label': 'Customer', onchange: (e) => { ui.who = e.target.value; draw(); } }, [['', 'Any customer'], ...ix.customers.map((c) => [c.name, c.name])], '');
  const el = h('div', { class: 'split hints' },
    h('section', { class: 'panel', 'aria-labelledby': 'hint-h' }, h('h2', { id: 'hint-h' }, 'What does the customer want?'),
      searchBox('Words from the order', 'Type a few words from the order', (v) => { ui.find = v; draw(); }),
      h('div', { class: 'row' }, h('label', { class: 'inline' }, 'Said by ', who),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: (e) => { ui.mine = e.target.checked; draw(); } }), h('span', null, 'Only drinks my shelves make'))),
      list),
    h('section', { class: 'panel', 'aria-labelledby': 'cust-h' }, h('h2', { id: 'cust-h' }, 'Iced or not?'),
      h('p', { class: 'hint' }, 'Share of collected hints per customer. It shows what each one likes, not how often they order it.'),
      h('table', null, h('thead', null, h('tr', null, ['Customer', 'No ice', 'Iced', 'Hints'].map((t, i) => h('th', { scope: 'col', class: i ? 'num' : '' }, t)))),
        h('tbody', null, ix.customers.map((c) => {
          const n = c.hot + c.cold, hot = Math.round((c.hot / n) * 100);
          return h('tr', null, h('th', { scope: 'row' }, h('button', { type: 'button', class: 'link', onclick: () => { who.value = ui.who = c.name; draw(); } }, c.name)),
            h('td', { class: 'num' }, hot >= 50 ? h('strong', null, `${hot}%`) : `${hot}%`), h('td', { class: 'num' }, hot < 50 ? h('strong', null, `${100 - hot}%`) : `${100 - hot}%`), h('td', { class: 'num' }, String(n)));
        })))));
  let state, hints, failed = false;

  function draw() {
    if (failed) return swap(list, h('p', { class: 'empty' }, 'The hints did not load. ', h('button', { type: 'button', onclick: load }, 'Try again')));
    if (!hints) return swap(list, h('p', { class: 'empty' }, 'Loading hints…'));
    const q = ui.find.trim();
    if (!q && !ui.who) return swap(list, h('p', { class: 'empty' }, `Search ${hints.length.toLocaleString('en')} hints collected by players, or pick a customer.`));
    const has = hasIngredient(state.shelves);
    const can = new Map();
    const makeable = (id) => { if (!can.has(id)) can.set(id, resolveRecipe(ix.drink.get(id), ix, has)?.missing.length === 0); return can.get(id); };
    const found = hints.filter((x) => (!ui.who || x.c.includes(ui.who)) && (!q || matches(x.h, q)) && (!ui.mine || (x.d && makeable(x.d))));
    swap(list, found.length ? [h('p', { class: 'hint' }, plural(found.length, 'hint')), h('ul', { class: 'quotes' }, found.slice(0, 60).map((x) => h('li', null, x.h,
      h('div', { class: 'answer' }, x.d ? h('button', { type: 'button', class: 'link', onclick: () => openDrink(x.d) }, ix.drink.get(x.d).name) : h('strong', null, x.o ?? 'Drink not known'),
        h('small', null, [x.c, x.v ? 'not verified' : null, x.d ? recipeText(ix, ix.drink.get(x.d)) : null].filter(Boolean).join('. ')))))),
    found.length > 60 ? h('p', { class: 'hint' }, 'Showing the first 60. Add another word to narrow it down.') : null]
      : h('p', { class: 'empty' }, 'No hint has all of those words. Try fewer, or just the most unusual one.'));
  }

  function load() {
    failed = false;
    loadHints().then((all) => { hints = all; draw(); }, () => { failed = true; draw(); });
  }

  return { el, update() { state = store.get(); if (!hints) load(); draw(); } };
}
