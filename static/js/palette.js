// The command palette and the keyboard shortcut list. One document keydown listener; the keys come from keymap.js.
// A screen may register shortcuts with setScreenKeys(fn, scope); fn(event) returns true when it used the key.
import { editTask } from './forms.js';
import { allTasks, quickTask } from './taskdata.js';
import { toggleAllPreviews } from './mdeditor.js';
import { actionLabel, activeScopes, actions, boundInActive, comboOf, keyFor, keyLabel, matchKey, setScope } from './keymap.js';
import { isOn } from './modules.js';
import { screenName } from './names.js';
import { fuzzyScore } from './tasks.js';
import { t, text } from './text.js';
import { DEFAULT_ICONS, icon, kindIconValue } from './icons.js';
import { closeActiveTab, cycleTab, paneOn, toggleMax, togglePane } from './pane.js';
import { openPopover } from './popover.js';
import { focusControl, input, keyCaps, nativeField, plainLink } from './ui.js';
import { dialogOpen, h, openDialog, toast } from './util.js';
import { dictateInto, micButton, voiceEnabled } from './voice.js';
import { allNotes, createNote } from './views/notes.js';
import { captureText, openCapture } from './views/inbox.js';

const MAX = 12;
// Text boxes dictation can type into (a checkbox or a button cannot take text).
const DICTATE_FIELD = 'textarea, wa-textarea, wa-input, input:not([type="checkbox"], [type="radio"], [type="range"], [type="button"], [type="submit"], [type="file"], [type="color"], [type="date"], [type="time"], [type="number"])';
const TASKS_KEY = 'xo-tasks';

let screenKeys = null;
let screenScope = null;
let installed = false;
let current = null;

/** Registers the current screen's key handler and its keymap scope, or clears both with null. */
export function setScreenKeys(fn, scope) {
  if (screenScope) setScope(screenScope, false);
  screenKeys = fn || null;
  screenScope = fn && scope ? scope : null;
  if (screenScope) setScope(screenScope, true);
}

function setTasksView(view) {
  try {
    const saved = JSON.parse(localStorage.getItem(TASKS_KEY) || '{}') || {};
    localStorage.setItem(TASKS_KEY, JSON.stringify({ ...saved, view }));
  } catch { /* storage blocked or damaged */ }
  location.hash = `#/tasks/${view}`;
}

const screenIcon = (key) => window.XOLook?.prefs?.icons?.[key] || DEFAULT_ICONS[key] || 'tabler/circle';
const item = (group, label, iconName, run) => ({ group, label, icon: iconName, run, search: `${t(`palette.groups.${group}`)} ${label}` });

// Built each time the palette opens, so new screens and new tasks appear without a second list to keep.
function COMMANDS() {
  const go = Object.keys(text('app.nav')).filter((key) => isOn(key)).map((key) => item('go', screenName(key), screenIcon(key), () => { location.hash = `#/${key}`; }));
  const checkins = ['morning', 'evening', 'weekly'].filter(() => isOn('checkin')).map((type) => item('checkins', t(`palette.checkin_names.${type}`), kindIconValue(`checkin_${type}`) || 'tabler/heart', () => { location.hash = `#/checkin/${type}`; }));
  const viewIcons = { list: 'tabler/list', board: 'tabler/layout-kanban', table: 'tabler/table', projects: 'tabler/folders', inbox: 'tabler/inbox', waiting: 'tabler/hourglass', someday: 'tabler/moon' };
  const views = ['list', 'board', 'table', 'projects', 'inbox', 'waiting', 'someday'].filter((v) => ['board', 'table'].includes(v) ? isOn(`tasks.${v}`) : isOn('tasks')).map((v) => item('views', t(`lists.tasks.views.${v}`), viewIcons[v], () => setTasksView(v)));
  const open = allTasks()
    .filter((i) => isOn('tasks') && i.data.status !== 'done' && !i.data.archived)
    .map((i) => item('tasks', i.data.title, 'tabler/checkbox', () => editTask(i)));
  const newNote = item('notes', t('palette.new_note'), 'tabler/plus', () => createNote().then((id) => { location.hash = `#/notes/${id}`; }).catch((err) => toast(err.message, 'bad')));
  const notes = allNotes().filter(() => isOn('notes')).map((n) => item('notes', n.title || t('notes.untitled'), 'tabler/notes', () => { location.hash = `#/notes/${n.id}`; }));
  const colourful = item('go', t('palette.colourful'), 'tabler/palette', toggleColourful);
  return [colourful, ...go, ...checkins, ...views, ...open, ...(isOn('notes') ? [newNote] : []), ...notes];
}

const addCommand = (raw) => ({
  group: 'add', label: raw, icon: 'tabler/plus', search: raw,
  run: () => quickTask(raw).catch((err) => toast(err.message, 'bad')),
});

const captureCommand = (raw) => ({
  group: 'capture', label: raw, icon: 'tabler/inbox', search: raw,
  run: () => captureText(raw, 'palette').catch((err) => toast(err.message, 'bad')),
});

/** Opens the command palette. */
export function openPalette() {
  if (current?.isConnected || dialogOpen()) return;
  const all = COMMANDS();
  let shown = [];
  let active = 0;
  const box = input({
    type: 'text', placeholder: t('palette.placeholder'), 'aria-label': t('palette.placeholder'), autocomplete: 'off',
    role: 'combobox', 'aria-controls': 'pal-list', 'aria-expanded': 'true', 'aria-autocomplete': 'list', class: 'tw:flex-1 tw:min-w-0',
  });
  const mic = micButton(box);
  const list = h('ul', { id: 'pal-list', role: 'listbox', class: 'list', 'aria-label': t('palette.list_aria') });
  const run = (cmd) => { current?.close(); cmd.run(); };
  const draw = () => {
    const raw = (box.value || '').trim();
    shown = raw
      ? all.map((c) => ({ c, s: fuzzyScore(raw, c.search) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, MAX).map((x) => x.c)
      : all.slice(0, MAX);
    // Text that matches no command is offered as a capture first, then as a task; with matches, capture comes last.
    if (raw && isOn('tasks.inbox')) shown = shown.length ? [...shown, captureCommand(raw)] : [captureCommand(raw), ...(isOn('tasks') ? [addCommand(raw)] : [])];
    else if (!shown.length && raw && isOn('tasks')) shown = [addCommand(raw)];
    active = Math.max(0, Math.min(active, shown.length - 1));
    const rows = [];
    let last = null;
    shown.forEach((c, n) => {
      if (c.group !== last) {
        last = c.group;
        rows.push(h('li', { class: 'pal-group', role: 'presentation' }, t(`palette.groups.${c.group}`)));
      }
      rows.push(h('li', {
        id: `pal-${n}`, role: 'option', 'aria-selected': String(n === active), class: n === active ? 'on' : '', onclick: () => run(c),
      }, icon(c.icon), h('span', {}, c.label)));
    });
    list.replaceChildren(...rows);
    const id = shown.length ? `pal-${active}` : '';
    box.setAttribute('aria-activedescendant', id);
    nativeField(box).setAttribute('aria-activedescendant', id);
    list.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest' });
  };
  box.addEventListener('input', () => { active = 0; draw(); });
  box.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (shown.length) active = (active + (e.key === 'ArrowDown' ? 1 : shown.length - 1)) % shown.length;
      draw();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (shown[active]) run(shown[active]);
    }
  });
  const body = h('div', {}, mic ? h('div', { class: 'tw:flex tw:gap-2 tw:items-center' }, box, mic) : box, list, h('p', { class: 'hint' }, t('palette.hint', { palette: keyLabel(keyFor('global.palette')), alt: keyLabel(keyFor('global.palette_alt')) })));
  current = openPopover({ title: t('palette.heading'), body, form: false, place: 'top', wide: true, sizeKey: 'xo-pop-size:palette', onClose: () => { current = null; } });
  draw();
  focusControl(box);
}

/** Opens the list of keyboard shortcuts: the global keys, then the keys of the screen showing. */
export function openShortcuts() {
  if (dialogOpen()) return;
  const shown = new Set(['global', ...activeScopes()]);
  const rows = actions().filter((a) => shown.has(a.scope) && keyFor(a.id));
  const dlg = openDialog(t('palette.shortcuts_heading'), h('div', {},
    h('table', { class: 'tw:text-sm' },
      h('thead', {}, h('tr', {}, h('th', { class: 'tw:p-1 tw:pr-4 tw:text-left' }, t('keys.table.action')), h('th', { class: 'tw:p-1 tw:text-left' }, t('keys.table.key')))),
      h('tbody', {}, rows.map((a) => h('tr', {},
        h('td', { class: 'tw:p-1 tw:pr-4' }, actionLabel(a.id)),
        h('td', { class: 'tw:p-1' }, keyCaps(keyLabel(keyFor(a.id)))))))),
    h('p', { class: 'hint' }, plainLink(t('keys.change_link'), { href: '#/settings', onclick: () => dlg.close() }))));
}

function toggleColourful() {
  const L = window.XOLook;
  L.change((s, look) => { look.colourful = !look.colourful; });
  toast(t(L.active().look.colourful ? 'keys.colourful_on' : 'keys.colourful_off'));
}

// The zoom levels a browser steps through with Ctrl and the mouse wheel (Edge and Chrome), then 100 apart up to the dial's top.
const ZOOM_STEPS = [25, 33, 50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200, 250, 300, 400, 500, 600, 700];

/** The next zoom level above (dir 1) or below (dir -1) a value, as a browser's wheel zoom picks it. */
export function zoomStep(now, dir) {
  const next = dir > 0 ? ZOOM_STEPS.find((z) => z > now + 0.01) : [...ZOOM_STEPS].reverse().find((z) => z < now - 0.01);
  return next ?? (dir > 0 ? ZOOM_STEPS[ZOOM_STEPS.length - 1] : ZOOM_STEPS[0]);
}

function onKey(e) {
  if (e.defaultPrevented) return;
  if (screenKeys && screenKeys(e)) { e.preventDefault(); return; }
  let id = matchKey('global', e);
  // matchKey is silent while a dialog is open; dictation still works in the dialog's own text boxes.
  if (!id && dialogOpen() && comboOf(e) && comboOf(e) === keyFor('global.voice')) id = 'global.voice';
  if (!id || boundInActive(comboOf(e))) return;
  if (id === 'global.palette' || id === 'global.palette_alt') openPalette();
  else if (id === 'global.shortcuts') openShortcuts();
  else if (id === 'global.voice') {
    if (!voiceEnabled()) return;
    const el = document.activeElement;
    if (el?.matches?.(DICTATE_FIELD)) dictateInto(el); else toast(t('voice.no_field'));
  } else if (id.startsWith('global.zoom_')) {
    const L = window.XOLook;
    const next = id === 'global.zoom_reset' ? L.DEFAULT_LOOK.zoom : zoomStep(L.active().look.zoom, id === 'global.zoom_in' ? 1 : -1);
    L.change((s, look) => { look.zoom = next; });
    toast(t('palette.zoom_now', { zoom: L.active().look.zoom }));
  } else if (id === 'global.md_preview') {
    if (!toggleAllPreviews()) return;
  } else if (id === 'global.pane_toggle') {
    if (!paneOn()) return;
    togglePane();
  } else if (id === 'global.pane_max') {
    if (!paneOn()) return;
    toggleMax();
  } else if (id === 'global.pane_close') {
    if (!paneOn()) return;
    closeActiveTab();
  } else if (id === 'global.tab_prev' || id === 'global.tab_next') {
    if (!paneOn()) return;
    cycleTab(id === 'global.tab_prev' ? -1 : 1);
  } else if (id === 'global.theme') {
    const L = window.XOLook;
    const mode = document.documentElement.dataset.scheme === 'dark' ? 'light' : 'dark';
    L.change((s, look) => { look.mode = mode; });
    toast(t('palette.theme_now', { mode: t(`palette.mode_${mode}`) }));
  } else if (id === 'global.colourful') {
    toggleColourful();
  } else if (id === 'global.capture') {
    if (!isOn('tasks.inbox')) return;
    openCapture([...document.querySelectorAll('.capture-btn')].find((b) => b.offsetParent) || null);
  } else if (id.startsWith('global.go_')) {
    const screen = id.slice('global.go_'.length);
    if (!isOn(screen)) return;
    location.hash = `#/${screen}`;
  }
  else return;
  e.preventDefault();
}

/** Starts listening for keys. Safe to call more than once. */
export function installPalette() {
  if (installed) return;
  installed = true;
  document.addEventListener('keydown', onKey);
}
