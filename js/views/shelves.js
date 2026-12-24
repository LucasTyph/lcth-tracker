import { makeDraggable } from '../drag.js';
import { CUPS, LIMITS, arrange, biggestCup, cupFor, kettlePerShelf, moveItem, removeItem, shelvesNeeded, storageOf } from '../layout.js';
import { MOODS, bestAdditions, makeableDrinks } from '../logic.js';
import { TYPES, h, icon, matches, money, nameOf, plural, searchBox, segmented, select, stepper, swap, toast, toggle } from '../ui.js';
import { drinkTable } from './drink-table.js';

const CATEGORIES = ['Tea leaves', 'Fruit', 'Other'];

export default function shelvesView({ ix, store, openDrink }) {
  const ui = { find: '', drinkFind: '', type: 'all', sort: 'price', desc: true, seasonTips: false, open: false, picked: null };

  const setup = h('div', { class: 'setup' });
  const units = h('div', { class: 'units' });
  const status = h('div', { class: 'status' });
  const picked = h('div', { class: 'picked', role: 'status' });
  const picker = h('div', { class: 'picker' });
  const alert = h('div', { role: 'status' });
  const summary = h('div', { class: 'summary' });
  const tips = h('div', { class: 'tips' });
  const filters = h('div', { class: 'row' });
  const table = h('div');
  const bar = h('a', { class: 'jump', href: '#shelves', onclick: (e) => { e.preventDefault(); drinksEl.scrollIntoView({ behavior: 'smooth' }); } });

  const drinksEl = h('section', { class: 'panel results', 'aria-labelledby': 'drinks-h' },
    h('h2', { id: 'drinks-h' }, 'Drinks you can make'), alert, summary,
    h('div', { class: 'row' }, searchBox('Find a drink you can make', 'Find a drink', (v) => { ui.drinkFind = v; drawDrinks(); })),
    filters, table);

  const el = h('div', { class: 'split' },
    h('div', { class: 'stack' },
      h('section', { class: 'panel', 'aria-labelledby': 'setup-h' }, h('h2', { id: 'setup-h' }, 'Your tea house'), setup),
      h('section', { class: 'panel', 'aria-labelledby': 'units-h' }, h('h2', { id: 'units-h' }, 'Shelves'), status, units, picked),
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
      toggle({ label: 'Small cup', note: 'holds 2 ingredients', key: 'smallCup', checked: s.smallCup, onset: (v) => store.setShelves({ smallCup: v }) }),
      step('Medium cups', 'mediumCups', 'hold 3 ingredients'), step('Large cups', 'largeCups', 'hold any recipe'),
      step('Kettles', 'teapots', 'Hot Water'),
      toggle({ label: 'Ice machine', note: 'takes no slot', key: 'ice', checked: s.ice, onset: (v) => store.setShelves({ ice: v }) }));
  }

  // ------------------------------------------------------- arranging shelves

  const unitName = (u) => `${u.kind === 'fridge' ? 'Refrigerator' : 'Cupboard'} ${Number(u.id.slice(1)) + 1}`;
  const itemByKey = (key) => layout.units.flatMap((u) => u.slots).find((s) => s?.key === key);

  function move(key, pos) {
    ui.picked = null;
    const result = moveItem(state.shelves, key, pos, ix, state.storage);
    if (result.error) toast(result.error);
    store.set({ shelves: result.shelves ?? state.shelves });
  }
  function press(pos, item) {
    if (ui.picked && ui.picked !== item?.key) { move(ui.picked, pos); return; }
    ui.picked = ui.picked ? null : item.key;
    drawUnits();
  }

  makeDraggable(units, {
    onstart: (key) => { ui.picked = null; swap(picked); units.classList.toggle('fridge-only', Boolean(itemByKey(key)?.fridgeOnly)); },
    ondrop: (key, pos) => { units.classList.remove('fridge-only'); if (pos) move(key, pos); else drawUnits(); },
  });

  function drawUnits() {
    const lifted = ui.picked && itemByKey(ui.picked);
    if (!lifted) ui.picked = null;
    const slot = (u) => (item, i) => {
      const pos = `${u.id}:${i}`;
      const place = `${unitName(u)}, slot ${i + 1}`;
      if (item) {
        return h('button', {
          type: 'button', class: `slot ${item.kind}`, 'data-cat': item.category, 'data-pos': pos, 'data-item': item.key, 'data-key': pos,
          'aria-pressed': String(item.key === ui.picked), 'aria-label': `${item.name}, ${place}`, onclick: () => press(pos, item),
        }, h('i', { 'aria-hidden': 'true' }), h('span', null, item.name));
      }
      return lifted && (!lifted.fridgeOnly || u.kind === 'fridge')
        ? h('button', { type: 'button', class: 'slot free', 'data-pos': pos, 'data-key': pos, 'aria-label': `Move to ${place}`, onclick: () => press(pos, null) })
        : h('div', { class: 'slot free', 'data-pos': pos });
    };
    swap(units, layout.units.map((u) => h('div', { class: `unit ${u.kind}` },
      h('h3', null, unitName(u), h('small', null, `${u.slots.filter(Boolean).length} of 12`)),
      h('div', { class: 'slots' }, u.slots.map(slot(u))))));

    swap(picked, lifted ? [
      h('span', null, 'Choose a slot for ', h('strong', null, lifted.name), '.'),
      h('button', { type: 'button', onclick: () => { const key = ui.picked; ui.picked = null; store.set({ shelves: removeItem(state.shelves, key) }); } }, 'Take off'),
      h('button', { type: 'button', onclick: () => { ui.picked = null; drawUnits(); } }, 'Cancel')] : null);
  }

  function drawStatus() {
    const left = layout.homeless.map((s) => s.name);
    const known = drinks.filter((e) => e.open !== null);
    const single = known.filter((e) => e.open <= 1).length;
    swap(status,
      layout.fits ? h('p', null, `${layout.used} of ${layout.cap.total} slots used, ${layout.free} free. `, h('strong', null, `${single} of ${plural(known.length, 'drink')}`), ' can be made without changing shelves.')
        : h('p', { class: 'bad' }, h('strong', null, `${plural(left.length, 'thing does', 'things do')} not fit: `), left.slice(0, 6).join(', '), left.length > 6 ? ` and ${left.length - 6} more` : '', '. ',
          layout.fridgeOverflow ? 'Refrigerator ingredients need more refrigerator slots.' : 'Take something off or add a shelf.'),
      layout.used ? h('p', { class: 'hint' }, 'Drag things to rearrange them. On a touch screen, press and hold first. You can also tap one thing, then tap the slot to move it to.') : null,
      h('div', { class: 'row' },
        layout.kettles.size < layout.units.length && layout.free > 0 ? h('button', { type: 'button', 'data-key': 'kettles', onclick: () => {
          const before = state.shelves;
          store.set({ shelves: kettlePerShelf(before, ix, state.storage) });
          toast('Every shelf with room has a kettle.', { label: 'Undo', run: () => store.set({ shelves: before }) });
        } }, 'Put a kettle on every shelf') : null,
        state.shelves.placed.length ? h('button', { type: 'button', class: 'quiet', onclick: () => {
          const before = state.shelves;
          store.setShelves({ placed: [] });
          toast('All ingredients were taken off.', { label: 'Undo', run: () => store.set({ shelves: before }) });
        } }, 'Take all ingredients off') : null));
  }

  // ------------------------------------------------------------- ingredients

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

  // ------------------------------------------------------------------ drinks

  function drawAlert() {
    const tooBig = drinks.filter((e) => e.cup);
    if (!tooBig.length) { swap(alert); return; }
    const count = (cup) => tooBig.filter((e) => e.cup === cup).length;
    const parts = CUPS.filter(count).map((c) => `${count(c)} need${count(c) === 1 ? 's' : ''} a ${c.name.toLowerCase()}`);
    const names = tooBig.map((e) => e.drink.name).sort((a, b) => a.localeCompare(b));
    const next = CUPS.findLast(count);
    swap(alert, h('div', { class: 'alert' },
      h('p', null, h('strong', null, biggestCup(state.shelves) ? `${plural(tooBig.length, 'drink does', 'drinks do')} not fit in your cups. ` : 'You have no cups on your shelves. '), `${parts.join(', ')}.`),
      h('details', null, h('summary', null, 'Show them'), h('p', null, names.join(', '), '.')),
      h('button', { type: 'button', 'data-key': 'add-cup', onclick: () => store.setShelves({ [next.id]: next.id === 'smallCup' ? true : state.shelves[next.id] + 1 }) }, `Place a ${next.name.toLowerCase()}`)));
  }

  function drawDrinks() {
    swap(filters,
      segmented('Drink type', [['all', 'All'], ...Object.entries(TYPES)], ui.type, (v) => { ui.type = v; drawDrinks(); }, 'type'),
      h('label', { class: 'inline' }, 'Customer mood ', select({ 'data-key': 'mood', onchange: (e) => store.set({ mood: e.target.value }) }, MOODS.map((m) => [m.id, m.label]), state.mood)));
    const shown = drinks.filter((e) => (ui.type === 'all' || e.drink.type === ui.type) && (!ui.drinkFind.trim() || matches(e.drink.name, ui.drinkFind.trim())));
    swap(table, shown.length
      ? drinkTable({ ix, entries: shown, sort: ui, onsort: drawDrinks, openDrink })
      : h('p', { class: 'empty' }, 'No drinks match these filters.'));

    const real = drinks.filter((e) => !e.any && !e.orderOnly);
    const prices = real.filter((e) => e.price);
    const avg = prices.length ? money(prices.reduce((a, e) => a + e.price.value, 0) / prices.length) : 'unknown';
    const types = Object.entries(TYPES).map(([t, label]) => [drinks.filter((e) => e.drink.type === t).length, label]).filter(([n]) => n).map(([n, label]) => `${n} ${label}`);
    swap(summary,
      h('p', null, h('strong', null, plural(drinks.length, 'drink')), ` on your menu: ${types.join(', ')}. Average selling price ${avg}${prices.length < real.length ? ` (${plural(real.length - prices.length, 'drink has', 'drinks have')} no known price)` : ''}.`),
      state.shelves.placed.length ? null : h('p', { class: 'hint' }, 'Place ingredients to see more, or plan from a ', h('a', { href: '#list' }, 'Shopping List'), '.'),
      drinks.some((e) => e.orderOnly) ? h('p', { class: 'bad' }, 'Customers may still ask for Water. Place a kettle so you can serve it.') : null);
    swap(bar, h('span', { class: layout.fits ? '' : 'bad' }, `${layout.used} / ${layout.cap.total} slots`), h('span', null, `See ${plural(drinks.length, 'drink')}`));
  }

  return {
    el,
    update() {
      state = store.get();
      layout = arrange(state.shelves, ix, state.storage);
      const holds = biggestCup(state.shelves);
      drinks = makeableDrinks(ix, state.shelves, state, state.mood).map((e) => {
        const cup = cupFor(e.drink);
        return { ...e, cup: cup.holds > holds ? cup : null, open: e.any || e.orderOnly ? null : shelvesNeeded(e.uses, layout) };
      });
      drawSetup(); drawUnits(); drawStatus(); drawPicker(); drawTips(); drawAlert(); drawDrinks();
    },
  };
}
