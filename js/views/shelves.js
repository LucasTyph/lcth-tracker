import { LIMITS, MOODS, arrange, bestAdditions, isCold, makeableDrinks, storageOf } from '../logic.js';
import { h, icon, matches, money, nameOf, plural, searchBox, segmented, select, stepper, swap, toast, toggle } from '../ui.js';
import { drinkTable } from './drink-table.js';

const CATEGORIES = ['Tea leaves', 'Fruit', 'Other'];

export default function shelvesView({ ix, store, openDrink }) {
  const ui = { find: '', drinkFind: '', temp: 'all', sort: 'price', desc: true, seasonTips: false, open: false };

  const setup = h('div', { class: 'setup' });
  const units = h('div', { class: 'units' });
  const status = h('p', { class: 'status' });
  const picker = h('div', { class: 'picker' });
  const summary = h('div', { class: 'summary' });
  const tips = h('div', { class: 'tips' });
  const filters = h('div', { class: 'row' });
  const table = h('div');
  const bar = h('a', { class: 'jump', href: '#shelves', onclick: (e) => { e.preventDefault(); drinksEl.scrollIntoView({ behavior: 'smooth' }); } });

  const drinksEl = h('section', { class: 'panel results', 'aria-labelledby': 'drinks-h' },
    h('h2', { id: 'drinks-h' }, 'Drinks you can make'), summary,
    h('div', { class: 'row' }, searchBox('Find a drink you can make', 'Find a drink', (v) => { ui.drinkFind = v; drawDrinks(); })),
    filters, table);

  const el = h('div', { class: 'split' },
    h('div', { class: 'stack' },
      h('section', { class: 'panel', 'aria-labelledby': 'setup-h' }, h('h2', { id: 'setup-h' }, 'Your tea house'), setup),
      h('section', { class: 'panel', 'aria-labelledby': 'units-h' }, h('h2', { id: 'units-h' }, 'Shelves'), status, units),
      h('section', { class: 'panel', 'aria-labelledby': 'pick-h' },
        h('h2', { id: 'pick-h' }, 'Ingredients on the shelves'),
        h('p', { class: 'hint' }, 'Tap an ingredient to place it or take it off. ', icon('snow'), ' means it only goes in a refrigerator.'),
        searchBox('Find an ingredient', 'Find an ingredient or season', (v) => { ui.find = v; drawPicker(); }),
        picker),
      h('section', { class: 'panel', 'aria-labelledby': 'tips-h' }, h('h2', { id: 'tips-h' }, 'What to add next'), tips)),
    drinksEl,
    bar);

  let state, layout, drinks;

  function drawSetup() {
    const s = state.shelves;
    const step = (label, key, note) => stepper({
      label, note, key, value: s[key], min: LIMITS[key][0], max: LIMITS[key][1], onset: (n) => store.setShelves({ [key]: n }),
    });
    swap(setup,
      step('Refrigerators', 'fridges'), step('Cupboards', 'cupboards'),
      toggle({ label: 'Small cup', note: 'takes 2 slots', key: 'smallCup', checked: s.smallCup, onset: (v) => store.setShelves({ smallCup: v }) }),
      step('Medium cups', 'mediumCups'), step('Large cups', 'largeCups'),
      step('Teapots', 'teapots', 'Hot Water'),
      toggle({ label: 'Ice machine', note: 'takes no slot', key: 'ice', checked: s.ice, onset: (v) => store.setShelves({ ice: v }) }));
  }

  function remove(slot) {
    if (slot.kind === 'ingredient') store.togglePlaced(slot.id);
    else if (slot.id === 'smallCup') store.setShelves({ smallCup: false });
    else store.setShelves({ [slot.id]: state.shelves[slot.id] - 1 });
  }

  function drawUnits() {
    const jar = (slot, where, i) => (slot
      ? h('button', {
        type: 'button', class: `slot ${slot.kind}`, 'data-cat': slot.category, 'data-key': `${where}-${i}`,
        'aria-label': `Take off ${slot.name}`, title: `Take off ${slot.name}`, onclick: () => remove(slot),
      }, h('i', { 'aria-hidden': 'true' }), h('span', null, slot.name))
      : h('div', { class: 'slot free', 'aria-hidden': 'true' }));
    const unit = (kind, label) => (slots, n) => h('div', { class: `unit ${kind}` },
      h('h3', null, `${label} ${n + 1}`, h('small', null, `${slots.filter(Boolean).length} of 12`)),
      h('div', { class: 'slots' }, slots.map((s, i) => jar(s, `${kind}${n}`, i))));
    swap(units, layout.fridges.map(unit('fridge', 'Refrigerator')), layout.cupboards.map(unit('cupboard', 'Cupboard')));

    const left = layout.homeless.map((s) => s.name);
    status.classList.toggle('bad', !layout.fits);
    swap(status, layout.fits
      ? `${layout.used} of ${layout.cap.total} slots used, ${layout.free} free.`
      : [h('strong', null, `${plural(left.length, 'thing does', 'things do')} not fit: `), left.slice(0, 6).join(', '), left.length > 6 ? ` and ${left.length - 6} more` : '', '. ',
        layout.fridgeOverflow ? 'Refrigerator ingredients need more refrigerator slots.' : 'Take something off or add a shelf.'],
      state.shelves.smallCup || state.shelves.mediumCups || state.shelves.largeCups ? null : ' There are no cups on your shelves.',
      state.shelves.placed.length ? h('button', {
        type: 'button', class: 'quiet', onclick: () => {
          const before = state.shelves.placed;
          store.setShelves({ placed: [] });
          toast('All ingredients were taken off.', { label: 'Undo', run: () => store.setShelves({ placed: before }) });
        },
      }, 'Take all off') : null);
  }

  function drawPicker() {
    const placed = new Set(state.shelves.placed);
    const canPlace = ix.ingredients.filter((i) => i.id !== 'hot-water' && storageOf(i, state.storage) !== 'none');
    const hit = (i) => !ui.find.trim() || matches(`${i.name} ${i.pack ?? ''}`, ui.find.trim());
    const chip = (i) => h('button', {
      type: 'button', class: 'chip', 'data-cat': i.category, 'aria-pressed': String(placed.has(i.id)), 'data-key': `chip-${i.id}`,
      title: i.pack ? `Season: ${i.pack}` : undefined, onclick: () => store.togglePlaced(i.id),
    }, i.name, storageOf(i, state.storage) === 'fridge' ? icon('snow', 'refrigerator only') : null);
    const byName = (a, b) => a.name.localeCompare(b.name);
    const groups = CATEGORIES.map((c) => [c, canPlace.filter((i) => i.category === c && hit(i)).sort(byName)]).filter(([, l]) => l.length);
    const season = canPlace.filter((i) => i.category === 'Season' && hit(i)).reverse();
    const on = season.filter((i) => placed.has(i.id)).length;
    swap(picker,
      groups.map(([c, l]) => [h('h3', null, c), h('div', { class: 'chips' }, l.map(chip))]),
      season.length ? h('details', { open: ui.open || Boolean(ui.find.trim()), ontoggle: (e) => { if (!ui.find.trim()) ui.open = e.target.open; } },
        h('summary', null, `Season ingredients${on ? `, ${on} placed` : ''}`), h('div', { class: 'chips' }, season.map(chip))) : null,
      !groups.length && !season.length ? h('p', { class: 'empty' }, `No ingredient matches “${ui.find}”.`) : null);
  }

  function drawTips() {
    const all = bestAdditions(ix, state.shelves, state, state.mood)
      .filter((b) => b.id !== 'ice' && b.id !== 'hot-water' && storageOf(ix.ing.get(b.id), state.storage) !== 'none')
      .filter((b) => ui.seasonTips || !ix.ing.get(b.id).pack);
    swap(tips,
      h('p', { class: 'hint' }, 'One more ingredient, and how many new drinks it brings with what you have.'),
      all.length ? h('ul', { class: 'lines' }, all.slice(0, 8).map((b) => h('li', null,
        h('div', null, h('strong', null, nameOf(ix, b.id)),
          h('small', { title: b.drinks.map((d) => d.name).join(', ') }, `${plural(b.drinks.length, 'new drink')}${b.avgPrice ? `, average ${money(b.avgPrice)}` : ''}`)),
        h('button', { type: 'button', 'aria-label': `Place ${nameOf(ix, b.id)}`, 'data-key': `tip-${b.id}`, onclick: () => store.togglePlaced(b.id) }, 'Place')))) : h('p', { class: 'empty' }, 'Nothing adds a drink on its own right now.'),
      toggle({ label: 'Include season ingredients', key: 'season-tips', checked: ui.seasonTips, onset: (v) => { ui.seasonTips = v; drawTips(); } }));
  }

  function drawDrinks() {
    swap(filters,
      segmented('With or without ice', [['all', 'All'], ['hot', 'No ice'], ['cold', 'Iced']], ui.temp, (v) => { ui.temp = v; drawDrinks(); }, 'temp'),
      h('label', { class: 'inline' }, 'Customer mood ', select({ 'data-key': 'mood', onchange: (e) => store.set({ mood: e.target.value }) }, MOODS.map((m) => [m.id, m.label]), state.mood)));
    const shown = drinks.filter((e) => (ui.temp === 'all' || isCold(e.drink) === (ui.temp === 'cold')) && (!ui.drinkFind.trim() || matches(e.drink.name, ui.drinkFind.trim())));
    swap(table, shown.length
      ? drinkTable({ ix, entries: shown, sort: ui, onsort: drawDrinks, openDrink })
      : h('p', { class: 'empty' }, 'No drinks match these filters.'));

    const real = drinks.filter((e) => !e.any && !e.orderOnly);
    const prices = real.filter((e) => e.price);
    const avg = (f) => (prices.length ? money(prices.reduce((a, e) => a + f(e), 0) / prices.length) : 'unknown');
    const cold = drinks.filter((e) => isCold(e.drink)).length;
    const water = drinks.some((e) => e.orderOnly);
    swap(summary,
      h('p', null, h('strong', null, plural(drinks.length, 'drink')), ` on your menu: ${cold} iced, ${drinks.length - cold} without ice. Average selling price ${avg((e) => e.price.value)}${prices.length < real.length ? ` (${plural(real.length - prices.length, 'drink has', 'drinks have')} no known price)` : ''}.`),
      state.shelves.placed.length ? null : h('p', { class: 'hint' }, 'Place ingredients to see more, or plan from a ', h('a', { href: '#list' }, 'Shopping List'), '.'),
      water ? h('p', { class: 'bad' }, 'Customers may still ask for Water. Place a teapot so you can serve it.') : null);
    swap(bar, h('span', { class: layout.fits ? '' : 'bad' }, `${layout.used} / ${layout.cap.total} slots`), h('span', null, `See ${plural(drinks.length, 'drink')}`));
  }

  return {
    el,
    update() {
      state = store.get();
      layout = arrange(state.shelves, ix, state.storage);
      drinks = makeableDrinks(ix, state.shelves, state, state.mood);
      drawSetup(); drawUnits(); drawPicker(); drawTips(); drawDrinks();
    },
  };
}
