import { freeTabReadyAt, lastStoreReset, nextStoreReset, unitCost } from '../logic.js';
import { h, money, nameOf, plural, select, swap, toast } from '../ui.js';

const TABS = [['free', 'Free'], ['plushie', 'Plushie'], ['ingredients', 'Ingredients'], ['gardening', 'Gardening']];
const CURRENCY = [['dollar', 'Dollars'], ['heart', 'Hearts'], ['ad', 'Free (ad or ticket)'], ['other', 'Other']];

const clock = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
function left(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const p = (n) => String(n).padStart(2, '0');
  return `${Math.floor(s / 3600)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
}

export default function penguinView({ ix, store }) {
  const countdown = h('p', { class: 'countdown' });
  const cards = h('div', { class: 'cards' });
  const log = h('div');
  const byName = new Map(ix.ingredients.map((i) => [i.name.toLowerCase(), i.id]));
  for (const s of ix.seeds) byName.set(s.name.toLowerCase(), `seed:${s.id}`);
  const labelOf = (item) => (item.startsWith('seed:') ? ix.seeds.find((s) => `seed:${s.id}` === item)?.name : ix.ing.has(item) ? nameOf(ix, item) : null) ?? item;

  const error = h('p', { class: 'bad', role: 'alert' });
  const form = h('form', { class: 'log', onsubmit: (e) => {
    e.preventDefault();
    const f = new FormData(form);
    const name = String(f.get('product')).trim();
    const qty = Number(f.get('qty'));
    const currency = f.get('currency');
    const price = currency === 'ad' ? 0 : Number(f.get('price'));
    if (!name || !(qty > 0) || !(price >= 0) || (currency !== 'ad' && f.get('price') === '')) { error.textContent = 'Fill in the item, the amount and the price.'; return; }
    error.textContent = '';
    store.set((s) => ({ deals: [{ at: Date.now(), tab: f.get('tab'), item: byName.get(name.toLowerCase()) ?? name, qty, price, currency }, ...s.deals] }));
    form.elements.product.value = form.elements.qty.value = form.elements.price.value = '';
    form.elements.product.focus();
  } },
  h('label', null, 'Tab', select({ name: 'tab' }, TABS, 'ingredients')),
  h('label', { class: 'grow' }, 'Item', h('input', { name: 'product', list: 'store-items', autocomplete: 'off' })),
  h('label', null, 'Amount', h('input', { name: 'qty', type: 'number', min: '1', inputmode: 'numeric' })),
  h('label', null, 'Total price', h('input', { name: 'price', type: 'number', min: '0', step: '0.01', inputmode: 'decimal' })),
  h('label', null, 'Paid with', select({ name: 'currency' }, CURRENCY, 'dollar')),
  h('button', { class: 'primary' }, 'Log purchase'),
  h('datalist', { id: 'store-items' }, [...ix.ingredients.map((i) => i.name), ...ix.seeds.map((s) => s.name)].sort().map((n) => h('option', { value: n }))));

  const el = h('div', { class: 'stack' },
    h('section', { class: 'panel', 'aria-labelledby': 'peng-h' }, h('h2', { id: 'peng-h' }, 'Mr. Penguin’s Store'), countdown, cards),
    h('section', { class: 'panel', 'aria-labelledby': 'deal-h' }, h('h2', { id: 'deal-h' }, 'Purchases'),
      h('p', { class: 'hint' }, 'Log what you buy to see your real cost per piece. It is used for ingredients with no standard cost.'), form, error, log));

  const setPenguin = (patch) => store.set((s) => ({ penguin: { ...s.penguin, ...patch } }));
  let state, timer, period;

  function drawCards() {
    const p = state.penguin;
    const now = Date.now();
    period = nextStoreReset(now);
    swap(cards, TABS.map(([id, label]) => {
      const claimed = (p.claimed[id] ?? 0) >= lastStoreReset(now);
      const freeAt = freeTabReadyAt(p.freeReset);
      return h('div', { class: 'card' }, h('h3', null, label),
        h('label', { class: 'check' }, h('input', {
          type: 'checkbox', checked: claimed, 'data-key': `claim-${id}`,
          onchange: (e) => setPenguin({ claimed: { ...p.claimed, [id]: e.target.checked ? Date.now() : 0 } }),
        }), h('span', null, 'Ad item collected', h('small', null, claimed ? `new one at ${clock(period)}` : 'ready now'))),
        id === 'free'
          ? [h('p', null, 'Other five slots', h('small', { 'data-free': '' }, freeAt > now ? '' : 'can be reset now')),
            h('button', { type: 'button', 'data-key': 'free-reset', onclick: () => {
              const before = p.freeReset;
              setPenguin({ freeReset: Date.now() });
              toast('Free tab reset noted.', { label: 'Undo', run: () => setPenguin({ freeReset: before }) });
            } }, 'I pressed reset')]
          : h('label', { class: 'check' }, h('input', {
            type: 'checkbox', checked: Boolean(p.bought[id]), 'data-key': `bought-${id}`,
            onchange: (e) => setPenguin({ bought: { ...p.bought, [id]: e.target.checked } }),
          }), h('span', null, 'Bought from the five slots', h('small', null, p.bought[id] ? 'refresh with an ad or a Penguin Phone, then untick' : 'one purchase per refresh'))));
    }));
    tick();
  }

  function tick() {
    const now = Date.now();
    if (now >= period) return drawCards();
    swap(countdown, 'New ad items in ', h('strong', null, left(period - now)), ` at ${clock(period)} your time (midday and midnight in Korea).`);
    const free = cards.querySelector('[data-free]');
    const at = freeTabReadyAt(state.penguin.freeReset);
    if (free) free.textContent = at > now ? `can be reset in ${left(at - now)}` : 'can be reset now';
  }

  function drawLog() {
    if (!state.deals.length) return swap(log, h('p', { class: 'empty' }, 'No purchases logged yet.'));
    swap(log, h('div', { class: 'scroll' }, h('table', null,
      h('thead', null, h('tr', null, ['Item', 'Amount', 'Paid', 'Per piece', 'Against standard', ''].map((t, i) => h('th', { scope: 'col', class: i && i < 5 ? 'num' : '' }, t)))),
      h('tbody', null, state.deals.map((d, i) => {
        const each = d.price / d.qty;
        const std = ix.ing.has(d.item) && ix.ing.get(d.item).unit === 'dollar' && d.currency === 'dollar' ? unitCost(d.item, ix).dollars : null;
        const diff = std ? Math.round((each / std - 1) * 100) : null;
        const amount = (n) => (d.currency === 'ad' ? 'Free' : d.currency === 'dollar' ? money(n) : `${Math.round(n * 100) / 100}${d.currency === 'heart' ? (n === 1 ? ' heart' : ' hearts') : ''}`);
        return h('tr', null,
          h('th', { scope: 'row' }, labelOf(d.item), h('small', null, `${TABS.find((t) => t[0] === d.tab)?.[1] ?? 'Store'}, ${new Date(d.at).toLocaleDateString()}`)),
          h('td', { class: 'num' }, String(d.qty)), h('td', { class: 'num' }, amount(d.price)), h('td', { class: 'num' }, amount(each)),
          h('td', { class: 'num' }, diff === null ? '–' : diff === 0 ? 'same' : `${Math.abs(diff)}% ${diff < 0 ? 'cheaper' : 'dearer'}`),
          h('td', null, h('button', { type: 'button', class: 'quiet', 'aria-label': `Delete purchase of ${labelOf(d.item)}`, onclick: () => {
            const before = state.deals;
            store.set({ deals: before.filter((_, j) => j !== i) });
            toast('Purchase deleted.', { label: 'Undo', run: () => store.set({ deals: before }) });
          } }, 'Delete')));
      })))), state.deals.length > 1 ? h('p', { class: 'hint' }, plural(state.deals.length, 'purchase'), ' logged.') : null);
  }

  return {
    el,
    update() {
      state = store.get();
      drawCards(); drawLog();
      clearInterval(timer);
      timer = setInterval(tick, 1000);
    },
    leave() { clearInterval(timer); },
  };
}
