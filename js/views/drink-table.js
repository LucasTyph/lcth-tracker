import { TYPES, costCell, h, money, nameOf, priceCell, recipeText } from '../ui.js';

const COLUMNS = [['name', 'Drink'], ['cost', 'Cost'], ['price', 'Sells for'], ['profit', 'Profit']];
const VALUE = {
  name: (e) => e.drink.name.toLowerCase(),
  cost: (e) => e.cost.dollars + e.cost.items.length * 1e-3,
  price: (e) => e.price?.value ?? null,
  profit: (e) => e.profit,
};

export function sortEntries(entries, { sort, desc }) {
  const get = VALUE[sort];
  return [...entries].sort((a, b) => {
    const x = get(a), y = get(b);
    if (x === null || y === null) return (x === null) - (y === null); // unknown last, both ways
    const d = typeof x === 'string' ? x.localeCompare(y) : x - y;
    return (desc ? -d : d) || a.drink.name.localeCompare(b.drink.name);
  });
}

export const typeTag = (drink) => h('span', { class: `tag ${drink.type}` }, TYPES[drink.type]);

/** Sortable table of drinks, drawing at most `limit` rows. `extra(entry)` adds a last column. */
export function drinkTable({ ix, entries, sort, onsort, openDrink, extra, limit = Infinity }) {
  const head = COLUMNS.map(([id, label]) => h('th', { scope: 'col', class: id === 'name' ? '' : 'num', 'aria-sort': sort.sort === id ? (sort.desc ? 'descending' : 'ascending') : undefined },
    h('button', {
      type: 'button', 'data-key': `sort-${id}`,
      onclick: () => { if (sort.sort === id) sort.desc = !sort.desc; else { sort.sort = id; sort.desc = id !== 'name' && id !== 'cost'; } onsort(); },
    }, label)));
  const row = (e) => h('tr', null,
    h('th', { scope: 'row' },
      h('button', { type: 'button', class: 'link', 'data-key': `drink-${e.drink.id}`, onclick: () => openDrink(e.drink.id) }, e.drink.name), ' ',
      typeTag(e.drink), e.cup ? h('span', { class: 'tag needs-cup' }, `Needs a ${e.cup.name.toLowerCase()}`) : null, e.drink.ordered ? h('span', { class: 'tag' }, 'In order') : null,
      h('small', null, e.orderOnly ? 'Can be ordered, but you have no Hot Water' : e.uses && !e.any ? e.uses.map((id) => nameOf(ix, id)).join(', ') : recipeText(ix, e.drink), e.open > 1 ? ` (${e.open} shelves)` : null)),
    h('td', { class: 'num', 'data-label': 'Cost' }, e.drink.recipe.length ? costCell(ix, e.cost, e.any) : '–'),
    h('td', { class: 'num', 'data-label': 'Sells for' }, priceCell(e.price)),
    h('td', { class: 'num', 'data-label': 'Profit' }, e.profit === null || e.any ? '–' : [`${e.cost.most ? '≥' : ''}${money(e.profit)}`, e.before ? h('small', null, `before ${e.before}`) : null]),
    extra ? h('td', { class: 'num' }, extra(e)) : null);
  return h('table', { class: 'drinks' },
    h('thead', null, h('tr', null, head, extra ? h('th', { scope: 'col' }, h('span', { class: 'visually-hidden' }, 'Shopping List')) : null)),
    h('tbody', null, sortEntries(entries, sort).slice(0, limit).map(row)));
}
