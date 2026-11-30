// The helm: one canvas name with arrows, pips and a chooser, in place of a row of tabs.
//
// helm({ label, onSelect, onRename, onCardRename, onMove, onDelete, onNew, keys }) returns { el, set(items, active), step(delta), close() }: the shape
// of tabStrip() in tabs.js plus step() and close(), so the canvas can swap one for the other. step(1) and step(-1) do
// what the arrows do (wrapping, with the name sliding in from the right side). keys is { prev, next }: the shortcuts
// for the arrows, set as aria-keyshortcuts.
// items: [{ key, label, icon (an icon value), blocks }]. blocks is a list of { x, y, w, h } on a 24-column grid, or
// a function that returns one (read when the chooser opens, so a plan is never stale).
// - The name is the screen's h1. Pressing it opens a popover of cards, one per item (a plan of its blocks, its name
//   and a widget count), then New canvas when onNew is given.
// - The arrows step to the previous and next item and wrap.
// - The pips are an ARIA tablist named `label`: one tab per item (its icon, or a dot), with Left, Right, Home and
//   End as in tabStrip(). A double-click on a pip calls onRename(key).
// - With one item the arrows and pips are hidden.
// - Each card has a corner menu (Rename, Move left, Move right, Delete, as the options allow). onCardRename(key) (or
//   onRename when it is not given) runs after the chooser has closed; onMove(key, toIndex) takes the new index of
//   the item and the owner then calls set() again; onDelete(key) runs after the chooser has closed. Cards also
//   drag into a new order (HTML5 drag, so a mouse or pen: a touch screen uses the menu's Move items) and Alt+Left
//   and Alt+Right on a focused card move it. The chooser redraws in place after a move.
// - A block with a `module` id draws its rect with data-module, so the plan shows the module's colour.
// The name and each pip sit in a .xo-tab wrapper with data-tid on the button, so the tab colours from Appearance
// (identStyle() in boot.js) reach them. Styles: static/canvas.css, loaded with the canvas by grid.js. The buttons
// are plain buttons, part of the component's look like the tab strip's, so the Kit choice leaves them alone.
import { icon, iconButton } from './icons.js';
import { openPopover } from './popover.js';
import { t } from './text.js';
import { menu } from './ui.js';
import { h, put } from './util.js';

const NS = 'http://www.w3.org/2000/svg';
const PLAN_W = 96;
const PLAN_H = 60;
let seq = 0;

const blocksOf = (item) => (typeof item.blocks === 'function' ? item.blocks() : item.blocks) || [];
const countText = (n) => (n === 0 ? t('canvas.helm_count_none') : n === 1 ? t('canvas.helm_count_one') : t('canvas.helm_count', { n }));

// A small plan of a canvas: one rounded block per widget at its place and size. Rows past maxRows are cut off.
export function planSvg(blocks = [], { cols = 24, minRows = 15, maxRows = 45 } = {}) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${PLAN_W} ${PLAN_H}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('class', 'xo-plan');
  svg.setAttribute('aria-hidden', 'true');
  const ok = blocks.filter((b) => b && [b.x, b.y, b.w, b.h].every(Number.isFinite));
  const rows = Math.min(Math.max(minRows, ...ok.map((b) => b.y + b.h)), maxRows);
  const kx = PLAN_W / cols;
  const ky = PLAN_H / rows;
  for (const b of ok) {
    const r = document.createElementNS(NS, 'rect');
    r.setAttribute('x', (b.x * kx + 1).toFixed(2));
    r.setAttribute('y', (b.y * ky + 1).toFixed(2));
    r.setAttribute('width', Math.max(b.w * kx - 2, 1).toFixed(2));
    r.setAttribute('height', Math.max(b.h * ky - 2, 1).toFixed(2));
    r.setAttribute('rx', '1.5');
    if (b.module) r.dataset.module = b.module;
    svg.append(r);
  }
  return svg;
}

export function helm({ label, onSelect, onRename, onCardRename, onMove, onDelete, onNew, keys: shortcuts } = {}) {
  const base = `xh${++seq}`;
  let current = { items: [], active: null };
  let pop = null; // the open chooser, or null
  let pending = 0; // the way the last arrow press went, so the name slides in from that side
  // What to run once the chooser has closed. A dialog's close event arrives later and the popover then hands the
  // focus back to the name, so a form opened straight away would lose the focus to it.
  let after = null;

  const keys = () => current.items.map((i) => i.key);
  const at = () => keys().indexOf(current.active);
  const tabId = (key) => `${base}-${key}`.replace(/[^A-Za-z0-9_-]/g, '_');
  const pipOf = (key) => pips.querySelector(`#${CSS.escape(tabId(key))}`);

  function step(delta) {
    const k = keys();
    if (k.length < 2) return;
    pending = delta;
    onSelect?.(k[(at() + delta + k.length) % k.length]);
  }

  const prev = iconButton('caret-left', t('canvas.helm_prev'), { class: 'xo-helm-step', onclick: () => step(-1), 'aria-keyshortcuts': shortcuts?.prev || null });
  const next = iconButton('caret-right', t('canvas.helm_next'), { class: 'xo-helm-step', onclick: () => step(1), 'aria-keyshortcuts': shortcuts?.next || null });
  const nameIcon = h('span', { class: 'xo-helm-ico', hidden: true });
  const nameText = h('span', { class: 'xo-helm-text' });
  const name = h('button', {
    type: 'button', class: 'xo-helm-name', title: t('canvas.helm_choose'), 'aria-haspopup': 'dialog', 'aria-expanded': 'false',
    onclick: () => toggle(),
  }, nameIcon, nameText, icon('caret-down', 'xo-helm-caret'));
  const title = h('h1', { class: 'xo-tab on xo-helm-title' }, name);
  const pips = h('div', { class: 'xo-helm-pips', role: 'tablist', 'aria-label': label });
  const el = h('div', { class: 'xo-helm' }, prev, title, next, pips);

  function draw(dir = 0) {
    const { items, active } = current;
    const item = items.find((i) => i.key === active) || items[0];
    const many = items.length > 1;
    prev.hidden = !many;
    next.hidden = !many;
    pips.hidden = !many;
    nameText.textContent = item ? item.label : '';
    nameIcon.replaceChildren();
    if (item?.icon) nameIcon.append(icon(item.icon));
    nameIcon.hidden = !item?.icon;
    // The canvas look: what shows, and the helm's own colours (each variable is removed when unset).
    const look = item?.look || {};
    const iconOnly = look.show === 'icon' && !!item?.icon;
    name.dataset.show = look.show || 'both';
    name.dataset.iconOnly = iconOnly ? 'true' : 'false';
    [['--helm-ico-ink', 'iconInk'], ['--helm-ico-bg', 'iconBg'], ['--helm-name-ink', 'nameInk'], ['--helm-name-bg', 'nameBg'], ['--helm-btn-bg', 'btnBg']]
      .forEach(([v, k]) => { if (look[k]) name.style.setProperty(v, look[k]); else name.style.removeProperty(v); });
    nameText.classList.toggle('xo-helm-text-hidden', iconOnly);
    nameIcon.hidden = !item?.icon || look.show === 'name';
    if (item) name.dataset.tid = item.key;
    const hadFocus = pips.contains(document.activeElement);
    pips.replaceChildren(...items.map((it) => {
      const on = it.key === active;
      const pip = h('button', {
        type: 'button', role: 'tab', class: 'xo-helm-pip', id: tabId(it.key), 'data-key': it.key, 'data-tid': it.key,
        'aria-label': it.label, title: it.label, 'aria-selected': on ? 'true' : 'false', tabindex: on ? '0' : '-1',
        onclick: () => onSelect?.(it.key),
        ondblclick: onRename ? () => onRename(it.key) : null,
      }, it.icon ? icon(it.icon) : h('span', { class: 'xo-helm-dot', 'aria-hidden': 'true' }));
      return h('span', { class: on ? 'xo-tab on' : 'xo-tab' }, pip);
    }));
    if (hadFocus && active != null) pipOf(active)?.focus();
    nameText.classList.remove('xo-helm-from-next', 'xo-helm-from-prev');
    if (dir) {
      void nameText.offsetWidth; // restart the slide
      nameText.classList.add(dir > 0 ? 'xo-helm-from-next' : 'xo-helm-from-prev');
    }
  }

  // The chooser: a card per item with a plan of its widgets, then New canvas.
  let dragKey = null;
  function fillCards(body, focus = null) {
    const { items, active } = current;
    const kinds = () => keys();
    const move = (key, to, what) => {
      if (!onMove || to < 0 || to >= kinds().length || to === kinds().indexOf(key)) return;
      onMove(key, to);
      fillCards(body, { key, what });
    };
    const cards = items.map((it, i) => {
      const blocks = blocksOf(it);
      const on = it.key === active;
      const card = h('button', {
        type: 'button', class: on ? 'xo-helm-card on' : 'xo-helm-card', 'data-key': it.key, 'data-tid': it.key, 'aria-current': on ? 'true' : null,
        draggable: onMove ? 'true' : null,
        onclick: () => { after = on ? null : () => onSelect?.(it.key); pop?.close(); },
        onkeydown: (e) => {
          if (!e.altKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
          e.preventDefault();
          move(it.key, kinds().indexOf(it.key) + (e.key === 'ArrowLeft' ? -1 : 1), 'card');
        },
      }, planSvg(blocks));
      const cardName = h('span', { class: 'xo-helm-card-name' });
      put(cardName, it.icon ? icon(it.icon) : null, it.label);
      put(card, cardName, h('span', { class: 'xo-helm-card-count' }, countText(blocks.length)));
      const rename = onCardRename || onRename;
      const rows = [
        rename && { label: t('canvas.card_rename'), icon: 'pencil-simple', run: () => { after = () => rename(it.key); pop?.close(); } },
        onMove && i > 0 && { label: t('canvas.card_left'), icon: 'caret-left', run: () => move(it.key, i - 1, 'menu') },
        onMove && i < items.length - 1 && { label: t('canvas.card_right'), icon: 'caret-right', run: () => move(it.key, i + 1, 'menu') },
        onDelete && items.length > 1 && { label: t('canvas.card_delete'), icon: 'trash', run: () => { after = () => onDelete(it.key); pop?.close(); } },
      ].filter(Boolean);
      const wrap = h('span', { class: 'xo-tab xo-helm-cardwrap', 'data-wrap': it.key }, card);
      if (rows.length) {
        wrap.append(menu({ label: t('canvas.card_menu', { name: it.label }), items: rows, class: 'xo-helm-card-menu', 'data-menu': it.key }));
      }
      if (onMove) {
        const clear = () => wrap.classList.remove('xo-helm-drop-before', 'xo-helm-drop-after');
        const side = (e) => {
          const r = wrap.getBoundingClientRect();
          return e.clientX < r.left + r.width / 2 ? 'before' : 'after';
        };
        card.addEventListener('dragstart', (e) => {
          dragKey = it.key;
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', it.key);
          card.classList.add('xo-helm-dragging');
        });
        card.addEventListener('dragend', () => {
          dragKey = null;
          card.classList.remove('xo-helm-dragging');
          body.querySelectorAll('.xo-helm-drop-before, .xo-helm-drop-after').forEach((n) => n.classList.remove('xo-helm-drop-before', 'xo-helm-drop-after'));
        });
        wrap.addEventListener('dragover', (e) => {
          if (dragKey == null || dragKey === it.key) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          const s = side(e);
          wrap.classList.toggle('xo-helm-drop-before', s === 'before');
          wrap.classList.toggle('xo-helm-drop-after', s === 'after');
        });
        wrap.addEventListener('dragleave', (e) => { if (!wrap.contains(e.relatedTarget)) clear(); });
        wrap.addEventListener('drop', (e) => {
          if (dragKey == null || dragKey === it.key) return;
          e.preventDefault();
          const from = kinds().indexOf(dragKey);
          const j = kinds().indexOf(it.key);
          const after2 = side(e) === 'after';
          const to = after2 ? (j > from ? j : j + 1) : (j > from ? j - 1 : j);
          const key = dragKey;
          dragKey = null;
          clear();
          move(key, to, 'card');
        });
      }
      return wrap;
    });
    body.replaceChildren();
    put(body, cards);
    if (onNew) {
      put(body, h('button', {
        type: 'button', class: 'xo-helm-card xo-helm-new',
        onclick: () => { after = () => onNew(); pop?.close(); },
      }, icon('plus'), h('span', { class: 'xo-helm-card-name' }, t('canvas.new'))));
    }
    if (focus) {
      body.querySelector(focus.what === 'menu' ? `[data-menu="${CSS.escape(focus.key)}"]` : `.xo-helm-card[data-key="${CSS.escape(focus.key)}"]`)?.focus();
    }
  }

  function toggle() {
    if (pop) { pop.close(); return; }
    const body = h('div', { class: 'xo-helm-cards' });
    fillCards(body);
    name.setAttribute('aria-expanded', 'true');
    pop = openPopover({
      title: label, body, anchor: name, form: false,
      onClose: () => {
        pop = null;
        name.setAttribute('aria-expanded', 'false');
        const run = after;
        after = null;
        if (run) queueMicrotask(run); // after the popover has put the focus back on the name
      },
    });
    body.querySelector('.xo-helm-card.on')?.focus();
  }

  pips.addEventListener('keydown', (e) => {
    const tab = e.target.closest('[role="tab"]');
    if (!tab) return;
    const k = keys();
    const i = k.indexOf(tab.dataset.key);
    let to = null;
    if (e.key === 'ArrowRight') to = k[(i + 1) % k.length];
    else if (e.key === 'ArrowLeft') to = k[(i - 1 + k.length) % k.length];
    else if (e.key === 'Home') to = k[0];
    else if (e.key === 'End') to = k[k.length - 1];
    else return;
    e.preventDefault();
    onSelect?.(to);
    pipOf(to)?.focus();
  });

  draw();
  return {
    el,
    set(items2, active2) {
      const was = at();
      current = { items: items2, active: active2 };
      const now = at();
      const dir = was < 0 || now === was ? 0 : pending || Math.sign(now - was);
      pending = 0;
      draw(dir);
    },
    step,
    close() { pop?.close(); },
  };
}
