import { indexData } from './logic.js';
import { createStore, defaults } from './store.js';
import { h, toast } from './ui.js';
import { createDrinkDialog } from './views/drink-dialog.js';
import shelves from './views/shelves.js';
import list from './views/list.js';
import drinks from './views/drinks.js';
import ingredients from './views/ingredients.js';
import penguin from './views/penguin.js';
import garden from './views/garden.js';
import hints from './views/hints.js';
import notes from './views/notes.js';

const TABS = [
  ['shelves', 'Shelves', shelves],
  ['list', 'Shopping List', list],
  ['drinks', 'Drinks', drinks],
  ['ingredients', 'Ingredients', ingredients],
  ['penguin', 'Penguin Store', penguin],
  ['garden', 'Garden & Drying', garden],
  ['hints', 'Order Hints', hints],
];

const main = document.getElementById('main');
const nav = document.getElementById('tabs');

async function getJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

async function start() {
  const ix = indexData(await getJson('data/lcth.json'));
  const store = createStore();
  let hintsPromise;
  const app = {
    ix,
    store,
    go: (tab) => { location.hash = tab; },
    loadHints: () => (hintsPromise ??= getJson('data/hints.json').catch((e) => { hintsPromise = undefined; throw e; })),
  };
  app.openDrink = createDrinkDialog(app);

  const views = new Map();
  let current;
  const links = new Map(TABS.map(([id, label]) => [id, h('a', { href: `#${id}` }, label)]));
  nav.append(...links.values());

  function show() {
    const id = location.hash.slice(1);
    const make = id === 'notes' ? notes : (TABS.find((t) => t[0] === id) ?? TABS[0])[2];
    const active = id === 'notes' || links.has(id) ? id : TABS[0][0];
    current?.leave?.();
    if (!views.has(active)) views.set(active, make(app));
    current = views.get(active);
    main.replaceChildren(current.el);
    current.update();
    for (const [key, a] of links) {
      if (key === active) { a.setAttribute('aria-current', 'page'); a.scrollIntoView({ block: 'nearest', inline: 'center' }); } else a.removeAttribute('aria-current');
    }
    window.scrollTo(0, 0);
  }

  store.subscribe(() => {
    current.update();
    if (store.saveFailed) toast('This browser is not saving your data. Use Save & load to keep a copy.');
  });
  window.addEventListener('hashchange', show);
  setupBackup(store);
  show();
}

function setupBackup(store) {
  const dialog = document.getElementById('backup');
  document.getElementById('backup-open').addEventListener('click', () => dialog.showModal());
  document.getElementById('backup-save').addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(store.get(), null, 1)], { type: 'application/json' }));
    h('a', { href: url, download: `lcth-tracker-${new Date().toISOString().slice(0, 10)}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  document.getElementById('backup-load').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const before = store.get();
    try {
      const raw = JSON.parse(await file.text());
      if (!raw || typeof raw !== 'object' || !raw.shelves) throw new Error('shape');
      store.replace(raw);
      dialog.close();
      toast('Your saved data is loaded.', { label: 'Undo', run: () => store.replace(before) });
    } catch {
      toast('That file is not a save from this tracker. Nothing was changed.');
    }
  });
  document.getElementById('backup-clear').addEventListener('click', () => {
    const before = store.get();
    store.replace(defaults());
    dialog.close();
    toast('Everything was cleared.', { label: 'Undo', run: () => store.replace(before) });
  });
}

start().catch((error) => {
  console.error(error);
  main.replaceChildren(h('p', { class: 'empty' }, 'The game data did not load. Check your connection, then reload the page.'));
});
