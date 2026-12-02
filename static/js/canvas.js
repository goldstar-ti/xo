// The widget canvas: the helm (or a row of canvas tabs) over a GridStack board of widgets, with a side pane of
// widget tabs, after NOBBIE's v3 shell. The Canvas screen (views/canvas.js) mounts it with
//
//   const canvas = await mountCanvas(root);   // and canvas.destroy() when the screen leaves
//
// Each canvas is one item of kind `canvas`, id `canvas:<uuid>`, synced like any other item:
//   { title, icon, order, items: { <placedId>: { x, y, w, h } }, closed: { <placedId>: { w, h, opts? } },
//     rolled: { <placedId>: { h } }, opts: { <placedId>: { title?, ...options } } }
// items are the widgets on the board; closed keeps the size (and options) of a widget taken off, so ticking
// it in Widgets puts it back as it was; rolled keeps the height to restore when a rolled-up widget opens.
// A placed id is the registry id (`bills`) for the first copy and `bills:2`, `bills:3` for more; typeOf()
// gives the registry id. opts holds each widget's name and options (cleanOpts() in widgets.js); never put
// options in items, which are overwritten with bare geometry.
// Widgets come from WIDGETS (static/js/widgets.js). An id no longer in the registry is kept in
// the saved canvas and simply not shown.
//
// Widget title bar: icon tools (Refresh, Zoom, Focus, Fit to content, Reset size, Options, the widget's own
// tools, Open in side tab; they show on hover or focus and drop into More when the bar is narrow), then Roll up, More,
// grip (Alt+Arrow moves, Alt+Shift+Arrow resizes) and Take off. The More menu lists the tools the
// bar had no room for, then Move to another canvas. The canvas bar is icon buttons: Widgets (a
// popover of ticks that puts widgets on and takes them off), Fit all, Reset layout, Layouts (a popover that saves this canvas's layout to the account, loads a saved layout here or as a new canvas, and holds the starters; key l), Undo (also
// Ctrl+Z), Redo (Ctrl+Shift+Z or Ctrl+Y), then New canvas and Rename canvas. The switcher at the left is the helm (static/js/helm.js) unless the look's cvNav is 'tabs'; [ and ] step to the previous and next canvas. Zoom shows one widget
// alone until Esc or Leave zoom; Focus rolls up the others and Leave focus rolls them down again.
// Undo and Redo step back and forward through this visit's changes.
//
// Side pane (desktop): widgets opened in a side tab leave the board and show in a tab set beside
// it (static/js/tabs.js). The open side tabs are kept per device in localStorage `xo-canvas-pane`.
//
// Phone (under 40rem): the widgets are a plain list, nothing is dragged, there is no side pane and no
// geometry is saved, so the phone never rewrites the desktop layout. The list follows `phone.order`
// (then reading order) and skips `phone.hidden`; Arrange moves widgets up and down and hides or shows them.
//
// Also per canvas: `float` (widgets do not pack upward), the Layouts list and a layout code
// (`XC1-` plus the canvas as base64url JSON) that Rename copies and pastes. STARTERS holds the starter
// layouts by name; starter(widthRem, name) places one in tracks to suit the width.
// A saved layout is an item of kind `layout`, id `layout:<uid>`, payload { name, saved, canvas }: the whole canvas
// (name, icon, look included) without its order. cleanLayout() cleans every canvas that comes in from a layout or a code.
// The look of a widget (frame, title bar, title font, size) is per device: see wChrome and friends in boot.js.
//
// The active canvas is remembered per device in localStorage under `xo-canvas`.
import * as store from './store.js';
import { loadGridStack } from './grid.js';
import { ariaKeys, keyFor, matchKey, setScope } from './keymap.js';
import { DEFAULT_ICONS, VALUE_RE, icon, iconButton, iconFor, setIcon, setLabel } from './icons.js';
import { openPopover } from './popover.js';
import { tabSet, tabStrip } from './tabs.js';
import { helm, planSvg } from './helm.js';
import { tree } from './tree.js';
import { t, text } from './text.js';
import { button, colourField, field, foldAllButton, menu as dropMenu, rangeDial, searchBox, segmented, select, textarea } from './ui.js';
import { dialogOpen, h, motionStill, openDialog, openForm, put, toast, uid } from './util.js';
import { moduleOfWidget, widgetOn } from './modules.js';
import { WIDGETS, WLOOK_CHOICES, cleanOpts, cleanWidgetLook, optsFor, typeOf } from './widgets.js';

// The icon a placed or previewed widget shows: the owner's override for its type, else the registry's.
const widgetIcon = (id) => iconFor(`w:${typeOf(id)}`, WIDGETS[typeOf(id)]?.icon);

const COLUMNS = 24;
const CELL_PX = 28; // Two rows hold a 2.5rem title bar once the margins are taken off.
const marginPx = () => Math.round((window.XOLook.active().look.wGap ?? 8) / 2);
const ROLLED_H = 2;
const MIN_W = 2; // The Bridge starter places single columns two grid columns wide.
const FIT_MAX_ROWS = 60;
const UNDO_MAX = 30;
const SAVE_MS = 500;
const ACTIVE_KEY = 'xo-canvas';
const PANE_KEY = 'xo-canvas-pane';
const MODE_KEY = 'xo-canvas-mode';
const PHONE = '(max-width: 39.99rem)';

// Starter layouts: widget types in reading order. A new canvas, and the Starter layout button, place one.
export const STARTERS = {
  default: ['clock', 'next', 'line', 'dayline', 'three', 'coming', 'week', 'tasks-list', 'checkins-week',
    'money', 'month', 'diary-list', 'countdown', 'obligations-list', 'routine-list', 'history', 'launcher', 'plancard', 'nudge'],
};

// The Bridge: nine columns left to right (docs/design/xo-design-handoff.md section 6), each about one phone wide. span is
// in tracks: the 24 grid columns are twelve tracks of two, so Tasks, Diary and the last column take two tracks each and the
// rest one. Workbook and Life story are parked (no data yet), so the last column holds Scratch pad, Timer and Notes.
const BRIDGE_TRACKS = 12;
const BRIDGE_MIN_PX = 3200; // a narrower board flows like the default starter; px, so the text size does not move it
const BRIDGE_COLUMNS = [
  { span: 1, types: ['now', 'next', 'line', 'dayline', 'three', 'coming'] },
  { span: 2, types: ['tasks-list', 'quick'] },
  { span: 2, types: ['diary-list', 'month', 'week'] },
  { span: 1, types: ['routine-list', 'routine-week'] },
  { span: 1, types: ['next-court', 'obligations-list', 'reports'] },
  { span: 1, types: ['money', 'next-30', 'by-bill', 'bills-list', 'add-bill'] },
  { span: 1, types: ['checkins-week', 'yesterday-evening', 'weekly-checkin', 'four-weeks', 'last-28'] },
  { span: 1, types: ['plancard', 'write-next-box', 'boxes-to-write', 'in-my-own-words', 'who-to-call', 'nudge'] },
  { span: 2, types: ['scratch', 'timer', 'notes'] },
];
STARTERS.bridge = BRIDGE_COLUMNS.flatMap((col) => col.types);

// The Bridge in columns: each column's widgets stacked at the column's width. A module that is off leaves its widgets out.
function bridgeColumns() {
  const out = [];
  const unit = COLUMNS / BRIDGE_TRACKS;
  let x = 0;
  for (const col of BRIDGE_COLUMNS) {
    let y = 0;
    for (const type of col.types) {
      const def = WIDGETS[type];
      if (!def || !widgetOn(type)) continue;
      out.push({ id: type, type, x, y, w: col.span * unit, h: def.h });
      y += def.h;
    }
    if (y) x += col.span * unit;
  }
  return out;
}

// Places a starter layout in tracks (columns of widgets) to suit the board's width in rem: six tracks on a 5K
// screen, two on a small laptop. Wide widgets take two tracks. Returns [{ id, type, x, y, w, h }].
export function starter(widthRem, name = 'default', widthPx = widthRem * 16) {
  if (name === 'bridge' && widthPx >= BRIDGE_MIN_PX) return bridgeColumns();
  const tracks = widthRem >= 160 ? 6 : widthRem >= 120 ? 4 : widthRem >= 80 ? 3 : 2;
  const tw = Math.floor(COLUMNS / tracks);
  const tops = Array(tracks).fill(0);
  const out = [];
  for (const type of STARTERS[name] || STARTERS.default) {
    const def = WIDGETS[type];
    if (!def || !widgetOn(type)) continue;
    const span = Math.min(def.w > 12 ? 2 : 1, tracks >= 4 ? 2 : 1);
    let best = 0;
    let bestTop = Infinity;
    for (let i = 0; i + span <= tracks; i++) {
      const top = Math.max(...tops.slice(i, i + span));
      if (top < bestTop) { bestTop = top; best = i; }
    }
    out.push({ id: type, type, x: best * tw, y: bestTop, w: tw * span, h: def.h });
    for (let i = best; i < best + span; i++) tops[i] = bestTop + def.h;
  }
  return out;
}

const blank = (title, order, icon = '') => ({ title, icon, order, items: {}, closed: {}, rolled: {}, opts: {}, float: false, phone: { order: [], hidden: [] } });
const PLACED_RE = /^[a-z0-9-]{1,40}(:[0-9]{1,3})?$/;
const MAX_COPIES = 99;
const defOf = (id) => WIDGETS[typeOf(id)];

// Per-widget options, kept only for placed ids that are well formed, each cleaned for its widget type.
function cleanOptsMap(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, o] of Object.entries(raw)) {
    if (!PLACED_RE.test(id)) continue;
    const kept = cleanOpts(typeOf(id), o);
    if (Object.keys(kept).length) out[id] = kept;
  }
  return out;
}

// The first free placed id for a widget type on a canvas: `bills`, then `bills:2`, `bills:3`.
function freeId(c, type) {
  if (!c.items[type]) return type;
  for (let n = 2; n <= MAX_COPIES; n++) if (!c.items[`${type}:${n}`]) return `${type}:${n}`;
  return null;
}
const copy = (v) => JSON.parse(JSON.stringify(v));

// Replaces a canvas's widgets with a starter layout.
function fillStarter(c, widthRem, name = 'default', widthPx = widthRem * 16) {
  Object.assign(c, { items: {}, closed: {}, rolled: {}, opts: {}, phone: { order: [], hidden: [] } });
  for (const g of starter(widthRem, name, widthPx)) c.items[g.id] = { x: g.x, y: g.y, w: g.w, h: g.h };
}

// Placed ids for the phone's order and hidden lists: well formed and unique.
function cleanIds(list) {
  const out = [];
  for (const id of Array.isArray(list) ? list : []) if (typeof id === 'string' && PLACED_RE.test(id) && !out.includes(id)) out.push(id);
  return out.slice(0, 200);
}
const cleanPhone = (raw) => ({ order: cleanIds(raw?.order), hidden: cleanIds(raw?.hidden) });

const LOOK_SHOW = ['both', 'icon', 'name'];
const LOOK_PATTERNS = ['none', 'grid', 'dots', 'ruled', 'diagonal'];
const LOOK_COLOURS = ['iconInk', 'iconBg', 'nameInk', 'nameBg', 'btnBg', 'bg'];
const HEX_RE = /^#[0-9a-f]{6}([0-9a-f]{2})?$/;

// A canvas's look: how its name shows in the helm, the helm's colours, and the board's background and pattern.
function cleanLook(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const out = {
    show: LOOK_SHOW.includes(r.show) ? r.show : 'both',
    pattern: LOOK_PATTERNS.includes(r.pattern) ? r.pattern : 'none',
  };
  for (const k of LOOK_COLOURS) out[k] = typeof r[k] === 'string' && HEX_RE.test(r[k].toLowerCase()) ? r[k].toLowerCase() : '';
  return out;
}

function clean(data) {
  const d = data && typeof data === 'object' ? data : {};
  return {
    title: typeof d.title === 'string' && d.title ? d.title : t('canvas.untitled'),
    icon: typeof d.icon === 'string' && VALUE_RE.test(d.icon) ? d.icon : '',
    order: Number(d.order) || 0,
    items: d.items && typeof d.items === 'object' ? d.items : {},
    closed: d.closed && typeof d.closed === 'object' ? d.closed : {},
    rolled: d.rolled && typeof d.rolled === 'object' ? d.rolled : {},
    opts: cleanOptsMap(d.opts),
    float: d.float === true,
    phone: cleanPhone(d.phone),
    look: cleanLook(d.look),
  };
}

// ---- layout codes ----
// A layout code is `XC1-` and the canvas item as base64url JSON. Pasting one keeps only widgets in the registry,
// with their geometry clamped, so a code from anywhere cannot put a bad value on the board.
const int = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : null; };
function cleanGeo(g, withPos) {
  g = g && typeof g === 'object' ? g : {};
  const out = {};
  const keep = (k, v) => { if (v !== null) out[k] = v; };
  if (withPos) { keep('x', int(g.x, 0, COLUMNS - 1)); keep('y', int(g.y, 0, 9999)); }
  keep('w', int(g.w, MIN_W, COLUMNS));
  keep('h', int(g.h, ROLLED_H, 200));
  return out;
}

export function layoutCode(c) {
  const bytes = new TextEncoder().encode(JSON.stringify(clean(c)));
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return `XC1-${btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}

// A canvas object cleaned for the board (only widgets in the registry, geometry clamped), or null when it is not one.
// Every load of a saved layout or a layout code goes through it, so a bad value never reaches the board.
export function cleanLayout(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  try {
    const c = clean(raw);
    const known = (id) => PLACED_RE.test(id) && !!defOf(id);
    const items = {};
    for (const [id, g] of Object.entries(c.items).slice(0, 200)) if (known(id)) items[id] = cleanGeo(g, true);
    const closed = {};
    for (const [id, g] of Object.entries(c.closed).slice(0, 200)) {
      if (!known(id)) continue;
      const size = cleanGeo(g, false);
      const opts = cleanOpts(typeOf(id), g?.opts);
      closed[id] = Object.keys(opts).length ? { ...size, opts } : size;
    }
    const rolled = {};
    for (const [id, g] of Object.entries(c.rolled)) {
      const h = int(g?.h, ROLLED_H, 200);
      if (items[id] && h !== null) rolled[id] = { h };
    }
    const opts = {};
    for (const [id, o] of Object.entries(c.opts)) if (known(id)) opts[id] = o;
    const phone = { order: c.phone.order.filter((id) => items[id]), hidden: c.phone.hidden.filter((id) => items[id]) };
    return { ...c, items, closed, rolled, opts, phone };
  } catch {
    return null;
  }
}

// The canvas a layout code holds, cleaned, or null when it is not a layout code.
export function readLayoutCode(code) {
  const text = String(code || '').trim();
  if (!/^XC1-[A-Za-z0-9_-]+$/.test(text)) return null;
  try {
    const b64 = text.slice(4).replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
    return cleanLayout(JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0)))));
  } catch {
    return null;
  }
}

function readLocal(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function writeLocal(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage blocked: the default shows next time */ }
}

// Fills body with widget id and returns its cleanup function (or null).
function renderWidget(id, body, ctx) {
  body.replaceChildren();
  try {
    const done = defOf(id).render?.(body, ctx);
    return typeof done === 'function' ? done : null;
  } catch (err) {
    console.error(`widget ${id} failed`, err);
    body.replaceChildren(h('p', { class: 'empty' }, t('canvas.w_failed')));
    return null;
  }
}

// Draws one widget of the given registry type into host as a card like a canvas card (title bar with its icon and
// name, no tools), for the Appearance preview and the side dock. Nothing is saved and no copy is placed.
// With onRemove the title bar carries a Remove button and the card is a GridStack item's content (the dock).
// Returns a function that stops it.
export function widgetCard(host, type, { id = type, onRemove = null } = {}) {
  const def = WIDGETS[type];
  if (!def) { host.replaceChildren(); return () => {}; }
  const title = t(def.title);
  const mod = moduleOfWidget(type);
  const body = h('div', { class: 'xo-w-body' });
  const card = h('section', { class: onRemove ? 'grid-stack-item-content xo-w' : 'xo-w pv-live', 'aria-label': title, ...(mod ? { 'data-module': mod } : {}) },
    h('div', { class: 'xo-w-head' },
      h('span', { class: 'xo-w-ico', 'aria-hidden': 'true' }, icon(widgetIcon(type))),
      h('h2', { class: 'xo-w-title' }, title),
      onRemove ? iconButton('tabler/x', t('pane.dock.remove', { name: title }), { class: 'xo-w-btn', onclick: onRemove }) : null),
    body);
  host.replaceChildren(card);
  let done = null;
  const stop = () => { if (done) { try { done(); } catch { /* the card is going away */ } } done = null; };
  const ctx = { id, type, canvasId: null, opts: optsFor(type, {}), state: {}, redraw: () => { stop(); done = renderWidget(type, body, ctx); } };
  done = renderWidget(type, body, ctx);
  return stop;
}

export const previewWidget = (host, type) => widgetCard(host, type);

// Mounts the canvas tabs, board and side pane into root.
// Resolves to { destroy(), activeId(), canvases(), undo(), redo() }.
export async function mountCanvas(root) {
  const GridStack = await loadGridStack();
  const phone = window.matchMedia(PHONE);

  // id -> state. A canvas that was never saved has no item yet; the first change saves it.
  const canvases = new Map(store.byKind('canvas')
    .map((i) => [i.id, clean(i.data)])
    .sort((a, b) => a[1].order - b[1].order));
  let fresh = null; // the never-saved first canvas, laid out again once the board has a width
  if (!canvases.size) {
    const first = blank(t('canvas.first_title'), 0);
    // A very wide window (3840 px or more, whatever the text size) starts on the Bridge; narrower ones on the default.
    // A first guess from the screen container; the board's own width replaces it once the board is in the page.
    const px = root.clientWidth || window.innerWidth;
    const rem0 = px / (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16);
    fillStarter(first, rem0, window.innerWidth >= 3840 ? 'bridge' : 'default', px);
    fresh = first;
    canvases.set(`canvas:${uid()}`, first);
  }
  const saved = readLocal(ACTIVE_KEY, null);
  let activeId = canvases.has(saved) ? saved : canvases.keys().next().value;

  let grid = null;
  let lookBound = false;
  const cleanups = new Map(); // widgetId -> cleanup function from its render()
  const dirty = new Set(); // canvas ids waiting to be saved
  let saveTimer = 0;
  const undoStack = []; // [{ label, states: { canvasId: state } }]
  const redoStack = []; // steps Undo took back, newest last; any new change clears it
  const observers = new Map(); // widgetId -> ResizeObserver that fits its title bar tools
  let widgetsPop = null; // the open Widgets popover, or null
  let zoomedId = null;
  let focusRolled = null; // ids rolled up by Focus, or null when Focus is off
  let focusId = null;
  let arranging = false; // phone only: the Arrange mode that moves and hides widgets
  const dupObs = new Map(); // widgetId -> MutationObserver that hides a screen heading repeating the title

  // ---- layout ----
  // The canvas switcher: the helm (one name with arrows, pips and a chooser), or the tab row when Appearance,
  // Canvas switcher says Tabs (look.cvNav).
  const navKind = () => (window.XOLook.active().look.cvNav === 'tabs' ? 'tabs' : 'helm');
  const makeStrip = (kind) => {
    const opts = { label: t('canvas.tabs_aria'), onSelect: (id) => switchTo(id), onRename: (id) => { if (id === activeId) openRename(); } };
    const cardOpts = {
      onCardRename: async (id) => { if (id !== activeId) await switchTo(id); openRename(); },
      onMove: (id, to) => moveCanvas(id, to),
      onDelete: (id) => askDeleteCanvas(id),
    };
    return kind === 'tabs' ? tabStrip(opts) : helm({ ...opts, ...cardOpts, onNew: () => openNew(), keys: { prev: ariaKeys(keyFor('canvas.prev')), next: ariaKeys(keyFor('canvas.next')) } });
  };
  let stripKind = navKind();
  let strip = makeStrip(stripKind);
  const tool = (label, onclick, extra = {}) => button(label, { class: 'small', onclick, ...extra });
  const bar1 = (ico, label, onclick, extra = {}) => iconButton(ico, label, { onclick, ...extra });
  const widgetsBtn = bar1('squares-four', t('canvas.widgets_btn'), () => openWidgets(widgetsBtn),
    { tip: t('tips.widgets'), 'aria-haspopup': 'dialog', 'aria-expanded': 'false' });
  const fitAllBtn = bar1('frame-corners', t('canvas.fit_all'), () => fitAll(), { tip: t('tips.fit_all') });
  const resetBtn = bar1('arrows-counter-clockwise', t('canvas.reset_layout'), () => resetLayout(), { tip: t('tips.reset_layout') });
  const layoutsBtn = bar1('layout', t('canvas.layouts'), () => openLayouts(layoutsBtn),
    { tip: t('tips.layouts'), 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-keyshortcuts': ariaKeys(keyFor('canvas.layouts')) });
  const arrangeBtn = bar1('arrows-down-up', t('canvas.arrange'), () => toggleArrange(), { tip: t('tips.arrange'), 'aria-pressed': 'false' });
  const undoBtn = bar1('arrow-u-up-left', t('canvas.undo'), () => undo(), { 'aria-keyshortcuts': ariaKeys(keyFor('canvas.undo')) });
  const redoBtn = bar1('arrow-u-up-right', t('canvas.redo'), () => redo(),
    { 'aria-keyshortcuts': `${ariaKeys(keyFor('canvas.redo'))} ${ariaKeys(keyFor('canvas.redo_alt'))}`.trim() });
  const newBtn = bar1('plus', t('canvas.new'), () => openNew());
  const renameBtn = bar1('pencil-simple', t('canvas.rename'), () => openRename());
  const leaveBtn = tool('', () => (zoomedId ? leaveZoom() : unfocus()));
  // Board shows the grid; Focus shows one widget filling the canvas: the one last clicked, or the first. Kept per device.
  let mode = readLocal(MODE_KEY, 'board') === 'focus' ? 'focus' : 'board';
  let lastId = null; // the widget last clicked, for Focus
  const modeSeg = segmented(t('canvas.mode_label'), [['board', t('canvas.mode_board')], ['focus', t('canvas.mode_focus')]],
    { value: mode, onchange: (v) => setMode(v), bare: true, size: 'sm' });
  const divider = h('span', { class: 'xo-bar-div', 'aria-hidden': 'true' });
  const deskOnly = [modeSeg, widgetsBtn, fitAllBtn, resetBtn, undoBtn, redoBtn, divider];
  const toolbar = h('div', { class: 'xo-canvas-tools' },
    leaveBtn, modeSeg, widgetsBtn, fitAllBtn, resetBtn, layoutsBtn, undoBtn, redoBtn, divider, arrangeBtn, newBtn, renameBtn);
  const empty = h('p', { class: 'xo-canvas-empty empty' }, t('canvas.empty'));
  const board = h('div', { class: 'xo-board', 'aria-label': t('canvas.board_aria'), role: 'region' });
  const bar = h('div', { class: 'xo-canvas-bar' }, strip.el, toolbar);
  const main = h('div', { class: 'xo-canvas-main' }, bar, empty, board);
  const paneEl = h('aside', { class: 'xo-pane', 'aria-label': t('canvas.pane_aria') });
  const wrap = h('div', { class: 'xo-canvas' }, main, paneEl);
  root.replaceChildren(wrap);

  const current = () => canvases.get(activeId);
  const itemEl = (id) => board.querySelector(`.grid-stack-item[data-widget="${CSS.escape(id)}"], .xo-board-list > [data-widget="${CSS.escape(id)}"]`);
  const placed = (c = current()) => Object.keys(c.items).filter((id) => defOf(id) && widgetOn(id));
  // The name a widget shows: the owner's own, or the registry's.
  const nameOf = (id, c = current()) => c.opts[id]?.title || t(defOf(id).title);
  const states = new Map(); // `${canvasId}|${placedId}` -> the widget's in-memory state
  // What a widget's render() and tools() receive. canvasId is null for a widget in a side tab.
  function ctxFor(id, canvasId = activeId) {
    const c = canvasId ? canvases.get(canvasId) : current();
    const key = `${canvasId}|${id}`;
    if (!states.has(key)) states.set(key, {});
    return {
      id, type: typeOf(id), canvasId, opts: optsFor(typeOf(id), c?.opts[id] || c?.closed[id]?.opts), state: states.get(key),
      redraw: () => refresh(id),
      fresh: () => optsFor(typeOf(id), canvases.get(canvasId)?.opts[id]),
      setOpts(patch, label = 'options') {
        const cv = canvasId ? canvases.get(canvasId) : null;
        if (!cv || !cv.items[id]) return;
        checkpoint(label, [canvasId]);
        const kept = cleanOpts(typeOf(id), { ...(cv.opts[id] || {}), ...patch });
        if (Object.keys(kept).length) cv.opts[id] = kept; else delete cv.opts[id];
        persist(canvasId);
        if (canvasId === activeId) refresh(id);
      },
    };
  }

  // A canvas's widgets as blocks for the helm's plan: their place on the board, or on a phone one bar per widget shown.
  function planBlocks(c) {
    if (!c) return [];
    const ids = placed(c);
    if (!phone.matches) return ids.map((id) => ({ ...c.items[id], module: moduleOfWidget(id) }));
    const hid = new Set(c.phone.hidden);
    return ids.filter((id) => !hid.has(id)).map((id, i) => ({ x: 0, y: i * 3, w: COLUMNS, h: 3, module: moduleOfWidget(id) }));
  }

  function drawTabs() {
    strip.set([...canvases].map(([key, c]) => ({ key, label: c.title, icon: c.icon, look: c.look, blocks: () => planBlocks(canvases.get(key)) })), activeId);
  }

  // Appearance can swap the helm and the tab row while the canvas is open.
  const onLook = () => {
    if (navKind() === stripKind) return;
    stripKind = navKind();
    const fresh = makeStrip(stripKind);
    strip.close?.();
    strip.el.replaceWith(fresh.el);
    strip = fresh;
    drawTabs();
  };
  window.addEventListener('xo:look', onLook);

  function syncBar() {
    const mode = zoomedId ? 'zoom' : focusRolled ? 'focus' : '';
    leaveBtn.hidden = !mode;
    if (mode) leaveBtn.textContent = mode === 'zoom' ? t('canvas.leave_zoom') : t('canvas.leave_focus');
    for (const b of deskOnly) b.hidden = phone.matches;
    arrangeBtn.hidden = !phone.matches;
    arrangeBtn.setAttribute('aria-pressed', String(arranging));
    setLabel(arrangeBtn, arranging ? t('canvas.arrange_done') : t('canvas.arrange'));
    undoBtn.disabled = !undoStack.length;
    redoBtn.disabled = !redoStack.length;
    empty.hidden = placed().length > 0;
    syncTools();
    syncWidgetsPop();
  }

  // ---- saving ----
  function persist(id = activeId) {
    dirty.add(id);
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, SAVE_MS);
  }
  async function flush() {
    clearTimeout(saveTimer);
    const ids = [...dirty];
    dirty.clear();
    for (const id of ids) {
      if (!canvases.has(id)) continue;
      try {
        await store.save('canvas', id, canvases.get(id), { silent: true });
      } catch (err) {
        toast(err.message || t('common.not_saved'), 'bad');
      }
    }
  }

  // ---- undo ----
  // Records the canvases a change is about to touch. Call before the change.
  const snap = (ids) => {
    const states = {};
    for (const id of ids) if (canvases.has(id)) states[id] = copy(canvases.get(id));
    return states;
  };
  function checkpoint(label, ids = [activeId]) {
    undoStack.push({ label, states: snap(ids) });
    if (undoStack.length > UNDO_MAX) undoStack.shift();
    redoStack.length = 0;
    syncBar();
  }
  // Puts a step's canvases back, keeping what they were on the other stack so the step can be reversed.
  function travel(from, to, message) {
    const step = from.pop();
    if (!step) return;
    to.push({ label: step.label, states: snap(Object.keys(step.states)) });
    for (const [id, state] of Object.entries(step.states)) {
      canvases.set(id, state);
      persist(id);
    }
    focusRolled = null;
    focusId = null;
    zoomedId = null;
    show();
    toast(t(message, { what: t(`canvas.change.${step.label}`) }));
  }
  const undo = () => travel(undoStack, redoStack, 'canvas.undone');
  const redo = () => travel(redoStack, undoStack, 'canvas.redone');

  // Reads the board's geometry back into the active canvas. Never on a phone.
  function readGeometry() {
    if (!grid || phone.matches) return;
    const c = current();
    for (const node of grid.engine.nodes) {
      c.items[String(node.id)] = { x: node.x, y: node.y, w: node.w, h: node.h };
    }
    persist();
  }

  // ---- widgets on the board ----
  // The tools a title bar can hold, in order. The More menu lists the ones the bar has no room for.
  function toolList(id) {
    return [
      { key: 'refresh', ico: 'arrow-clockwise', label: t('canvas.m_refresh'), run: () => refresh(id) },
      zoomedId === id
        ? { key: 'zoom', ico: 'magnifying-glass-plus', label: t('canvas.leave_zoom'), run: unzoom }
        : { key: 'zoom', ico: 'magnifying-glass-plus', label: t('canvas.m_zoom'), run: () => zoom(id) },
      focusId === id
        ? { key: 'focus', ico: 'eye-closed', label: t('canvas.leave_focus'), run: () => unfocus(), pressed: true }
        : { key: 'focus', ico: 'eye-closed', label: t('canvas.m_focus'), run: () => focusOn(id) },
      { key: 'fit', ico: 'arrows-out-line-vertical', label: t('canvas.m_fit'), run: () => { checkpoint('fit'); fitWidget(id); readGeometry(); } },
      { key: 'reset', ico: 'arrow-counter-clockwise', label: t('canvas.m_reset_size'), run: () => resetSize(id) },
      { key: 'options', ico: 'tabler/adjustments', label: t('canvas.m_options'), run: (e) => openOptions(id, e?.currentTarget) },
      ...extraTools(id),
      { key: 'pane', ico: 'sidebar-simple', label: t('canvas.m_to_pane'), run: () => toPane(id) },
    ];
  }

  // The widget's own title bar buttons, from its registry entry's tools(ctx). A broken one is skipped.
  function extraTools(id) {
    try {
      const list = defOf(id).tools?.(ctxFor(id)) || [];
      return list.filter((d) => d && /^[a-z0-9-]{1,30}$/.test(d.key) && d.label).map((d) => ({ ...d, ico: d.ico || 'dots-three' }));
    } catch (err) {
      console.error(`widget ${id} tools failed`, err);
      return [];
    }
  }

  // Relabels the Zoom and Focus tools (they read Leave ... while on) on every title bar.
  function syncTools() {
    for (const el of board.querySelectorAll('[data-widget]')) {
      const id = el.dataset.widget;
      if (!defOf(id)) continue;
      for (const def of toolList(id)) {
        const btn = el.querySelector(`.xo-w-tools [data-tool="${def.key}"]`);
        if (!btn) continue;
        setLabel(btn, def.label);
        if (def.pressed) btn.setAttribute('aria-pressed', 'true'); else btn.removeAttribute('aria-pressed');
      }
    }
  }

  // Hides tools from the right (Open in side tab first) until the title bar no longer overflows.
  function fitTools(head) {
    const tools = [...head.querySelectorAll('.xo-w-tools > button')];
    if (!tools.length) return;
    for (const b of tools) b.hidden = false;
    const widths = tools.map((b) => b.offsetWidth);
    let excess = head.scrollWidth - head.clientWidth;
    for (let i = tools.length - 1; i >= 0 && excess > 0; i--) {
      tools[i].hidden = true;
      excess -= widths[i];
    }
  }

  function widgetEl(id) {
    const title = nameOf(id);
    const rolled = !!current().rolled[id];
    const btn = (cls, label, ico, onclick, attrs = {}) =>
      iconButton(ico, label, { class: `xo-w-btn ${cls}`, ...(onclick ? { onclick } : {}), ...attrs });
    const tools = h('span', { class: 'xo-w-tools' }, toolList(id).map((def) => {
      const b = btn('xo-w-tool', def.label, def.ico, def.run, { 'data-tool': def.key });
      if (def.pressed) b.setAttribute('aria-pressed', 'true');
      return b;
    }));
    const mod = moduleOfWidget(id);
    const head = h('div', { class: 'xo-w-head' },
      h('span', { class: 'xo-w-ico', 'aria-hidden': 'true' }, icon(widgetIcon(id))),
      h('h2', { class: 'xo-w-title' }, title),
      phone.matches ? null : tools,
      phone.matches ? null : h('span', { class: 'xo-w-actions' },
        btn('xo-w-roll', rolled ? t('canvas.w_unroll') : t('canvas.w_roll'), rolled ? 'caret-down' : 'caret-up', () => toggleRoll(id)),
        btn('xo-w-more', t('canvas.w_more', { name: title }), 'dots-three', (e) => openMenu(id, e.currentTarget), { 'aria-haspopup': 'menu', 'aria-expanded': 'false' }),
        btn('xo-w-grip', t('canvas.w_move', { name: title }), 'dots-six-vertical', null),
        btn('xo-w-close', t('canvas.w_close', { name: title }), 'x', () => closeWidget(id))));
    if (!phone.matches && typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(() => fitTools(head));
      ro.observe(head);
      observers.set(id, ro);
    }
    const body = h('div', { class: 'xo-w-body' });
    const content = h('section', { class: 'grid-stack-item-content xo-w', 'aria-label': title }, head, body);
    paintLook(content, current().opts[id]?.look);
    const item = h('div', { class: rolled ? 'grid-stack-item xo-w-rolled' : 'grid-stack-item', 'gs-id': id, 'data-widget': id, ...(mod ? { 'data-module': mod } : {}) }, content);
    const done = renderWidget(id, body, ctxFor(id));
    if (done) cleanups.set(id, done);
    watchHeadings(id, body);
    return item;
  }

  // A screen drawn in a widget often opens with its own heading ("The day" in the day widget). Mark any that repeats
  // the widget's name so the Appearance option can hide it; the screen may redraw, so watch the body.
  function watchHeadings(id, body) {
    const norm = (s) => String(s || '').replace(/[\u2018\u2019\u02bc`]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();
    const mark = () => {
      const names = new Set([norm(nameOf(id)), norm(t(defOf(id).title))]);
      for (const el of body.querySelectorAll('h1, h2, h3, .section-head')) el.classList.toggle('xo-dup-head', names.has(norm(el.textContent)));
    };
    mark();
    if (typeof MutationObserver !== 'function') return;
    dupObs.get(id)?.disconnect();
    const mo = new MutationObserver(mark);
    mo.observe(body, { childList: true, subtree: true, characterData: true });
    dupObs.set(id, mo);
  }

  function dropCleanup(id) {
    try { cleanups.get(id)?.(); } catch (err) { console.error(err); }
    cleanups.delete(id);
    observers.get(id)?.disconnect();
    observers.delete(id);
    dupObs.get(id)?.disconnect();
    dupObs.delete(id);
  }

  function teardown() {
    for (const id of new Set([...cleanups.keys(), ...observers.keys(), ...dupObs.keys()])) dropCleanup(id);
    if (grid) { grid.destroy(false); grid = null; }
    board.replaceChildren();
  }

  // Widgets fade in one after another when a canvas loads: 40 ms apart, the ninth and later together with the eighth.
  function enterIn(el, i) {
    el.classList.add('xo-w-in');
    el.style.setProperty('--i', String(Math.min(i, 7)));
    return el;
  }

  function place(id, g) {
    const def = defOf(id);
    const el = widgetEl(id);
    board.append(el);
    grid.makeWidget(el, {
      id, x: g.x, y: g.y, w: g.w || def.w, h: g.h || def.h, minH: ROLLED_H, minW: MIN_W, autoPosition: g.x == null,
    });
    return el;
  }

  // Reading order: top to bottom, then left to right.
  const readingOrder = (a, b) => {
    const ga = current().items[a];
    const gb = current().items[b];
    return (ga.y ?? 0) - (gb.y ?? 0) || (ga.x ?? 0) - (gb.x ?? 0);
  };

  // ---- phone order and hide ----
  // Every placed widget in the phone's order: the owner's `phone.order` first, then the rest in reading order.
  function phoneOrder(ids = placed().sort(readingOrder)) {
    const ord = current().phone.order.filter((id) => ids.includes(id));
    return [...ord, ...ids.filter((id) => !ord.includes(id))];
  }
  // One Arrange bar over a widget: its name with Up, Down and Hide.
  function arrangeBar(id, i, n) {
    const name = nameOf(id);
    const b = (key, ico, label, run, off) => iconButton(ico, label, { class: 'xo-w-btn', 'data-arr': key, disabled: off, onclick: run });
    return h('div', { class: 'xo-arr' }, h('span', { class: 'xo-arr-name' }, name),
      b('up', 'arrow-up', t('canvas.arr_up', { name }), () => phoneMove(id, -1), i === 0),
      b('down', 'arrow-down', t('canvas.arr_down', { name }), () => phoneMove(id, 1), i === n - 1),
      b('hide', 'eye-slash', t('canvas.arr_hide', { name }), () => phoneHide(id), false));
  }
  function phoneMove(id, delta) {
    const c = current();
    const all = phoneOrder();
    const hid = new Set(c.phone.hidden);
    const shown = all.filter((x) => !hid.has(x));
    const i = shown.indexOf(id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= shown.length) return;
    [shown[i], shown[j]] = [shown[j], shown[i]];
    c.phone.order = [...shown, ...all.filter((x) => hid.has(x))];
    persist();
    show();
    const again = itemEl(id)?.querySelector(`[data-arr="${delta < 0 ? 'up' : 'down'}"]:not([disabled])`) || itemEl(id)?.querySelector('[data-arr="hide"]');
    again?.focus();
  }
  function phoneHide(id) {
    const c = current();
    c.phone.order = phoneOrder();
    if (!c.phone.hidden.includes(id)) c.phone.hidden.push(id);
    persist();
    show();
    board.querySelector('[data-arr="hide"]')?.focus();
  }
  function phoneShow(id) {
    const c = current();
    c.phone.hidden = c.phone.hidden.filter((x) => x !== id);
    persist();
    show();
    itemEl(id)?.querySelector('[data-arr="hide"]')?.focus();
  }
  function toggleArrange() {
    arranging = !arranging;
    show();
    arrangeBtn.focus();
  }

  // The starter layouts, in the Layouts list: the current canvas's widgets are replaced by the starter set. Undo puts them back.
  function applyStarter(name = 'default') {
    if (!grid) return;
    checkpoint('reset_layout');
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    fillStarter(current(), (board.clientWidth || window.innerWidth) / rem, name, board.clientWidth || window.innerWidth);
    for (const k of [...states.keys()]) if (k.startsWith(`${activeId}|`)) states.delete(k);
    focusRolled = null;
    focusId = null;
    zoomedId = null;
    show();
    readGeometry();
  }

  // The canvas's own background colour and pattern on the board.
  function paintBoard() {
    const look = current().look || {};
    if (look.bg) board.style.setProperty('--cv-bg', look.bg); else board.style.removeProperty('--cv-bg');
    board.dataset.pattern = look.pattern || 'none';
  }

  function show() {
    teardown();
    if (fresh) {
      // The first draw of a never-saved canvas: lay it out from the board's width, as the Starter layout button does.
      const px = board.clientWidth;
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      if (px && !phone.matches) fillStarter(fresh, px / rem, window.innerWidth >= 3840 ? 'bridge' : 'default', px);
      fresh = null;
    }
    zoomedId = null;
    paintBoard();
    drawTabs();
    wrap.classList.remove('xo-zoom');
    board.classList.toggle('xo-board-list', phone.matches);
    board.classList.toggle('grid-stack', !phone.matches);
    // A widget never shows on the board and in a side tab at once.
    for (const id of placed()) if (pane?.has(id)) pane.close(id);
    const ids = placed().sort(readingOrder);
    if (phone.matches) {
      const all = phoneOrder(ids);
      const hid = new Set(current().phone.hidden);
      const shown = all.filter((id) => !hid.has(id));
      const els = shown.map((id, i) => {
        const el = enterIn(widgetEl(id), i);
        if (arranging) el.prepend(arrangeBar(id, i, shown.length));
        return el;
      });
      board.append(...els);
      if (!shown.length && !arranging && all.length) board.append(h('p', { class: 'empty' }, t('canvas.phone_all_hidden')));
      if (arranging) {
        const hiddenIds = all.filter((id) => hid.has(id));
        if (hiddenIds.length) {
          board.append(h('section', { class: 'xo-arr-hidden' }, h('h3', {}, t('canvas.arr_hidden')),
            hiddenIds.map((id) => h('div', { class: 'xo-arr-row', 'data-hidden-widget': id },
              h('span', {}, nameOf(id)),
              button(t('canvas.arr_show'), { class: 'small', 'aria-label': t('canvas.arr_show_for', { name: nameOf(id) }), onclick: () => phoneShow(id) })))));
        }
      }
    } else {
      grid = GridStack.init({
        column: COLUMNS,
        cellHeight: CELL_PX,
        margin: marginPx(),
        float: current().float === true,
        animate: !motionStill(),
        handle: '.xo-w-head',
        resizable: { handles: 'e, se, s, sw, w' },
      }, board);
      grid.batchUpdate();
      ids.forEach((id, i) => enterIn(place(id, current().items[id]), i));
      grid.batchUpdate(false);
      grid.on('change', readGeometry);
      grid.on('dragstart', () => checkpoint('move'));
      grid.on('resizestart', () => checkpoint('resize'));
      if (!lookBound) {
        lookBound = true;
        window.addEventListener('xo:look', () => {
          if (grid && grid.opts.margin !== marginPx()) grid.margin(marginPx());
        });
      }
    }
    syncBar();
    if (mode === 'focus' && grid) enterFocus();
  }

  // ---- Board and Focus ----
  function enterFocus() {
    const ids = placed().sort(readingOrder);
    const id = ids.includes(lastId) ? lastId : ids[0];
    if (id) zoom(id, { move: false });
  }
  function setMode(next) {
    mode = next === 'focus' ? 'focus' : 'board';
    writeLocal(MODE_KEY, mode);
    if (modeSeg.value !== mode) modeSeg.value = mode;
    if (!grid) return;
    if (mode === 'focus') enterFocus(); else if (zoomedId) unzoom();
  }
  // Leaving a zoom by its button or Esc also leaves Focus, so the Board / Focus control tells the truth.
  function leaveZoom() {
    unzoom();
    if (mode === 'focus') setMode('board');
  }
  const noteLast = (e) => { const id = e.target.closest?.('[data-widget]')?.dataset.widget; if (id) lastId = id; };
  board.addEventListener('pointerdown', noteLast, true);
  board.addEventListener('focusin', noteLast);

  async function switchTo(id) {
    if (!canvases.has(id) || id === activeId) return;
    if (dirty.size) await flush();
    focusRolled = null;
    focusId = null;
    zoomedId = null;
    arranging = false;
    activeId = id;
    writeLocal(ACTIVE_KEY, id);
    show();
  }

  function addWidget(id, { focus = true } = {}) {
    const def = defOf(id);
    const c = current();
    checkpoint('add');
    if (pane?.has(id)) pane.close(id);
    const size = c.closed[id] || { w: def.w, h: def.h };
    delete c.closed[id];
    if (size.opts) c.opts[id] = copy(size.opts);
    c.items[id] = { w: size.w, h: size.h };
    if (grid) {
      const el = place(id, c.items[id]);
      readGeometry();
      if (focus) el.querySelector('.xo-w-btn')?.focus();
      syncBar();
    } else {
      persist();
      show();
    }
  }

  // Takes a widget off the board, keeping its size in `closed`. Returns its size.
  function takeOff(id) {
    const c = current();
    const g = c.items[id];
    if (!g) return null;
    const size = { w: g.w, h: c.rolled[id]?.h || g.h };
    const opts = c.opts[id] ? copy(c.opts[id]) : null;
    c.closed[id] = opts ? { ...size, opts } : size;
    delete c.items[id];
    delete c.rolled[id];
    delete c.opts[id];
    states.delete(`${activeId}|${id}`);
    focusRolled?.delete(id);
    if (zoomedId === id) unzoom();
    dropCleanup(id);
    const el = itemEl(id);
    if (grid && el) grid.removeWidget(el, true, false);
    else el?.remove();
    persist();
    syncBar();
    return { ...size, opts };
  }

  function closeWidget(id, { focus = true } = {}) {
    const name = nameOf(id);
    checkpoint('close');
    takeOff(id);
    toast(t('canvas.w_closed', { name }));
    if (focus) board.querySelector('.xo-w-btn')?.focus();
  }

  function setRolled(id, rolled) {
    const c = current();
    const el = itemEl(id);
    const node = el?.gridstackNode;
    if (!grid || !node || rolled === !!c.rolled[id]) return;
    const btn = el.querySelector('.xo-w-roll');
    if (rolled) {
      c.rolled[id] = { h: node.h };
      grid.update(el, { h: ROLLED_H });
    } else {
      const restore = c.rolled[id].h;
      delete c.rolled[id];
      grid.update(el, { h: restore });
    }
    el.classList.toggle('xo-w-rolled', rolled);
    const label = rolled ? t('canvas.w_unroll') : t('canvas.w_roll');
    setIcon(btn, rolled ? 'caret-down' : 'caret-up');
    setLabel(btn, label);
  }

  function toggleRoll(id) {
    checkpoint(current().rolled[id] ? 'unroll' : 'roll');
    setRolled(id, !current().rolled[id]);
    readGeometry();
  }

  function refresh(id) {
    const body = itemEl(id)?.querySelector('.xo-w-body');
    if (!body) return;
    dropCleanup(id);
    const done = renderWidget(id, body, ctxFor(id));
    if (done) cleanups.set(id, done);
    watchHeadings(id, body);
    syncTools();
  }

  // Rows that show the whole widget without a scroll bar, at its current width.
  function contentRows(id) {
    const el = itemEl(id);
    const head = el?.querySelector('.xo-w-head');
    const body = el?.querySelector('.xo-w-body');
    if (!head || !body) return null;
    const px = head.offsetHeight + body.scrollHeight + 2 * marginPx() + 2;
    return Math.min(FIT_MAX_ROWS, Math.max(ROLLED_H + 1, Math.ceil(px / CELL_PX)));
  }

  function fitWidget(id) {
    const el = itemEl(id);
    if (!grid || !el || current().rolled[id]) return;
    const rows = contentRows(id);
    if (rows) grid.update(el, { h: rows });
  }

  function fitAll() {
    checkpoint('fit_all');
    grid?.batchUpdate();
    for (const id of placed()) fitWidget(id);
    grid?.batchUpdate(false);
    readGeometry();
  }

  function resetSize(id) {
    const el = itemEl(id);
    if (!grid || !el) return;
    checkpoint('reset_size');
    setRolled(id, false);
    grid.update(el, { w: defOf(id).w, h: defOf(id).h });
    readGeometry();
  }

  // Every widget back to its default size, unrolled, packed in reading order.
  function resetLayout() {
    if (!grid) return;
    checkpoint('reset_layout');
    const c = current();
    for (const id of placed()) {
      delete c.rolled[id];
      c.items[id] = { w: defOf(id).w, h: defOf(id).h };
    }
    focusRolled = null;
    focusId = null;
    show();
    readGeometry();
  }

  function zoom(id, { move = true } = {}) {
    if (!grid) return;
    if (focusRolled) unfocus();
    zoomedId = id;
    wrap.classList.add('xo-zoom');
    board.querySelectorAll('.grid-stack-item').forEach((el) => el.classList.toggle('xo-w-zoomed', el.dataset.widget === id));
    syncBar();
    if (move) itemEl(id)?.querySelector('.xo-w-more')?.focus();
  }
  function unzoom() {
    const was = zoomedId;
    zoomedId = null;
    wrap.classList.remove('xo-zoom');
    board.querySelectorAll('.xo-w-zoomed').forEach((el) => el.classList.remove('xo-w-zoomed'));
    syncBar();
    if (was) itemEl(was)?.querySelector('.xo-w-more')?.focus();
  }

  function focusOn(id) {
    if (!grid) return;
    if (zoomedId) unzoom();
    if (focusRolled) unfocus(false);
    checkpoint('focus');
    focusId = id;
    focusRolled = new Set();
    grid.batchUpdate();
    setRolled(id, false);
    for (const other of placed()) {
      if (other !== id && !current().rolled[other]) {
        setRolled(other, true);
        focusRolled.add(other);
      }
    }
    grid.batchUpdate(false);
    readGeometry();
    syncBar();
  }
  function unfocus(save = true) {
    if (!focusRolled) return;
    grid?.batchUpdate();
    for (const id of focusRolled) setRolled(id, false);
    grid?.batchUpdate(false);
    focusRolled = null;
    const was = focusId;
    focusId = null;
    if (save) readGeometry();
    syncBar();
    if (was) itemEl(was)?.querySelector('.xo-w-more')?.focus();
  }

  function moveTo(id, targetId) {
    const target = canvases.get(targetId);
    if (!target) return;
    const to = freeId(target, typeOf(id));
    if (!to) return;
    const name = nameOf(id);
    checkpoint('move_canvas', [activeId, targetId]);
    const size = takeOff(id);
    delete current().closed[id];
    delete target.closed[to];
    target.items[to] = { w: size.w, h: size.h };
    if (size.opts) target.opts[to] = size.opts;
    persist(targetId);
    toast(t('canvas.w_moved', { name, canvas: target.title }));
  }

  function toPane(id) {
    checkpoint('to_pane');
    takeOff(id);
    openInPane(id);
  }

  // ---- options and names ----
  // Updates a widget's title bar after it was renamed.
  function retitle(id) {
    const el = itemEl(id);
    if (!el) return;
    const name = nameOf(id);
    const set = (sel, label) => { const b = el.querySelector(sel); if (b) setLabel(b, label); };
    const h2 = el.querySelector('.xo-w-title');
    if (h2) h2.textContent = name;
    const body = el.querySelector('.xo-w-body');
    if (body) watchHeadings(id, body);
    el.querySelector('section')?.setAttribute('aria-label', name);
    paintLook(el.querySelector('.xo-w'), current().opts[id]?.look);
    set('.xo-w-more', t('canvas.w_more', { name }));
    set('.xo-w-grip', t('canvas.w_move', { name }));
    set('.xo-w-close', t('canvas.w_close', { name }));
  }

  // The Options tool: a form (anchored to its button) with a Name field and one control per option.
  function openOptions(id, opener) {
    const cid = activeId;
    const c = current();
    const def = defOf(id);
    const type = typeOf(id);
    const anchor = opener?.isConnected && !opener.hidden ? opener : itemEl(id)?.querySelector('.xo-w-more');
    const label = (o) => t(o.label || `canvas.opts.${type}.${o.k}`);
    openForm({
      title: t('canvas.opt_title', { name: nameOf(id) }),
      fields: [
        { name: 'title', label: t('canvas.opt_name'), placeholder: t(def.title), hint: t('canvas.opt_name_hint') },
        ...(def.opts || []).filter((o) => !o.hidden).map((o) => (o.type === 'bool'
          ? { name: o.k, label: label(o), type: 'checkbox' }
          : { name: o.k, label: label(o), type: 'select', options: o.values.map((v) => [v, t(`canvas.opts.${type}.${o.k}_${v}`)]) })),
        { name: 'look', label: t('canvas.wlook.heading'), type: 'custom', hint: t('canvas.wlook.hint'), build: () => lookEditor(c.opts[id]?.look) },
      ],
      values: { title: c.opts[id]?.title || '', ...optsFor(type, c.opts[id]) },
      saveLabel: t('canvas.opt_save'),
      anchor,
      onSave: (out) => {
        if (cid !== activeId || !c.items[id]) return;
        const hiddenKept = Object.fromEntries((def.opts || []).filter((o) => o.hidden && c.opts[id]?.[o.k] !== undefined).map((o) => [o.k, c.opts[id][o.k]]));
        const kept = cleanOpts(type, { ...hiddenKept, ...out });
        checkpoint('options');
        if (Object.keys(kept).length) c.opts[id] = kept; else delete c.opts[id];
        persist();
        retitle(id);
        refresh(id);
      },
    });
  }

  // The per-widget look in Options: a background with opacity and blur, and four choices that override Appearance.
  // Every control left empty or at its default follows Appearance. Returns { node, read }; read() gives the raw look.
  function lookEditor(look) {
    const cur = cleanWidgetLook(look) || {};
    const state = { bg: cur.bg || '', op: cur.op ?? 100, blur: cur.blur ?? 0 };
    const sels = {};
    const labels = {
      chrome: text('appearance.choices.wChrome'), head: text('appearance.choices.wHead'),
      font: text('appearance.choices.wTitleFont'), inner: { show: t('canvas.wlook.inner_show'), hide: t('canvas.wlook.inner_hide') },
    };
    const node = h('div', { class: 'xo-wlook' });
    const pick = colourField({ value: state.bg || '#808080', label: t('canvas.wlook.bg'), 'data-fk': 'wlook-bg', onchange: (v) => { state.bg = v; } });
    const clearBg = h('button', { type: 'button', class: 'xo-link', 'data-fk': 'wlook-bg-reset', onclick: () => { state.bg = ''; pick.value = '#808080'; } }, t('canvas.theme_colour'));
    const op = rangeDial({ label: t('canvas.wlook.op'), min: 0, max: 100, value: state.op, def: 100, unit: '%', fk: 'wlook-op', onInput: (v) => { state.op = v; } });
    const blur = rangeDial({ label: t('canvas.wlook.blur'), min: 0, max: 120, value: state.blur, def: 0, unit: 'px', fk: 'wlook-blur', onInput: (v) => { state.blur = v; } });
    put(node, h('div', { class: 'xo-look-row' }, h('span', { class: 'xo-look-name' }, t('canvas.wlook.bg')), pick, clearBg), op.node, blur.node);
    for (const k of Object.keys(WLOOK_CHOICES)) {
      const sel = select([['', t('canvas.wlook.follow')], ...WLOOK_CHOICES[k].map((v) => [v, labels[k][v]])], { 'data-fk': `wlook-${k}`, 'aria-label': t(`canvas.wlook.${k}`) });
      sel.value = cur[k] || '';
      sels[k] = sel;
      put(node, h('label', { class: 'xo-wlook-sel' }, h('span', { class: 'xo-look-name' }, t(`canvas.wlook.${k}`)), sel));
    }
    const clear = h('button', { type: 'button', class: 'xo-link', 'data-fk': 'wlook-clear', onclick: () => {
      state.bg = ''; pick.value = '#808080'; state.op = 100; op.set(100); state.blur = 0; blur.set(0);
      for (const sel of Object.values(sels)) sel.value = '';
    } }, t('canvas.wlook.clear'));
    put(node, clear);
    return { node, read: () => ({ ...state, ...Object.fromEntries(Object.entries(sels).map(([k, sel]) => [k, sel.value])) }) };
  }

  // Own look on one widget: data attributes the CSS twins read, and two variables for the background and blur.
  function paintLook(content, raw) {
    if (!content) return;
    const look = cleanWidgetLook(raw) || {};
    for (const k of Object.keys(WLOOK_CHOICES)) {
      if (look[k]) content.dataset[`own${k[0].toUpperCase()}${k.slice(1)}`] = look[k]; else delete content.dataset[`own${k[0].toUpperCase()}${k.slice(1)}`];
    }
    const op = look.op ?? 100;
    if (look.bg) content.style.setProperty('--own-bg', `color-mix(in oklch, ${look.bg} ${op}%, transparent)`);
    else if (look.op !== undefined) content.style.setProperty('--own-bg', `color-mix(in oklch, var(--c-w-bg) ${op}%, transparent)`);
    else content.style.removeProperty('--own-bg');
    if (look.blur) content.style.setProperty('--own-blur', `${look.blur}px`); else content.style.removeProperty('--own-blur');
  }

  // ---- the More menu ----
  let menu = null;
  function closeMenu() {
    if (!menu) return;
    menu.opener.setAttribute('aria-expanded', 'false');
    menu.el.remove();
    const { opener } = menu;
    menu = null;
    document.removeEventListener('pointerdown', outside, true);
    return opener;
  }
  function outside(e) {
    if (menu && !menu.el.contains(e.target) && e.target !== menu.opener) closeMenu();
  }
  function openMenu(id, opener) {
    if (menu) { const was = closeMenu(); if (was === opener) return; }
    const name = nameOf(id);
    const entry = (label, run, ico = null) => h('button', {
      type: 'button',
      role: 'menuitem',
      class: 'xo-menu-item',
      tabindex: '-1',
      onclick: () => { closeMenu(); run(); },
    }, ico ? icon(ico) : null, label);
    const others = [...canvases].filter(([cid]) => cid !== activeId);
    // Only the tools the title bar had no room for; a tool that shows there is never repeated here.
    // On a narrow widget (see the container query in canvas.css) the whole tool row, Roll up and Take off are hidden too,
    // so the menu lists them all.
    const goneAt = (sel) => { const b = itemEl(id)?.querySelector(sel); return !!b && getComputedStyle(b).display === 'none'; };
    const allTools = goneAt('.xo-w-tools');
    const hidden = new Set(allTools ? toolList(id).map((d) => d.key)
      : [...itemEl(id)?.querySelectorAll('.xo-w-tools > [hidden]') || []].map((b) => b.dataset.tool));
    // Refresh, Reset size, Options and the widget's own tools are always here, whether or not the bar shows them.
    const tools = toolList(id);
    const always = [...['refresh', 'reset', 'options'].map((k) => tools.find((d) => d.key === k)), ...extraTools(id)].filter(Boolean);
    const alwaysKeys = new Set(always.map((d) => d.key));
    const x = iconButton('x', t('common.close'), { class: 'xo-menu-x' });
    x.addEventListener('click', () => closeMenu()?.focus());
    const el = h('div', { class: 'xo-menu', role: 'menu', 'aria-label': t('canvas.w_more', { name }) },
      h('div', { class: 'xo-menu-bar' }, x),
      h('p', { class: 'xo-menu-label', role: 'presentation' }, t('canvas.m_this_widget')),
      always.map((def) => entry(def.label, def.run, def.ico)),
      toolList(id).filter((def) => hidden.has(def.key) && !alwaysKeys.has(def.key)).map((def) => entry(def.label, def.run, def.ico)),
      goneAt('.xo-w-roll') ? entry(current().rolled[id] ? t('canvas.w_unroll') : t('canvas.w_roll'), () => toggleRoll(id), current().rolled[id] ? 'caret-down' : 'caret-up') : null,
      goneAt('.xo-w-close') ? entry(t('canvas.w_close', { name }), () => closeWidget(id), 'x') : null,
      others.length ? h('hr', { class: 'xo-menu-sep' }) : null,
      others.length ? h('p', { class: 'xo-menu-label', role: 'presentation' }, t('canvas.m_move_to')) : null,
      others.map(([cid, c]) => entry(c.title, () => moveTo(id, cid))));
    el.addEventListener('keydown', (e) => {
      const items = [...el.querySelectorAll('[role="menuitem"]')];
      const at = items.indexOf(document.activeElement);
      if (!items.length && e.key.startsWith('Arrow')) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); items[(at + 1) % items.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); items[(at - 1 + items.length) % items.length].focus(); }
      else if (e.key === 'Home') { e.preventDefault(); items[0].focus(); }
      else if (e.key === 'End') { e.preventDefault(); items[items.length - 1].focus(); }
      else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); closeMenu()?.focus(); }
    });
    document.body.append(el);
    const r = opener.getBoundingClientRect();
    const w = el.offsetWidth;
    el.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w))}px`;
    el.style.top = `${Math.min(window.innerHeight - el.offsetHeight - 8, r.bottom + 4)}px`;
    opener.setAttribute('aria-expanded', 'true');
    menu = { el, opener };
    document.addEventListener('pointerdown', outside, true);
    (el.querySelector('[role="menuitem"]') || x).focus();
  }

  // ---- side pane ----
  let pane = null;
  function syncPane() {
    paneEl.hidden = phone.matches || !pane || !pane.keys().length;
    wrap.classList.toggle('xo-has-pane', !paneEl.hidden);
  }
  function openInPane(id) {
    if (!pane || !defOf(id)) return;
    pane.open(id, current().closed[id]?.opts?.title || nameOf(id), (body) => {
      const content = h('div', { class: 'xo-pane-body' });
      body.append(
        h('div', { class: 'xo-pane-tools' }, button(t('canvas.p_to_canvas'), { class: 'small', onclick: () => backToCanvas(id) })),
        content);
      return renderWidget(id, content, ctxFor(id, null));
    });
    syncPane();
  }
  function backToCanvas(id) {
    pane.close(id);
    if (!current().items[id]) addWidget(id);
  }
  if (!phone.matches) {
    // Read before tabSet() runs: its first onChange saves its empty list.
    const reopen = readLocal(PANE_KEY, []);
    pane = tabSet(paneEl, {
      label: t('canvas.pane_aria'),
      onChange: ({ keys }) => { writeLocal(PANE_KEY, keys); syncPane(); },
    });
    for (const id of Array.isArray(reopen) ? reopen : []) if (typeof id === 'string' && PLACED_RE.test(id) && defOf(id) && !current().items[id]) openInPane(id);
  }
  syncPane();

  // ---- keys ----
  // Alt+Arrow moves the widget whose grip has focus; Alt+Shift+Arrow resizes it.
  function onBoardKey(e) {
    if (!grid || !e.altKey || !e.key.startsWith('Arrow')) return;
    const grip = e.target.closest?.('.xo-w-grip');
    const el = grip?.closest('.grid-stack-item');
    const node = el?.gridstackNode;
    if (!node) return;
    e.preventDefault();
    checkpoint(e.shiftKey ? 'resize' : 'move');
    const dx = { ArrowLeft: -1, ArrowRight: 1 }[e.key] || 0;
    const dy = { ArrowUp: -1, ArrowDown: 1 }[e.key] || 0;
    if (e.shiftKey) grid.update(el, { w: Math.max(MIN_W, node.w + dx), h: Math.max(ROLLED_H, node.h + dy) });
    else grid.update(el, { x: Math.max(0, node.x + dx), y: Math.max(0, node.y + dy) });
    grip.focus();
    readGeometry();
  }
  board.addEventListener('keydown', onBoardKey);

  // [ and ] step to the previous and next canvas. Esc leaves Zoom; Ctrl+Z undoes and Ctrl+Shift+Z or Ctrl+Y redoes, unless the focus is in a field or a dialog is open.
  function onDocKey(e) {
    if (dialogOpen() || menu) return;
    if (e.key === 'Escape' && zoomedId) { e.preventDefault(); leaveZoom(); return; }
    const typing = e.target.closest?.('input, textarea, select, [contenteditable], wa-input, wa-textarea');
    const act = matchKey('canvas', e);
    if (act === 'canvas.undo' && !typing && undoStack.length) {
      e.preventDefault();
      undo();
    } else if (act === 'canvas.reset' && !typing) {
      e.preventDefault();
      resetLayout();
    } else if (act === 'canvas.fit' && !typing) {
      e.preventDefault();
      fitAll();
    } else if (act === 'canvas.widgets' && !typing && widgetsBtn.offsetParent) {
      e.preventDefault();
      openWidgets(widgetsBtn);
    } else if ((act === 'canvas.redo' || act === 'canvas.redo_alt') && !typing && redoStack.length) {
      e.preventDefault();
      redo();
    } else if (act === 'canvas.layouts' && !typing) {
      e.preventDefault();
      openLayouts(layoutsBtn);
    } else if ((act === 'canvas.prev' || act === 'canvas.next') && !typing && canvases.size > 1) {
      e.preventDefault();
      const d = act === 'canvas.next' ? 1 : -1;
      if (strip.step) strip.step(d);
      else {
        const ids = [...canvases.keys()];
        switchTo(ids[(ids.indexOf(activeId) + d + ids.length) % ids.length]);
      }
    }
  }
  document.addEventListener('keydown', onDocKey);
  setScope('canvas', true);

  // ---- dialogs ----
  // The Widgets popover: one tick per widget in the registry. Ticking puts a widget on this canvas; unticking takes it off.
  let popRows = []; // [{ type, count, add }] for the open Widgets popover
  let popTree = null;
  const copiesOf = (type, c = current()) => Object.keys(c.items).filter((id) => typeOf(id) === type);
  function syncWidgetsPop() {
    if (!widgetsPop || !popTree) return;
    for (const r of popRows) {
      const n = copiesOf(r.type).length;
      popTree.setChecked(r.type, n > 0);
      r.count.textContent = n > 1 ? t('canvas.copies', { n }) : '';
      r.count.hidden = n < 2;
      r.add.hidden = n < 1;
    }
  }
  // Unticking takes every copy of the widget off, as one undo step.
  function closeCopies(type) {
    const ids = copiesOf(type);
    if (ids.length < 2) { for (const id of ids) closeWidget(id, { focus: false }); return; }
    checkpoint('close');
    for (const id of ids) takeOff(id);
    toast(t('canvas.w_closed', { name: t(WIDGETS[type].title) }));
  }
  const WIDGET_GROUPS = ['screens', 'today', 'time', 'lists', 'money', 'checkins', 'plan', 'other'];
  function openWidgets(anchor) {
    if (widgetsPop) { widgetsPop.close(); return; }
    const none = h('p', { class: 'empty', hidden: true }, t('canvas.widgets_none'));
    const adding = (type) => { const id = freeId(current(), type); if (id) addWidget(id, { focus: false }); };
    popRows = [];
    const byGroup = new Map(WIDGET_GROUPS.map((g) => [g, []]));
    for (const w of Object.values(WIDGETS).filter((x) => widgetOn(x.id))) {
      const name = t(w.title);
      const count = h('span', { class: 'xo-wcount', hidden: true });
      const add = iconButton('tabler/copy-plus', t('canvas.add_another_for', { name }), {
        type: 'button', hidden: true, onclick: () => adding(w.id),
      });
      popRows.push({ type: w.id, count, add });
      const g = byGroup.has(w.group) ? w.group : 'other';
      byGroup.get(g).push({
        key: w.id, label: name, icon: widgetIcon(w.id), checked: copiesOf(w.id).length > 0, attrs: { 'data-widget': w.id },
        extra: h('span', { class: 'xo-wextra' }, count, add),
      });
    }
    const nodes = WIDGET_GROUPS.filter((g) => byGroup.get(g).length)
      .map((g) => ({ key: `group:${g}`, label: t(`canvas.groups.${g}`), children: byGroup.get(g) }));
    const tr = tree({
      label: t('canvas.widgets_title'), nodes, checkable: true,
      onCheck: (key, on) => { if (on) adding(key); else closeCopies(key); syncWidgetsPop(); },
    });
    popTree = tr;
    const find = searchBox({
      'aria-label': t('canvas.widgets_search'), placeholder: t('canvas.widgets_search'),
      oninput: (q) => { none.hidden = tr.filter(q) > 0; },
    });
    const fold = foldAllButton(tr);
    const untick = iconButton('tabler/square-off', t('canvas.widgets_none_all'), {
      type: 'button', 'data-fk': 'widgets-untick-all', disabled: placed().length === 0,
      onclick: () => {
        const types = [...new Set(placed().map(typeOf))];
        if (!types.length) return;
        checkpoint('untick_all');
        for (const type of types) {
          for (const id of copiesOf(type)) takeOff(id);
        }
        persist();
        syncWidgetsPop();
        untick.disabled = true;
        toast(t('canvas.widgets_none_done'));
      },
    });
    const body = h('div', { class: 'xo-widgets' }, h('p', { class: 'note' }, t('canvas.widgets_note')),
      h('div', { class: 'fold-row xo-find-row' }, find, fold, untick), none, h('div', { class: 'xo-wgroups' }, tr.el));
    anchor.setAttribute('aria-expanded', 'true');
    widgetsPop = openPopover({
      title: t('canvas.widgets_title'), body, anchor, form: false, pinKey: 'xo-canvas-widgets-pinned',
      onClose: () => { widgetsPop = null; popRows = []; popTree = null; anchor.setAttribute('aria-expanded', 'false'); },
    });
    syncWidgetsPop();
  }

  function openNew() {
    openForm({
      title: t('canvas.new_title'),
      fields: [{ name: 'title', label: t('canvas.name_label'), required: true },
        { name: 'icon', label: t('canvas.icon_label'), type: 'icon' }],
      saveLabel: t('canvas.new_save'),
      anchor: newBtn,
      onSave: async ({ title, icon: pickedIcon }) => {
        if (!title) return t('canvas.name_needed');
        const id = `canvas:${uid()}`;
        const order = Math.max(-1, ...[...canvases.values()].map((c) => c.order)) + 1;
        canvases.set(id, blank(title, order, pickedIcon));
        await store.save('canvas', id, canvases.get(id), { silent: true });
        await switchTo(id);
      },
    });
  }

  // ---- Layouts: whole canvases saved on the account as `layout` items, and the starters ----
  // An item is `layout:<uid>` with { name, saved, canvas }; canvas is the cleaned canvas without its order.
  let layoutsPop = null; // the open Layouts popover, or null
  let layoutsCodeBox = null; // its layout code box
  const layoutItems = () => store.byKind('layout')
    .filter((i) => i.data && typeof i.data.name === 'string' && i.data.canvas && typeof i.data.canvas === 'object')
    .sort((x, y) => String(y.data.saved).localeCompare(String(x.data.saved)));
  const shortDate = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' }); };
  const countWords = (n) => (n === 0 ? t('canvas.helm_count_none') : n === 1 ? t('canvas.helm_count_one') : t('canvas.helm_count', { n }));
  // The live canvas as a layout payload: geometry read from the board first, cleaned, with no place in the order.
  function snapshotLayout() {
    readGeometry();
    const out = cleanLayout(copy(current())) || clean(current());
    delete out.order;
    return out;
  }
  async function writeLayout(id, data, message, redraw) {
    try {
      await store.save('layout', id, data, { silent: true });
    } catch (err) {
      toast(err.message || t('common.not_saved'), 'bad');
      return false;
    }
    if (message) toast(message);
    redraw?.();
    return true;
  }
  function confirmLayout(message, label, variant, run) {
    let dlg = null;
    dlg = openDialog(label, h('div', { class: 'panel' }, h('p', {}, message),
      h('div', { class: 'row' },
        button(label, { variant, 'data-fk': 'layout-confirm', onclick: () => { dlg.close(); run(); } }),
        button(t('common.cancel'), { onclick: () => dlg.close() }))));
  }
  const resetStates = () => { for (const k of [...states.keys()]) if (k.startsWith(`${activeId}|`)) states.delete(k); };
  // Loads a saved layout onto this canvas, name and icon included. Undo puts the canvas back.
  function loadLayout(item) {
    const next = cleanLayout(item.data.canvas);
    if (!next) { toast(t('canvas.code_bad'), 'bad'); return; }
    checkpoint('load_layout', [activeId]);
    const c = current();
    Object.assign(c, { items: next.items, closed: next.closed, rolled: next.rolled, opts: next.opts, float: next.float, phone: next.phone, look: next.look, title: next.title, icon: next.icon });
    resetStates();
    focusRolled = null;
    focusId = null;
    zoomedId = null;
    show();
    readGeometry();
    persist();
    toast(t('canvas.layout_loaded', { name: item.data.name }));
  }
  // Makes a new canvas from a cleaned canvas and switches to it. The saved layout is not touched.
  async function newFromCanvas(next, title) {
    const id = `canvas:${uid()}`;
    const order = Math.max(-1, ...[...canvases.values()].map((c) => c.order)) + 1;
    const c = { ...next, order, ...(title ? { title } : {}) };
    canvases.set(id, c);
    await store.save('canvas', id, c, { silent: true });
    await switchTo(id);
    toast(t('canvas.layout_created', { name: c.title }));
  }
  function newFromLayout(item) {
    const next = cleanLayout(item.data.canvas);
    if (!next) { toast(t('canvas.code_bad'), 'bad'); return; }
    return newFromCanvas(next);
  }
  // A starter on a new canvas named for it. The board's width sets the tracks; a phone uses a wide desktop's.
  function newFromStarter(name) {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const px = board.clientWidth || window.innerWidth;
    const c = clean(blank(t(`canvas.starter_${name}`), 0));
    if (phone.matches) fillStarter(c, 64, name); else fillStarter(c, px / rem, name, px);
    return newFromCanvas(cleanLayout(c) || c);
  }

  function layoutRow(it, redraw, run) {
    const m = cleanLayout(it.data.canvas);
    const name = it.data.name;
    const blocks = m ? Object.entries(m.items).map(([id, g]) => ({ ...g, module: moduleOfWidget(id) })) : [];
    const meta = t('canvas.layout_meta', { count: countWords(blocks.length), when: shortDate(it.data.saved) });
    const mn = dropMenu({
      label: t('canvas.layout_menu', { name }), 'data-fk': `layout-menu-${it.id.replace(/^layout:/, '')}`,
      items: [
        { label: t('canvas.layout_rename'), run: () => openForm({
          title: t('canvas.layout_rename'), fields: [{ name: 'name', label: t('canvas.layout_name'), required: true }], values: { name },
          saveLabel: t('canvas.layout_rename'), anchor: mn,
          onSave: async ({ name: n }) => { const v = String(n || '').trim().slice(0, 60); if (v) await writeLayout(it.id, { ...it.data, name: v }, null, redraw); },
        }) },
        { label: t('canvas.layout_update'), run: () => confirmLayout(t('canvas.layout_update_confirm', { name }), t('canvas.layout_update'), 'primary',
          () => writeLayout(it.id, { ...it.data, saved: new Date().toISOString(), canvas: snapshotLayout() }, t('canvas.layout_updated', { name }), redraw)) },
        { label: t('canvas.layout_copy'), run: async () => {
          const code = layoutCode(m || it.data.canvas);
          try { await navigator.clipboard.writeText(code); toast(t('canvas.code_copied')); } catch {
            if (layoutsCodeBox) { layoutsCodeBox.value = code; layoutsCodeBox.select(); }
            toast(t('canvas.code_select'));
          }
        } },
        { label: t('canvas.layout_delete'), run: () => confirmLayout(t('canvas.layout_delete_confirm', { name }), t('canvas.layout_delete'), 'danger',
          async () => { try { await store.remove(it.id); redraw(); } catch (err) { toast(err.message || t('common.not_saved'), 'bad'); } }) },
      ],
    });
    return h('li', { class: 'xo-layout-row', 'data-layout': it.id },
      h('div', { class: 'xo-layout-plan' }, planSvg(blocks)),
      h('div', { class: 'xo-layout-info' },
        h('span', { class: 'xo-layout-name' }, m?.icon ? icon(m.icon) : null, h('span', {}, name)),
        h('span', { class: 'hint' }, meta)),
      h('div', { class: 'xo-layout-acts' },
        button(t('canvas.layout_load'), { class: 'small', 'data-fk': 'layout-load', 'aria-label': `${t('canvas.layout_load')}: ${name}`, onclick: () => run(() => loadLayout(it)) }),
        button(t('canvas.layout_new'), { class: 'small', 'data-fk': 'layout-new', 'aria-label': `${t('canvas.layout_new')}: ${name}`, onclick: () => run(() => newFromLayout(it)) }),
        mn));
  }

  function starterRow(name, run) {
    const label = t(`canvas.starter_${name}`);
    const probe = clean(blank(label, 0));
    if (name === 'bridge') fillStarter(probe, 320, name, 5120); else fillStarter(probe, 64, name);
    const blocks = Object.entries(probe.items).map(([id, g]) => ({ ...g, module: moduleOfWidget(id) }));
    return h('li', { class: 'xo-layout-row', 'data-starter': name },
      h('div', { class: 'xo-layout-plan' }, planSvg(blocks)),
      h('div', { class: 'xo-layout-info' }, h('span', { class: 'xo-layout-name' }, h('span', {}, label))),
      h('div', { class: 'xo-layout-acts' },
        !phone.matches && button(t('canvas.layout_load'), { class: 'small', 'data-fk': 'layout-load', 'aria-label': `${t('canvas.layout_load')}: ${label}`, onclick: () => run(() => applyStarter(name)) }),
        button(t('canvas.layout_new'), { class: 'small', 'data-fk': 'layout-new', 'aria-label': `${t('canvas.layout_new')}: ${label}`, onclick: () => run(() => newFromStarter(name)) })));
  }

  function openLayouts(anchor) {
    // A closed dialog fires its close event a task later, so layoutsPop can be stale for a moment: only an open one toggles off.
    if (layoutsPop?.open) { layoutsPop.close(); return; }
    let after = null;
    const run = (fn) => { after = fn; layoutsPop?.close(); };
    const listHost = h('div', { class: 'xo-layouts-list' });
    const saveBtn = button(t('canvas.layout_save'), { variant: 'primary', 'data-fk': 'layout-save', onclick: () => saveHere() });
    const redraw = () => {
      const items = layoutItems();
      listHost.replaceChildren(h('h3', {}, t('canvas.layouts_mine')),
        items.length ? h('ul', { class: 'xo-layout-rows' }, items.map((it) => layoutRow(it, redraw, run))) : h('p', { class: 'empty' }, t('canvas.layouts_none')));
      // A row that held the focus is gone: keep the focus inside the popover.
      if (layoutsPop && !layoutsPop.contains(document.activeElement)) saveBtn.focus();
    };
    function saveHere() {
      openForm({
        title: t('canvas.layout_save_title'), fields: [{ name: 'name', label: t('canvas.layout_name'), required: true }],
        values: { name: current().title }, saveLabel: t('canvas.layout_save'), anchor: saveBtn,
        onSave: async ({ name }) => {
          const n = String(name || '').trim().slice(0, 60);
          if (!n) return t('canvas.name_needed');
          await writeLayout(`layout:${uid().slice(0, 8)}`, { name: n, saved: new Date().toISOString(), canvas: snapshotLayout() }, t('canvas.layout_saved', { name: n }), redraw);
        },
      });
    }
    const codeIn = textarea({ rows: 2, id: 'layout-code-in', 'data-fk': 'layout-code-in', spellcheck: 'false' });
    layoutsCodeBox = codeIn;
    const codeAdd = button(t('canvas.layout_code_add'), {
      class: 'small', 'data-fk': 'layout-code-add',
      onclick: async () => {
        const next = readLayoutCode(codeIn.value);
        if (!next) { toast(t('canvas.code_bad'), 'bad'); return; }
        delete next.order;
        if (await writeLayout(`layout:${uid().slice(0, 8)}`, { name: next.title, saved: new Date().toISOString(), canvas: next }, t('canvas.layout_saved', { name: next.title }), redraw)) codeIn.value = '';
      },
    });
    const body = h('div', { class: 'xo-layouts' },
      h('div', { class: 'xo-layouts-top' }, saveBtn),
      listHost,
      h('h3', {}, t('canvas.layouts_starters')),
      h('ul', { class: 'xo-layout-rows' }, ['default', 'bridge'].map((n) => starterRow(n, run))),
      h('div', { class: 'xo-code' }, field(t('canvas.layout_code_label'), codeIn), h('div', { class: 'xo-code-btns' }, codeAdd)));
    redraw();
    anchor.setAttribute('aria-expanded', 'true');
    const mine = openPopover({
      title: t('canvas.layouts_title'), body, anchor, form: false, wide: true,
      onClose: () => {
        // A stale close event must not clear the state of a popover opened since.
        if (layoutsPop === mine) {
          layoutsPop = null;
          layoutsCodeBox = null;
          anchor.setAttribute('aria-expanded', 'false');
        }
        const go = after;
        after = null;
        if (go) queueMicrotask(go); // after the popover has put the focus back on its button
      },
    });
    layoutsPop = mine;
  }

  // The layout code box in Rename: the canvas's code to copy, and a Paste layout code button that replaces the canvas.
  function codeField(c) {
    const area = textarea({ rows: 3, id: 'f-code', 'aria-label': t('canvas.code_label'), 'data-fk': 'layout-code', spellcheck: 'false' });
    area.value = layoutCode(c);
    const copyBtn = button(t('canvas.code_copy'), {
      class: 'small', 'data-fk': 'layout-copy',
      onclick: async () => {
        area.value = layoutCode(c);
        try { await navigator.clipboard.writeText(area.value); toast(t('canvas.code_copied')); } catch { area.select(); toast(t('canvas.code_select')); }
      },
    });
    const pasteBtn = button(t('canvas.code_paste'), { class: 'small', 'data-fk': 'layout-paste', onclick: () => pasteLayout(c, area.value) });
    return { node: h('div', { class: 'xo-code' }, area, h('div', { class: 'xo-code-btns' }, copyBtn, pasteBtn)), read: () => area.value };
  }
  // Replaces canvas c's widgets with those of a layout code. Its name, icon and place in the tabs stay.
  function pasteLayout(c, code) {
    const next = readLayoutCode(code);
    if (!next) { toast(t('canvas.code_bad'), 'bad'); return; }
    checkpoint('paste_layout', [activeId]);
    Object.assign(c, { items: next.items, closed: next.closed, rolled: next.rolled, opts: next.opts, float: next.float, phone: next.phone });
    for (const k of [...states.keys()]) if (k.startsWith(`${activeId}|`)) states.delete(k);
    focusRolled = null;
    focusId = null;
    zoomedId = null;
    show();
    readGeometry();
    persist();
    toast(t('canvas.code_pasted'));
  }

  // The look field in Canvas settings: five colour rows, each with a link that clears it back to the theme colour.
  function lookField(c) {
    const state = { ...cleanLook(c.look) };
    const rows = [['iconInk', 'icon_ink'], ['iconBg', 'icon_bg'], ['nameInk', 'name_ink'], ['nameBg', 'name_bg'], ['btnBg', 'btn_bg']];
    const node = h('div', { class: 'xo-look-rows' });
    put(node, rows.map(([key, tkey]) => colourRow(state, key, t(`canvas.${tkey}`), `look-${key}`)));
    return { node, read: () => state };
  }

  function bgField(look) {
    const state = { value: look.bg };
    const node = colourRow(state, 'value', t('canvas.bg_label'), 'look-bg');
    return { node, read: () => state };
  }

  function colourRow(state, key, label, fk) {
    const pick = colourField({ value: state[key] || '#808080', label, 'data-fk': fk, onchange: (v) => { state[key] = v; } });
    const reset = h('button', { type: 'button', class: 'xo-link', 'data-fk': `${fk}-reset`, onclick: () => { state[key] = ''; pick.value = '#808080'; } }, t('canvas.theme_colour'));
    return h('div', { class: 'xo-look-row' }, h('span', { class: 'xo-look-name' }, label), pick, reset);
  }

  // Removes a canvas (the open one or another) and drops the undo steps that would bring it back.
  async function deleteCanvas(gone) {
    if (!canvases.has(gone) || canvases.size < 2) return;
    dirty.delete(gone);
    await store.remove(gone);
    canvases.delete(gone);
    for (const stack of [undoStack, redoStack]) {
      for (let i = stack.length - 1; i >= 0; i--) if (stack[i].states[gone]) stack.splice(i, 1);
    }
    if (gone === activeId) {
      activeId = canvases.keys().next().value;
      writeLocal(ACTIVE_KEY, activeId);
      show();
    } else {
      drawTabs();
    }
  }

  // The chooser card's Delete: a question first, since the canvas and its layout go.
  function askDeleteCanvas(id) {
    const c = canvases.get(id);
    if (!c || canvases.size < 2) return;
    let dlg = null;
    dlg = openDialog(t('canvas.card_delete'), h('div', { class: 'panel' }, h('p', {}, t('canvas.delete_confirm', { name: c.title })),
      h('div', { class: 'row' },
        button(t('canvas.card_delete'), { variant: 'danger', 'data-fk': 'canvas-card-delete', onclick: () => { dlg.close(); deleteCanvas(id); } }),
        button(t('common.cancel'), { onclick: () => dlg.close() }))));
  }

  // Moves a canvas to a new place in the order and saves the order. Not part of undo.
  function moveCanvas(id, to) {
    const ids = [...canvases.keys()];
    const from = ids.indexOf(id);
    if (from < 0 || to < 0 || to >= ids.length || to === from) return;
    ids.splice(to, 0, ...ids.splice(from, 1));
    const all = new Map(canvases);
    canvases.clear();
    ids.forEach((k, n) => {
      const c = all.get(k);
      canvases.set(k, c);
      if (c.order !== n) {
        c.order = n;
        store.save('canvas', k, c, { silent: true });
      }
    });
    drawTabs();
  }

  function openRename() {
    const c = current();
    const look = cleanLook(c.look);
    openForm({
      title: t('canvas.rename_title'),
      fields: [{ name: 'title', label: t('canvas.name_label'), required: true },
        { name: 'icon', label: t('canvas.icon_label'), type: 'icon' },
        { name: 'show', label: t('canvas.show_label'), type: 'select', hint: t('canvas.show_hint'),
          options: LOOK_SHOW.map((k) => [k, t(`canvas.show_${k}`)]) },
        { name: 'look', label: t('canvas.look_label'), type: 'custom', build: () => lookField(c) },
        { name: 'bg', label: t('canvas.bg_label'), type: 'custom', build: () => bgField(look) },
        { name: 'pattern', label: t('canvas.pattern_label'), type: 'select', options: LOOK_PATTERNS.map((k) => [k, t(`canvas.patterns.${k}`)]) },
        { name: 'float', label: t('canvas.float_label'), type: 'checkbox', hint: t('canvas.float_hint') },
        { name: 'code', label: t('canvas.code_label'), type: 'custom', hint: t('canvas.code_hint'), build: () => codeField(c) }],
      values: { title: c.title, icon: c.icon, float: c.float === true, show: look.show, pattern: look.pattern },
      anchor: renameBtn,
      onSave: async ({ title, icon: pickedIcon, float, show: shown, look: picked, bg, pattern }) => {
        if (!title) return t('canvas.name_needed');
        c.title = title;
        c.icon = pickedIcon;
        c.look = cleanLook({ ...picked, show: shown, bg: bg.value, pattern });
        paintBoard();
        c.float = float === true;
        grid?.mode(c.float ? 'float' : 'top');
        await store.save('canvas', activeId, c, { silent: true });
        drawTabs();
      },
      onDelete: canvases.size > 1 ? () => deleteCanvas(activeId) : null,
    });
  }

  // ---- phone width ----
  const onPhone = () => {
    if (dirty.size) flush();
    closeMenu();
    widgetsPop?.close();
    arranging = false;
    focusRolled = null;
    focusId = null;
    zoomedId = null;
    syncPane();
    show();
  };
  phone.addEventListener('change', onPhone);

  show();

  return {
    activeId: () => activeId,
    canvases: () => [...canvases].map(([id, c]) => ({ id, ...c })),
    undo,
    redo,
    async destroy() {
      phone.removeEventListener('change', onPhone);
      board.removeEventListener('keydown', onBoardKey);
      document.removeEventListener('keydown', onDocKey);
      window.removeEventListener('xo:look', onLook);
      strip.close?.();
      setScope('canvas', false);
      closeMenu();
      widgetsPop?.close();
      if (dirty.size) await flush();
      teardown();
      // Closing the side tabs runs their cleanups; their onChange empties the saved list, so put it back.
      const open = pane?.keys() || [];
      for (const id of open) pane.close(id);
      if (pane) writeLocal(PANE_KEY, open);
      wrap.remove();
    },
  };
}
