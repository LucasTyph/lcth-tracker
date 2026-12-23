import { h, swap } from '../ui.js';

/** Renders the small Markdown subset used in docs/open-questions.md. */
function render(md) {
  const inline = (s) => s.split(/\*\*(.+?)\*\*/).map((t, i) => (i % 2 ? h('strong', null, t) : t));
  const out = [];
  for (const block of md.trim().split(/\n\s*\n/)) {
    if (block.startsWith('# ')) out.push(h('h2', null, block.slice(2)));
    else if (block.startsWith('## ')) out.push(h('h3', null, block.slice(3)));
    else if (/^- /.test(block)) out.push(h('ul', { class: 'prose' }, block.split(/\n(?=- )/).map((l) => h('li', null, inline(l.slice(2).replace(/\n\s*/g, ' '))))));
    else out.push(h('p', null, inline(block.replace(/\n/g, ' '))));
  }
  return out;
}

export default function notesView() {
  const el = h('section', { class: 'panel prose' }, h('p', { class: 'empty' }, 'Loading…'));
  let loaded = false;
  return {
    el,
    async update() {
      if (loaded) return;
      loaded = true;
      try {
        const res = await fetch('docs/open-questions.md');
        if (!res.ok) throw new Error(String(res.status));
        swap(el, render(await res.text()));
      } catch {
        loaded = false;
        swap(el, h('p', { class: 'empty' }, 'The notes did not load. Open this page again to retry.'));
      }
    },
  };
}
