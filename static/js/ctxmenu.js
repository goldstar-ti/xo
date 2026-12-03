// The right-click and long-press menu for rows: entries, tasks, tracker rows and nav links.
// attachContextMenu(el, itemsFn, key) opens a list at the pointer; rowMenu(item) builds the items for a kind.
import * as store from './store.js';
import { editAppointment, editBill, editObligation, editRoutine, editTask, payBill } from './forms.js';
import { openPopover } from './popover.js';
import { saveTask, setStatus } from './taskdata.js';
import { normaliseTask } from './tasks.js';
import { t } from './text.js';
import { button, input, openMenuAt } from './ui.js';
import { h, toast, today, uid } from './util.js';

const USE_KEY = 'xo-menu-use';
const HOLD_MS = 550;
const SLOP = 8;
const readUse = () => {
  try { return JSON.parse(localStorage.getItem(USE_KEY)) || {}; } catch { return {}; }
};
const countUse = (id) => {
  try {
    const use = readUse();
    use[id] = (use[id] || 0) + 1;
    localStorage.setItem(USE_KEY, JSON.stringify(use));
  } catch { /* the order is a convenience only */ }
};

let current = null;

/** Orders items by how often each was chosen under key, when the owner has that on. Stable. */
function ordered(items, key) {
  const byUse = window.XOLook?.prefs?.menuByUse !== false;
  const use = byUse ? readUse() : {};
  return items
    .map((it, n) => ({ it, n, c: use[`${key}:${it.id}`] || 0 }))
    .sort((a, b) => b.c - a.c || a.n - b.n)
    .map(({ it }) => ({ ...it, run: () => { countUse(`${key}:${it.id}`); return it.run?.(); } }));
}

/** Opens the menu for el's row at a point (or beside the row for the keyboard). Replaces any menu already open. */
function show(items, key, { x, y, returnFocus }) {
  const list = items && items.length ? ordered(items, key) : null;
  if (!list) return false;
  current?.close(false);
  current = openMenuAt({ x, y, items: list, returnFocus, label: t('common.more_actions'), onClose: () => { current = null; } });
  return true;
}

/**
 * Gives el a context menu. itemsFn(target, el) returns [{ id, label, icon, run }], or null to leave the browser's
 * menu alone. Right-click (Shift keeps the browser's menu), a touch held for 550 ms, Shift+F10 and the ContextMenu
 * key open it. key names the menu for the use counts.
 */
export function attachContextMenu(el, itemsFn, key) {
  let timer = null;
  let start = null;
  let heldAt = 0;
  const stop = () => { clearTimeout(timer); timer = null; start = null; };
  el.addEventListener('contextmenu', (e) => {
    if (e.shiftKey) return;
    const items = itemsFn(e.target, el);
    if (!items || !items.length) return;
    e.preventDefault();
    if (Date.now() - heldAt < 800) return; // the long press already opened it
    // While the button is still down (Linux, macOS), wait for its release or that release would dismiss the menu.
    const open = () => show(items, key, { x: e.clientX, y: e.clientY, returnFocus: null });
    if (e.buttons & 2) window.addEventListener('pointerup', () => setTimeout(open), { once: true }); else open();
  });
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    stop();
    const x = e.clientX;
    const y = e.clientY;
    const target = e.target;
    start = { x, y };
    timer = setTimeout(() => {
      timer = null;
      const items = itemsFn(target, el);
      if (!items || !items.length) return;
      heldAt = Date.now();
      show(items, key, { x, y, returnFocus: null });
      // The release that follows must not count as a tap on the row.
      const eat = (ev) => { ev.preventDefault(); ev.stopPropagation(); };
      window.addEventListener('click', eat, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', eat, { capture: true }), 700);
    }, HOLD_MS);
  });
  el.addEventListener('pointermove', (e) => {
    if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > SLOP) stop();
  });
  el.addEventListener('pointerup', stop);
  el.addEventListener('pointercancel', stop);
  el.addEventListener('keydown', (e) => {
    if (!(e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10'))) return;
    const items = itemsFn(e.target, el);
    if (!items || !items.length) return;
    e.preventDefault();
    const r = e.target.getBoundingClientRect();
    show(items, key, { x: r.left + 12, y: r.bottom, returnFocus: e.target });
  });
  return el;
}

const fail = (err) => toast(err.message, 'bad');
const copy = (text) => () => navigator.clipboard.writeText(text).then(() => toast(t('common.menu.copied'))).catch(fail);

// A small popover with a date input and a Move button. save(day) does the write.
function askDate(anchor, current, save) {
  const field = input({ type: 'date', value: current || today(), 'aria-label': t('common.menu.move') });
  const go = button(t('common.menu.move_save'), { variant: 'primary', type: 'submit' });
  const form = h('form', { class: 'form' }, field, h('div', { class: 'form-actions' }, go));
  const dlg = openPopover({ title: t('common.menu.move'), body: form, anchor, form: true });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = field.value || field.querySelector?.('input')?.value;
    if (!v) return;
    try { await save(v); dlg.close(); } catch (err) { fail(err); }
  });
}

function askDelete(anchor, remove) {
  const go = button(t('common.delete_confirm'), { variant: 'danger', type: 'submit' });
  const form = h('form', { class: 'form' }, h('div', { class: 'form-actions' }, go));
  const dlg = openPopover({ title: t('common.menu.delete'), body: form, anchor, form: true });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await remove(); dlg.close(); toast(t('forms.deleted')); } catch (err) { fail(err); }
  });
}

/**
 * The menu items for one entry. item: { id, kind, data } from the store. anchor: the row, where a date or delete
 * popover sits. open: for a tracker item, what Open does. Returns [] for a kind with no menu.
 */
export function rowMenu(item, { anchor = null, open = null } = {}) {
  const kind = item.kind;
  const d = item.data || {};
  const copySuffix = t('common.menu.copy_suffix');
  const del = { id: 'delete', label: t('common.menu.delete'), icon: 'tabler/trash', run: () => askDelete(anchor, () => store.remove(item.id)) };
  if (kind === 'task') {
    const n = normaliseTask(d);
    return [
      { id: 'edit', label: t('common.menu.edit'), icon: 'tabler/pencil', run: () => editTask(item) },
      { id: 'done', label: t(n.done ? 'common.menu.undone' : 'common.menu.done'), icon: 'tabler/check', run: () => setStatus({ ...item, data: n }, n.done ? 'todo' : 'done').catch(fail) },
      { id: 'move', label: t('common.menu.move'), icon: 'tabler/calendar', run: () => askDate(anchor, n.due, (v) => saveTask(item.id, { ...d, due: v })) },
      { id: 'duplicate', label: t('common.menu.duplicate'), icon: 'tabler/copy', run: () => saveTask(uid(), { ...d, title: `${d.title}${copySuffix}`, created: '' }).catch(fail) },
      del,
      { id: 'copy', label: t('common.menu.copy'), icon: 'tabler/clipboard', run: copy(d.title || '') },
    ];
  }
  if (kind === 'appointment') {
    return [
      { id: 'edit', label: t('common.menu.edit'), icon: 'tabler/pencil', run: () => editAppointment(item) },
      { id: 'move', label: t('common.menu.move'), icon: 'tabler/calendar', run: () => askDate(anchor, d.date, (v) => store.save('appointment', item.id, { ...d, date: v }, { day: v })) },
      { id: 'duplicate', label: t('common.menu.duplicate'), icon: 'tabler/copy', run: () => store.save('appointment', uid(), { ...d, title: `${d.title}${copySuffix}` }, { day: d.date }).catch(fail) },
      del,
      { id: 'copy', label: t('common.menu.copy'), icon: 'tabler/clipboard', run: copy(`${d.title || ''}, ${d.date || ''} ${d.time || ''}`.trim()) },
    ];
  }
  if (kind === 'routine' || kind === 'obligation') {
    const ticked = kind === 'routine' && store.isTicked(item.id);
    const out = [{ id: 'edit', label: t('common.menu.edit'), icon: 'tabler/pencil', run: () => (kind === 'routine' ? editRoutine(item) : editObligation(item)) }];
    if (kind === 'routine' && store.ruleOf(item.data) === 'do') out.push({ id: 'tick', label: t(ticked ? 'common.menu.untick' : 'common.menu.tick'), icon: 'tabler/check', run: () => store.setTick(item.id, !ticked).catch(fail) });
    out.push({ id: 'copy', label: t('common.menu.copy'), icon: 'tabler/clipboard', run: copy(d.label || d.title || '') }, del);
    return out;
  }
  if (kind === 'bill') {
    return [
      { id: 'edit', label: t('common.menu.edit'), icon: 'tabler/pencil', run: () => editBill(item) },
      { id: 'paid', label: t('common.menu.paid'), icon: 'tabler/check', run: () => payBill(item).catch(fail) },
      { id: 'move', label: t('common.menu.move'), icon: 'tabler/calendar', run: () => askDate(anchor, d.due, (v) => store.save('bill', item.id, { ...d, due: v })) },
      { id: 'duplicate', label: t('common.menu.duplicate'), icon: 'tabler/copy', run: () => store.save('bill', uid(), { ...d, name: `${d.name}${copySuffix}`, finished: false }).catch(fail) },
      del,
      { id: 'copy', label: t('common.menu.copy'), icon: 'tabler/clipboard', run: copy(d.name || '') },
    ];
  }
  if (kind === 'pm_item') {
    return [
      { id: 'open', label: t('common.menu.open'), icon: 'tabler/external-link', run: () => open?.() },
      { id: 'copy', label: t('common.menu.copy'), icon: 'tabler/clipboard', run: copy(d.title || '') },
    ];
  }
  return [];
}

