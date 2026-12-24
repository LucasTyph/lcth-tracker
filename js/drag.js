// Drag [data-item] elements onto [data-pos] elements inside `root`.
// A mouse drags at once. A finger has to press and hold first, so the page
// still scrolls when a swipe starts on a shelf.

const HOLD_MS = 260;
const SLOP = 7;
const EDGE = 70;

export function makeDraggable(root, { onstart, ondrop }) {
  let drag = null;

  const slotAt = (x, y) => {
    const el = document.elementFromPoint(x, y)?.closest('[data-pos]');
    return el && root.contains(el) ? el : null;
  };

  function begin() {
    const box = drag.el.getBoundingClientRect();
    drag.active = true;
    drag.ghost = drag.el.cloneNode(true);
    drag.ghost.classList.add('ghost');
    drag.ghost.removeAttribute('data-item');
    drag.ghost.style.width = `${box.width}px`;
    drag.dx = drag.startX - box.left;
    drag.dy = drag.startY - box.top;
    document.body.append(drag.ghost);
    drag.el.classList.add('lifted');
    root.classList.add('dragging');
    onstart?.(drag.el.dataset.item);
    follow();
    drag.frame = requestAnimationFrame(scrollNearEdge);
  }

  function follow() {
    drag.ghost.style.translate = `${drag.x - drag.dx}px ${drag.y - drag.dy}px`;
    const over = slotAt(drag.x, drag.y);
    if (over !== drag.over) {
      drag.over?.classList.remove('over');
      over?.classList.add('over');
      drag.over = over;
    }
  }

  function scrollNearEdge() {
    if (!drag?.active) return;
    const push = drag.y < EDGE ? drag.y - EDGE : drag.y > innerHeight - EDGE ? drag.y - innerHeight + EDGE : 0;
    if (push) { window.scrollBy({ top: push / 5, behavior: 'instant' }); follow(); }
    drag.frame = requestAnimationFrame(scrollNearEdge);
  }

  function end(drop) {
    if (!drag) return;
    const { active, el, over, ghost, timer, frame } = drag;
    drag = null;
    clearTimeout(timer);
    if (!active) return;
    cancelAnimationFrame(frame);
    ghost.remove();
    el.classList.remove('lifted');
    over?.classList.remove('over');
    root.classList.remove('dragging');
    // The browser may send a click after the drop; it must not count as a tap.
    const swallow = (e) => { e.stopPropagation(); e.preventDefault(); };
    root.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => root.removeEventListener('click', swallow, { capture: true }), 0);
    ondrop(el.dataset.item, drop && over ? over.dataset.pos : null);
  }

  root.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('[data-item]');
    if (!el || e.button !== 0 || drag) return;
    drag = { el, id: e.pointerId, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, hold: e.pointerType !== 'mouse' };
    if (drag.hold) drag.timer = setTimeout(() => { if (drag) begin(); }, HOLD_MS);
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (!drag.active) {
      if (Math.hypot(drag.x - drag.startX, drag.y - drag.startY) < SLOP) return;
      if (drag.hold) { end(false); return; } // moved before the hold: a scroll
      begin();
    }
    follow();
  });
  window.addEventListener('pointerup', (e) => { if (drag && e.pointerId === drag.id) end(true); });
  window.addEventListener('pointercancel', (e) => { if (drag && e.pointerId === drag.id) end(false); });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && drag?.active) end(false); });
  root.addEventListener('touchmove', (e) => { if (drag?.active) e.preventDefault(); }, { passive: false });
  root.addEventListener('contextmenu', (e) => { if (drag?.hold) e.preventDefault(); });
}
