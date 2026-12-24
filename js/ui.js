// Small DOM helpers shared by every tab.

const SVG = 'http://www.w3.org/2000/svg';

/** h('button', { class: 'x', onclick }, 'text', node, ...) */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && !['list', 'form', 'type'].includes(k) && typeof v !== 'string') el[k] = v;
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

const ICONS = {
  snow: 'M8 1v14M2 4.5l12 7M14 4.5l-12 7M6 2l2 2 2-2M6 14l2-2 2 2',
  plus: 'M8 3v10M3 8h10',
  close: 'M4 4l8 8M12 4l-8 8',
};
export function icon(name, label) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('class', `icon icon-${name}`);
  if (label) { svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', label); } else svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}

/** Replaces children, then puts focus back on the element with the same data-key. */
export function swap(el, ...children) {
  const active = el.contains(document.activeElement) ? document.activeElement : null;
  const key = active?.dataset.key;
  const typed = key && active.matches('input') ? active.value : null;
  el.replaceChildren(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  if (!key) return;
  const next = el.querySelector(`[data-key="${CSS.escape(key)}"]`);
  if (!next) return;
  if (typed !== null && next.matches('input')) next.value = typed;
  next.focus({ preventScroll: true });
}

export const money = (n) => `${n < 0 ? '−' : ''}$${Math.abs(n).toFixed(2)}`;
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const nameOf = (ix, id) => ix.ing.get(id)?.name ?? id;

/** The game's three drink types. */
export const TYPES = { basic: 'Basic', cold: 'Cold', season: 'Season' };

const GROUP_LABEL = { peppermints: 'Any peppermint', sweeteners: 'Sugar or Honey', 'flower-tea': 'Any flower', fruit: 'Any fruit', any: 'Any ingredient' };
export const slotName = (ix, r) => (r.startsWith('@') ? GROUP_LABEL[r.slice(1)] : nameOf(ix, r));
export const groupLabel = (g) => ({ peppermints: 'Peppermint', sweeteners: 'Sweetener', 'flower-tea': 'Flower', fruit: 'Fruit' }[g]);
export const recipeText = (ix, drink) => (drink.recipe.length ? drink.recipe.map((r) => slotName(ix, r)).join(', ') : 'Recipe not known yet');

/** "$1.90" with a second line for hearts and items that have no price. */
export function costCell(ix, cost, any = 0) {
  const extra = [];
  if (cost.hearts) extra.push(plural(cost.hearts, 'heart'));
  if (cost.items.length) extra.push(plural(cost.items.length, 'item'));
  if (any) extra.push(`any ${any}`);
  const names = cost.items.map((id) => nameOf(ix, id)).join(', ');
  if (!cost.dollars && extra.length) return h('span', { title: names || undefined }, extra.join(' + '));
  const dollars = cost.most ? h('span', { title: 'At most: drying or roasting can give extra leaves. Log batches to get your average.' }, `≤${money(cost.dollars)}`) : money(cost.dollars);
  return [dollars, extra.length ? h('small', { title: names || undefined }, `+ ${extra.join(' + ')}`) : null];
}

export function priceCell(price) {
  if (!price) return h('span', { class: 'unknown', title: 'No price in the spreadsheet yet. Open the drink to add one.' }, 'unknown');
  return price.estimated ? h('span', { title: 'Worked out from the very happy price' }, `≈${money(price.value)}`) : money(price.value);
}

export function stepper({ label, note, value, min = 0, max = 999, key, onset }) {
  const id = `f-${key}`;
  const set = (n) => { if (Number.isFinite(n)) onset(Math.min(max, Math.max(min, Math.round(n)))); };
  const input = h('input', {
    id, type: 'number', inputmode: 'numeric', min: String(min), max: String(max), 'data-key': key,
    onchange: (e) => { const n = e.target.valueAsNumber; e.target.value = String(Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : value); set(n); },
  });
  input.value = String(value);
  const step = (d, text) => h('button', {
    type: 'button', class: 'step', 'aria-label': `${d < 0 ? 'Fewer' : 'More'}: ${label}`, 'data-key': `${key}${d}`,
    disabled: d < 0 ? value <= min : value >= max, onclick: () => set(value + d),
  }, text);
  return h('div', { class: 'field' },
    h('label', { for: id }, label, note ? h('small', null, note) : null),
    h('div', { class: 'stepper' }, step(-1, '−'), input, step(1, '+')));
}

export function toggle({ label, note, checked, key, onset }) {
  return h('label', { class: 'field toggle' },
    h('span', null, label, note ? h('small', null, note) : null),
    h('input', { type: 'checkbox', role: 'switch', checked, 'data-key': key, onchange: (e) => onset(e.target.checked) }));
}

export function segmented(label, options, value, onset, key) {
  return h('div', { class: 'segmented', role: 'group', 'aria-label': label },
    options.map(([v, text]) => h('button', { type: 'button', 'aria-pressed': String(v === value), 'data-key': `${key}-${v}`, onclick: () => onset(v) }, text)));
}

export const select = (props, options, value) =>
  h('select', props, options.map(([v, text]) => h('option', { value: v, selected: v === value }, text)));

export const searchBox = (label, placeholder, oninput) =>
  h('input', { type: 'search', class: 'search', 'aria-label': label, placeholder, autocomplete: 'off', oninput: (e) => oninput(e.target.value) });

/** True when every word of the query appears in the text. */
export function matches(text, query) {
  const t = text.toLowerCase();
  return query.toLowerCase().split(/\s+/).every((w) => t.includes(w));
}

export function toast(message, action) {
  const box = document.getElementById('toast');
  clearTimeout(toast.timer);
  box.replaceChildren(h('span', null, message), ...(action ? [h('button', { type: 'button', onclick: () => { box.replaceChildren(); action.run(); } }, action.label)] : []));
  toast.timer = setTimeout(() => box.replaceChildren(), 6000);
}
