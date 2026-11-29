// The Tasks screen: a list, a To do / Doing / Done board or a table, with filters, a review of stale tasks
// and the categories and places dialog. The same module draws the page and the Tasks, Task board and
// Task table widgets. The chosen view and the filters are per browser, in localStorage `xo-tasks`.
import { customMeta, defs, valueText } from '../customfields.js';
import * as store from '../store.js';
import { editTask } from '../forms.js';
import { dropFab, fabSheet } from '../sheet.js';
import { chipSet, prioDot } from '../taskfields.js';
import { matchKey } from '../keymap.js';
import { isOn } from '../modules.js';
import { openPalette, setScreenKeys } from '../palette.js';
import { allTasks, pickTask, quickTask, saveMeta, saveTask, setStatus, taskMeta, toggleTask } from '../taskdata.js';
import { ENERGIES, PRIORITIES, STATUSES, compareTasks, isBlocked, isStale, pace, parseQuick } from '../tasks.js';
import { screenName } from '../names.js';
import { t, text } from '../text.js';
import { micButton } from '../voice.js';
import { icon } from '../icons.js';
import { ALL_ICON, focusIcon, placeIcon, tagIcon } from '../taskicons.js';
import { button, checkbox, chip, disclosure, field, focusControl, foldAllButton, input, menu, plainLink, segmented, tickBox, toggle as switchControl } from '../ui.js';
import { addDays, fmtDay, fmtDuration, h, openDialog, put, relDay, toast, today, uid } from '../util.js';

export const live = true;

const KEY = 'xo-tasks';
const VIEWS = ['list', 'board', 'table'];
const views = () => VIEWS.filter((v) => v === 'list' || isOn(`tasks.${v}`)); // the views whose function is on
const DEFAULT_PREFS = { view: 'list', tags: [], focus: '', places: [], readyOnly: false, custom: {} };
const FOCUS_OK = { low: ['', 'low'], medium: ['', 'low', 'medium'] };
const VIEW_ICONS = { list: 'tabler/list', board: 'tabler/layout-kanban', table: 'tabler/table' };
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
    custom: Object.fromEntries(Object.entries(saved.custom && typeof saved.custom === 'object' ? saved.custom : {}).map(([id, v]) => [id, list(v)]).filter(([, v]) => v.length)),
  };
}

function savePrefs(patch) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...prefs(), ...patch })); } catch { /* storage blocked */ }
}

const anyFilter = (p) => p.tags.length > 0 || p.focus !== '' || p.places.length > 0 || p.readyOnly || Object.keys(p.custom).length > 0;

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
  return { items, byId: new Map(items.map((i) => [i.id, i.data])), meta: taskMeta(), pace: pace(items.map((i) => i.data)).ratio };
}

const names = (list, ids) => ids.map((id) => list.find((x) => x.id === id)?.name).filter(Boolean);
const doneOn = (d) => (d.doneAt || '').slice(0, 10);
const recentlyDone = (d, day) => d.status === 'done' && doneOn(d) >= addDays(day, -BOARD_DAYS);
const byDoneDesc = (a, b) => (b.data.doneAt || '').localeCompare(a.data.doneAt || '');
const bySort = (a, b) => compareTasks(a.data, b.data);

// The meta parts (text or nodes) as one line, separated by commas.
const metaLine = (parts) => parts.flatMap((x, i) => (i ? [', ', x] : [x]));

// The small facts under a task title, shared by list rows and board cards.
function metaParts(d, ctx) {
  const day = today();
  const open = d.status !== 'done';
  const late = open && d.due && d.due < day;
  const parts = [];
  if (d.project) parts.push(d.project);
  if (d.due && open) parts.push(late ? t('lists.shared.overdue_since', { day: fmtDay(d.due) }) : t('lists.tasks.due', { when: relDay(d.due) }));
  if (d.est > 0 && open) parts.push(t('lists.shared.allow', { duration: fmtDuration(d.est * ctx.pace) }));
  const tag = ctx.meta.tags.find((x) => x.id === d.tags[0]);
  if (tag) parts.push(h('span', { class: 'meta-ico' }, icon(tagIcon(tag.id)), tag.name));
  const place = ctx.meta.places.find((x) => x.id === d.places[0]);
  if (place) parts.push(h('span', { class: 'meta-ico' }, icon(placeIcon(place.id)), place.name));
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
  return h('li', { class: `${d.done ? 'done' : ''}${late ? ' late' : ''}`, 'data-task-id': task.id, tabindex: '-1' },
    tickBox({ checked: d.done, label: t('lists.shared.done_aria', { title: d.title }), onchange: () => toggleTask(item).catch(fail) }),
    button([
      h('span', {}, prioDot(d.priority), d.title),
      !d.done && d.step && h('small', {}, t('lists.shared.start_with', { step: d.step })),
      meta.length > 0 && h('small', {}, metaLine(meta)),
    ], { variant: 'row', class: 'row-main', onclick: () => editTask(item) }),
    showPick && isOn('tasks.three') && !d.done && pickChip(item, d),
    actions,
    h('span', { class: 'row-go', 'aria-hidden': 'true', onclick: () => editTask(item) }, icon('tabler/chevron-right', 'link-row-go')));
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
  const base = ctx.items.filter((i) => !i.data.archived && (i.data.status !== 'done' || i.data.today === day));
  return listView(base, ctx, day);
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
  return h('article', { class: 'tw:border tw:border-line tw:rounded-xo tw:bg-surface tw:p-2', draggable: 'true', 'data-task-id': item.id, tabindex: '-1' },
    button([prioDot(d.priority), d.title], { variant: 'row', class: 'row-main', onclick: () => editTask(item) }),
    meta.length > 0 && h('small', {}, metaLine(meta)),
    h('div', { class: 'tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:mt-2' },
      d.status !== 'done' && pickChip(item, d),
      menu({
        label: t('lists.tasks.row_menu', { title: d.title }),
        class: 'tw:ml-auto',
        items: moves.map(([key, to]) => ({ label: t(`lists.tasks.move.${key}`), run: () => setStatus(item, to).catch(fail) })),
      })));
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
  tags: (d, ctx) => names(ctx.meta.tags, d.tags).join(' ').toLowerCase(),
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
    const tags = names(ctx.meta.tags, d.tags).join(', ');
    return h('tr', { 'data-task-id': item.id, tabindex: '-1' },
      h('td', {}, tickBox({ checked: d.done, label: t('lists.shared.done_aria', { title: d.title }), onchange: () => toggleTask(item).catch(fail) })),
      h('td', { title: d.title }, button([prioDot(d.priority), d.title], { variant: 'row', class: 'row-main', onclick: () => editTask(item) })),
      h('td', {}, priorities[d.priority]),
      h('td', {}, t(`lists.tasks.columns.${d.status}`)),
      h('td', {}, d.due ? relDay(d.due) : ''),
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

const withIcon = (name, label) => [icon(name), h('span', {}, label)];

/** The Categories chips: All, then each category with its icon and open-task count. Multi-select. */
export function categoryChips(ctx, p, set) {
  const { all, counts } = categoryCounts(ctx, p);
  const count = (n) => h('span', { class: 'tf-count' }, String(n));
  return h('div', { class: 'chips' },
    chip([icon(ALL_ICON), h('span', {}, t('lists.tasks.filter.all')), count(all)], { pressed: p.tags.length === 0, onclick: () => set({ tags: [] }) }),
    ctx.meta.tags.map((x) => chip([icon(tagIcon(x.id)), h('span', {}, x.name), count(counts[x.id] || 0)],
      { pressed: p.tags.includes(x.id), onclick: () => set({ tags: flip(p.tags, x.id) }) })));
}

/** The Focus segmented control: Any, Low, Some, Full, each with a battery icon. */
export function focusSegment(p, set) {
  return segmented(t('lists.tasks.filter.focus'), FOCUS_OPTIONS.map(([v, k]) => [v, withIcon(focusIcon(v), t(`lists.tasks.filter.focus_${k}`))]),
    { value: p.focus, bare: true, size: 'sm', onchange: (v) => set({ focus: v }) });
}

/** The Where control: Anywhere plus each place as a segmented row, or multi-select chips past five places. */
export function whereControl(ctx, p, set) {
  const places = ctx.meta.places;
  if (places.length > WHERE_MAX) {
    return h('div', { class: 'chips' }, places.map((x) => chip(withIcon(placeIcon(x.id), x.name),
      { pressed: p.places.includes(x.id), onclick: () => set({ places: flip(p.places, x.id) }) })));
  }
  return segmented(t('lists.tasks.filter.places'), [['', withIcon('tabler/map-pin', t('lists.tasks.filter.anywhere'))], ...places.map((x) => [x.id, withIcon(placeIcon(x.id), x.name)])],
    { value: p.places[0] || '', bare: true, size: 'sm', onchange: (v) => set({ places: v ? [v] : [] }) });
}

function filterBar(p, ctx, redraw) {
  const set = (patch) => { savePrefs(patch); redraw(); };
  const group = (label, control, cls = '') => h('div', { class: `tf-group ${cls}`.trim(), role: 'group', 'aria-label': label }, h('small', { class: 'tf-label' }, label), control);
  const customFilters = defs('task').filter((d) => d.show !== false && (d.type === 'choice' || d.type === 'yesno'));
  const ready = isOn('tasks.dependencies') && switchControl(t('lists.tasks.filter.ready_only'), { id: 'tf-ready', checked: p.readyOnly, onchange: (on) => set({ readyOnly: !!on }) });
  return h('div', { class: 'tasks-filters' },
    h('div', { class: 'task-filters' },
      ctx.meta.tags.length > 0 && group(t('lists.tasks.filter.tags'), categoryChips(ctx, p, set), 'tf-cats'),
      group(t('lists.tasks.filter.focus'), focusSegment(p, set)),
      ctx.meta.places.length > 0 && group(t('lists.tasks.filter.places'), whereControl(ctx, p, set)),
      h('div', { class: 'tf-end' }, ready, anyFilter(p) && plainLink(t('lists.tasks.filter.clear'), { onclick: () => set({ tags: [], focus: '', places: [], readyOnly: false, custom: {} }) }))),
    customFilters.length > 0 && h('div', { class: 'tw:grid tw:gap-2 tw:mt-2' }, customFilters.map((def) => h('div', { role: 'group', 'aria-label': def.name, class: 'tw:flex tw:flex-wrap tw:items-center tw:gap-2' },
      h('small', { class: 'tw:text-muted' }, def.name),
      h('div', { class: 'chips' }, (def.type === 'yesno' ? [['yes', t('fields.yes')], ['no', t('fields.no')]] : (def.options || []).map((o) => [o, o])).map(([value, label]) => {
        const chosen = p.custom[def.id] || [];
        return chip(label, { pressed: chosen.includes(value), onclick: () => set({ custom: { ...p.custom, [def.id]: flip(chosen, value) } }) });
      }))))));
}

// ---- phone (pattern C) ----

// Below 40rem the page is: a view switch, one ribbon of filter chips, the task to do now as the lead card,
// the sections folded up (the first open) and a round Add button whose sheet has Category and Right now tabs.
// The Tasks, Task board and Task table widgets and the desktop page keep the layout above.
const PHONE = '(max-width: 39.99rem)';
const folds = {};
let watching = null;
// The new-task sheet's draft: kept across tab switches and redraws, cleared once the task is added.
const fresh = () => ({ title: '', tags: [], energy: '', places: [], est: '' });
let draft = fresh();

function watchPhone(root, param, mq) {
  if (watching) watching.mq.removeEventListener('change', watching.fn);
  const fn = () => { if (root.isConnected && root.querySelector('[data-tasks]')) { root.replaceChildren(); render(root, param); } };
  mq.addEventListener('change', fn);
  watching = { mq, fn };
}

/** Takes the FAB and the size watcher away when the screen goes. */
export function leave() {
  dropFab();
  if (watching) watching.mq.removeEventListener('change', watching.fn);
  watching = null;
}

function filterRibbon(p, ctx, redraw) {
  const set = (patch) => { savePrefs(patch); redraw(); };
  const toggle = (list, id) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const sep = (label) => h('small', { class: 'ribbon-sep' }, label);
  const customFilters = defs('task').filter((d) => d.show !== false && (d.type === 'choice' || d.type === 'yesno'));
  return h('nav', { class: 'ribbon', 'aria-label': t('lists.tasks.phone.ribbon') },
    ctx.meta.tags.length > 0 && [sep(t('lists.tasks.filter.tags')), ctx.meta.tags.map((x) =>
      chip(x.name, { pressed: p.tags.includes(x.id), onclick: () => set({ tags: toggle(p.tags, x.id) }) }))],
    sep(t('lists.tasks.filter.focus_ribbon')),
    ['low', 'medium', 'high'].map((v) => chip(t(`lists.tasks.filter.focus_${v}`), { pressed: p.focus === v, onclick: () => set({ focus: p.focus === v ? '' : v }) })),
    ctx.meta.places.length > 0 && [sep(t('lists.tasks.filter.places_ribbon')), ctx.meta.places.map((x) =>
      chip(x.name, { pressed: p.places.includes(x.id), onclick: () => set({ places: toggle(p.places, x.id) }) }))],
    customFilters.map((def) => [sep(def.name), (def.type === 'yesno' ? [['yes', t('fields.yes')], ['no', t('fields.no')]] : (def.options || []).map((o) => [o, o])).map(([value, label]) => {
      const chosen = p.custom[def.id] || [];
      return chip(label, { pressed: chosen.includes(value), onclick: () => set({ custom: { ...p.custom, [def.id]: toggle(chosen, value) } }) });
    })]),
    isOn('tasks.dependencies') && chip(t('lists.tasks.filter.ready_only'), { pressed: p.readyOnly, onclick: () => set({ readyOnly: !p.readyOnly }) }),
    anyFilter(p) && chip(t('lists.tasks.filter.clear'), { onclick: () => set({ tags: [], focus: '', places: [], readyOnly: false, custom: {} }) }));
}

/** The task to do now: the first of Today's three that is open, else the top ready task. */
function pickLead(parts) {
  const three = parts.find((s) => s.id === 'three');
  const inThree = three?.list.find((i) => i.data.status !== 'done');
  if (inThree) return inThree;
  const doing = parts.find((s) => s.id === 'doing')?.list[0];
  return doing || parts.find((s) => s.id === 'ready')?.ready[0] || null;
}

function leadCard(item, ctx) {
  const d = item.data;
  const picked = d.today === today();
  const meta = metaParts(d, ctx);
  const action = d.status === 'todo' && (picked || !isOn('tasks.three'))
    ? button(t('lists.tasks.move.start'), { variant: 'primary', class: 'small pill', onclick: () => setStatus(item, 'doing').catch(fail) })
    : d.status === 'todo' ? pickChip(item, d) : null;
  return h('section', { class: 'tasks-lead', 'aria-label': t('lists.tasks.phone.lead'), 'data-task-id': item.id, tabindex: '-1' },
    h('p', { class: 'tasks-lead-label' }, t('lists.tasks.phone.lead')),
    h('div', { class: 'tasks-lead-row' },
      tickBox({ checked: d.done, label: t('lists.shared.done_aria', { title: d.title }), onchange: () => toggleTask(item).catch(fail) }),
      button([
        h('span', {}, d.title),
        d.step && h('small', {}, t('lists.shared.start_with', { step: d.step })),
        meta.length > 0 && h('small', {}, metaLine(meta)),
      ], { variant: 'row', class: 'row-main', onclick: () => editTask(item) }),
      action));
}

function fold(id, title, body, first, badge) {
  const el = disclosure(title, body, {
    id: `tasks-fold-${id}`, badge: badge == null ? null : h('span', { class: 'meta' }, String(badge)),
    open: id in folds ? folds[id] : first, onToggle: (o) => { folds[id] = o; },
  });
  el.classList.add('tasks-fold');
  return el;
}

function listFolds(parts, ctx, lead) {
  const rows = rowsFor(ctx);
  const shown = parts.map((s) => ({ ...s, list: s.list.filter((i) => i !== lead) })).filter((s) => s.list.length || s.id === 'three');
  return shown.map((s, n) => fold(`list-${s.id}`, s.title,
    [s.note && h('p', { class: 'note' }, s.note), s.list.length ? rows(s.list, s.opts) : h('p', { class: 'empty' }, s.empty)], n === 0, s.list.length));
}

function boardFolds(visible, ctx) {
  const day = today();
  return STATUSES.map((status, n) => {
    let mine = visible.filter((i) => i.data.status === status && (status !== 'done' || recentlyDone(i.data, day)));
    mine = status === 'done' ? mine.sort(byDoneDesc).slice(0, BOARD_DONE_MAX) : mine.sort(bySort);
    return fold(`board-${status}`, t(`lists.tasks.columns.${status}`),
      mine.length ? h('div', { class: 'tw:grid tw:gap-2', 'data-status': status }, mine.map((i) => card(i, ctx))) : h('p', { class: 'empty' }, t('lists.tasks.column_empty')),
      n === 0, mine.length);
  });
}

// The New task sheet. Both tabs read and write the same draft and add through quickTask().
function addTaskBody({ close }, tab) {
  const meta = taskMeta();
  const labelled = (list) => list.map((x) => [x.id, x.name]);
  const box = input({ type: 'text', value: draft.title, placeholder: t('lists.tasks.phone.title_placeholder'), 'aria-label': t('lists.tasks.phone.title_label'), autocomplete: 'off', 'data-focus': 'task' });
  box.addEventListener('input', () => { draft.title = box.value; });
  const groups = tab === 'category'
    ? [[t('lists.tasks.filter.tags'), meta.tags.length ? chipSet(labelled(meta.tags), draft.tags, { multi: true, onchange: (v) => { draft.tags = v; } }).node : h('p', { class: 'empty' }, t('lists.tasks.phone.no_categories'))]]
    : [
      [t('forms.task.labels.energy'), chipSet(Object.entries(text('forms.task.energies')), draft.energy, { onchange: (v) => { draft.energy = v; } }).node],
      meta.places.length > 0 && [t('forms.task.labels.places'), chipSet(labelled(meta.places), draft.places, { multi: true, onchange: (v) => { draft.places = v; } }).node],
      [t('forms.task.labels.est'), chipSet(Object.entries(text('lists.tasks.phone.est_options')), draft.est, { onchange: (v) => { draft.est = v; } }).node],
    ].filter(Boolean);
  const form = h('form', {
    class: 'tasks-sheet',
    'data-tab': tab,
    onsubmit: async (e) => {
      e.preventDefault();
      if (!draft.title.trim()) { focusControl(box); return; }
      const extra = {};
      const parsed = parseQuick(draft.title, { today: today(), tags: meta.tags, places: meta.places });
      if (draft.tags.length) extra.tags = [...new Set([...parsed.tags, ...draft.tags])];
      if (draft.places.length) extra.places = [...new Set([...parsed.places, ...draft.places])];
      if (draft.energy) extra.energy = draft.energy;
      if (Number(draft.est) > 0) extra.est = Number(draft.est);
      try {
        await quickTask(draft.title, extra);
        draft = fresh();
        close();
      } catch (err) { fail(err); }
    },
  }, field(t('lists.tasks.phone.title_label'), box),
  groups.map(([label, node]) => h('div', { role: 'group', 'aria-label': label }, h('small', { class: 'tw:text-muted' }, label), node)),
  button(t('lists.tasks.phone.add_task'), { variant: 'primary', type: 'submit' }));
  return form;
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
      return h('li', { class: 'tw:flex tw:items-center tw:gap-2 tw:mt-2' }, box,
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
    return h('section', {}, h('h3', {}, heading), h('ul', { class: 'tw:m-0 tw:p-0 tw:list-none' }, rows), form);
  };
  const draw = () => body.replaceChildren(
    h('p', { class: 'note' }, t('lists.tasks.manage_note')),
    block('tags', t('lists.tasks.manage_tags'), t('lists.tasks.manage_add_tag')),
    block('places', t('lists.tasks.manage_places'), t('lists.tasks.manage_add_place')));
  draw();
  openDialog(t('lists.tasks.manage'), body);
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
    if (box) focusControl(box); else document.querySelector('.fab[data-fab]')?.click();
    return true;
  }
  if (action === 'tasks.next' || action === 'tasks.next_alt') { stepFocus(root, 1); return true; }
  if (action === 'tasks.prev' || action === 'tasks.prev_alt') { stepFocus(root, -1); return true; }
  const view = { 'tasks.view_list': 'list', 'tasks.view_board': 'board', 'tasks.view_table': 'table' }[action];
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
  const ribbon = root.querySelector('.ribbon')?.scrollLeft || 0;
  root.replaceChildren();
  render(root, param);
  if (page) window.scrollTo(0, y); else root.scrollTop = y;
  const next = root.querySelector('.ribbon');
  if (next) next.scrollLeft = ribbon;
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
    if (mode === 'list') return i.data.status !== 'done' || i.data.today === day;
    return i.data.status !== 'done' || recentlyDone(i.data, day);
  });
  const visible = base.filter((i) => matches(i.data, p, ctx.byId));
  const hidden = base.length - visible.length;
  const phone = page && window.matchMedia(PHONE).matches;
  if (page) {
    dropFab();
    watchPhone(root, param, window.matchMedia(PHONE));
  }
  const parts = phone ? listParts(ctx.items.filter((i) => !i.data.archived && (i.data.status !== 'done' || i.data.today === day)).filter((i) => matches(i.data, p, ctx.byId)), ctx, day) : null;
  const lead = phone ? pickLead(parts) : null;
  const body = phone
    ? mode === 'board' ? boardFolds(visible, ctx) : mode === 'table' ? tableView(visible, ctx, redraw) : listFolds(parts, ctx, lead)
    : mode === 'board' ? boardView(visible, ctx) : mode === 'table' ? tableView(visible, ctx, redraw) : h('div', { class: 'flow tasks-list' }, listView(visible, ctx, day));
  const wrapped = mode === 'list' ? body : h('div', { class: `tasks-${mode}` }, body);
  put(root,
    h('header', { class: 'page-head', 'data-tasks': '' }, h('h1', {}, screenName('tasks')),
      h('div', { class: 'actions' },
        views().length > 1 && segmented(t('lists.tasks.view_aria'), views().map((v) => [v, [icon(VIEW_ICONS[v]), h('span', {}, t(`lists.tasks.views.${v}`))]]), { value: mode, onchange: setView }),
        menu({
          label: t('lists.tasks.screen_menu'),
          items: [
            page && { label: t('palette.open'), run: openPalette },
            { label: t('lists.tasks.manage'), run: manage },
          ].filter(Boolean),
        }),
        foldAllButton(root))),
    phone ? filterRibbon(p, ctx, redraw) : quickAdd(t('lists.tasks.add_placeholder'), {}, 'task', { preview: true }),
    phone ? (lead ? leadCard(lead, ctx) : h('p', { class: 'empty' }, t('lists.tasks.none_open'))) : filterBar(p, ctx, redraw),
    hidden > 0 && h('p', { class: 'note' }, t('lists.tasks.filter.hidden', { count: hidden })),
    wrapped);
  if (phone) {
    fabSheet({
      label: t('lists.tasks.phone.fab'),
      icon: 'tabler/plus',
      tabs: [
        { key: 'category', label: t('lists.tasks.phone.category_tab'), body: (api) => addTaskBody(api, 'category') },
        { key: 'now', label: t('lists.tasks.phone.now_tab'), body: (api) => addTaskBody(api, 'now') },
      ],
    });
  }
  if (page) {
    setScreenKeys((e) => taskKeys(root, e), 'tasks');
    if (focused && focused.hash !== location.hash) focused = null;
    const el = focused && document.activeElement === document.body && rowById(root, focused.id);
    if (el) el.focus({ preventScroll: true });
  }
}
