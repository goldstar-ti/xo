// Messages: toasts on screen and a history of them kept on this device (IndexedDB `xo` / `kv`, key `notices`).
// notify(text, { kind, cat, action, id }) shows a toast and adds a history entry. The service worker adds
// entries for reminders through the same store. Entry: { id, at, text, kind, cat, read, source, n, rid?, item? }.
import { t } from './text.js';
import { icon, iconButton } from './icons.js';
import { notice, button, badge, input, segmented, menu, field } from './ui.js';
import { openPopover } from './popover.js';
import { h, kvGet, kvSet, put, fmtTime, today, ymd, fmtDay } from './util.js';

const KEY = 'notices';
const CAP = 200;
const MAX_AGE = 30 * 86400000;
const MAX_TOASTS = 4;
export const CAT_ICON = {
  saved: 'tabler/device-floppy', reminder: 'tabler/bell', checkin: 'tabler/heart', tasks: 'tabler/checklist',
  canvas: 'tabler/layout-dashboard', voice: 'tabler/microphone', sync: 'tabler/refresh', general: 'tabler/info-circle',
};
const ownIcons = () => { try { return window.XOLook.active().look.toast.icons || {}; } catch { return {}; } };
export const catIcon = (cat, kind) => {
  const own = ownIcons();
  if (kind === 'bad') return own.bad || 'tabler/alert-triangle';
  return own[cat] || CAT_ICON[cat] || own.general || CAT_ICON.general;
};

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

// ---- mute rules ----
// Key `mutes`: [{ id, cat, match (lower-case fragment, '' for any text), until (ISO, null for always), created }].
const MUTES = 'mutes';
let muteCache = [];
const live = (list) => list.filter((m) => !m.until || Date.parse(m.until) > Date.now());
async function readMutes() {
  try { const v = await kvGet(MUTES); return live(Array.isArray(v) ? v : []); } catch { return []; }
}
const loadMutes = async () => { muteCache = await readMutes(); };
loadMutes();
channel?.addEventListener('message', loadMutes);
const isMuted = (text, cat) => live(muteCache).some((m) => m.cat === cat && (!m.match || text.toLowerCase().includes(m.match)));
let mq = Promise.resolve();
function changeMutes(fn) {
  const run = mq.then(async () => {
    const next = fn(await readMutes());
    muteCache = next;
    try { await kvSet(MUTES, next); } catch { /* storage unavailable */ }
    channel?.postMessage('change');
    fire();
  });
  mq = run.catch(() => {});
  return run;
}

/** The active mute rules. Expired ones are dropped. */
export const mutes = () => mq.then(readMutes);
/**
 * Mutes messages of one category whose text holds a fragment.
 * Args:
 *   cat: the category.
 *   match: a text fragment, case ignored; '' matches every message in the category.
 *   minutes: how long, or null for always.
 */
export function mute({ cat, match = '', minutes = null } = {}) {
  const rule = {
    id: crypto.randomUUID(), cat, match: String(match).trim().toLowerCase(), created: new Date().toISOString(),
    until: minutes == null ? null : new Date(Date.now() + minutes * 60000).toISOString(),
  };
  muteCache = [...muteCache, rule];
  return changeMutes((list) => [...list, rule]);
}
export const unmute = (id) => {
  muteCache = muteCache.filter((m) => m.id !== id);
  return changeMutes((list) => list.filter((m) => m.id !== id));
};
// The rules that hide an entry.
const rulesFor = (e, rules) => rules.filter((m) => m.cat === e.cat && (!m.match || e.text.toLowerCase().includes(m.match)));

/** The history, newest first. */
export const history = () => queue.then(read);
export const clearOne = (id) => change((list) => list.filter((e) => e.id !== id));
export const clearAll = () => change(() => []);
export const markAllRead = () => change((list) => (list.some((e) => !e.read) ? list.map((e) => ({ ...e, read: true })) : null));
export const unreadCount = async () => (await history()).filter((e) => !e.read).length;

function addEntry({ text, kind, cat, muted }) {
  return change((list) => {
    const top = list[0];
    if (top && top.source === 'app' && top.text === text && top.kind === kind && top.cat === cat) {
      list[0] = { ...top, n: (top.n || 1) + 1, at: new Date().toISOString(), read: false, muted };
      return list;
    }
    return [{ id: crypto.randomUUID(), at: new Date().toISOString(), text, kind, cat, read: false, source: 'app', n: 1, muted }, ...list];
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
  if (isMuted(text, cat)) { addEntry({ text, kind, cat, muted: true }); return; }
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
  addEntry({ text, kind, cat, muted: false });
}

// ---- the history list ----
function when(iso) {
  const d = new Date(iso);
  const time = fmtTime(d);
  return ymd(d) === today() ? t('notices.when_today', { time }) : t('notices.when_day', { day: fmtDay(ymd(d)), time });
}

const SNOOZES = [['snooze_15', 15], ['snooze_60', 60], ['snooze_tomorrow', 'tomorrow'], ['snooze_always', null]];
const minutesToTomorrow8 = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(8, 0, 0, 0);
  return Math.max(1, Math.ceil((d - Date.now()) / 60000));
};
const minutesToMidnight = () => {
  const d = new Date();
  d.setHours(24, 0, 0, 0);
  return Math.max(1, Math.ceil((d - Date.now()) / 60000));
};

/** Snoozes one entry: a timed mute on its category and text. A reminder also comes back in 15 minutes. */
export async function snooze(e, minutes) {
  await mute({ cat: e.cat, match: e.text, minutes: minutes === 'tomorrow' ? minutesToTomorrow8() : minutes });
  if (e.source === 'push' && e.rid) {
    try {
      await fetch(`/api/reminders/${e.rid}/snooze`, {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-XO': '1' }, body: JSON.stringify({ minutes: 15 }),
      });
    } catch { /* the mute still applies */ }
  }
}

function muteForm(e, anchor) {
  const match = input({ id: 'mute-match', value: e.text, 'aria-label': t('notices.mute_match') });
  let mins = 60;
  const when = segmented(t('notices.mute_for'), [['60', t('notices.mute_hour')], ['today', t('notices.mute_today')], ['week', t('notices.mute_week')], ['always', t('notices.mute_always')]], {
    value: '60', onchange: (v) => { mins = { 60: 60, today: minutesToMidnight(), week: 10080, always: null }[v]; },
  });
  const body = h('div', { class: 'notice-mute-form' }, field(t('notices.mute_match'), match), when,
    button(t('notices.mute_similar'), { variant: 'primary', class: 'notice-mute-go', onclick: async () => {
      await mute({ cat: e.cat, match: match.value, minutes: mins });
      body.closest('dialog')?.close();
    } }));
  openPopover({ title: t('notices.mute_similar'), body, anchor, form: false });
}

/** Opens the list of mute rules with an Unmute button on each. */
export function openMuted(anchor) {
  const body = h('div', { class: 'notice-muted-pop' });
  const draw = async () => {
    const list = await mutes();
    body.replaceChildren();
    put(body, list.length ? h('ul', { class: 'notice-list notice-muted-list' }, list.map((m) => h('li', { class: 'notice-row', 'data-id': m.id },
      h('span', { class: 'notice-main' },
        h('span', { class: 'notice-cat' }, t(`notices.cats.${m.cat}`)),
        h('span', { class: 'notice-text' }, m.match || t('notices.filter_all')),
        h('span', { class: 'notice-when' }, m.until ? when(m.until) : t('notices.mute_always'))),
      button(t('notices.unmute'), { variant: 'ghost', class: 'notice-unmute', onclick: () => unmute(m.id) }))))
      : h('p', { class: 'note notice-none' }, t('notices.muted_none')));
  };
  draw();
  const off = subscribe(() => { if (!body.isConnected) { off(); return; } draw(); });
  openPopover({ title: t('notices.muted_list'), body, anchor, form: false });
}

/** Opens a list of the categories to filter by. onPick receives a category or '' for everything. */
export function openFilter(anchor, current, onPick) {
  const body = h('div', { class: 'notice-filter-pop' });
  const pick = (c) => { onPick(c); body.closest('dialog')?.close(); };
  put(body, h('ul', { class: 'notice-list' }, ['', ...Object.keys(CAT_ICON)].map((c) => h('li', { class: 'notice-row' },
    button(c ? t(`notices.cats.${c}`) : t('notices.filter_all'), { variant: c === current ? 'primary' : 'ghost', class: 'notice-filter-opt', 'data-cat': c, onclick: () => pick(c) })))));
  openPopover({ title: t('notices.filter'), body, anchor, form: false });
}

/**
 * Draws the history into el and keeps it current until el leaves the page.
 * Args:
 *   el: the element to fill.
 *   opts.limit: show only this many entries.
 *   opts.header: false hides the Clear all and Muted buttons.
 *   opts.tools: true adds Clear, Snooze and Mute similar to each row, and Unmute to muted rows.
 *   opts.cat: show only this category.
 */
export function noticeList(el, { limit = 0, header = true, tools = false, cat = '' } = {}) {
  el._noticeOff?.();
  const draw = async () => {
    let list = await history();
    const rules = tools ? await mutes() : [];
    if (cat) list = list.filter((e) => e.cat === cat);
    if (limit) list = list.slice(0, limit);
    const rows = list.map((e) => {
      const held = e.muted ? rulesFor(e, rules) : [];
      return h('li', { class: `notice-row ${e.kind}${e.read ? '' : ' unread'}${e.muted ? ' muted' : ''}`, 'data-id': e.id },
        h('span', { class: 'xo-toast-icon', 'aria-hidden': 'true' }, icon(catIcon(e.cat, e.kind))),
        h('span', { class: 'notice-main' },
          h('span', { class: 'notice-cat' }, t(`notices.cats.${e.cat}`)),
          h('span', { class: 'notice-text' }, e.text),
          e.n > 1 && h('span', { class: 'notice-n' }, `×${e.n}`),
          e.muted && badge(t('notices.muted')),
          h('span', { class: 'notice-when' }, when(e.at))),
        tools
          ? h('span', { class: 'notice-tools' },
            e.muted && held.length > 0 && button(t('notices.unmute'), { variant: 'ghost', class: 'notice-unmute', onclick: () => held.forEach((m) => unmute(m.id)) }),
            !e.muted && menu({ label: t('notices.snooze'), icon: 'tabler/clock-pause', class: 'notice-snooze', items: SNOOZES.map(([k, v]) => ({ label: t(`notices.${k}`), run: () => snooze(e, v) })) }),
            !e.muted && iconButton('tabler/bell-off', t('notices.mute_similar'), { class: 'notice-mute', onclick: (ev) => muteForm(e, ev.currentTarget) }),
            iconButton('tabler/x', t('notices.clear'), { class: 'notice-clear', onclick: () => clearOne(e.id) }))
          : button(t('notices.clear'), { variant: 'ghost', class: 'notice-clear', onclick: () => clearOne(e.id) }));
    });
    el.replaceChildren();
    put(el, header && h('div', { class: 'notice-head' },
      tools && button(`${t('notices.muted_list')}${rules.length ? ` (${rules.length})` : ''}`, { variant: 'ghost', class: 'notice-muted-btn', onclick: (ev) => openMuted(ev.currentTarget) }),
      list.length > 0 && button(t('notices.clear_all'), { variant: 'ghost', class: 'notice-clear-all', onclick: () => clearAll() })),
    list.length ? h('ul', { class: 'notice-list' }, rows) : h('p', { class: 'note notice-none' }, t('notices.none')));
  };
  draw();
  const off = subscribe(() => { if (!el.isConnected) { off(); return; } draw(); });
  el._noticeOff = off;
}
