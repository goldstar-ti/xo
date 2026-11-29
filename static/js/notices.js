// Messages: toasts on screen and a history of them kept on this device (IndexedDB `xo` / `kv`, key `notices`).
// notify(text, { kind, cat, action, id }) shows a toast and adds a history entry. The service worker adds
// entries for reminders through the same store. Entry: { id, at, text, kind, cat, read, source, n, rid?, item? }.
import { t } from './text.js';
import { icon, iconButton } from './icons.js';
import { notice, button } from './ui.js';
import { h, kvGet, kvSet, put, fmtTime, today, ymd, fmtDay } from './util.js';

const KEY = 'notices';
const CAP = 200;
const MAX_AGE = 30 * 86400000;
const MAX_TOASTS = 4;
const CAT_ICON = {
  saved: 'tabler/device-floppy', reminder: 'tabler/bell', checkin: 'tabler/heart', tasks: 'tabler/checklist',
  canvas: 'tabler/layout-dashboard', voice: 'tabler/microphone', sync: 'tabler/refresh', general: 'tabler/info-circle',
};
const catIcon = (cat, kind) => (kind === 'bad' ? 'tabler/alert-triangle' : CAT_ICON[cat] || CAT_ICON.general);

const subs = new Set();
let channel = null;
try { channel = new BroadcastChannel('xo-notices'); } catch { /* no cross-tab updates */ }
const fire = () => subs.forEach((fn) => { try { fn(); } catch { /* one bad subscriber must not stop the rest */ } });
channel?.addEventListener('message', fire);
navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.type === 'notice') fire(); });

/** Calls fn on any change to the history, also from other tabs and the service worker. Returns an unsubscribe function. */
export function subscribe(fn) { subs.add(fn); return () => subs.delete(fn); }

async function read() {
  try { const v = await kvGet(KEY); return Array.isArray(v) ? v : []; } catch { return []; }
}
// Writes go one after another so two quick notices never overwrite each other.
let queue = Promise.resolve();
function change(fn) {
  const run = queue.then(async () => {
    const list = fn(await read());
    if (!list) return;
    const cutoff = Date.now() - MAX_AGE;
    try { await kvSet(KEY, list.filter((e) => Date.parse(e.at) >= cutoff).slice(0, CAP)); } catch { /* storage unavailable */ }
    channel?.postMessage('change');
    fire();
  });
  queue = run.catch(() => {});
  return run;
}

/** The history, newest first. */
export const history = () => queue.then(read);
export const clearOne = (id) => change((list) => list.filter((e) => e.id !== id));
export const clearAll = () => change(() => []);
export const markAllRead = () => change((list) => (list.some((e) => !e.read) ? list.map((e) => ({ ...e, read: true })) : null));
export const unreadCount = async () => (await history()).filter((e) => !e.read).length;

function addEntry({ text, kind, cat }) {
  return change((list) => {
    const top = list[0];
    if (top && top.source === 'app' && top.text === text && top.kind === kind && top.cat === cat) {
      list[0] = { ...top, n: (top.n || 1) + 1, at: new Date().toISOString(), read: false };
      return list;
    }
    return [{ id: crypto.randomUUID(), at: new Date().toISOString(), text, kind, cat, read: false, source: 'app', n: 1 }, ...list];
  });
}

// ---- toasts ----
let stack = null;
function region() {
  if (stack?.isConnected) return stack;
  stack = h('div', { id: 'toasts', role: 'region', 'aria-label': t('notices.region') });
  document.body.append(stack);
  return stack;
}
// On a wide window the side split always shows at least a strip: right-hand toasts sit left of it.
function placeStack(el) {
  const pane = document.querySelector('.pane');
  const w = pane && !pane.hidden ? pane.offsetWidth : 0;
  el.style.setProperty('--toast-inset', `${w}px`);
}

function arm(el, ms) {
  clearTimeout(el._timer);
  el._left = ms;
  const go = () => { el._started = Date.now(); el._timer = setTimeout(() => dismiss(el), el._left); };
  const stop = () => { if (el._timer) { clearTimeout(el._timer); el._timer = 0; el._left = Math.max(800, el._left - (Date.now() - el._started)); } };
  el._pause = stop;
  el._resume = go;
  if (!el.matches(':hover') && !el.contains(document.activeElement)) go();
}
function dismiss(el) { clearTimeout(el._timer); el.remove(); }

/**
 * Shows a toast and adds a history entry.
 * Args:
 *   text: the message.
 *   opts.kind: 'info' | 'done' | 'warn' | 'bad'.
 *   opts.cat: saved, reminder, checkin, tasks, canvas, voice, sync or general.
 *   opts.action: { label, onclick } for a button in the toast.
 *   opts.id: a stable id for the toast element.
 */
export function notify(text, { kind = 'info', cat = 'general', action, id } = {}) {
  const host = region();
  placeStack(host);
  const ms = kind === 'bad' ? 6000 : 2600;
  const same = [...host.children].find((x) => x.dataset.key === `${kind}|${cat}|${text}`);
  if (same) {
    const n = (Number(same.dataset.n) || 1) + 1;
    same.dataset.n = String(n);
    let badge = same.querySelector('.xo-toast-n');
    if (!badge) { badge = h('span', { class: 'xo-toast-n' }); same.querySelector('.xo-toast-text').after(badge); }
    badge.textContent = `×${n}`;
    arm(same, ms);
  } else {
    const el = h('div', { class: `xo-toast ${kind}`, role: kind === 'bad' ? 'alert' : 'status', 'data-key': `${kind}|${cat}|${text}`, 'data-cat': cat, ...(id ? { id } : {}) },
      h('span', { class: 'xo-toast-icon', 'aria-hidden': 'true' }, icon(catIcon(cat, kind))),
      h('span', { class: 'xo-toast-text' }, notice(text, kind === 'bad' ? 'bad' : '')),
      action && button(action.label, { variant: 'ghost', class: 'xo-toast-action', onclick: () => { action.onclick?.(); dismiss(el); } }),
      iconButton('tabler/x', t('notices.close'), { class: 'xo-toast-close', onclick: () => dismiss(el) }));
    el.addEventListener('mouseenter', () => el._pause());
    el.addEventListener('mouseleave', () => el._resume());
    el.addEventListener('focusin', () => el._pause());
    el.addEventListener('focusout', () => { if (!el.matches(':hover')) el._resume(); });
    host.append(el);
    while (host.children.length > MAX_TOASTS) dismiss(host.firstElementChild);
    arm(el, ms);
  }
  addEntry({ text, kind, cat });
}

// ---- the history list ----
function when(iso) {
  const d = new Date(iso);
  const time = fmtTime(d);
  return ymd(d) === today() ? t('notices.when_today', { time }) : t('notices.when_day', { day: fmtDay(ymd(d)), time });
}

/**
 * Draws the history into el and keeps it current until el leaves the page.
 * Args:
 *   el: the element to fill.
 *   opts.limit: show only this many entries.
 *   opts.header: false hides the Clear all button.
 */
export function noticeList(el, { limit = 0, header = true } = {}) {
  const draw = async () => {
    let list = await history();
    if (limit) list = list.slice(0, limit);
    const rows = list.map((e) => h('li', { class: `notice-row ${e.kind}${e.read ? '' : ' unread'}`, 'data-id': e.id },
      h('span', { class: 'xo-toast-icon', 'aria-hidden': 'true' }, icon(catIcon(e.cat, e.kind))),
      h('span', { class: 'notice-main' },
        h('span', { class: 'notice-cat' }, t(`notices.cats.${e.cat}`)),
        h('span', { class: 'notice-text' }, e.text),
        e.n > 1 && h('span', { class: 'notice-n' }, `×${e.n}`),
        h('span', { class: 'notice-when' }, when(e.at))),
      button(t('notices.clear'), { variant: 'ghost', class: 'notice-clear', onclick: () => clearOne(e.id) })));
    el.replaceChildren();
    put(el, header && list.length > 0 && h('div', { class: 'notice-head' }, button(t('notices.clear_all'), { variant: 'ghost', class: 'notice-clear-all', onclick: () => clearAll() })),
      list.length ? h('ul', { class: 'notice-list' }, rows) : h('p', { class: 'note notice-none' }, t('notices.none')));
  };
  el.replaceChildren();
  draw();
  const off = subscribe(() => { if (!el.isConnected) { off(); return; } draw(); });
}
