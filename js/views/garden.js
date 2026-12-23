import { parseYieldPaste, unitCost, yieldStats } from '../logic.js';
import { h, money, nameOf, plural, swap, toast } from '../ui.js';

const KINDS = [['drying', 'Drying'], ['roasting', 'Roasting'], ['seed', 'Garden']];
const pct = (n) => `${Math.round(n * 100)}%`;

export default function gardenView({ ix, store }) {
  const label = (key) => {
    if (key.startsWith('seed:')) return ix.seeds.find((s) => `seed:${s.id}` === key)?.name ?? key;
    const p = ix.process.get(key);
    return p ? `${nameOf(ix, p.input)} → ${nameOf(ix, p.output)}` : key;
  };

  const picker = h('select', { name: 'key' },
    h('optgroup', { label: 'Drying' }, ix.processing.filter((p) => p.kind === 'drying').map((p) => h('option', { value: p.id }, label(p.id)))),
    h('optgroup', { label: 'Roasting' }, ix.processing.filter((p) => p.kind === 'roasting').map((p) => h('option', { value: p.id }, label(p.id)))),
    h('optgroup', { label: 'Garden harvest' }, ix.seeds.map((s) => h('option', { value: `seed:${s.id}` }, s.name))));
  const error = h('p', { class: 'bad', role: 'alert' });
  const form = h('form', { class: 'log', onsubmit: (e) => {
    e.preventDefault();
    const input = form.elements.input.valueAsNumber, output = form.elements.output.valueAsNumber;
    if (!(input > 0) || !(output >= 0)) { error.textContent = 'Enter how many went in and how many came out.'; return; }
    error.textContent = '';
    store.set((s) => ({ yields: [{ key: picker.value, input, output, at: Date.now() }, ...s.yields] }));
    form.elements.output.value = '';
    form.elements.output.focus();
  } },
  h('label', { class: 'grow' }, 'What you made', picker),
  h('label', null, 'Put in', h('input', { name: 'input', type: 'number', min: '1', inputmode: 'numeric' })),
  h('label', null, 'Got out', h('input', { name: 'output', type: 'number', min: '0', inputmode: 'numeric' })),
  h('button', { class: 'primary' }, 'Log batch'));

  const paste = h('textarea', { rows: 5, 'aria-label': 'Batches to import', placeholder: 'Oolong Tea Leaf, 9, 13\nBlack Tea Leaf, 9, 11\nTea Tree Seed, 6, 18' });
  const report = h('p', { class: 'hint', role: 'status' });
  const importer = h('details', null, h('summary', null, 'Import from a spreadsheet'),
    h('p', { class: 'hint' }, 'Paste one batch per line: the finished ingredient (or the seed), how many went in, how many came out. Columns copied from a sheet work too.'),
    paste, h('button', { type: 'button', onclick: () => {
      const { entries, errors } = parseYieldPaste(paste.value, ix);
      if (entries.length) { store.set((s) => ({ yields: [...entries, ...s.yields] })); paste.value = ''; }
      report.textContent = `${plural(entries.length, 'batch', 'batches')} imported. ${errors.slice(0, 5).join(' ')}${errors.length > 5 ? ` And ${errors.length - 5} more lines were skipped.` : ''}`;
    } }, 'Import batches'), report);

  const results = h('div');
  const recent = h('div');
  const el = h('div', { class: 'split' },
    h('div', { class: 'stack' },
      h('section', { class: 'panel', 'aria-labelledby': 'log-h' }, h('h2', { id: 'log-h' }, 'Log a batch'), form, error, importer),
      h('section', { class: 'panel', 'aria-labelledby': 'recent-h' }, h('h2', { id: 'recent-h' }, 'Your log'), recent)),
    h('section', { class: 'panel', 'aria-labelledby': 'yield-h' }, h('h2', { id: 'yield-h' }, 'What you usually get'),
      h('p', { class: 'hint' }, 'The average is pieces out for each one in. After 3 batches you also get a 95% range, and after 5 the most likely chance that a leaf doubles or triples, assuming each leaf is rolled on its own.'), results));
  let state;

  function drawResults() {
    const by = Map.groupBy ? Map.groupBy(state.yields, (y) => y.key) : state.yields.reduce((m, y) => m.set(y.key, [...(m.get(y.key) ?? []), y]), new Map());
    const row = (key, outId) => {
      const s = yieldStats(by.get(key) ?? []);
      const seed = key.startsWith('seed:') ? ix.seeds.find((x) => `seed:${x.id}` === key) : null;
      const cost = outId ? unitCost(outId, ix, state) : null;
      const inferred = !seed && ix.process.get(key).inferred;
      const about = seed ? [seed.output ? `gives ${nameOf(ix, seed.output)}` : seed.outputName, seed.cost ? (seed.currency === 'heart' ? plural(seed.cost, 'heart') : money(seed.cost)) : null].filter(Boolean).join(', ')
        : inferred ? 'worked out from the ingredient names' : null;
      return h('tr', null, h('th', { scope: 'row' }, label(key), about ? h('small', null, about) : null),
        h('td', { class: 'num' }, s ? [h('strong', null, `×${s.mean.toFixed(2)}`), s.margin === null ? null : h('small', null, `±${s.margin.toFixed(2)}`)] : '–'),
        h('td', { class: 'num' }, !s || seed ? '–' : s.odds ? [`${pct(s.odds.double)} / ${pct(s.odds.triple)}`, s.outside ? h('small', null, `${s.outside} left out`) : null] : h('small', null, 'needs 5 batches')),
        h('td', { class: 'num' }, s ? [String(s.batches), h('small', null, `${s.input} in, ${s.output} out`)] : '–'),
        h('td', { class: 'num' }, cost?.basis === 'garden' ? `≈${cost.hearts ? plural(Math.round(cost.hearts * 100) / 100, 'heart') : money(cost.dollars)}` : '–'));
    };
    swap(results, KINDS.map(([kind, title]) => {
      const items = kind === 'seed' ? ix.seeds.map((s) => [`seed:${s.id}`, s.output]) : ix.processing.filter((p) => p.kind === kind).map((p) => [p.id, p.output]);
      return [h('h3', null, title), h('div', { class: 'scroll' }, h('table', null,
        h('thead', null, h('tr', null, [kind === 'seed' ? 'Seed' : 'Recipe', 'Average', 'Double / triple', 'Batches', 'Cost each'].map((t, i) => h('th', { scope: 'col', class: i ? 'num' : '' }, t)))),
        h('tbody', null, items.sort((a, b) => by.has(b[0]) - by.has(a[0])).map(([k, o]) => row(k, o)))))];
    }));
  }

  function drawRecent() {
    swap(recent, state.yields.length ? [h('ul', { class: 'lines' }, state.yields.slice(0, 15).map((y, i) => h('li', null,
      h('div', null, label(y.key), h('small', null, `${y.input} in, ${y.output} out, ${new Date(y.at).toLocaleDateString()}`)),
      h('button', { type: 'button', class: 'quiet', 'aria-label': `Delete batch ${label(y.key)}`, onclick: () => {
        const before = state.yields;
        store.set({ yields: before.filter((_, j) => j !== i) });
        toast('Batch deleted.', { label: 'Undo', run: () => store.set({ yields: before }) });
      } }, 'Delete')))),
    state.yields.length > 15 ? h('p', { class: 'hint' }, `Showing the latest 15 of ${state.yields.length}.`) : null]
      : h('p', { class: 'empty' }, 'Nothing logged yet. Try your next drying rack: how many leaves went in, and how many came out?'));
  }

  return { el, update() { state = store.get(); drawResults(); drawRecent(); } };
}
