// The right split pane on desktop: a strip of tabs beside the main screen. Settings,
// Appearance, check-ins, the Look panel and the plan card open here instead of taking
// over the screen or a dialog. With no tab open the split shows the dock (dock.js): the widgets the owner keeps
// beside every screen. Phones (and narrow windows) keep dialogs and screens.
// The pane's width is kept on this device (localStorage xo-pane), like the look.
import { t } from './text.js';
import { keepView } from './ui.js';
import { icon, iconButton, setIcon, setLabel } from './icons.js';
import { h } from './util.js';

const WIDE = window.matchMedia('(min-width: 60rem)');
const MAX_TABS = 12;
const KEY = 'xo-pane';

let pane = null;
let strip = null;
let bodies = null;
const tabs = []; // { key, title, body, kind: 'page' | 'form', redraw?, events }
let active = null;
let minBtn = null;
let maxBtn = null;
let launchers = null; // the pinned tabs: icon buttons that open (or bring forward) their page
let dockEl = null;
let dockStop = null; // set once dock.js has drawn the dock (built on first use, never on a phone)
let dockLoading = false;
let openLauncher = null; // set by app.js: (key) => opens a pinned page as a tab
let max = false; // not saved: the split always starts at its normal size

const saved = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
const store = (v) => { try { localStorage.setItem(KEY, JSON.stringify({ ...saved(), ...v })); } catch { /* storage off: width is not kept */ } };

// True when the pane is in use: a wide window and the shell has drawn the pane.
// A device that sets { off: true } in xo-pane keeps full screens and dialogs (the older browser tests use this).
export const paneOn = () => WIDE.matches && !!pane?.isConnected && !saved().off;

// The pane element for the shell to place. Built once and reused when the shell redraws.
export function paneElement() {
  if (pane) return pane;
  strip = h('div', { class: 'pane-tabs', role: 'tablist', 'aria-label': t('pane.label') });
  minBtn = iconButton('tabler/chevrons-right', t('pane.min'), { class: 'pane-min', tip: t('tips.pane_min'), onclick: () => setMin(!isMin()) });
  maxBtn = iconButton('tabler/chevrons-left', t('pane.max'), { class: 'pane-max', tip: t('tips.pane_max'), 'aria-pressed': 'false', onclick: () => toggleMax() });
  launchers = h('div', { class: 'pane-launchers', role: 'group', 'aria-label': t('pane.launchers') });
  const head = h('div', { class: 'pane-head' }, launchers, strip, h('div', { class: 'pane-tools' }, maxBtn, minBtn));
  bodies = h('div', { class: 'pane-bodies' });
  dockEl = h('div', { class: 'pane-dock', 'aria-label': t('pane.dock.label'), role: 'region' });
  const grip = h('div', { class: 'pane-grip', role: 'separator', 'aria-orientation': 'vertical', 'aria-label': t('pane.resize'), tabindex: '0' });
  pane = h('aside', { class: 'pane', hidden: true, 'aria-label': t('pane.label') }, grip, head, bodies, dockEl);
  drawPins();
  const w = Number(saved().width);
  if (w >= 18 && w <= 90) pane.style.setProperty('--pane-w', `${w}rem`);
  dragToResize(grip);
  refresh();
  pane.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented || !active || active.kind !== 'form') return;
    e.preventDefault();
    closeTab(active);
  });
  return pane;
}


// Pinned tabs: a page the owner keeps one click away, shown as an icon in the split's head on every screen, even with no tab open.
// Settings and Appearance start pinned. Only pages that can be opened again from their key (Settings, Appearance, check-ins, the
// message history) can be pinned; a form tab holds an unsaved edit, so it cannot. Kept on this device in xo-pane, like the width.
const PIN_DEFAULT = [{ key: 'page:settings', icon: 'tabler/settings' }, { key: 'page:appearance', icon: 'tabler/palette' }];
const pinnable = (key) => /^page:/.test(String(key)) || key === 'notices';
const pins = () => (Array.isArray(saved().pinned) ? saved().pinned : PIN_DEFAULT);
const pinTitle = (key) => tabs.find((x) => x.key === key)?.title || pinNames[key] || String(key).replace(/^page:/, '');
const pinNames = {};

function drawPins() {
  if (!launchers) return;
  launchers.replaceChildren(...pins().map(({ key, icon: ic }) => {
    const title = pinTitle(key);
    const label = key === 'page:settings' ? t('pane.open_settings') : key === 'page:appearance' ? t('pane.open_appearance') : t('pane.open_pinned', { title });
    const btn = iconButton(ic || defaultIcon(key, 'page'), label, {
      class: 'pane-launch', 'data-pin': key, 'aria-pressed': String(active?.key === key),
      onclick: () => {
        const open = tabs.find((x) => x.key === key);
        if (open) { if (isMin() || max) setMin(false); show(open); open.button.focus(); } else openLauncher?.(key);
      },
    });
    return btn;
  }));
  for (const x of tabs) x.pinBtn?.setAttribute('aria-pressed', String(pins().some((p) => p.key === x.key)));
}

function togglePin(tab) {
  const now = pins();
  const next = now.some((p) => p.key === tab.key)
    ? now.filter((p) => p.key !== tab.key)
    : [...now, { key: tab.key, icon: tab.iconValue || defaultIcon(tab.key, tab.kind) }];
  pinNames[tab.key] = tab.title;
  store({ pinned: next });
  drawPins();
}

function rem() { return parseFloat(getComputedStyle(document.documentElement).fontSize) || 16; }

// Pointer positions and rectangles are in screen pixels; the page is zoomed by --zoom (the Zoom dial), so lengths divide by it.
const zoom = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--zoom')) || 1;

function dragToResize(grip) {
  const setWidth = (r) => {
    const v = Math.min(90, Math.max(18, r));
    pane.style.setProperty('--pane-w', `${v.toFixed(2)}rem`);
    return v;
  };
  grip.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    grip.setPointerCapture(e.pointerId);
    const startX = e.clientX;
    const startW = pane.getBoundingClientRect().width / zoom() / rem();
    const z = zoom();
    let last = startW;
    const move = (ev) => { last = setWidth(startW + (startX - ev.clientX) / z / rem()); };
    const up = () => {
      grip.removeEventListener('pointermove', move);
      grip.removeEventListener('pointerup', up);
      grip.removeEventListener('pointercancel', up);
      store({ width: last });
      window.dispatchEvent(new Event('resize'));
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', up);
    grip.addEventListener('pointercancel', up);
  });
  grip.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const now = pane.getBoundingClientRect().width / zoom() / rem();
    store({ width: setWidth(now + (e.key === 'ArrowLeft' ? 2 : -2)) });
    window.dispatchEvent(new Event('resize'));
  });
}

function show(tab) {
  active = tab;
  for (const x of tabs) {
    const on = x === tab;
    x.button.setAttribute('aria-selected', String(on));
    x.button.tabIndex = on ? 0 : -1;
    x.body.hidden = !on;
  }
  document.documentElement.toggleAttribute('data-pane', tabs.length > 0);
  drawPins();
  refresh();
}

const isMin = () => !!saved().min;

// Sets the pane's visibility and the attributes the CSS reads from the saved state.
// A device with { off: true } has no pane at all; otherwise a wide window always shows at least the strip.
function refresh() {
  if (!pane) return;
  const root = document.documentElement;
  const empty = tabs.length === 0;
  pane.hidden = !WIDE.matches || !!saved().off;
  root.toggleAttribute('data-pane-dock', empty);
  root.toggleAttribute('data-pane-min', !max && isMin());
  root.toggleAttribute('data-pane-max', max);
  setIcon(minBtn, 'tabler/chevrons-right');
  setLabel(minBtn, isMin() ? t('pane.restore') : t('pane.min'));
  setIcon(maxBtn, max ? 'tabler/chevrons-down' : 'tabler/chevrons-left');
  setLabel(maxBtn, max ? t('pane.unmax') : t('pane.max'));
  maxBtn.setAttribute('aria-pressed', String(max));
  if (!pane.hidden && !dockStop && !dockLoading) {
    dockLoading = true;
    import('./dock.js').then((m) => { dockStop = m.dockBody(dockEl); }).catch((err) => { dockLoading = false; console.error('dock failed', err); });
  }
  window.dispatchEvent(new Event('resize'));
}

/** Minimises the split to its strip of tab icons (saved on this device), or restores it. Clears maximise. */
export function setMin(on) {
  max = false;
  store({ min: !!on });
  refresh();
}

/** Maximises the split over the main screen (not saved), or restores it. Clears minimise. */
export function setMax(on) {
  max = !!on;
  if (max) store({ min: false });
  refresh();
}

export const toggleMax = () => setMax(!max);

/** Restores the split when it is minimised or maximised, and minimises it when it is open. */
export function togglePane() {
  if (!paneOn()) return;
  if (max) setMax(false);
  else setMin(!isMin());
}

/** Shows the tab beside the one showing (step -1 or 1), wrapping round. */
export function cycleTab(step) {
  if (!paneOn() || tabs.length < 2) return;
  const i = tabs.indexOf(active);
  const next = tabs[(i + step + tabs.length) % tabs.length];
  show(next);
  next.button.focus();
}

/** Closes the tab that is showing. */
export function closeActiveTab() {
  if (paneOn() && active) closeTab(active);
}

/** app.js gives the split the function that opens Settings or Appearance as a tab. */
export function setLauncher(fn) { openLauncher = fn; }

export function closeTab(tab) {
  const i = tabs.indexOf(tab);
  if (i < 0) return;
  tabs.splice(i, 1);
  tab.wrap.remove();
  tab.body.remove();
  tab.events.dispatchEvent(new Event('close'));
  if (active === tab) {
    const next = tabs[Math.min(i, tabs.length - 1)];
    if (next) { show(next); next.button.focus(); } else { active = null; max = false; show(null); }
  }
  window.dispatchEvent(new Event('resize'));
}

// The icon on a tab: by key for the known pages, a pencil for forms and a page for anything else.
function defaultIcon(key = '', kind) {
  const k = String(key).replace(/^page:/, '');
  if (k === 'look' || k === 'appearance') return 'tabler/palette';
  if (k === 'plan-card') return 'tabler/lifebuoy';
  if (k === 'settings') return 'tabler/settings';
  if (k.startsWith('checkin')) return 'tabler/heart';
  return kind === 'page' ? 'tabler/file' : 'tabler/pencil';
}

/**
 * Opens (or brings forward) a tab.
 * key: a tab with the same key is reused and redrawn. title: the tab label.
 * fill(body): draws the tab's content; called again by redraw().
 * kind: 'page' for a screen (Settings, Appearance, a check-in), 'form' for an add/edit form.
 * Returns a handle with close(), redraw() and addEventListener('close', fn), so callers can treat it like a dialog.
 */
export function openTab({ key, title, fill, kind = 'form', icon: iconValue }) {
  let tab = key && tabs.find((x) => x.key === key);
  if (!tab) {
    const events = new EventTarget();
    const body = h('div', { class: 'pane-body', role: 'tabpanel' });
    const label = h('span', { class: 'pane-tab-label' }, title);
    const button = h('button', { class: 'pane-tab', type: 'button', role: 'tab', title }, icon(iconValue || defaultIcon(key, kind)), label);
    const pin = pinnable(key) ? h('button', { class: 'pane-tab-pin', type: 'button', 'aria-label': t('pane.pin_tab', { title }), title: t('pane.pin_tab', { title }), 'aria-pressed': 'false' }, icon('tabler/pin')) : null;
    const close = h('button', { class: 'pane-tab-close', type: 'button', 'aria-label': t('pane.close_tab', { title }), title: t('pane.close_tab', { title }) }, icon('tabler/x'));
    tab = { key: key || `form-${Math.random().toString(36).slice(2)}`, title, kind, body, button, label, events, iconValue, pinBtn: pin };
    pin?.addEventListener('click', () => togglePin(tab));
    button.addEventListener('click', () => { if (isMin() || max) setMin(false); show(tab); });
    button.addEventListener('keydown', (e) => {
      const i = tabs.indexOf(tab);
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
        show(next); next.button.focus(); e.preventDefault();
      } else if (e.key === 'Delete') { closeTab(tab); e.preventDefault(); }
    });
    close.addEventListener('click', () => closeTab(tab));
    tab.close = () => closeTab(tab);
    tab.addEventListener = (type, fn) => events.addEventListener(type, fn);
    tab.removeEventListener = (type, fn) => events.removeEventListener(type, fn);
    tab.wrap = h('div', { class: 'pane-tab-wrap' }, button, pin, close);
    strip.append(tab.wrap);
    tab.button = button;
    bodies.append(body);
    tabs.push(tab);
    while (tabs.length > MAX_TABS) closeTab(tabs.find((x) => x.kind === 'form' && x !== tab) || tabs[0]);
  }
  tab.fill = fill;
  tab.redraw = () => {
    keepView(tab.body, () => { tab.body.replaceChildren(); tab.fill(tab.body); });
  };
  tab.label.textContent = title;
  tab.button.title = title;
  tab.title = title;
  pinNames[tab.key] = title;
  tab.redraw();
  max = false;
  store({ min: false }); // opening a tab brings the split back from its strip
  show(tab);
  window.dispatchEvent(new Event('resize'));
  return tab;
}

// Redraws every page tab (after a look change or new data), leaving forms alone so typing is never lost.
export function redrawPages(filter = () => true) {
  for (const x of tabs) if (x.kind === 'page' && filter(x)) x.redraw();
}

export const openTabs = () => tabs.slice();

// A narrow window has no pane: close it and leave the tabs for when the window widens again.
WIDE.addEventListener('change', () => refresh());

// Closes the tab that holds el. Returns false when el is not in the pane (a full screen), so the
// caller can do what it does on a phone instead.
export function closeTabOf(el) {
  const tab = tabs.find((x) => x.body.contains(el));
  if (!tab) return false;
  closeTab(tab);
  return true;
}
