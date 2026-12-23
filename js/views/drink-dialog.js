import { MOODS, placeForList, recipeCost, resolveRecipe, sellPrice, shoppingList } from '../logic.js';
import { costCell, h, nameOf, plural, priceCell, slotName, stepper, swap, toast } from '../ui.js';
import { tempTag } from './drink-table.js';

/** Dialog with everything known about one drink. Returns open(id). */
export function createDrinkDialog(app) {
  const { ix, store } = app;
  const dialog = document.getElementById('drink');
  let id = null, hints = null;

  const draw = () => {
    if (!id) return;
    const s = store.get();
    const drink = ix.drink.get(id);
    const r = resolveRecipe(drink, ix, () => true);
    const price = sellPrice(drink, 'heart', s.prices);
    const known = drink.recipe.length > 0;
    const mine = hints?.filter((x) => x.d === id) ?? [];
    const who = ix.customers.filter((c) => c.drinks.includes(id)).map((c) => c.name);

    swap(dialog,
      h('form', { method: 'dialog', class: 'sheet-head' }, h('h2', { id: 'drink-title' }, drink.name), h('button', { class: 'quiet' }, 'Close')),
      h('p', null, tempTag(drink), drink.pack ? h('span', { class: 'tag season' }, `Season: ${drink.pack}${drink.packInferred ? '?' : ''}`) : null, ' ', drink.desc),
      drink.removed ? h('p', { class: 'bad' }, 'The spreadsheet says this recipe was removed from the game.') : null,
      drink.unverified ? h('p', { class: 'bad' }, drink.unverified) : null,
      drink.incomplete ? h('p', { class: 'bad' }, 'Part of this recipe is still missing from the spreadsheet.') : null,

      h('h3', null, drink.ordered ? 'Recipe, in this order' : 'Recipe'),
      known ? h(drink.ordered ? 'ol' : 'ul', { class: 'recipe' }, drink.recipe.map((x) => {
        const group = x.startsWith('@') && x !== '@any' ? ix.groups[x.slice(1)] : null;
        return h('li', null, slotName(ix, x), h('small', null, group ? group.map((g) => nameOf(ix, g)).join(', ') : ix.ing.get(x)?.source));
      })) : h('p', { class: 'empty' }, 'Nobody has added this recipe to the spreadsheet yet.'),
      known && r ? h('p', null, 'Costs ', costCell(ix, recipeCost(r.uses, ix, s), r.any), ' to make.') : null,

      h('h3', null, 'Selling price'),
      price ? h('dl', { class: 'moods' }, MOODS.map((m) => h('div', null, h('dt', null, m.label), h('dd', null, priceCell(sellPrice(drink, m.id, s.prices)))))) : h('p', { class: 'hint' }, 'Not known yet. Sell one to a very happy customer and note what they paid.'),
      h('label', { class: 'field' }, h('span', null, 'Very happy price you saw', h('small', null, 'replaces the spreadsheet price')),
        h('input', {
          type: 'number', min: '0', step: '0.01', inputmode: 'decimal', 'data-key': 'my-price', value: s.prices[id] === undefined ? '' : String(s.prices[id]),
          onchange: (e) => store.setEntry('prices', id, e.target.value === '' ? null : Math.max(0, e.target.valueAsNumber)),
        })),

      known && !drink.removed && !drink.incomplete ? [
        stepper({ label: 'On your Shopping List', key: 'dialog-list', value: s.list[id] ?? 0, onset: (n) => store.setListed(id, n) }),
        drink.recipe.includes('@any') ? null : h('div', { class: 'row' }, h('button', {
          type: 'button', onclick: () => {
            const before = store.get().shelves;
            const ids = shoppingList(ix, { [id]: 1 }, { choices: s.choices, shelves: before, saved: s }).rows.map((x) => x.id);
            store.set({ shelves: placeForList(before, ids) });
            dialog.close();
            app.go('shelves');
            toast(`Everything for ${drink.name} is on your shelves.`, { label: 'Undo', run: () => store.set({ shelves: before }) });
          },
        }, 'Place its ingredients'))] : null,

      h('h3', null, 'What customers say'),
      who.length ? h('p', { class: 'hint' }, `Known to be ordered by ${who.join(', ')}.`) : null,
      hints === null ? h('p', { class: 'hint' }, 'Loading hints…')
        : mine.length ? h('ul', { class: 'quotes' }, mine.map((x) => h('li', null, x.h, h('small', null, x.c, x.v ? ', not verified' : ''))))
          : h('p', { class: 'hint' }, 'No order hints recorded for this drink.'),
      mine.length > 3 ? h('p', { class: 'hint' }, plural(mine.length, 'hint'), '.') : null);
  };

  store.subscribe(() => { if (dialog.open) draw(); });
  dialog.addEventListener('close', () => { id = null; });
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });

  return (drinkId) => {
    id = drinkId;
    draw();
    dialog.showModal();
    dialog.scrollTop = 0;
    app.loadHints().then((all) => { hints = all; if (dialog.open) draw(); }, () => { hints = []; if (dialog.open) draw(); });
  };
}
