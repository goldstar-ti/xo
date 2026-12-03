// Shell: sign-in, navigation, routing.
import * as store from './store.js';
import { DEFAULT_ROUTINES, DEFAULT_SETTINGS, PLAN } from './content.js';
import { attachContextMenu } from './ctxmenu.js';
import { loadWebAwesome } from './kit.js';
import { installTips } from './tip.js';
import { loadText, t, text } from './text.js';
import { button, callout, field, focusControl, input, linkRow } from './ui.js';
import { dialogOpen, fmtMoney, fmtTime, h, hashQuery, hm, kvClear, kvSet, put, relDay, toast, today, uid } from './util.js';
import * as todayView from './views/today.js';
import * as checkinView from './views/checkin.js';
import * as planView from './views/plan.js';
import * as settingsView from './views/settings.js';
import * as appearanceView from './views/appearance.js';
import * as canvasView from './views/canvas.js';
import * as trackerView from './views/tracker.js';
import { bills, diary, obligations, routine } from './views/lists.js';
import * as tasksView from './views/tasks.js';
import * as notesView from './views/notes.js';
import * as inboxView from './views/inbox.js';
import { startPattern } from './pattern.js';
import { installPalette, openPalette, setScreenKeys } from './palette.js';
import { CHROME, DEFAULT_ICONS, icon, iconButton, paintIcon, screenIcon } from './icons.js';
import { pickScreenIcon } from './iconpicker.js';
import { namesSignature, screenName } from './names.js';
import { isOn } from './modules.js';
import { markAllRead, noticeList, subscribe as onNotices, unreadCount } from './notices.js';
import { openPopover } from './popover.js';
import { captureText, openCapture } from './views/inbox.js';
import { strftime } from './strftime.js';
import { detailElement } from './detail.js';
import { openTab, paneElement, paneOn, redrawPages, setLauncher } from './pane.js';

const NAV = Object.entries(text('app.nav')); // [key, label] in the order the sidebar lists them
const L = window.XOLook;
const tabs = () => L.prefs.tabs.filter(isOn); // the sections on the phone's bottom bar: chosen in Appearance, less any module that is off
// The screens whose module is on, in the owner's side bar order: the ordered ones first, the rest in their wording order.
const navOrder = () => {
  const keys = NAV.map(([k]) => k).filter(isOn);
  const first = L.prefs.nav.order.filter((k) => keys.includes(k));
  return first.concat(keys.filter((k) => !first.includes(k)));
};
// The side bar and the phone menu that mirrors it: ordered, less the screens the owner hid. Hidden screens still open by route, the palette and the bottom bar.
const visibleNav = () => navOrder().filter((k) => !L.prefs.nav.hidden.includes(k));

const iconOf = screenIcon;
const labelOf = (k) => screenName(k);

const PANE_NAV = ['appearance', 'settings'];

// A screen's link: its icon and its name. Right-click opens its menu (Shift+right-click
// keeps the browser's own menu).
function navLink(k) {
  const a = h('a', { href: `#/${k}`, 'data-nav': k, style: k === 'more' ? null : `--concept: var(--concept-${k === 'inbox' ? 'tasks' : k})` }, icon(iconOf(k)), h('span', { class: 'nav-label' }, labelOf(k)));
  // The Inbox shows how many entries wait (syncNav fills it in).
  if (k === 'inbox') a.append(h('span', { class: 'nav-count tw:ml-auto tw:text-xs tw:rounded-pill tw:bg-leaf-soft tw:text-leaf-ink tw:px-2', 'data-inbox-count': '', hidden: true }));
  // Appearance and Settings open in the side pane on a wide window: a small dot says so (refreshSide shows or hides it).
  if (PANE_NAV.includes(k)) {
    a.style.position = 'relative';
    a.append(h('span', { class: 'nav-dot', 'aria-hidden': 'true', style: 'display: none; position: absolute; top: 0.4rem; right: 0.5rem; width: 0.5rem; height: 0.5rem; border-radius: 50%; background: var(--leaf);' }));
  }
  // Right-click or long-press: Open, Open in the side pane, Change icon, Hide from the bar (Shift+right-click keeps the browser's menu).
  attachContextMenu(a, () => [
    { id: 'open', label: t('common.menu.open'), icon: 'tabler/external-link', run: () => { location.hash = `#/${k}`; } },
    PANE_NAV.includes(k) && paneOn() && { id: 'pane', label: t('common.menu.pane'), icon: 'tabler/layout-sidebar-right', run: () => openInPane(k) },
    { id: 'icon', label: t('common.menu.icon'), icon: 'tabler/icons', run: () => pickScreenIcon(a, k) },
    k !== 'appearance' && k !== 'more' && { id: 'hide', label: t('common.menu.hide'), icon: 'tabler/eye-off', run: () => L.change((st) => { if (!st.prefs.nav.hidden.includes(k)) st.prefs.nav.hidden = [...st.prefs.nav.hidden, k]; }) },
  ].filter(Boolean), 'nav');
  return a;
}

// The side bar's state: collapsed to icons or open, its button's wording, and tooltips on icon-only links.
window.addEventListener('resize', () => refreshSide());
function refreshSide() {
  const collapsed = L.prefs.side === 'icons';
  document.querySelectorAll('[data-nav]').forEach((a) => {
    const ico = a.querySelector('.ico');
    if (ico && ico.dataset.icon !== iconOf(a.dataset.nav)) paintIcon(ico, iconOf(a.dataset.nav));
    const dot = a.querySelector('.nav-dot');
    const inPane = !!dot && paneOn();
    if (dot) dot.style.display = inPane ? 'block' : 'none';
    const tip = [a.closest('.side') && collapsed ? labelOf(a.dataset.nav) : '', inPane ? t('canvas.rail_pane') : ''].filter(Boolean).join('. ');
    a.removeAttribute('data-tip-title');
    if (tip) a.title = tip; else a.removeAttribute('title');
  });
  const btn = document.querySelector('.side-toggle');
  if (btn) {
    const label = collapsed ? t('app.side.expand') : t('app.side.collapse');
    btn.setAttribute('aria-label', label);
    btn.removeAttribute('data-tip-title');
    btn.title = label;
    btn.setAttribute('data-tip', t('tips.side'));
    btn.setAttribute('aria-expanded', String(!collapsed));
    paintIcon(btn.querySelector('.ico'), collapsed ? CHROME.expand : CHROME.collapse);
  }
  const grip = document.querySelector('.side-grip');
  if (grip) grip.setAttribute('aria-valuenow', String(document.documentElement.dataset.kit === 'ribbon' && window.matchMedia('(min-width: 100rem)').matches ? L.prefs.railW : L.prefs.sideW));
}

// The handle on the side bar's right edge: drag, or focus it and use the arrow keys. Double-click resets.
function sideGrip() {
  const root = document.documentElement;
  // The Ribbon kit on a wide window draws the side bar as a rail with its own width (railW).
  const rail = () => root.dataset.kit === 'ribbon' && window.matchMedia('(min-width: 100rem)').matches;
  const range = () => (rail() ? [64, 200] : [180, 420]);
  const prop = () => (rail() ? 'railW' : 'sideW');
  const cur = () => L.prefs[prop()];
  const clampW = (w) => Math.round(Math.min(range()[1], Math.max(range()[0], w)));
  const commit = (w) => L.change((s) => { s.prefs[prop()] = clampW(w); }, { quiet: true });
  const grip = h('div', {
    class: 'side-grip', role: 'separator', tabindex: '0', 'aria-orientation': 'vertical',
    'aria-label': t('app.side.resize'), title: t('app.side.resize'), 'aria-valuemin': '180', 'aria-valuemax': '420', 'aria-valuenow': String(L.prefs.sideW),
  });
  const sync = () => { grip.setAttribute('aria-valuemin', String(range()[0])); grip.setAttribute('aria-valuemax', String(range()[1])); grip.setAttribute('aria-valuenow', String(cur())); };
  grip.addEventListener('focus', sync);
  grip.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    grip.setPointerCapture(e.pointerId);
    sync();
    const left = grip.parentElement.getBoundingClientRect().left;
    const zoom = parseFloat(getComputedStyle(root).getPropertyValue('--zoom')) || 1;
    const cssVar = rail() ? '--rail-w' : '--side-w';
    let w = cur();
    root.classList.add('side-dragging');
    const move = (ev) => { w = clampW((ev.clientX - left) / zoom); root.style.setProperty(cssVar, `${w}px`); grip.setAttribute('aria-valuenow', String(w)); };
    const up = () => {
      grip.removeEventListener('pointermove', move);
      root.classList.remove('side-dragging');
      commit(w);
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', up, { once: true });
    grip.addEventListener('pointercancel', up, { once: true });
  });
  grip.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -16, ArrowRight: 16, Home: -999, End: 999 }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    commit(cur() + step);
  });
  grip.addEventListener('dblclick', () => commit(rail() ? 88 : 240));
  return grip;
}

// The More screen: a card per screen that is not on the bottom bar, in three groups, each with a live status line.
const MORE_GROUPS = [
  ['every_day', ['today', 'inbox', 'diary', 'tasks', 'obligations', 'routine', 'checkin', 'bills', 'canvas', 'notes', 'tracker']],
  ['recovery', ['plan']],
  ['this_phone', ['appearance', 'settings']],
];

// A card's status line, from data the store already holds. Returns { sub, warn }; a screen with nothing to say keeps its plain line.
function moreStatus(k) {
  const plain = { sub: text('app.more_sub')[k] };
  const day = today();
  if (k === 'routine') {
    const list = store.byKind('routine').filter((r) => r.data.active !== false);
    if (!list.length) return plain;
    const left = list.filter((r) => !store.isTicked(r.id)).length;
    return { sub: left ? t('app.more_cards.routine_left', { n: left }) : t('app.more_cards.all_done') };
  }
  if (k === 'checkin') {
    const s = store.settings();
    const sittings = [['morning', s.morningAt], ['evening', s.eveningAt]].filter(([type]) => !store.get(`checkin:${type}:${day}`)).sort((a, b) => String(a[1]).localeCompare(String(b[1])));
    if (!sittings.length) return { sub: t('app.more_cards.all_done') };
    const now = hm(new Date());
    const [type, at] = sittings.find(([, time]) => time >= now) || sittings[0];
    return { sub: t('app.more_cards.checkin_next', { name: t(`today.entries.${type}_checkin`), time: fmtTime(at) }) };
  }
  if (k === 'bills') {
    const open = store.byKind('bill').filter((b) => !b.data.finished).sort((a, b) => a.data.due.localeCompare(b.data.due));
    const late = open.filter((b) => b.data.due < day);
    if (late.length) return { sub: t('app.more_cards.bills_overdue', { amount: fmtMoney(late.reduce((n, b) => n + (Number(b.data.amount) || 0), 0)) }), warn: true };
    return { sub: open.length ? t('app.more_cards.bills_next', { day: relDay(open[0].data.due) }) : t('app.more_cards.bills_none') };
  }
  if (k === 'plan') {
    const p = store.plan();
    const boxes = p.variant && PLAN[p.variant] ? PLAN[p.variant].flatMap((sec) => sec.boxes) : [];
    if (!boxes.length) return plain;
    return { sub: t('app.more_cards.plan_written', { n: boxes.filter((b) => (p.answers[b.k] || '').trim()).length, total: boxes.length }) };
  }
  if (k === 'canvas') {
    let active = null;
    try { active = localStorage.getItem('xo-canvas'); } catch { /* storage can be blocked */ }
    const cv = store.byKind('canvas').find((c) => c.id === active) || store.byKind('canvas')[0];
    const n = cv ? Object.keys(cv.data.items || {}).length : 0;
    return n ? { sub: t('app.more_cards.canvas_widgets', { n }) } : plain;
  }
  return plain;
}

function moreCard(k, label, { sub, warn } = {}) {
  return h('a', { class: warn ? 'more-card warn' : 'more-card', href: `#/${k}`, 'data-module': k, style: `--concept: var(--concept-${k})` },
    h('span', { class: 'more-tile' }, icon(iconOf(k))),
    h('span', { class: 'more-text' }, h('span', { class: 'more-name' }, label), h('span', { class: 'more-sub' }, sub)));
}

function moreAction(key, iconName, label, sub, onclick) {
  return h('button', { type: 'button', class: 'more-card', 'data-module': key, onclick },
    h('span', { class: 'more-tile' }, icon(iconName)),
    h('span', { class: 'more-text' }, h('span', { class: 'more-name' }, label), h('span', { class: 'more-sub' }, sub)));
}

const more = {
  live: false,
  render(root) {
    const shown = visibleNav().filter((k) => !tabs().includes(k));
    const messages = h('button', { type: 'button', class: 'more-card', 'data-module': 'messages', onclick: (e) => openNotices(e.currentTarget) },
      h('span', { class: 'more-tile' }, icon('tabler/bell')),
      h('span', { class: 'more-text' }, h('span', { class: 'more-name' }, t('app.more_cards.messages')), h('span', { class: 'more-sub' }, t('app.more_cards.messages_sub'))));
    put(root,
      h('header', { class: 'page-head' }, h('h1', {}, t('app.more')), h('div', { class: 'actions' }, iconButton('tabler/search', t('app.more_cards.search'), { onclick: () => openPalette() }))),
      MORE_GROUPS.map(([group, keys]) => {
        const cards = keys.filter((k) => shown.includes(k)).map((k) => moreCard(k, screenName(k), moreStatus(k)));
        if (group === 'recovery' && isOn('plan')) cards.push(moreAction('plan-card', CHROME.plan_card, t('app.more_cards.plan_card'), t('app.more_cards.plan_card_sub'), planView.openPlanCard));
        if (group === 'this_phone') {
          if (isOn('tasks.inbox')) cards.push(moreAction('capture', 'tabler/pencil-plus', t('app.more_cards.capture'), t('app.more_cards.capture_sub'), (e) => openCapture(e.currentTarget)));
          cards.push(messages);
        }
        return cards.length ? h('section', { class: 'more-group', 'data-group': group }, h('h2', {}, t(`app.more_cards.${group}`)), h('div', { class: 'more-grid' }, cards)) : null;
      }));
  },
};
const VIEWS = { today: todayView, inbox: inboxView, diary, tasks: tasksView, notes: notesView, obligations, routine, bills, checkin: checkinView, plan: planView, settings: settingsView, appearance: appearanceView, canvas: canvasView, tracker: trackerView, more };

// Web Awesome is fetched only when the Kit choice is Web Awesome. Wait for it before any redraw.
const ensureKit = () => (document.documentElement.dataset.kit === 'wa' ? loadWebAwesome().catch(() => {}) : Promise.resolve());

const app = document.getElementById('app');
let view = null;
let pending = false;
let loadedAt = 0;

// The screen that opens when the address has none (Appearance, Screens, Opening screen). Automatic is Today on a
// phone, and the Canvas on a window 120rem or wider once a canvas exists.
function startName() {
  const pick = L.prefs.start;
  if (pick === 'canvas' || pick === 'today') return pick;
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const phone = window.matchMedia('(max-width: 39.99rem)').matches;
  return !phone && window.innerWidth >= 120 * rem && store.byKind('canvas').length > 0 ? 'canvas' : 'today';
}

function route() {
  const [first, ...params] = location.hash.replace(/^#\/?/, '').split('?')[0].split('/');
  const name = first || startName();
  // A screen whose module is off, or that does not exist, lands on Today, or on the first screen left when Today is off.
  return { name: VIEWS[name] && isOn(name) ? name : navOrder()[0], params };
}

// On a wide window Settings, Appearance and a check-in open as tabs in the right pane. The address bar is put
// back to the main screen's hash, so the main view is never redrawn or left; a link to the same page again
// brings its tab forward. Returns true when the route was opened in the pane.
let mainHash = '#/today';
function toPane({ name, params }) {
  const type = params[0];
  const check = name === 'checkin' && ['morning', 'evening', 'weekly'].includes(type);
  if (!paneOn() || !(name === 'settings' || name === 'appearance' || check)) return false;
  const day = /^\d{4}-\d{2}-\d{2}$/.test(params[1] || '') ? params[1] : '';
  const key = check ? `page:checkin:${type}${day ? `:${day}` : ''}` : `page:${name}`;
  const title = check ? t(`checkin.title.${type}`) : screenName(name);
  openTab({ key, title, kind: 'page', fill: (el) => VIEWS[name].render(el, ...params) });
  if (document.body.dataset.view) history.replaceState(null, '', mainHash);
  return true;
}

// The pinned Settings and Appearance buttons in the minimised split open their page as a tab, like the rail does.
export function openInPane(key) { toPane({ name: key, params: [] }); }
// A pinned tab (pane.js) opens its page from its key: page:settings, page:appearance, page:checkin:<type>[:<day>] or notices.
function openPinned(key) {
  if (key === 'notices') { openNotices(null); return; }
  const [, name, type, day] = String(key).split(':');
  if (name === 'checkin') toPane({ name, params: [type, day].filter(Boolean) }); else if (name in VIEWS) toPane({ name, params: [] });
}
setLauncher(openPinned);

function draw({ keepScroll = false, keepFocus = false } = {}) {
  const root = document.getElementById('view');
  if (!root) return;
  const focusKey = keepFocus && document.activeElement?.dataset?.fk;
  let r = route();
  if (toPane(r)) {
    if (document.body.dataset.view) return;
    history.replaceState(null, '', mainHash); // the first draw of the page: show Today behind the pane
    r = route();
  } else if (!(r.name === 'settings' || r.name === 'appearance' || (r.name === 'checkin' && r.params[0]))) {
    mainHash = location.hash || `#/${r.name}`;
  }
  const { name, params } = r;
  // A new screen fades in; a redraw of the same screen (a store change, a slider) does not.
  const enter = document.body.dataset.view !== name;
  document.body.dataset.view = name;
  view?.leave?.(); // A screen that holds resources (the canvas) lets them go.
  view = VIEWS[name];
  const y = window.scrollY;
  const inner = [...document.querySelectorAll('[data-keep-scroll]')].map((el) => [el.dataset.keepScroll, el.scrollTop]);
  root.replaceChildren();
  setScreenKeys(null);
  if (enter) {
    root.classList.remove('xo-enter');
    void root.offsetWidth; // restart the animation when screens change in quick succession
    root.classList.add('xo-enter');
  }
  view.render(root, ...params);
  document.querySelectorAll('[data-nav]').forEach((a) => {
    const on = a.dataset.nav === name || (a.dataset.nav === 'more' && !tabs().includes(name));
    a.classList.toggle('on', on);
    on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  });
  const refocus = sessionStorage.getItem('refocus');
  if (refocus) {
    sessionStorage.removeItem('refocus');
    const target = document.querySelector(`[data-focus="${refocus}"]`);
    if (target) focusControl(target);
  }
  if (focusKey) document.querySelector(`[data-fk="${CSS.escape(focusKey)}"]`)?.focus({ preventScroll: true });
  if (keepScroll) {
    // Restore now, again after layout and again once fonts load; a later pass is skipped if the reader has scrolled since.
    let set = { y };
    const restore = (first) => {
      if (!first && Math.abs(window.scrollY - set.y) > 2) return; // the reader scrolled: leave it
      window.scrollTo(0, y);
      set = { y: window.scrollY };
      inner.forEach(([key, top]) => {
        const el = document.querySelector(`[data-keep-scroll="${CSS.escape(key)}"]`);
        if (el && (first || Math.abs(el.scrollTop - top) > 0)) el.scrollTop = top;
      });
    };
    restore(true);
    requestAnimationFrame(() => restore(false));
    document.fonts?.ready?.then(() => restore(false));
  } else window.scrollTo(0, 0);
  pending = false;
}

let markTimer = 0;
const markDate = () => { const p = L.prefs.dateLines.mark; return p ? strftime(p, new Date()) : ''; };
// Keeps the line under each wordmark in step with the saved pattern, adding or removing it as needed.
function syncMarkDate() {
  const v = markDate();
  document.querySelectorAll('.brand').forEach((b) => {
    let n = b.querySelector('.brand-date');
    if (!v) { n?.remove(); return; }
    if (!n) { n = h('span', { class: 'brand-date' }); b.append(n); }
    if (n.textContent !== v) n.textContent = v;
  });
}
function shell() {
  installPalette();
  const lookBtn = () => iconButton(CHROME.look, t('app.look'), { class: 'look-btn', tip: t('tips.look'), onclick: appearanceView.openLookPanel });
  const planBtn = () => iconButton(CHROME.plan_card, t('app.plan_card'), { class: 'plan-btn', tip: t('tips.plan_card'), onclick: planView.openPlanCard });
  const bellBtn = () => iconButton('tabler/bell', t('notices.open'), { class: 'notices-btn', tip: t('tips.notices'), onclick: (e) => openNotices(e.currentTarget) });
  const captureBtn = () => (isOn('tasks.inbox') ? iconButton('tabler/pencil-plus', t('inbox.capture_button'), { class: 'capture-btn', tip: t('inbox.capture_label'), onclick: (e) => openCapture(e.currentTarget) }) : null);
  const planFloat = iconButton(CHROME.plan_card, t('app.plan_card'), { class: 'plan-float', tip: t('tips.plan_card'), onclick: planView.openPlanCard });
  const actions = () => h('div', { class: 'head-actions' }, captureBtn(), bellBtn(), lookBtn(), planBtn());
  const brand = () => h('p', { class: 'brand' }, h('span', { class: 'brand-mark' }, h('span', { class: 'brand-text' }, L.prefs.title)), markDate() && h('span', { class: 'brand-date' }, markDate()));
  if (!markTimer) markTimer = setInterval(syncMarkDate, 30000);
  const toggleSide = iconButton(CHROME.collapse, t('app.side.collapse'), { class: 'side-toggle', onclick: () => L.change((s) => { s.prefs.side = s.prefs.side === 'icons' ? 'open' : 'icons'; }, { quiet: true }) });
  app.replaceChildren(
    h('aside', { class: 'side' }, h('div', { class: 'side-head' }, brand()), h('nav', { 'aria-label': t('app.sections_aria'), 'data-mods': visibleNav().join(',') }, visibleNav().map((k) => navLink(k))), h('div', { class: 'side-foot' }, toggleSide, captureBtn(), bellBtn(), lookBtn(), planBtn()), sideGrip()),
    h('div', { class: 'main' },
      h('header', { class: 'top' }, brand(), actions()),
      h('main', { id: 'view', tabindex: '-1' }),
      detailElement()),
    paneElement(),
    planFloat,
    h('nav', { class: 'tabs', 'aria-label': t('app.sections_aria'), 'data-tabs': tabs().join(',') }, tabs().map(navLink), navLink('more')),
  );
  syncNav();
  draw();
  syncUnread();
}

// The message history: the bell opens it as a pane tab on a wide window, a popover otherwise. Opening marks all read.
function openNotices(anchor) {
  const fill = (el) => noticeList(el, { tools: true });
  if (paneOn()) openTab({ key: 'notices', title: t('notices.open'), kind: 'page', icon: 'tabler/bell', fill });
  else {
    const body = h('div', { class: 'notice-pop' });
    fill(body);
    openPopover({ title: t('notices.open'), body, anchor, form: false });
  }
  markAllRead();
}
async function syncUnread() {
  const n = await unreadCount();
  document.querySelectorAll('.notices-btn').forEach((b) => { b.toggleAttribute('data-unread', n > 0); });
}
onNotices(syncUnread);

// Rebuilds the side bar, the bottom bar and the plan button when a module is switched or the tabs change.
function syncNav() {
  const names = namesSignature();
  const side = document.querySelector('.side nav');
  if (side && (side.dataset.mods !== visibleNav().join(',') || side.dataset.names !== names)) {
    side.dataset.mods = visibleNav().join(',');
    side.dataset.names = names;
    side.replaceChildren(...visibleNav().map((k) => navLink(k)));
  }
  const bar = document.querySelector('.tabs');
  if (bar && (bar.dataset.tabs !== tabs().join(',') || bar.dataset.names !== names)) {
    bar.dataset.tabs = tabs().join(',');
    bar.dataset.names = names;
    bar.replaceChildren(...tabs().map((k) => navLink(k)), navLink('more'));
  }
  document.querySelectorAll('.plan-btn, .plan-float').forEach((b) => { b.style.display = isOn('plan') ? '' : 'none'; });
  const waiting = store.byKind('inbox').length;
  document.querySelectorAll('[data-inbox-count]').forEach((b) => { b.textContent = String(waiting); b.hidden = !waiting; b.setAttribute('aria-label', t('inbox.count', { n: waiting })); });
  refreshSide();
}

// Appearance changed: update the frame, then the screen (unless a slider is mid-drag).
window.addEventListener('xo:look', async (e) => {
  if (!document.getElementById('view')) return;
  document.querySelectorAll('.brand-text').forEach((el) => { el.textContent = L.prefs.title; });
  syncMarkDate();
  syncNav();
  if (e.detail.quiet) return;
  await ensureKit();
  // Check-ins in the pane keep what is typed until saved.
  const inPlace = !!e.detail.inPlace;
  // An Appearance change that its own controls already show does not rebuild that screen.
  redrawPages((tab) => !tab.key.startsWith('page:checkin') && !(inPlace && tab.key === 'page:appearance'));
  if (inPlace && document.body.dataset.view === 'appearance') return;
  if (dialogOpen()) pending = true; else draw({ keepScroll: true, keepFocus: true });
});

// ---- sign-in ----
function authScreen(hasUser, message = '') {
  view?.leave?.();
  view = null;
  const isNew = !hasUser;
  const name = input({ id: 'a-name', type: 'text', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', required: true, pattern: '[A-Za-z0-9._\\-]{2,40}' });
  const pass = input({ id: 'a-pass', type: 'password', autocomplete: isNew ? 'new-password' : 'current-password', required: true, minlength: 8 });
  const again = isNew && input({ id: 'a-again', type: 'password', autocomplete: 'new-password', required: true });
  const error = h('p', { class: 'form-error', role: 'alert' });
  const label = isNew ? t('common.create_and_open') : t('common.sign_in');
  const btn = button(label, { variant: 'primary', type: 'submit', class: 'big' });
  const form = h('form', { class: 'form auth' },
    h('h1', {}, t('app.name')),
    message && callout(message, { kind: 'neutral', icon: 'tabler/info-circle' }),
    h('p', { class: 'note' }, isNew ? t('app.auth.intro_new') : t('app.auth.intro_existing')),
    field(t('app.auth.name'), name),
    field(t('app.auth.password'), pass, isNew ? t('app.auth.password_hint') : null),
    isNew && field(t('app.auth.password_again'), again),
    isNew && callout(t('app.auth.no_reset'), { kind: 'warning', icon: 'tabler/alert-triangle' }),
    error, btn);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    error.textContent = '';
    const username = name.value.trim().toLowerCase();
    if (isNew && pass.value !== again.value) { error.textContent = t('common.passwords_differ'); return; }
    btn.disabled = true;
    btn.textContent = t('common.working');
    try {
      if (isNew) {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Australia/Perth';
        await store.api('POST', '/api/auth/register', { username, password: pass.value, tz });
      } else {
        await store.api('POST', '/api/auth/login', { username, password: pass.value });
      }
      await kvSet('details', false);
      if (isNew) await seed();
      if (!location.hash.startsWith('#/inbox?')) history.replaceState(null, '', '#/today');
      await start();
    } catch (err) {
      error.textContent = err.message;
      btn.disabled = false;
      btn.textContent = label;
    }
  });
  app.replaceChildren(form);
  focusControl(name);
}

async function seed() {
  for (const r of DEFAULT_ROUTINES) await store.save('routine', uid(), { ...r, active: true }, { silent: true });
  await store.save('settings', 'settings', { ...DEFAULT_SETTINGS }, { silent: true });
}

async function start() {
  await store.load();
  loadedAt = Date.now();
  await kvSet('details', !!store.settings().details);
  await kvSet('clock24', L.prefs.clock24);
  shell();
  installTips();
  await handleInboxLink();
}

// A share (`#/inbox?share=...`) files the text in the Inbox; `capture=1` opens the capture box. Either way the
// query is dropped from the address, so a reload does not save it twice.
async function handleInboxLink() {
  if (!location.hash.startsWith('#/inbox?')) return;
  const q = hashQuery();
  const shared = q.get('share');
  history.replaceState(null, '', '#/inbox');
  if (shared) await captureText(shared, 'share');
  else if (q.get('capture')) openCapture(document.querySelector('.capture-btn') || document.body);
}

async function boot() {
  await loadText(); // the wording comes first: every screen, the sign-in form included, reads it
  await ensureKit();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  try {
    const status = await store.api('GET', '/api/auth/status');
    if (status.signed_in) {
      try { await start(); return; } catch (err) { toast(err.message, 'bad'); }
    }
    authScreen(status.has_user);
  } catch {
    app.replaceChildren(h('div', { class: 'form auth' }, h('h1', {}, t('app.name')), h('p', { class: 'note' }, t('common.no_connection')),
      button(t('common.reload'), { variant: 'primary', onclick: () => location.reload() })));
  }
}

async function signOut() {
  try { await store.api('POST', '/api/auth/logout'); } catch { /* still clear this device */ }
  await kvClear().catch(() => {});
  authScreen(true);
}

window.addEventListener('hashchange', () => { if (document.getElementById('view')) draw(); });
window.addEventListener('xo:sign-out', signOut);
window.addEventListener('xo:signed-out', () => { if (document.getElementById('view')) authScreen(true, t('common.signed_out')); });

// Redraw list screens when something changes; wait if a dialog is open.
store.onChange(() => {
  syncNav();
  // Settings in the pane follows the data unless a field in it has focus; check-ins keep what is typed until saved.
  redrawPages((tab) => tab.key === 'page:settings' && !tab.body.contains(document.activeElement));
  if (route().name !== document.body.dataset.view && document.getElementById('view')) { draw(); return; } // the screen's module was switched off
  if (!view?.live) return;
  if (dialogOpen()) pending = true; else draw({ keepScroll: true });
});
document.addEventListener('close', () => { if (pending && !dialogOpen()) draw({ keepScroll: true }); }, true);

// Offline: Today says so and stops taking ticks. The flag is on the root so any screen can read it.
const syncOffline = () => { if (navigator.onLine) delete document.documentElement.dataset.offline; else document.documentElement.dataset.offline = '1'; };
syncOffline();
for (const ev of ['offline', 'online']) window.addEventListener(ev, () => {
  syncOffline();
  if (view?.live && document.getElementById('view') && !dialogOpen()) draw({ keepScroll: true });
});

// Keep the Today screen's clock moving, and pick up changes made on another device.
setInterval(() => {
  if (view === todayView && !dialogOpen() && document.visibilityState === 'visible') draw({ keepScroll: true });
}, 60000);
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !document.getElementById('view') || Date.now() - loadedAt < 60000) return;
  if (dialogOpen() || !view?.live) return;
  try { await store.load(); loadedAt = Date.now(); draw({ keepScroll: true }); } catch { /* offline: keep what is on screen */ }
});
navigator.serviceWorker?.addEventListener('message', async (e) => {
  if (e.data?.type === 'go' && /^#\/[a-z/0-9-]*(\?[A-Za-z0-9=&%._~+-]*)?$/.test(e.data.hash || '')) { location.hash = e.data.hash; return; }
  if (e.data?.type === 'changed' && document.getElementById('view')) {
    try { await store.load(); if (view?.live && !dialogOpen()) draw({ keepScroll: true }); } catch { /* ignore */ }
  }
});

startPattern();
boot();
