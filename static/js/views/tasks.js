// The Tasks screen: a list, a To do / Doing / Done board or a table, with filters, a review of stale tasks
// and the categories and places dialog. The same module draws the page and the Tasks, Task board and
// Task table widgets. The chosen view and the filters are per browser, in localStorage `xo-tasks`.
import { customMeta, defs, valueText } from '../customfields.js';
import * as store from '../store.js';
import { editTask } from '../forms.js';
import { dropFab, fabSheet } from '../sheet.js';
import { prioDot } from '../taskfields.js';
import { matchKey } from '../keymap.js';
import { isOn } from '../modules.js';
import { inboxList } from './inbox.js';
import { openPalette, setScreenKeys } from '../palette.js';
import { attachContextMenu, rowMenu } from '../ctxmenu.js';
import { allTasks, pickTask, quickTask, saveMeta, saveTask, setStatus, taskMeta, taskMetaAll, toggleTask, META_LISTS } from '../taskdata.js';
import { ENERGIES, PRIORITIES, STATUSES, compareTasks, isActionable, isBlocked, isStale, pace, parseQuick } from '../tasks.js';
import { screenName } from '../names.js';
import { t, text } from '../text.js';
import { micButton } from '../voice.js';
import { icon, iconButton, setIcon } from '../icons.js';
import { openIconPicker } from '../iconpicker.js';
import { openLkpEditor } from '../lkpeditor.js';
import { openPopover } from '../popover.js';
import { tree } from '../tree.js';
import { ALL_ICON, areaIcon, contextIcon, focusIcon, placeIcon, tagIcon, withIcon } from '../taskicons.js';
import { badge, button, chip, disclosure, focusControl, foldAllButton, input, kit, leadCard, menu, plainLink, segmented, select, tickBox, toggle as switchControl } from '../ui.js';
import { fmtWith } from '../strftime.js';
import { addDays, fmtDay, fmtDuration, h, put, relDay, toast, today, toDate, uid } from '../util.js';

export const live = true;

const KEY = 'xo-tasks';
const VIEWS = ['list', 'board', 'table', 'projects', 'inbox', 'waiting', 'someday'];
const ALWAYS = ['list', 'projects', 'inbox', 'waiting', 'someday'];
const views = () => VIEWS.filter((v) => ALWAYS.includes(v) || isOn(`tasks.${v}`)); // the views whose function is on
const DEFAULT_PREFS = { view: 'list', tags: [], focus: '', places: [], readyOnly: false, deferred: false, custom: {}, listStyle: 'rows' };
const FOCUS_OK = { low: ['', 'low'], medium: ['', 'low', 'medium'] };
const VIEW_ICONS = { list: 'tabler/list', board: 'tabler/layout-kanban', table: 'tabler/table', projects: 'tabler/folders', inbox: 'tabler/inbox', waiting: 'tabler/hourglass', someday: 'tabler/moon' };
const COLUMNS = ['done', 'title', 'priority', 'status', 'due', 'tags', 'energy', 'est', 'subtasks'];
const BOARD_DAYS = 14;
const BOARD_DONE_MAX = 30;
const DONE_MAX = 20;

// The table's sort, kept while the page is open. An empty key is the default order (priority, due, title).
let tableSort = { key: '', dir: 1 };

const fail = (err) => toast(err.message, 'bad');
const nowIso = () => new Date().toISOString();

function prefs() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { /* storage blocked or damaged */ }
  const list = (v) => (Array.isArray(v) ? v : []);
  return {
    view: VIEWS.includes(saved.view) ? saved.view : DEFAULT_PREFS.view,
    tags: list(saved.tags),
    focus: ['low', 'medium', 'high'].includes(saved.focus) ? saved.focus : '',
    places: list(saved.places),
    readyOnly: !!saved.readyOnly,
    deferred: !!saved.deferred,
    listStyle: saved.listStyle === 'cards' ? 'cards' : 'rows',
    custom: Object.fromEntries(Object.entries(saved.custom && typeof saved.custom === 'object' ? saved.custom : {}).map(([id, v]) => [id, list(v)]).filter(([, v]) => v.length)),
  };
}

function savePrefs(patch) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...prefs(), ...patch })); } catch { /* storage blocked */ }
}

const anyFilter = (p) => p.tags.length > 0 || p.focus !== '' || p.places.length > 0 || p.readyOnly || p.deferred || Object.keys(p.custom).length > 0;

function matches(d, p, byId) {
  if (p.tags.length && !d.tags.some((x) => p.tags.includes(x))) return false;
  const ok = FOCUS_OK[p.focus];
  if (ok && !ok.includes(d.energy)) return false;
  if (p.places.length && d.places.length && !d.places.some((x) => p.places.includes(x))) return false;
  if (p.readyOnly && isOn('tasks.dependencies') && isBlocked(d, byId)) return false;
  for (const [id, chosen] of Object.entries(p.custom)) {
    const def = defs('task').find((x) => x.id === id);
    if (!def) continue;
    const v = d.custom?.[id];
    if (!chosen.includes(def.type === 'yesno' ? (v === true ? 'yes' : 'no') : v ?? '')) return false;
  }
  return true;
}

// Everything a draw needs, read once: normalised tasks, a lookup by id, categories and places, and the learnt pace.
function gather() {
  const items = allTasks();
  return { items, byId: new Map(items.map((i) => [i.id, i.data])), meta: taskMeta(), all: taskMetaAll(), pace: pace(items.map((i) => i.data)).ratio };
}

const names = (list, ids) => ids.map((id) => list.find((x) => x.id === id)?.name).filter(Boolean);
const doneOn = (d) => (d.doneAt || '').slice(0, 10);
const recentlyDone = (d, day) => d.status === 'done' && doneOn(d) >= addDays(day, -BOARD_DAYS);
const byDoneDesc = (a, b) => (b.data.doneAt || '').localeCompare(a.data.doneAt || '');
const bySort = (a, b) => compareTasks(a.data, b.data);

// The meta parts (text or nodes) as one line, separated by commas.
const metaLine = (parts) => parts.flatMap((x, i) => (i ? [', ', x] : [x]));

const dueWith = (day, fallback) => fmtWith(window.XOLook.prefs.dateLines.due, toDate(day), () => fallback(day));

// The small facts under a task title, shared by list rows and board cards.
function metaParts(d, ctx) {
  const day = today();
  const open = d.status !== 'done';
  const late = open && d.due && d.due < day;
  const parts = [];
  if (d.project) parts.push(d.project);
  if (d.due && open) parts.push(late ? t('lists.shared.overdue_since', { day: dueWith(d.due, fmtDay) }) : t('lists.tasks.due', { when: dueWith(d.due, relDay) }));
  if (d.est > 0 && open) parts.push(t('lists.shared.allow', { duration: fmtDuration(d.est * ctx.pace) }));
  const tag = ctx.all.tags.find((x) => x.id === d.tags[0]);
  if (tag) parts.push(h('span', { class: 'meta-ico' }, icon(tagIcon(tag.id, ctx.all.tags)), tag.name));
  const place = ctx.all.places.find((x) => x.id === d.places[0]);
  if (place) parts.push(h('span', { class: 'meta-ico' }, icon(placeIcon(place.id, ctx.all.places)), place.name));
  if (d.notes) parts.push(t('lists.tasks.has_notes'));
  if (d.subtasks.length && isOn('tasks.subtasks')) parts.push(t('lists.tasks.subtasks', { done: d.subtasks.filter((s) => s.done).length, total: d.subtasks.length }));
  const waiting = (isOn('tasks.dependencies') ? d.blockedBy : []).map((id) => ctx.byId.get(id)).filter((o) => o && o.status !== 'done').map((o) => o.title);
  if (waiting.length) parts.push(t('lists.tasks.waiting', { titles: waiting.join(', ') }));
  parts.push(...customMeta('task', d.custom));
  return parts;
}

// The pick chip: Pick, Today or Tomorrow. A task picked for another day is still picked by a tap on Pick.
function pickChip(item, d) {
  const day = today();
  const tomorrow = addDays(day, 1);
  const label = d.today === day ? t('lists.tasks.today') : d.today === tomorrow ? t('lists.tasks.tomorrow') : t('lists.tasks.pick');
  const pressed = d.today === day || d.today === tomorrow;
  return button(label, { variant: pressed ? 'primary' : 'ghost', class: 'small pill', 'aria-pressed': String(pressed), onclick: () => pickTask(item, d.today === tomorrow ? tomorrow : day).catch(fail) });
}

/**
 * One list row for a task item (raw or normalised). opts: showPick (default true), actions (extra nodes at the end),
 * ctx (the shared lookups from a draw; read here when not given).
 */
export function taskRow(task, { showPick = true, actions = [], ctx = null } = {}) {
  const c = ctx || gather();
  const d = c.byId.get(task.id) || task.data;
  const item = { ...task, data: d };
  const late = d.status !== 'done' && d.due && d.due < today();
  const meta = metaParts(d, c);
  const li = h('li', { class: `${d.done ? 'done' : ''}${late ? ' late' : ''}`, 'data-task-id': task.id, tabindex: '-1' },
    tickBox({ checked: d.done, label: t('lists.shared.done_aria', { title: d.title }), onchange: () => toggleTask(item).catch(fail) }),
    button([
      h('span', {}, prioDot(d.priority), d.title),
      !d.done && d.step && h('small', {}, t('lists.shared.start_with', { step: d.step })),
      meta.length > 0 && h('small', {}, metaLine(meta)),
    ], { variant: 'row', class: 'row-main', onclick: () => editTask(item) }),
    showPick && isOn('tasks.three') && !d.done && pickChip(item, d),
    actions,
    h('span', { class: 'row-go', 'aria-hidden': 'true', onclick: () => editTask(item) }, icon('tabler/chevron-right', 'link-row-go')));
  return attachContextMenu(li, () => rowMenu({ ...item, kind: 'task' }, { anchor: li }), 'task');
}

function previewText(raw, meta) {
  const r = parseQuick(raw, { today: today(), tags: meta.tags, places: meta.places });
  const parts = [];
  if (r.due) parts.push(relDay(r.due));
  if (r.priority) parts.push(text('forms.task.priorities')[r.priority]);
  parts.push(...names(meta.tags, r.tags), ...r.newTags, ...names(meta.places, r.places), ...r.newPlaces);
  if (r.est > 0) parts.push(fmtDuration(r.est));
  return parts.length ? t('lists.tasks.preview', { parts: parts.join(', ') }) : '';
}

// Text typed into a quick-add box and not yet sent, by box: { text, screen }. It comes back only on the same screen.
const typed = new Map();
const screenNow = () => location.hash.split('/')[1] || '';

/**
 * The quick add form: one line of text, read by parseQuick. extra is merged into the new task and focusKey is its
 * data-focus value (the screen refocuses it after the redraw). With preview: true a line under the field shows what was read.
 */
export function quickAdd(placeholder, extra, focusKey, { preview = false } = {}) {
  const box = input({ type: 'text', placeholder, 'aria-label': placeholder, autocomplete: 'off', 'data-focus': focusKey });
  const form = h('form', {
    class: 'quick',
    onsubmit: async (e) => {
      e.preventDefault();
      try {
        typed.delete(focusKey);
        sessionStorage.setItem('refocus', focusKey);
        await quickTask(box.value, extra);
      } catch (err) { fail(err); }
    },
  }, box, micButton(box), button(t('lists.shared.add'), { variant: 'primary', type: 'submit' }));
  // A redraw (a save finishing, a dialog closing) replaces this box. Keep what was typed and the focus, so the next key is not lost.
  box.addEventListener('input', () => { if (box.value) typed.set(focusKey, { text: box.value, screen: screenNow() }); else typed.delete(focusKey); });
  box.addEventListener('focusout', (e) => { if (e.relatedTarget) typed.delete(focusKey); });
  const kept = typed.get(focusKey)?.screen === screenNow() ? typed.get(focusKey).text : '';
  if (kept) {
    box.value = kept;
    // The screen refocuses the box straight after drawing, so a key pressed a moment later still lands in it.
    if (document.activeElement === document.body) { try { sessionStorage.setItem('refocus', focusKey); } catch { /* storage blocked */ } }
    setTimeout(() => { if (box.isConnected && document.activeElement === document.body) box.focus({ preventScroll: true }); }, 0);
  }
  if (!preview) return form;
  const note = h('p', { class: 'hint', hidden: true });
  const showNote = () => {
    note.textContent = previewText(box.value, taskMeta());
    note.hidden = !note.textContent;
  };
  box.addEventListener('input', showNote);
  if (kept) showNote();
  return h('div', {}, form, note);
}

// ---- list ----

// The list's sections as data, so the page, the widgets and the phone lay out the same lists.
// Each is { id, title, list, empty, fold, note, opts }; a fold is a details block (stale, done, archived).
function listParts(visible, ctx, day) {
  const staleDays = Number(store.settings().staleDays) || 0;
  const open = visible.filter((i) => i.data.status !== 'done');
  const picked = visible.filter((i) => i.data.today === day).sort(bySort);
  const afterPicked = open.filter((i) => i.data.today !== day);
  const stale = isOn('tasks.stale') ? afterPicked.filter((i) => isStale(i.data, { today: day, staleDays })) : [];
  const doing = afterPicked.filter((i) => i.data.status === 'doing' && !stale.includes(i)).sort(bySort);
  const todo = afterPicked.filter((i) => i.data.status === 'todo' && !stale.includes(i));
  const waiting = isOn('tasks.dependencies') ? todo.filter((i) => isBlocked(i.data, ctx.byId)).sort(bySort) : [];
  const ready = todo.filter((i) => !waiting.includes(i));
  const soon = ready.filter((i) => i.data.due && i.data.due <= addDays(day, 7)).sort(bySort);
  const other = ready.filter((i) => !soon.includes(i)).sort(bySort);
  // Done and Archived ignore the filters.
  const all = ctx.items;
  const done = all.filter((i) => i.data.status === 'done' && !i.data.archived && i.data.today !== day).sort(byDoneDesc).slice(0, DONE_MAX);
  const archived = all.filter((i) => i.data.archived).sort((a, b) => b.data.archived.localeCompare(a.data.archived));
  const reviewActions = (i) => ({
    actions: [
      menu({
        label: t('lists.tasks.row_menu', { title: i.data.title }),
        items: [
          { label: t('lists.tasks.keep'), run: () => saveTask(i.id, i.data).catch(fail) },
          { label: t('lists.tasks.archive'), run: () => saveTask(i.id, { ...i.data, archived: nowIso(), today: '' }).catch(fail) },
        ],
      }),
    ],
  });
  const restore = (i) => ({ showPick: false, actions: [plainLink(t('lists.tasks.restore'), { onclick: () => saveTask(i.id, { ...i.data, archived: '' }).catch(fail) })] });
  return [
    isOn('tasks.three') && { id: 'three', title: t('lists.tasks.todays_three'), list: picked, empty: t('lists.tasks.pick_empty') },
    doing.length > 0 && { id: 'doing', title: t('lists.tasks.doing_heading'), list: doing },
    soon.length > 0 && { id: 'soon', title: t('lists.tasks.due_week'), list: soon },
    { id: 'ready', title: t('lists.tasks.ready'), list: other, empty: open.length || picked.length ? null : t('lists.tasks.none_open'), ready: [...soon, ...other].sort(bySort) },
    waiting.length > 0 && { id: 'waiting', title: t('lists.tasks.waiting_heading'), list: waiting },
    stale.length > 0 && { id: 'stale', fold: true, title: t('lists.tasks.review', { count: stale.length }), note: t('lists.tasks.review_note', { days: staleDays }), list: stale.sort(bySort), opts: reviewActions },
    done.length > 0 && { id: 'done', fold: true, title: t('lists.tasks.done', { count: done.length }), list: done, opts: {} },
    archived.length > 0 && { id: 'archived', fold: true, title: t('lists.tasks.archived', { count: archived.length }), list: archived, opts: restore },
  ].filter(Boolean);
}

const rowsFor = (ctx) => (list, opts) => h('ul', { class: 'list' }, list.map((i) => taskRow(i, { ctx, ...(typeof opts === 'function' ? opts(i) : opts) })));

function listView(visible, ctx, day) {
  const rows = rowsFor(ctx);
  return listParts(visible, ctx, day).map((s) => (s.fold
    ? h('details', {}, h('summary', {}, s.title), s.note && h('p', { class: 'note' }, s.note), rows(s.list, s.opts))
    : h('section', {}, h('h2', {}, s.title), s.list.length ? rows(s.list, s.opts) : s.empty && h('p', { class: 'empty' }, s.empty))));
}

/** The list-mode sections with no filters: Today's three, Doing, Due this week, Ready, Waiting, stale review, Done, Archived. Returns an array of nodes (false where a section is empty or switched off). */
export function taskSections() {
  const day = today();
  const ctx = gather();
  const base = ctx.items.filter((i) => !i.data.archived && (i.data.status !== 'done' ? isActionable(i.data, day) : i.data.today === day));
  return listView(base, ctx, day);
}

// ---- Inbox, Waiting for and Someday ----

/** The Inbox view: each captured thought with a link to process it. */
function inboxView() {
  const list = inboxList();
  if (!list.length) return h('p', { class: 'empty' }, t('inbox.empty'));
  return h('ul', { class: 'list', 'aria-label': t('inbox.list_aria') }, list.map((e) => h('li', { 'data-inbox-id': e.id },
    h('span', {}, e.text), plainLink(t('inbox.process'), { href: '#/inbox' }))));
}

/** Waiting for: open tasks that name who they wait on, grouped by who. Groups with an overdue chase come first. */
function waitingView(visible, ctx, day) {
  const groups = new Map();
  for (const i of visible) {
    const who = i.data.waiting.who;
    if (!groups.has(who)) groups.set(who, []);
    groups.get(who).push(i);
  }
  const chaseOf = (i) => i.data.waiting.chase || '9999-12-31';
  const first = (list) => list.map(chaseOf).sort()[0];
  const rows = rowsFor(ctx);
  const sections = [...groups.entries()].map(([who, list]) => [who, list.sort((a, b) => chaseOf(a).localeCompare(chaseOf(b)) || bySort(a, b))])
    .sort((a, b) => first(a[1]).localeCompare(first(b[1])) || a[0].localeCompare(b[0]));
  if (!sections.length) return h('p', { class: 'empty' }, t('lists.tasks.waiting_none'));
  return h('div', { class: 'flow tasks-list' }, sections.map(([who, list]) => h('section', { 'data-who': who }, h('h2', {}, who),
    rows(list, (i) => {
      const chase = i.data.waiting.chase;
      return { showPick: false, actions: [chase && h('span', { class: `note${chase < day ? ' late' : ''}` }, t(chase < day ? 'lists.tasks.chase_late' : 'lists.tasks.chase_on', { when: relDay(chase) }))].filter(Boolean) };
    }))));
}

/** Someday: parked tasks, each with Make active. */
function somedayView(visible, ctx) {
  if (!visible.length) return h('p', { class: 'empty' }, t('lists.tasks.someday_none'));
  const rows = rowsFor(ctx);
  return h('div', { class: 'flow tasks-list' }, rows(visible.sort(bySort), (i) => ({ showPick: false, actions: [button(t('lists.tasks.make_active'), { variant: 'ghost', class: 'small', onclick: () => saveTask(i.id, { ...i.data, someday: false }).catch(fail) })] })));
}

// ---- projects ----

// The Area select on a project heading: the saved areas, then No area. Saves into taskmeta.projectAreas.
function areaSelect(name) {
  const meta = taskMeta();
  const el = select([['', t('lists.tasks.no_area')], ...meta.areas.map((a) => [a.id, a.name])], { 'aria-label': `${t('lists.tasks.area')}: ${name}`, value: meta.projectAreas[name] || '' });
  el.value = meta.projectAreas[name] || '';
  el.addEventListener('click', (e) => e.stopPropagation());
  el.addEventListener('change', () => {
    const next = { ...taskMeta().projectAreas };
    if (el.value) next[name] = el.value; else delete next[name];
    saveMeta({ ...taskMeta(), projectAreas: next }).catch(fail);
  });
  return el;
}

/** The Projects view: a tree with one parent per project (the saved list, then any in use, then No project) and its open tasks as leaves. */
function projectsView(visible, ctx) {
  const groups = new Map();
  for (const name of taskMeta().projects || []) groups.set(name, []);
  for (const i of visible) {
    const name = i.data.project || '';
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(i);
  }
  const none = groups.get('') || [];
  groups.delete('');
  const byId = new Map(visible.map((i) => [i.id, i]));
  const node = (name, list, key) => ({
    key,
    label: name || t('lists.tasks.no_project'),
    icon: name ? 'tabler/folder' : 'tabler/folder-off',
    open: true,
    extra: [name && areaSelect(name), h('span', { class: 'note' }, String(list.length))],
    children: list.sort(bySort).map((i) => {
      const meta = metaParts(i.data, ctx);
      return { key: i.id, label: i.data.title, icon: null, extra: [prioDot(i.data.priority), meta.length > 0 && h('small', {}, metaLine(meta))] };
    }),
  });
  const nodes = [...groups].map(([name, list]) => node(name, list, `project:${name}`));
  if (none.length) nodes.push(node('', none, 'project:'));
  const api = tree({
    label: t('lists.tasks.views.projects'),
    nodes: nodes.filter((n) => n.children.length),
    onSelect: (key) => { const item = byId.get(key); if (item) editTask(item); },
  });
  api.el.dataset.tasksProjects = '';
  return api;
}

// ---- board ----

function card(item, ctx) {
  const d = item.data;
  const moves = {
    todo: [['start', 'doing']],
    doing: [['finish', 'done'], ['back', 'todo']],
    done: [['reopen', 'todo']],
  }[d.status];
  const meta = metaParts(d, ctx);
  const el = h('article', { class: 'tw:border tw:border-line tw:rounded-xo tw:bg-surface tw:p-2', draggable: 'true', 'data-task-id': item.id, tabindex: '-1' },
    button([prioDot(d.priority), d.title], { variant: 'row', class: 'row-main', onclick: () => editTask(item) }),
    meta.length > 0 && h('small', {}, metaLine(meta)),
    h('div', { class: 'tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:mt-2' },
      d.status !== 'done' && pickChip(item, d),
      menu({
        label: t('lists.tasks.row_menu', { title: d.title }),
        class: 'tw:ml-auto',
        items: moves.map(([key, to]) => ({ label: t(`lists.tasks.move.${key}`), run: () => setStatus(item, to).catch(fail) })),
      })));
  return attachContextMenu(el, () => rowMenu({ ...item, kind: 'task' }, { anchor: el }), 'task');
}

function boardView(visible, ctx) {
  const day = today();
  const board = h('div', { class: 'task-board' }, STATUSES.map((status) => {
    let mine = visible.filter((i) => i.data.status === status && (status !== 'done' || recentlyDone(i.data, day)));
    mine = status === 'done' ? mine.sort(byDoneDesc).slice(0, BOARD_DONE_MAX) : mine.sort(bySort);
    const col = h('section', { class: 'tw:border tw:border-line tw:rounded-xo tw:p-2', 'data-status': status },
      h('h2', {}, t(`lists.tasks.columns.${status}`), ' ', h('span', { class: 'meta' }, String(mine.length))),
      mine.length
        ? h('div', { class: 'task-cards' }, mine.map((i) => card(i, ctx)))
        : h('p', { class: 'empty' }, t('lists.tasks.column_empty')));
    col.addEventListener('dragover', (e) => { e.preventDefault(); col.classList.add('tw:bg-leaf-soft'); });
    col.addEventListener('dragleave', () => col.classList.remove('tw:bg-leaf-soft'));
    col.addEventListener('drop', (e) => {
      e.preventDefault();
      col.classList.remove('tw:bg-leaf-soft');
      const item = store.get(e.dataTransfer.getData('text/plain'));
      if (item && item.kind === 'task') setStatus(item, status).catch(fail);
    });
    return col;
  }));
  board.addEventListener('dragstart', (e) => {
    const id = e.target.closest?.('[data-task-id]')?.dataset.taskId;
    if (id) { e.dataTransfer.setData('text/plain', id); e.dataTransfer.effectAllowed = 'move'; }
  });
  return board;
}

// ---- table ----

const SORTS = {
  done: (d) => (d.status === 'done' ? 1 : 0),
  title: (d) => d.title.toLowerCase(),
  priority: (d) => PRIORITIES.indexOf(d.priority),
  status: (d) => STATUSES.indexOf(d.status),
  due: (d) => d.due || '9999-99-99',
  tags: (d, ctx) => names(ctx.all.tags, d.tags).join(' ').toLowerCase(),
  energy: (d) => ENERGIES.indexOf(d.energy),
  est: (d) => d.est || 0,
  subtasks: (d) => d.subtasks.length,
};

function tableView(visible, ctx, redraw) {
  const day = today();
  const rows = visible.filter((i) => i.data.status !== 'done' || recentlyDone(i.data, day));
  const shown = defs('task').filter((d) => d.show !== false);
  const custom = shown.find((d) => `cf_${d.id}` === tableSort.key);
  const key = custom
    ? (d) => (custom.type === 'number' ? Number(d.custom?.[custom.id]) || 0 : valueText(custom, d.custom?.[custom.id]).toLowerCase())
    : SORTS[tableSort.key];
  rows.sort((a, b) => {
    if (key) {
      const x = key(a.data, ctx);
      const y = key(b.data, ctx);
      if (x !== y) return (x < y ? -1 : 1) * tableSort.dir;
    }
    return bySort(a, b);
  });
  const priorities = text('forms.task.priorities');
  const energies = text('forms.task.energies');
  // Each column is a tick box, the title (two shares), a text column (one share) or a number (narrow, right-aligned).
  const columns = [
    ...COLUMNS.filter((c) => c !== 'subtasks' || isOn('tasks.subtasks')).map((c) => [c, t(`lists.tasks.table.${c}`), c === 'done' ? 'tick' : c === 'title' ? 'title' : c === 'est' || c === 'subtasks' ? 'num' : 'text']),
    ...shown.map((d) => [`cf_${d.id}`, d.name, d.type === 'number' ? 'num' : 'text']),
  ];
  const fixed = columns.reduce((n, [, , kind]) => n + (kind === 'tick' ? 3 : kind === 'num' ? 5 : 0), 0);
  const shares = columns.reduce((n, [, , kind]) => n + (kind === 'title' ? 2 : kind === 'text' ? 1 : 0), 0);
  const widthOf = (kind) => (kind === 'tick' ? '3rem' : kind === 'num' ? '5rem' : kind === 'title' ? 'auto' : `calc((100% - ${fixed}rem) * 1 / ${shares})`);
  const cols = h('colgroup', {}, columns.map(([, , kind]) => h('col', { style: `width: ${widthOf(kind)}` })));
  const head = columns.map(([c, label, kind]) => h('th', { scope: 'col', class: kind === 'num' ? 'num' : '', 'aria-sort': tableSort.key === c ? (tableSort.dir > 0 ? 'ascending' : 'descending') : null },
    button(label, {
      variant: 'row',
      'aria-label': t('lists.tasks.table.sort', { column: label }),
      onclick: () => { tableSort = { key: c, dir: tableSort.key === c ? -tableSort.dir : 1 }; redraw(); },
    })));
  const body = rows.map((item) => {
    const d = item.data;
    const tags = names(ctx.all.tags, d.tags).join(', ');
    return h('tr', { 'data-task-id': item.id, tabindex: '-1' },
      h('td', {}, tickBox({ checked: d.done, label: t('lists.shared.done_aria', { title: d.title }), onchange: () => toggleTask(item).catch(fail) })),
      h('td', { title: d.title }, button([prioDot(d.priority), d.title], { variant: 'row', class: 'row-main', onclick: () => editTask(item) })),
      h('td', {}, priorities[d.priority]),
      h('td', {}, t(`lists.tasks.columns.${d.status}`)),
      h('td', {}, d.due ? dueWith(d.due, relDay) : ''),
      h('td', { title: tags }, tags),
      h('td', {}, energies[d.energy] && d.energy ? energies[d.energy] : ''),
      h('td', { class: 'num' }, d.est > 0 ? fmtDuration(d.est) : ''),
      isOn('tasks.subtasks') && h('td', { class: 'num' }, d.subtasks.length ? `${d.subtasks.filter((s) => s.done).length}/${d.subtasks.length}` : ''),
      shown.map((def) => h('td', { class: def.type === 'number' ? 'num' : '' }, valueText(def, d.custom?.[def.id]))));
  });
  return h('div', { class: 'tw:overflow-x-auto' },
    h('table', { class: 'task-table tw:w-full tw:text-sm' }, cols, h('thead', {}, h('tr', {}, head)), h('tbody', {}, body)));
}

// ---- filters ----

const flip = (list, id) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
const FOCUS_OPTIONS = [['', 'any'], ['low', 'low'], ['medium', 'medium'], ['high', 'high']];
const WHERE_MAX = 5;

// Open tasks that match every filter except the categories, counted per category id (All is the total).
function categoryCounts(ctx, p) {
  const counts = {};
  let all = 0;
  for (const { data: d } of ctx.items) {
    if (d.archived || d.status === 'done' || !matches(d, { ...p, tags: [] }, ctx.byId)) continue;
    all += 1;
    for (const id of d.tags) counts[id] = (counts[id] || 0) + 1;
  }
  return { all, counts };
}

/** The Categories chips: All, then each category with its icon and open-task count. Multi-select. */
export function categoryChips(ctx, p, set) {
  const { all, counts } = categoryCounts(ctx, p);
  const count = (n) => h('span', { class: 'tf-count' }, String(n));
  return h('div', { class: 'chips' },
    chip([icon(ALL_ICON), h('span', {}, t('lists.tasks.filter.all')), count(all)], { kind: 'tag', pressed: p.tags.length === 0, onclick: () => set({ tags: [] }) }),
    ctx.meta.tags.map((x) => chip([icon(tagIcon(x.id, ctx.meta.tags)), h('span', {}, x.name), count(counts[x.id] || 0)],
      { kind: 'tag', pressed: p.tags.includes(x.id), onclick: () => set({ tags: flip(p.tags, x.id) }) })));
}

// The Deferred chip: shows only the tasks hidden until a later day.
const deferredChip = (p, set) => chip(t('lists.tasks.filter.deferred'), { kind: 'other', pressed: p.deferred, 'data-filter': 'deferred', onclick: () => set({ deferred: !p.deferred }) });

// Puts the stacked look (icon above a small word, equal columns) on a segmented control.
const stacked = (el) => { (el.matches?.('.xo-seg, wa-radio-group') ? el : el.querySelector?.('.xo-seg, wa-radio-group'))?.classList.add('stack'); return el; };

/** The Focus segmented control: Any, Low, Some, Full, each with a battery icon. stack puts the icon above the word (phone). */
export function focusSegment(p, set, { stack = false } = {}) {
  const el = segmented(t('lists.tasks.filter.focus'), FOCUS_OPTIONS.map(([v, k]) => [v, withIcon(focusIcon(v), t(`lists.tasks.filter.focus_${k}`))]),
    { value: p.focus, bare: true, size: 'sm', onchange: (v) => set({ focus: v }) });
  return stack ? stacked(el) : el;
}

/** The Where control: Anywhere plus each place as a segmented row, or multi-select chips past five places. */
export function whereControl(ctx, p, set, { stack = false } = {}) {
  const places = ctx.meta.places;
  if (places.length > WHERE_MAX) {
    return h('div', { class: 'chips' }, places.map((x) => chip(withIcon(placeIcon(x.id, places), x.name),
      { kind: 'place', pressed: p.places.includes(x.id), onclick: () => set({ places: flip(p.places, x.id) }) })));
  }
  const el = segmented(t('lists.tasks.filter.places'), [['', withIcon('tabler/map-pin', t('lists.tasks.filter.anywhere'))], ...places.map((x) => [x.id, withIcon(placeIcon(x.id, places), x.name)])],
    { value: p.places[0] || '', bare: true, size: 'sm', onchange: (v) => set({ places: v ? [v] : [] }) });
  return stack ? stacked(el) : el;
}

// Filter chips for the custom choice and yes/no fields, one row per field. Returns false when there are none.
function customFilterRows(p, set) {
  const customFilters = defs('task').filter((d) => d.show !== false && (d.type === 'choice' || d.type === 'yesno'));
  return customFilters.length > 0 && h('div', { class: 'tw:grid tw:gap-2 tw:mt-2' }, customFilters.map((def) => h('div', { role: 'group', 'aria-label': def.name, class: 'tw:flex tw:flex-wrap tw:items-center tw:gap-2' },
    h('small', { class: 'tw:text-muted' }, def.name),
    h('div', { class: 'chips' }, (def.type === 'yesno' ? [['yes', t('fields.yes')], ['no', t('fields.no')]] : (def.options || []).map((o) => [o, o])).map(([value, label]) => {
      const chosen = p.custom[def.id] || [];
      return chip(label, { kind: 'filter', pressed: chosen.includes(value), onclick: () => set({ custom: { ...p.custom, [def.id]: flip(chosen, value) } }) });
    })))));
}

function filterBar(p, ctx, redraw) {
  const set = (patch) => { savePrefs(patch); redraw(); };
  const group = (label, control, cls = '') => h('div', { class: `tf-group ${cls}`.trim(), role: 'group', 'aria-label': label }, h('small', { class: 'tf-label' }, label), control);
  const ready = isOn('tasks.dependencies') && switchControl(t('lists.tasks.filter.ready_only'), { id: 'tf-ready', checked: p.readyOnly, onchange: (on) => set({ readyOnly: !!on }) });
  const deferred = deferredChip(p, set);
  return h('div', { class: 'tasks-filters' },
    h('div', { class: 'task-filters' },
      ctx.meta.tags.length > 0 && group(t('lists.tasks.filter.tags'), categoryChips(ctx, p, set), 'tf-cats'),
      group(t('lists.tasks.filter.focus'), focusSegment(p, set)),
      ctx.meta.places.length > 0 && group(t('lists.tasks.filter.places'), whereControl(ctx, p, set)),
      h('div', { class: 'tf-end' }, deferred, ready, anyFilter(p) && iconButton('tabler/filter-off', t('lists.tasks.filter.clear'), { onclick: () => set({ tags: [], focus: '', places: [], readyOnly: false, deferred: false, custom: {} }) }))),
    customFilterRows(p, set));
}

// ---- phone (design B) ----

// Below 40rem the page is: the heading and an icon-only view switch, the add box, the filters (a scrolling row of
// categories, Focus and Where as icon toggles, a Ready only switch), then the sections as task cards.
// The Tasks, Task board and Task table widgets and the desktop page keep the layout above.
const PHONE = '(max-width: 39.99rem)';
let watching = null;
// Whether the phone's Done section is open under its link.
let showDone = false;

function watchPhone(root, param, mq) {
  if (watching) watching.mq.removeEventListener('change', watching.fn);
  const fn = () => { if (root.isConnected && root.querySelector('[data-tasks]')) { root.replaceChildren(); render(root, param); } };
  mq.addEventListener('change', fn);
  watching = { mq, fn };
}

/** Takes the size watcher away when the screen goes. */
export function leave() {
  dropFab();
  if (watching) watching.mq.removeEventListener('change', watching.fn);
  watching = null;
}

// The phone's filters: a scrolling row of categories, Focus and Where as icon toggles, then Ready only.
function phoneFilters(p, ctx, redraw) {
  const set = (patch) => { savePrefs(patch); redraw(); };
  const row = (label, control) => h('div', { class: 'tf-phone-row', role: 'group', 'aria-label': label }, h('small', { class: 'tf-label' }, label), control);
  const ready = isOn('tasks.dependencies') && switchControl(t('lists.tasks.filter.ready_only'), { id: 'tf-ready', checked: p.readyOnly, onchange: (on) => set({ readyOnly: !!on }) });
  const deferred = deferredChip(p, set);
  return h('div', { class: 'tasks-filters tf-phone' },
    ctx.meta.tags.length > 0 && h('div', { class: 'tf-scroll', role: 'group', 'aria-label': t('lists.tasks.filter.tags') }, categoryChips(ctx, p, set)),
    row(t('lists.tasks.filter.focus'), focusSegment(p, set, { stack: true })),
    ctx.meta.places.length > 0 && row(t('lists.tasks.filter.places'), whereControl(ctx, p, set, { stack: true })),
    h('div', { class: 'tf-phone-ready' }, deferred, ready, anyFilter(p) && iconButton('tabler/filter-off', t('lists.tasks.filter.clear'), { onclick: () => set({ tags: [], focus: '', places: [], readyOnly: false, deferred: false, custom: {} }) })),
    customFilterRows(p, set));
}

// One task as a card: tick box, title with its priority dot, a round Pick button and the meta line.
function taskCard(task, { showPick = true, actions = [], ctx, tagChips = false }) {
  const d = ctx.byId.get(task.id) || task.data;
  const item = { ...task, data: d };
  const day = today();
  const late = d.status !== 'done' && d.due && d.due < day;
  const meta = metaParts(d, ctx);
  const picked = d.today === day || d.today === addDays(day, 1);
  const el = h('article', { class: `task-card${d.done ? ' done' : ''}${late ? ' late' : ''}`, 'data-task-id': task.id, tabindex: '-1' },
    tickBox({ checked: d.done, label: t('lists.shared.done_aria', { title: d.title }), onchange: () => toggleTask(item).catch(fail) }),
    button([
      h('span', {}, prioDot(d.priority), d.title),
      !d.done && d.step && h('small', {}, t('lists.shared.start_with', { step: d.step })),
      meta.length > 0 && h('small', {}, metaLine(meta)),
      tagChips && d.tags.length > 0 && h('span', { class: 'task-tags' }, names(ctx.all.tags, d.tags).map((n) => h('span', { class: 'task-tag' }, n))),
    ], { variant: 'row', class: 'row-main', onclick: () => editTask(item) }),
    showPick && isOn('tasks.three') && !d.done && iconButton('tabler/star', t('lists.tasks.pick_aria', { title: d.title }), {
      class: 'task-pick', 'aria-pressed': String(picked), onclick: () => pickTask(item, d.today === addDays(day, 1) ? d.today : day).catch(fail),
    }),
    actions);
  return attachContextMenu(el, () => rowMenu({ ...item, kind: 'task' }, { anchor: el }), 'task');
}

// The list sections as cards. Done and archived hide behind one link at the end.
function phoneSections(parts, ctx, redraw, gridClass = 'task-card-list') {
  const cards = (list, opts) => h('div', { class: gridClass }, list.map((i) => taskCard(i, { ctx, ...(typeof opts === 'function' ? opts(i) : opts) })));
  const section = (s) => h('section', { class: 'task-section' },
    h('h2', {}, s.title, ' ', badge(String(s.list.length))),
    s.note && h('p', { class: 'note' }, s.note),
    s.list.length ? cards(s.list, s.opts) : s.empty && h('p', { class: 'empty' }, s.empty));
  const live = parts.filter((s) => s.id !== 'done' && s.id !== 'archived' && (s.list.length || s.empty));
  const done = parts.find((s) => s.id === 'done');
  const archived = parts.find((s) => s.id === 'archived');
  return [
    live.map(section),
    done && h('p', { class: 'task-done-link' }, plainLink(t('lists.tasks.done_link', { n: done.list.length }), { 'aria-expanded': String(showDone), onclick: () => { showDone = !showDone; redraw(); } })),
    showDone && [done, archived].filter(Boolean).map(section),
  ];
}

// ---- phone, Ribbon kit (design C3) ----

// Below 40rem in the Ribbon kit the list is: category chips, a summary pill that opens the Right now sheet, the Do this now
// lead, Today's three as three slots, then the sections as folds. Other kits keep design B above.
const C3_ICONS = { doing: 'tabler/player-play', soon: 'tabler/calendar-due', ready: 'tabler/circle-check', waiting: 'tabler/hourglass', stale: 'tabler/clock-pause' };
// Which C3 folds the owner has opened or closed, kept while the page is open.
const c3Folds = {};
// Tasks passed over with Not now, kept while the page is open.
const skipped = new Set();

// What the summary pill says: the place, the focus and Ready, for example "Home · Any focus · Ready".
function summaryText(p, ctx) {
  const where = names(ctx.all.places, p.places);
  return [
    where.length ? where.join(', ') : t('lists.tasks.phone.summary_anywhere'),
    t(`lists.tasks.phone.summary_focus_${p.focus || 'any'}`),
    p.readyOnly && t('lists.tasks.phone.summary_ready'),
  ].filter(Boolean).join(' · ');
}

// The Right now sheet: Focus I have now, Where I am, Ready only. It holds a draft until Show or Clear.
function openRightNow(p, ctx, base, set) {
  if (document.querySelector('dialog.fab-sheet')) return;
  let draft = { focus: p.focus, places: p.places, readyOnly: p.readyOnly };
  const dlg = h('dialog', { class: 'fab-sheet rn-sheet', 'aria-label': t('lists.tasks.phone.right_now') });
  const close = () => { if (dlg.open) dlg.close(); };
  const body = h('div', { class: 'fab-body rn-body' });
  const paint = () => {
    const now = { ...p, ...draft };
    const n = base.filter((i) => matches(i.data, now, ctx.byId)).length;
    const change = (patch) => { draft = { ...draft, ...patch }; paint(); };
    const row = (label, control) => h('div', { class: 'tf-phone-row', role: 'group', 'aria-label': label }, h('small', { class: 'tf-label' }, label), control);
    body.replaceChildren();
    put(body,
      row(t('lists.tasks.phone.focus_now'), focusSegment(now, change, { stack: true })),
      ctx.meta.places.length > 0 && row(t('lists.tasks.phone.where_now'), whereControl(ctx, now, change, { stack: true })),
      isOn('tasks.dependencies') && switchControl(t('lists.tasks.filter.ready_only'), { id: 'rn-ready', checked: draft.readyOnly, onchange: (on) => change({ readyOnly: !!on }) }),
      h('div', { class: 'rn-actions' },
        button(t('lists.tasks.phone.clear'), { onclick: () => { close(); set({ focus: '', places: [], readyOnly: false }); } }),
        button(t('lists.tasks.phone.show_n', { n }), { variant: 'primary', class: 'rn-show', onclick: () => { close(); set(draft); } })));
  };
  put(dlg, h('div', { class: 'fab-sheet-in' },
    h('div', { class: 'fab-head' }, h('h2', { class: 'rn-title' }, t('lists.tasks.phone.right_now')), iconButton('tabler/x', t('common.close'), { class: 'fab-close', onclick: close })),
    body));
  dlg.addEventListener('click', (ev) => { if (ev.target === dlg) close(); });
  dlg.addEventListener('close', () => dlg.remove());
  paint();
  document.body.append(dlg);
  dlg.showModal();
}

// The filters in C3: category chips, then the summary pill.
function c3Filters(p, ctx, base, redraw) {
  const set = (patch) => { savePrefs(patch); redraw(); };
  return h('div', { class: 'tasks-filters tf-c3' },
    ctx.meta.tags.length > 0 && h('div', { class: 'tf-scroll', role: 'group', 'aria-label': t('lists.tasks.filter.tags') }, categoryChips(ctx, p, set)),
    button([icon('tabler/adjustments-horizontal'), h('span', { class: 'tf-summary-text' }, summaryText(p, ctx)), icon('tabler/chevron-down')],
      { class: 'tf-summary', 'aria-label': t('lists.tasks.phone.summary_aria'), 'aria-haspopup': 'dialog', onclick: () => openRightNow(p, ctx, base, set) }),
    customFilterRows(p, set));
}

// The Do this now lead: the first doing task, else the first ready one, skipping any set aside with Not now.
function doNowLead(parts, ctx, redraw, day) {
  const pool = [...(parts.find((s) => s.id === 'doing')?.list || []), ...(parts.find((s) => s.id === 'ready')?.ready || [])];
  const task = pool.find((i) => !skipped.has(i.id)) || (pool.length ? (skipped.clear(), pool[0]) : null);
  if (!task) return null;
  const d = ctx.byId.get(task.id) || task.data;
  const late = d.due && d.due < day;
  const place = ctx.all.places.find((x) => x.id === d.places[0]);
  const meta = [
    d.est > 0 && { icon: 'tabler/clock', text: fmtDuration(d.est * ctx.pace) },
    place && { icon: placeIcon(place.id, ctx.all.places), text: place.name },
    d.created && { icon: 'tabler/calendar-plus', text: t('lists.tasks.phone.since', { when: relDay(d.created.slice(0, 10)) }) },
  ].filter(Boolean);
  const item = { ...task, data: d };
  const card = leadCard({
    icon: 'tabler/bolt', label: t('lists.tasks.phone.do_now'), pill: late ? t('lists.tasks.phone.overdue') : null,
    title: d.title, meta, solid: true, module: 'tasks',
    actions: [
      button(d.est > 0 ? t('lists.tasks.phone.start', { n: d.est }) : t('lists.tasks.phone.start_plain'), { variant: 'primary', class: 'do-now-start', onclick: () => setStatus(item, 'doing').catch(fail) }),
      h('div', { class: 'do-now-side' },
        tickBox({ checked: false, label: t('lists.shared.done_aria', { title: d.title }), onchange: () => toggleTask(item).catch(fail) }),
        iconButton('tabler/player-skip-forward', t('lists.tasks.phone.not_now'), { class: 'do-now-skip', onclick: () => { skipped.add(task.id); redraw(); } })),
    ],
  });
  if (late) card.querySelector('.xo-lead-pill')?.classList.add('overdue');
  card.classList.add('do-now');
  return card;
}

// Today's three as three slots: a picked task or a dashed Pick a task.
function threeSlots(parts, ctx) {
  const picked = (parts.find((s) => s.id === 'three')?.list || []).slice(0, 3);
  const slots = [0, 1, 2].map((n) => {
    const i = picked[n];
    if (!i) {
      return h('li', { class: 'slot empty' }, button([icon('tabler/star'), t('lists.tasks.phone.pick')],
        { class: 'slot-pick', onclick: () => { const f = document.getElementById('tasks-ready'); if (f) { f.open = true; f.scrollIntoView({ block: 'start' }); } } }));
    }
    const d = ctx.byId.get(i.id) || i.data;
    return h('li', { class: `slot${d.done ? ' done' : ''}` }, button(d.title, { variant: 'row', class: 'row-main', onclick: () => editTask({ ...i, data: d }) }));
  });
  return h('div', { class: 'three-block' }, h('p', { class: 'tasks-lead-label' }, t('lists.tasks.todays_three')), h('ol', { class: 'three-slots' }, slots));
}

function c3List(parts, ctx, redraw, day) {
  const folds = parts.filter((s) => s.id !== 'three' && s.id !== 'done' && s.id !== 'archived' && s.list.length);
  const done = parts.find((s) => s.id === 'done');
  const archived = parts.find((s) => s.id === 'archived');
  const cards = (s) => h('div', { class: 'task-card-list' }, s.list.map((i) => taskCard(i, { ctx, tagChips: true, ...(typeof s.opts === 'function' ? s.opts(i) : s.opts) })));
  const fold = (s, open) => disclosure(s.title, [s.note && h('p', { class: 'note' }, s.note), cards(s)], {
    id: `tasks-${s.id}`, open: s.id in c3Folds ? c3Folds[s.id] : open, icon: C3_ICONS[s.id] || 'tabler/list', count: s.list.length,
    onToggle: (o) => { c3Folds[s.id] = o; },
  });
  const empty = !folds.length && parts.find((s) => s.id === 'ready')?.empty;
  return h('div', { class: 'tasks-cards tasks-c3' },
    doNowLead(parts, ctx, redraw, day),
    isOn('tasks.three') && threeSlots(parts, ctx),
    folds.map((s) => fold(s, ['doing', 'soon', 'ready'].includes(s.id))),
    empty && h('p', { class: 'empty' }, empty),
    done && h('p', { class: 'task-done-link' }, plainLink(t('lists.tasks.done_link', { n: done.list.length }), { 'aria-expanded': String(showDone), onclick: () => { showDone = !showDone; redraw(); } })),
    showDone && [done, archived].filter(Boolean).map((s) => fold(s, true)));
}

// The New task sheet from the button at the foot: the quick add line and the full form.
function c3Fab() {
  fabSheet({
    label: t('lists.tasks.phone.fab'),
    icon: 'tabler/plus',
    tabs: [{ key: 'new', label: t('lists.tasks.phone.new_tab'), body: ({ close }) => h('div', { class: 'fab-choices' },
      quickAdd(t('lists.tasks.add_placeholder'), {}, 'task', { preview: true }),
      button([icon('tabler/forms'), t('lists.tasks.phone.details')], { variant: 'ghost', class: 'fab-choice', onclick: () => { close(); editTask(null); } })) }],
  });
}

// ---- categories and places ----

// Takes a removed category or place off every task that carries it.
async function stripLabel(key, id) {
  for (const i of allTasks()) {
    if (i.data[key].includes(id)) await store.save('task', i.id, { ...i.data, [key]: i.data[key].filter((x) => x !== id) });
  }
}

function manage() {
  let meta = taskMeta();
  const body = h('div', { class: 'tw:grid tw:gap-4' });
  const commit = async (next) => {
    meta = next;
    await saveMeta(meta);
    draw();
  };
  const block = (key, heading, addLabel) => {
    const rows = meta[key].map((x, i) => {
      const box = input({ type: 'text', value: x.name, 'aria-label': x.name, autocomplete: 'off' });
      box.addEventListener('change', () => {
        const name = box.value.trim();
        commit({ ...meta, [key]: meta[key].map((y) => (y.id === x.id ? { ...y, name: name || y.name } : y)) }).catch(fail);
      });
      const swap = (to) => {
        const list = [...meta[key]];
        [list[i], list[to]] = [list[to], list[i]];
        commit({ ...meta, [key]: list }).catch(fail);
      };
      const fallback = ({ tags: tagIcon, places: placeIcon, contexts: contextIcon, areas: areaIcon })[key](x.id);
      const pic = iconButton(x.icon || fallback, t('lists.tasks.manage_icon', { name: x.name }));
      pic.addEventListener('click', () => {
        openIconPicker(pic, {
          value: x.icon, def: fallback, title: t('lists.tasks.manage_icon', { name: x.name }),
          // Saves without a redraw so the popover stays open; a cleared pick removes the field.
          onpick: (v) => {
            const { icon: _old, ...rest } = x;
            meta = { ...meta, [key]: meta[key].map((y) => (y.id === x.id ? (v ? { ...rest, icon: v } : rest) : y)) };
            setIcon(pic, v || fallback);
            saveMeta(meta).catch(fail);
          },
        });
      });
      return h('li', { class: 'tw:flex tw:items-center tw:gap-2 tw:mt-2' }, pic, box,
        menu({
          label: t('lists.tasks.row_menu', { title: x.name }),
          items: [
            { label: t('lists.tasks.manage_up'), disabled: i === 0, run: () => swap(i - 1) },
            { label: t('lists.tasks.manage_down'), disabled: i === meta[key].length - 1, run: () => swap(i + 1) },
            {
              label: t('lists.tasks.manage_remove'),
              run: async () => {
                try {
                  await stripLabel(key, x.id);
                  await commit({ ...meta, [key]: meta[key].filter((y) => y.id !== x.id) });
                } catch (err) { fail(err); }
              },
            },
          ],
        }));
    });
    const add = input({ type: 'text', placeholder: t('lists.tasks.manage_new'), 'aria-label': addLabel, autocomplete: 'off' });
    const form = h('form', {
      class: 'tw:flex tw:items-center tw:gap-2 tw:mt-2',
      onsubmit: (e) => {
        e.preventDefault();
        const name = add.value.trim();
        if (name) commit({ ...meta, [key]: [...meta[key], { id: uid(), name }] }).catch(fail);
      },
    }, add, button(addLabel, { type: 'submit', class: 'small' }));
    const edit = button(t('settings.lookups.edit_list'), { variant: 'ghost', class: 'small' });
    edit.addEventListener('click', () => openLkpEditor(META_LISTS[key], edit, () => { meta = taskMeta(); draw(); }));
    return h('section', {}, h('div', { class: 'tw:flex tw:items-center tw:justify-between tw:gap-2' }, h('h3', {}, heading), edit), h('ul', { class: 'tw:m-0 tw:p-0 tw:list-none' }, rows), form);
  };
  const draw = () => body.replaceChildren(
    h('p', { class: 'note' }, t('lists.tasks.manage_note')),
    block('tags', t('lists.tasks.manage_tags'), t('lists.tasks.manage_add_tag')),
    block('places', t('lists.tasks.manage_places'), t('lists.tasks.manage_add_place')),
    block('contexts', t('lists.tasks.manage_contexts'), t('lists.tasks.manage_add_context')),
    block('areas', t('lists.tasks.manage_areas'), t('lists.tasks.manage_add_area')));
  draw();
  // A popover, not a modal dialog, so the icon picker (also a popover) can be used over it.
  openPopover({ title: t('lists.tasks.manage'), body });
}


// ---- keys ----

// The task the keys act on, and the address it was chosen at: a redraw refocuses it, a change of screen forgets it.
let focused = null;

const rowEls = (root) => [...root.querySelectorAll('[data-task-id]')];
const rowById = (root, id) => rowEls(root).find((el) => el.dataset.taskId === id);

function currentId(root) {
  const el = document.activeElement?.closest?.('[data-task-id]');
  return el && root.contains(el) ? el.dataset.taskId : focused?.id || '';
}

function focusRow(el) {
  if (!el) return;
  focused = { id: el.dataset.taskId, hash: location.hash };
  el.focus();
  el.scrollIntoView?.({ block: 'nearest' });
}

function stepFocus(root, dir) {
  const els = rowEls(root).filter((el) => el.offsetParent !== null);
  if (!els.length) return;
  const at = els.findIndex((el) => el.dataset.taskId === currentId(root));
  focusRow(els[at < 0 ? (dir > 0 ? 0 : els.length - 1) : Math.min(els.length - 1, Math.max(0, at + dir))]);
}

// Shortcuts for the Tasks page: the keys come from keymap.js. Returns true when the key was used.
function taskKeys(root, e) {
  const action = matchKey('tasks', e);
  if (!action) return false;
  if (action === 'tasks.new') {
    const box = root.querySelector('[data-focus="task"]');
    if (box) focusControl(box);
    return true;
  }
  if (action === 'tasks.next' || action === 'tasks.next_alt') { stepFocus(root, 1); return true; }
  if (action === 'tasks.prev' || action === 'tasks.prev_alt') { stepFocus(root, -1); return true; }
  const view = { 'tasks.view_list': 'list', 'tasks.view_board': 'board', 'tasks.view_table': 'table', 'tasks.view_projects': 'projects', 'tasks.view_inbox': 'inbox', 'tasks.view_waiting': 'waiting', 'tasks.view_someday': 'someday' }[action];
  if (view && !views().includes(view)) return false;
  if (view) { savePrefs({ view }); location.hash = `#/tasks/${view}`; return true; }
  if (action === 'tasks.edit_alt' && e.target.closest?.('button, a, summary, [role="button"]')) return false;
  const id = currentId(root);
  const item = id && allTasks().find((i) => i.id === id);
  if (!item) return false;
  const d = item.data;
  if (action === 'tasks.edit' || action === 'tasks.edit_alt') editTask(item);
  else if (action === 'tasks.done') toggleTask(item).catch(fail);
  else if (action === 'tasks.pick' && isOn('tasks.three')) pickTask(item).catch(fail);
  else if (action === 'tasks.priority') saveTask(item.id, { ...d, priority: PRIORITIES[(PRIORITIES.indexOf(d.priority) + 1) % PRIORITIES.length] }).catch(fail);
  else if (action === 'tasks.left' || action === 'tasks.right') {
    const to = STATUSES[STATUSES.indexOf(d.status) + (action === 'tasks.right' ? 1 : -1)];
    if (to) setStatus(item, to).catch(fail);
  } else return false;
  return true;
}

// ---- screen ----

function redrawIn(root, param) {
  const page = root.id === 'view';
  const y = page ? window.scrollY : root.scrollTop;
  const scroll = root.querySelector('.tf-scroll')?.scrollLeft || 0;
  root.replaceChildren();
  render(root, param);
  if (page) window.scrollTo(0, y); else root.scrollTop = y;
  const next = root.querySelector('.tf-scroll');
  if (next) next.scrollLeft = scroll;
}

/** Draws the Tasks screen. param is the view from the address (#/tasks/board); a widget keeps its own choice in root.dataset.tasksView. */
export function render(root, param) {
  const p = prefs();
  const page = root.id === 'view';
  const asked = (!page && root.dataset.tasksView) || param;
  const mode = views().includes(asked) ? asked : views().includes(p.view) ? p.view : 'list';
  const day = today();
  const ctx = gather();
  const redraw = () => redrawIn(root, param);
  const setView = (v) => {
    savePrefs({ view: v });
    if (page) { location.hash = `#/tasks/${v}`; return; }
    root.dataset.tasksView = v;
    redrawIn(root, param);
  };
  // What the view would show with no filters, then what the filters leave.
  const base = ctx.items.filter((i) => {
    if (i.data.archived) return false;
    if (mode === 'inbox') return false;
    if (mode === 'someday') return i.data.status !== 'done' && i.data.someday;
    if (p.deferred) return i.data.status !== 'done' && !i.data.someday && i.data.deferUntil > day;
    if (i.data.status !== 'done' && !isActionable(i.data, day)) return false;
    if (mode === 'waiting') return i.data.status !== 'done' && !!i.data.waiting?.who;
    if (mode === 'list') return i.data.status !== 'done' || i.data.today === day;
    if (mode === 'projects') return i.data.status !== 'done';
    return i.data.status !== 'done' || recentlyDone(i.data, day);
  });
  const visible = base.filter((i) => matches(i.data, p, ctx.byId));
  const hidden = base.length - visible.length;
  const phone = page && window.matchMedia(PHONE).matches;
  if (page) {
    dropFab();
    watchPhone(root, param, window.matchMedia(PHONE));
  }
  const c3 = phone && kit() === 'ribbon';
  const cards = mode === 'list' && (phone || p.listStyle === 'cards');
  const parts = cards ? listParts(visible, ctx, day) : null;
  const projectTree = mode === 'projects' ? projectsView(visible, ctx) : null;
  const body = projectTree ? projectTree.el : mode === 'inbox' ? inboxView() : mode === 'waiting' ? waitingView(visible, ctx, day) : mode === 'someday' ? somedayView(visible, ctx)
    : mode === 'board' ? boardView(visible, ctx) : mode === 'table' ? tableView(visible, ctx, redraw)
    : cards && c3 ? c3List(parts, ctx, redraw, day)
    : cards ? h('div', { class: 'tasks-cards' }, phoneSections(parts, ctx, redraw, phone ? 'task-card-list' : 'task-card-grid')) : h('div', { class: 'flow tasks-list' }, listView(visible, ctx, day));
  const wrapped = mode === 'list' ? body : h('div', { class: `tasks-${mode}` }, body);
  put(root,
    h('header', { class: 'page-head', 'data-tasks': '' }, h('h1', {}, screenName('tasks')),
      h('div', { class: 'actions' },
        views().length > 1 && segmented(t('lists.tasks.view_aria'), views().map((v) => [v, [icon(VIEW_ICONS[v]), h('span', { class: phone ? 'xo-sr' : null }, t(`lists.tasks.views.${v}`))]]), { value: mode, onchange: setView, ...(phone ? { bare: true, size: 'sm' } : {}) }),
        !phone && mode === 'list' && segmented(t('lists.tasks.style'), [['rows', t('lists.tasks.style_rows')], ['cards', t('lists.tasks.style_cards')]], { value: p.listStyle, onchange: (v) => { savePrefs({ listStyle: v }); redraw(); } }),
        menu({
          label: t('lists.tasks.screen_menu'),
          items: [
            page && { label: t('palette.open'), run: openPalette },
            { label: t('lists.tasks.manage'), run: manage },
          ].filter(Boolean),
        }),
        c3 && iconButton('tabler/search', t('palette.open'), { class: 'tasks-palette', onclick: openPalette }),
        !phone && foldAllButton(projectTree || root))),
    !c3 && quickAdd(t('lists.tasks.add_placeholder'), {}, 'task', { preview: true }),
    mode !== 'inbox' && (c3 ? c3Filters(p, ctx, base, redraw) : phone ? phoneFilters(p, ctx, redraw) : filterBar(p, ctx, redraw)),
    hidden > 0 && h('p', { class: 'note' }, t('lists.tasks.filter.hidden', { count: hidden })),
    wrapped);
  if (page && c3) c3Fab();
  if (page) {
    setScreenKeys((e) => taskKeys(root, e), 'tasks');
    if (focused && focused.hash !== location.hash) focused = null;
    const el = focused && document.activeElement === document.body && rowById(root, focused.id);
    if (el) el.focus({ preventScroll: true });
  }
}
