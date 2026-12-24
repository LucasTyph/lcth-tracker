import { arrange } from '../layout.js';
import { groupsNeeded, makeableDrinks, placeForList, productionChain, round2, seedsNeeded, sellPrice, shoppingList } from '../logic.js';
import { groupLabel, h, matches, money, nameOf, plural, recipeText, searchBox, select, stepper, swap, toast, toggle } from '../ui.js';

export default function listView({ ix, store, openDrink, go }) {
  const ui = { find: '', replace: false };
  const results = h('div');
  const chosen = h('div');
  const needs = h('div');
  const el = h('div', { class: 'split' },
    h('div', { class: 'stack' },
      h('section', { class: 'panel', 'aria-labelledby': 'want-h' }, h('h2', { id: 'want-h' }, 'Drinks you want to make'),
        searchBox('Find a drink to add', 'Find a drink, ingredient or season', (v) => { ui.find = v; drawResults(); }), results, chosen)),
    h('section', { class: 'panel', 'aria-labelledby': 'need-h' }, h('h2', { id: 'need-h' }, 'Ingredients you need'), needs));
  let state;

  const usable = ix.drinks.filter((d) => d.recipe.length && !d.removed && !d.incomplete);

  function drawResults() {
    const q = ui.find.trim();
    if (!q) return swap(results);
    const score = (d) => (d.name.toLowerCase().startsWith(q.toLowerCase()) ? 0 : matches(d.name, q) ? 1 : 2);
    const found = usable.filter((d) => matches(`${d.name} ${recipeText(ix, d)} ${d.pack ?? ''}`, q)).sort((a, b) => score(a) - score(b) || a.name.localeCompare(b.name));
    swap(results, found.length ? h('ul', { class: 'lines found' }, found.slice(0, 6).map((d) => h('li', null,
      h('div', null, h('button', { type: 'button', class: 'link', onclick: () => openDrink(d.id) }, d.name), h('small', null, recipeText(ix, d))),
      h('button', { type: 'button', 'data-key': `add-${d.id}`, 'aria-label': `Add ${d.name}`, onclick: () => store.setListed(d.id, (store.get().list[d.id] ?? 0) + 1) }, state.list[d.id] ? `Add (${state.list[d.id]})` : 'Add'))))
      : h('p', { class: 'empty' }, `No drink with a known recipe matches “${q}”.`),
    found.length > 6 ? h('p', { class: 'hint' }, `${found.length - 6} more. Keep typing to narrow it down.`) : null);
  }

  function drawChosen() {
    const ids = Object.keys(state.list).filter((id) => ix.drink.has(id));
    swap(chosen, ids.length ? [
      h('h3', null, plural(ids.length, 'drink'), ' on the list'),
      h('div', { class: 'chosen' }, ids.map((id) => stepper({ label: ix.drink.get(id).name, key: `list-${id}`, value: state.list[id], onset: (n) => store.setListed(id, n) }))),
      h('button', { type: 'button', class: 'quiet', onclick: () => { const before = state.list; store.set({ list: {} }); toast('The list is empty.', { label: 'Undo', run: () => store.set({ list: before }) }); } }, 'Empty the list'),
    ] : h('div', { class: 'empty' }, h('p', null, 'Search above to add drinks. You can also start from what your shelves already make.'),
      h('button', { type: 'button', onclick: () => {
        const list = Object.fromEntries(makeableDrinks(ix, state.shelves, state).filter((e) => !e.any && !e.orderOnly).map((e) => [e.drink.id, 1]));
        store.set({ list });
      } }, 'Add every drink my shelves make')));
  }

  const seedText = (r) => {
    const n = r.get ? seedsNeeded(r.id, r.get, ix, state) : null;
    return n ? `. ${n.most ? 'Up to ' : ''}${plural(n.seeds, 'seed')}` : '';
  };

  const howTo = (ing) => {
    const { seed, steps } = productionChain(ing.id, ix);
    if (!steps.length) return seed ? `Grow from ${seed.name}` : ing.pack ? `${ing.pack} season, or Season Adventure` : ing.source;
    const runs = [];
    for (const { kind } of steps) {
      if (runs.at(-1)?.kind === kind) runs.at(-1).n += 1; else runs.push({ kind, n: 1 });
    }
    const verbs = runs.map(({ kind, n }) => `${kind === 'drying' ? 'dry' : 'roast'}${n > 1 ? ` ${n} times` : ''}`);
    return `${seed ? `Grow ${seed.name}` : `Get ${nameOf(ix, steps[0].input)}`}, then ${verbs.join(', then ')}`;
  };

  function drawNeeds() {
    const { rows, any, unknown } = shoppingList(ix, state.list, { choices: state.choices, shelves: state.shelves, saved: state });
    if (!rows.length && !any) return swap(needs, h('p', { class: 'empty' }, 'Your ingredients will be listed here.'));

    const groups = Object.entries(groupsNeeded(ix, state.list));
    const row = (r) => h('tr', null,
      h('th', { scope: 'row' }, r.ing.name, h('small', { title: r.drinks.map((d) => d.name).join(', ') }, r.ing.unit === 'item' ? [howTo(r.ing), seedText(r)] : r.ing.source, r.drinks.length > 1 ? `. For ${r.drinks.length} drinks` : '')),
      h('td', { class: 'num' }, String(r.qty)),
      r.ing.unit === 'item' ? [
        h('td', { class: 'num' }, h('input', {
          type: 'number', min: '0', inputmode: 'numeric', class: 'tiny', 'aria-label': `${r.ing.name} you have`, 'data-key': `stock-${r.id}`, value: String(r.have),
          onchange: (e) => store.setEntry('stock', r.id, e.target.valueAsNumber > 0 ? Math.round(e.target.valueAsNumber) : null),
        })),
        h('td', { class: 'num' }, r.get ? h('strong', null, String(r.get)) : 'Done')]
        : [h('td', { class: 'num' }, r.cost.hearts ? plural(r.cost.hearts, 'heart') : money(r.cost.dollars)), h('td', { class: 'num' }, r.cost.hearts ? plural(r.cost.hearts * r.qty, 'heart') : money(r.cost.dollars * r.qty))]);
    const table = (title, list, a, b) => (list.length ? [h('h3', null, title), h('table', { class: 'needs' },
      h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Ingredient'), ['Uses', a, b].map((t) => h('th', { scope: 'col', class: 'num' }, t)))),
      h('tbody', null, list.sort((x, y) => x.ing.name.localeCompare(y.ing.name)).map(row)))] : null);

    const dollars = round2(rows.reduce((a, r) => a + r.cost.dollars * r.qty, 0));
    const sold = Object.entries(state.list).map(([id, n]) => [sellPrice(ix.drink.get(id) ?? { price: {} }, state.mood, state.prices), n]);
    const income = round2(sold.reduce((a, [p, n]) => a + (p ? p.value * n : 0), 0));
    const noPrice = sold.filter(([p]) => !p).length;

    const ids = rows.map((r) => r.id);
    const layout = arrange(placeForList(state.shelves, ids, ui.replace), ix, state.storage);
    const toShelves = () => {
      const before = state.shelves;
      store.set({ shelves: placeForList(before, ids, ui.replace) });
      go('shelves');
      toast('The ingredients are on your shelves.', { label: 'Undo', run: () => store.set({ shelves: before }) });
    };

    swap(needs,
      groups.length ? h('div', { class: 'row' }, groups.map(([g]) => h('label', { class: 'inline' }, `${groupLabel(g)} `,
        select({ 'data-key': `choice-${g}`, onchange: (e) => store.setEntry('choices', g, e.target.value || null) },
          [['', 'Best match'], ...ix.groups[g].map((id) => [id, nameOf(ix, id)])], state.choices[g] ?? '')))) : null,
      table('Pay per use', rows.filter((r) => r.ing.unit !== 'item'), 'Each', 'Total'),
      table('Grow, dry, roast or collect', rows.filter((r) => r.ing.unit === 'item'), 'You have', 'To get'),
      any ? h('p', { class: 'hint' }, `Plus any ${plural(any, 'ingredient')} for the mixed teas.`) : null,
      unknown.length ? h('p', { class: 'bad' }, `No full recipe yet for ${unknown.map((d) => d.name).join(', ')}.`) : null,
      h('p', { class: 'total' }, `Ingredients cost ${rows.some((r) => r.cost.most) ? 'up to ' : ''}${money(dollars)}. The drinks sell for ${money(income)}`, noPrice ? `, not counting ${plural(noPrice, 'drink')} with no known price.` : '.'),
      h('div', { class: 'send' },
        toggle({ label: 'Clear my shelves first', note: ui.replace ? 'only these ingredients will be placed' : 'off: added to what is already placed', key: 'replace', checked: ui.replace, onset: (v) => { ui.replace = v; drawNeeds(); } }),
        h('button', { type: 'button', class: 'primary', onclick: toShelves }, 'Go to Shelves'),
        h('p', { class: layout.fits ? 'hint' : 'bad' }, layout.fits
          ? `Everything fits: ${layout.used} of ${layout.cap.total} slots.`
          : `${plural(layout.homeless.length, 'thing does', 'things do')} not fit in your ${layout.cap.total} slots. You can still place them and choose what to take off.`)));
  }

  return { el, update() { state = store.get(); drawResults(); drawChosen(); drawNeeds(); } };
}
