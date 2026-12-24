import { gardenYield, parseYieldPaste, round2, unitCost, yieldStats } from '../logic.js';
import { h, money, nameOf, plural, stepper, swap, toast } from '../ui.js';

const KINDS = [['drying', 'Drying'], ['roasting', 'Roasting']];
const POTS = [['small', 'Small pots', 1], ['medium', 'Medium pots', 2], ['large', 'Large pots', 3]];
const pct = (n) => `${Math.round(n * 100)}%`;

export default function gardenView({ ix, store }) {
  const label = (key) => {
    if (key.startsWith('seed:')) return ix.seeds.find((s) => `seed:${s.id}` === key)?.name ?? key;
    const p = ix.process.get(key);
    return p ? `${nameOf(ix, p.input)} → ${nameOf(ix, p.output)}` : key;
  };

  const picker = h('select', { name: 'key' },
    h('optgroup', { label: 'Drying' }, ix.processing.filter((p) => p.kind === 'drying').map((p) => h('option', { value: p.id }, label(p.id)))),
    h('optgroup', { label: 'Roasting' }, ix.processing.filter((p) => p.kind === 'roasting').map((p) => h('option', { value: p.id }, label(p.id)))));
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

  const paste = h('textarea', { rows: 5, 'aria-label': 'Batches to import', placeholder: 'Oolong Tea Leaf, 9, 13\nBlack Tea Leaf, 9, 11' });
  const report = h('p', { class: 'hint', role: 'status' });
  const importer = h('details', null, h('summary', null, 'Import from a spreadsheet'),
    h('p', { class: 'hint' }, 'Paste one batch per line: the finished ingredient, how many went in, how many came out. Columns copied from a sheet work too.'),
    paste, h('button', { type: 'button', onclick: () => {
      const { entries, errors } = parseYieldPaste(paste.value, ix);
      if (entries.length) { store.set((s) => ({ yields: [...entries, ...s.yields] })); paste.value = ''; }
      report.textContent = `${plural(entries.length, 'batch', 'batches')} imported. ${errors.slice(0, 5).join(' ')}${errors.length > 5 ? ` And ${errors.length - 5} more lines were skipped.` : ''}`;
    } }, 'Import batches'), report);

  const results = h('div');
  const pots = h('div', { class: 'setup' });
  const harvest = h('div');
  const recent = h('div');
  const el = h('div', { class: 'split' },
    h('div', { class: 'stack' },
      h('section', { class: 'panel', 'aria-labelledby': 'pots-h' }, h('h2', { id: 'pots-h' }, 'Your garden'), pots, harvest),
      h('section', { class: 'panel', 'aria-labelledby': 'log-h' }, h('h2', { id: 'log-h' }, 'Log drying or roasting'), form, error, importer),
      h('section', { class: 'panel', 'aria-labelledby': 'recent-h' }, h('h2', { id: 'recent-h' }, 'Your log'), recent)),
    h('section', { class: 'panel', 'aria-labelledby': 'yield-h' }, h('h2', { id: 'yield-h' }, 'What drying and roasting give you'),
      h('p', { class: 'hint' }, 'The average is pieces out for each one in. After 3 batches you also get a 95% range, and after 5 the most likely chance that a leaf doubles or triples, assuming each leaf is rolled on its own. A cost with ≤ is the most a leaf can cost until you log a batch.'), results));
  let state;

  function drawGarden() {
    const g = state.garden;
    const total = g.small + g.medium + g.large;
    const step = (label, key, note, max) => stepper({
      label, note, key: `pot-${key}`, value: g[key], min: 0, max,
      onset: (n) => {
        const next = { ...g, [key]: n };
        store.set({ garden: { ...next, bonus: Math.min(next.bonus, next.small + next.medium + next.large) } });
      },
    });
    swap(pots, POTS.map(([key, label, n]) => step(label, key, `${plural(n, 'tea')} per seed`, 99)), step('With Bonus Soil', 'bonus', '1 extra tea per pot', total));

    const y = gardenYield(g);
    const each = (s) => (s.currency === 'heart' ? plural(round2(s.cost / y.perSeed), 'heart') : money(s.cost / y.perSeed));
    swap(harvest,
      y ? h('p', null, `A full harvest from ${plural(y.pots, 'seed')} gives `, h('strong', null, plural(y.teas, 'tea')), '.') : h('p', { class: 'empty' }, 'Add your pots to see what a harvest gives.'),
      h('p', { class: 'hint' }, 'Water twice before you reap, or use Vitamins, which water for you. Pots and soil cost nothing to refill if you wait, so only the seed is counted.'),
      y ? h('details', null, h('summary', null, 'Cost of each tea by seed'), h('div', { class: 'scroll' }, h('table', null,
        h('thead', null, h('tr', null, ['Seed', 'Seed price', 'Each tea'].map((t, i) => h('th', { scope: 'col', class: i ? 'num' : '' }, t)))),
        h('tbody', null, ix.seeds.map((s) => h('tr', null,
          h('th', { scope: 'row' }, s.name, h('small', null, `gives ${s.output ? nameOf(ix, s.output) : s.outputName}`)),
          h('td', { class: 'num' }, s.cost == null ? '–' : s.currency === 'heart' ? plural(s.cost, 'heart') : money(s.cost)),
          h('td', { class: 'num' }, s.cost == null ? '–' : each(s)))))))) : null);
  }

  function drawResults() {
    const by = state.yields.reduce((m, y) => m.set(y.key, [...(m.get(y.key) ?? []), y]), new Map());
    const row = (p) => {
      const s = yieldStats(by.get(p.id) ?? []);
      const c = unitCost(p.output, ix, state);
      return h('tr', null, h('th', { scope: 'row' }, label(p.id), p.inferred ? h('small', null, 'worked out from the ingredient names') : null),
        h('td', { class: 'num' }, s ? [h('strong', null, `×${s.mean.toFixed(2)}`), s.margin === null ? null : h('small', null, `±${s.margin.toFixed(2)}`)] : '–'),
        h('td', { class: 'num' }, !s ? '–' : s.odds ? [`${pct(s.odds.double)} / ${pct(s.odds.triple)}`, s.outside ? h('small', null, `${s.outside} left out`) : null] : h('small', null, 'needs 5 batches')),
        h('td', { class: 'num' }, s ? [String(s.batches), h('small', null, `${s.input} in, ${s.output} out`)] : '–'),
        h('td', { class: 'num' }, c.basis === 'garden' ? `${c.most ? '≤' : '≈'}${c.hearts ? plural(round2(c.hearts), 'heart') : money(c.dollars)}` : '–'));
    };
    swap(results, KINDS.map(([kind, title]) => [h('h3', null, title), h('div', { class: 'scroll' }, h('table', null,
      h('thead', null, h('tr', null, ['Recipe', 'Average', 'Double / triple', 'Batches', 'Cost each'].map((t, i) => h('th', { scope: 'col', class: i ? 'num' : '' }, t)))),
      h('tbody', null, ix.processing.filter((p) => p.kind === kind).sort((a, b) => by.has(b.id) - by.has(a.id)).map(row))))]));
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

  return { el, update() { state = store.get(); drawGarden(); drawResults(); drawRecent(); } };
}
