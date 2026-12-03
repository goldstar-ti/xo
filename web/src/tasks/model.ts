// The Tasks screen's pure logic for XOR, ported from static/js/views/tasks.js: preferences, filters, the list's
// sections, Board order and table state.
import { useState } from 'react';
import type { RuleGroupType } from 'react-querybuilder';
import { addDays, fmtDay, fmtDuration, relDay, toDate, today } from '/js/core.js';
import { isOn } from '/js/modules.js';
import * as store from '/js/store.js';
import { fmtWith } from '/js/strftime.js';
import { compareTasks, isActionable, isBlocked, isStale, pace } from '/js/tasks.js';
import { placeIcon, tagIcon } from '/js/taskicons.js';
import { t } from '../xo/text';
import { ruleFilter } from './rules';
import { allTasks, taskMeta, taskMetaAll, type MetaRow, type Task, type TaskMeta } from './actions';
import { customMeta, taskDefs } from './custom';

/** The seven views of the Tasks screen. */
export type TaskView = 'list' | 'board' | 'table' | 'projects' | 'inbox' | 'waiting' | 'someday';
export const VIEWS: TaskView[] = ['list', 'board', 'table', 'projects', 'inbox', 'waiting', 'someday'];
export const VIEW_ICONS: Record<TaskView, string> = {
  list: 'tabler/list',
  board: 'tabler/layout-kanban',
  table: 'tabler/table',
  projects: 'tabler/folders',
  inbox: 'tabler/inbox',
  waiting: 'tabler/hourglass',
  someday: 'tabler/moon',
};
/** The views whose function is on (board and table can be switched off). */
export const viewsOn = (): TaskView[] =>
  VIEWS.filter((v) => (v !== 'board' && v !== 'table') || isOn(`tasks.${v}`));
/** The hash that opens a task for editing. */
export const editHash = (id: string) => `#/tasks/edit/${id}`;

/** The table's columns, sort and grouping, as kept in preferences and saved views. */
export interface TableState {
  hidden: string[];
  sizing: Record<string, number>;
  sorting: { id: string; desc: boolean }[];
  grouping: string[];
  viewId: string;
}
export const DEFAULT_TABLE: TableState = { hidden: [], sizing: {}, sorting: [], grouping: [], viewId: '' };

/** The filters, shared by every view. */
export interface Filters {
  tags: string[];
  focus: '' | 'low' | 'medium' | 'high';
  places: string[];
  readyOnly: boolean;
  deferred: boolean;
  custom: Record<string, string[]>;
  rule: RuleGroupType | null;
}
export interface TaskPrefs extends Filters {
  view: TaskView;
  listStyle: 'rows' | 'cards';
  table: TableState;
}
export const EMPTY_FILTERS: Filters = {
  tags: [],
  focus: '',
  places: [],
  readyOnly: false,
  deferred: false,
  custom: {},
  rule: null,
};
export const PREFS_KEY = 'xo-tasks-r';

const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);

/** The saved choices, starting from the current app's on the first visit. */
export function readPrefs(): TaskPrefs {
  let saved: any = null;
  try {
    saved = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null');
  } catch {
    saved = null;
  }
  // First visit: start from the current app's choices.
  if (!saved || typeof saved !== 'object') {
    try {
      saved = JSON.parse(localStorage.getItem('xo-tasks') || '{}') || {};
    } catch {
      saved = {};
    }
  }
  const tb = saved.table && typeof saved.table === 'object' ? saved.table : {};
  return {
    view: VIEWS.includes(saved.view) ? saved.view : 'list',
    tags: list(saved.tags),
    focus: ['low', 'medium', 'high'].includes(saved.focus) ? saved.focus : '',
    places: list(saved.places),
    readyOnly: !!saved.readyOnly,
    deferred: !!saved.deferred,
    listStyle: saved.listStyle === 'cards' ? 'cards' : 'rows',
    custom: Object.fromEntries(
      Object.entries(saved.custom && typeof saved.custom === 'object' ? saved.custom : {})
        .map(([id, v]) => [id, list(v)] as const)
        .filter(([, v]) => v.length),
    ),
    rule: saved.rule && typeof saved.rule === 'object' && Array.isArray(saved.rule.rules) ? saved.rule : null,
    table: {
      hidden: list(tb.hidden),
      sizing: tb.sizing && typeof tb.sizing === 'object' ? tb.sizing : {},
      sorting: Array.isArray(tb.sorting)
        ? tb.sorting
            .filter((s: any) => s && typeof s.id === 'string')
            .map((s: any) => ({ id: s.id, desc: !!s.desc }))
        : [],
      grouping: list(tb.grouping).slice(0, 1),
      viewId: typeof tb.viewId === 'string' ? tb.viewId : '',
    },
  };
}

/** Saves a change to the choices and returns the whole set. */
export function writePrefs(patch: Partial<TaskPrefs>): TaskPrefs {
  const next = { ...readPrefs(), ...patch };
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    /* storage blocked */
  }
  return next;
}

/** The choices as state: the value, and a setter that merges a patch and saves it. */
export function usePrefs(): [TaskPrefs, (patch: Partial<TaskPrefs>) => void] {
  const [p, setP] = useState(readPrefs);
  return [p, (patch) => setP(writePrefs(patch))];
}

export const filtersOf = (p: Filters): Filters => ({
  tags: p.tags,
  focus: p.focus,
  places: p.places,
  readyOnly: p.readyOnly,
  deferred: p.deferred,
  custom: p.custom,
  rule: p.rule,
});
export const anyFilter = (p: Filters) =>
  p.tags.length > 0 ||
  p.focus !== '' ||
  p.places.length > 0 ||
  p.readyOnly ||
  p.deferred ||
  Object.keys(p.custom).length > 0 ||
  !!p.rule?.rules.length;

/** Everything a draw needs, read once. */
export interface Ctx {
  items: Task[];
  byId: Map<string, any>;
  meta: TaskMeta;
  all: TaskMeta;
  pace: number;
  ruleFn: ((d: any) => boolean) | null;
}

/** Reads the tasks, lookups and learnt pace once. The rules in the filters become a test. */
export function gather(p: Filters): Ctx {
  const items = allTasks();
  return {
    items,
    byId: new Map(items.map((i) => [i.id, i.data])),
    meta: taskMeta(),
    all: taskMetaAll(),
    pace: pace(items.map((i) => i.data)).ratio,
    ruleFn: ruleFilter(p.rule),
  };
}

const FOCUS_OK: Record<string, string[]> = { low: ['', 'low'], medium: ['', 'low', 'medium'] };

/** True when a task passes every filter. */
export function matches(d: any, p: Filters, ctx: Ctx): boolean {
  if (p.tags.length && !d.tags.some((x: string) => p.tags.includes(x))) return false;
  const ok = FOCUS_OK[p.focus];
  if (ok && !ok.includes(d.energy)) return false;
  if (p.places.length && d.places.length && !d.places.some((x: string) => p.places.includes(x))) return false;
  if (p.readyOnly && isOn('tasks.dependencies') && isBlocked(d, ctx.byId)) return false;
  for (const [id, chosen] of Object.entries(p.custom)) {
    const def = taskDefs().find((x) => x.id === id);
    if (!def) continue;
    const v = d.custom?.[id];
    if (!chosen.includes(def.type === 'yesno' ? (v === true ? 'yes' : 'no') : (v ?? ''))) return false;
  }
  if (ctx.ruleFn && !ctx.ruleFn(d)) return false;
  return true;
}

export const dueWith = (day: string, fallback: (d: string) => string) =>
  fmtWith((window as any).XOLook?.prefs?.dateLines?.due || '', toDate(day), () => fallback(day));
export const recentlyDone = (d: any, day: string) =>
  d.status === 'done' && (d.doneAt || '').slice(0, 10) >= addDays(day, -14);
export const bySort = (a: Task, b: Task) => compareTasks(a.data, b.data);
export const byDoneDesc = (a: Task, b: Task) => String(b.data.doneAt || '').localeCompare(String(a.data.doneAt || ''));
export const names = (rows: MetaRow[], ids: string[]) =>
  ids.map((id) => rows.find((x) => x.id === id)?.name).filter(Boolean) as string[];

/** What the view would show with no filters, then what the filters leave is matches() over this. */
export function baseFor(mode: TaskView, p: Filters, ctx: Ctx, day: string): Task[] {
  return ctx.items.filter((i) => {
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
}

const DONE_MAX = 20;
const BOARD_DONE_MAX = 30;

/** One section of the list. A fold is a details block (stale, done, archived). */
export interface Part {
  id: 'three' | 'doing' | 'soon' | 'ready' | 'waiting' | 'stale' | 'done' | 'archived';
  title: string;
  list: Task[];
  empty?: string | null;
  fold?: boolean;
  note?: string;
  ready?: Task[];
}

/** The list's sections as data. */
export function listParts(visible: Task[], ctx: Ctx, day: string): Part[] {
  const staleDays = Number(store.settings().staleDays) || 0;
  const open = visible.filter((i) => i.data.status !== 'done');
  const picked = visible.filter((i) => i.data.today === day).sort(bySort);
  const afterPicked = open.filter((i) => i.data.today !== day);
  const stale = isOn('tasks.stale')
    ? afterPicked.filter((i) => isStale(i.data, { today: day, staleDays }))
    : [];
  const doing = afterPicked.filter((i) => i.data.status === 'doing' && !stale.includes(i)).sort(bySort);
  const todo = afterPicked.filter((i) => i.data.status === 'todo' && !stale.includes(i));
  const waiting = isOn('tasks.dependencies') ? todo.filter((i) => isBlocked(i.data, ctx.byId)).sort(bySort) : [];
  const ready = todo.filter((i) => !waiting.includes(i));
  const soon = ready.filter((i) => i.data.due && i.data.due <= addDays(day, 7)).sort(bySort);
  const other = ready.filter((i) => !soon.includes(i)).sort(bySort);
  // Done and Archived ignore the filters.
  const done = ctx.items
    .filter((i) => i.data.status === 'done' && !i.data.archived && i.data.today !== day)
    .sort(byDoneDesc)
    .slice(0, DONE_MAX);
  const archived = ctx.items
    .filter((i) => i.data.archived)
    .sort((a, b) => String(b.data.archived).localeCompare(String(a.data.archived)));
  const parts: (Part | false)[] = [
    isOn('tasks.three') && {
      id: 'three',
      title: t('lists.tasks.todays_three'),
      list: picked,
      empty: t('lists.tasks.pick_empty'),
    },
    doing.length > 0 && { id: 'doing', title: t('lists.tasks.doing_heading'), list: doing },
    soon.length > 0 && { id: 'soon', title: t('lists.tasks.due_week'), list: soon },
    {
      id: 'ready',
      title: t('lists.tasks.ready'),
      list: other,
      empty: open.length || picked.length ? null : t('lists.tasks.none_open'),
      ready: [...soon, ...other].sort(bySort),
    },
    waiting.length > 0 && { id: 'waiting', title: t('lists.tasks.waiting_heading'), list: waiting },
    stale.length > 0 && {
      id: 'stale',
      fold: true,
      title: t('lists.tasks.review', { count: stale.length }),
      note: t('lists.tasks.review_note', { days: staleDays }),
      list: stale.sort(bySort),
    },
    done.length > 0 && { id: 'done', fold: true, title: t('lists.tasks.done', { count: done.length }), list: done },
    archived.length > 0 && {
      id: 'archived',
      fold: true,
      title: t('lists.tasks.archived', { count: archived.length }),
      list: archived,
    },
  ];
  return parts.filter(Boolean) as Part[];
}

/** Open tasks that match every filter except the categories, counted per category id (All is the total). */
export function categoryCounts(ctx: Ctx, p: Filters): { all: number; counts: Record<string, number> } {
  const counts: Record<string, number> = {};
  let all = 0;
  for (const { data: d } of ctx.items) {
    if (d.archived || d.status === 'done' || !matches(d, { ...p, tags: [] }, ctx)) continue;
    all += 1;
    for (const id of d.tags) counts[id] = (counts[id] || 0) + 1;
  }
  return { all, counts };
}

/** One small fact under a task title, with an icon for categories and places. */
export interface MetaPart {
  text: string;
  icon?: string;
}

/** The small facts under a task title, shared by list rows and board cards. */
export function metaParts(d: any, ctx: Ctx): MetaPart[] {
  const day = today();
  const open = d.status !== 'done';
  const late = open && d.due && d.due < day;
  const parts: MetaPart[] = [];
  if (d.project) parts.push({ text: d.project });
  if (d.due && open) {
    parts.push({
      text: late
        ? t('lists.shared.overdue_since', { day: dueWith(d.due, fmtDay) })
        : t('lists.tasks.due', { when: dueWith(d.due, relDay) }),
    });
  }
  if (d.est > 0 && open) parts.push({ text: t('lists.shared.allow', { duration: fmtDuration(d.est * ctx.pace) }) });
  const tag = ctx.all.tags.find((x) => x.id === d.tags[0]);
  if (tag) parts.push({ text: tag.name, icon: tagIcon(tag.id, ctx.all.tags) });
  const place = ctx.all.places.find((x) => x.id === d.places[0]);
  if (place) parts.push({ text: place.name, icon: placeIcon(place.id, ctx.all.places) });
  if (d.notes) parts.push({ text: t('lists.tasks.has_notes') });
  if (d.subtasks.length && isOn('tasks.subtasks')) {
    parts.push({
      text: t('lists.tasks.subtasks', {
        done: d.subtasks.filter((s: any) => s.done).length,
        total: d.subtasks.length,
      }),
    });
  }
  const waiting = (isOn('tasks.dependencies') ? d.blockedBy : [])
    .map((id: string) => ctx.byId.get(id))
    .filter((o: any) => o && o.status !== 'done')
    .map((o: any) => o.title);
  if (waiting.length) parts.push({ text: t('lists.tasks.waiting', { titles: waiting.join(', ') }) });
  for (const text of customMeta(d.custom)) parts.push({ text });
  return parts;
}

/** What the phone summary pill says, for example "Home · Any focus · Ready". */
export function summaryText(p: Filters, ctx: Ctx): string {
  const where = names(ctx.all.places, p.places);
  return [
    where.length ? where.join(', ') : t('lists.tasks.phone.summary_anywhere'),
    t(`lists.tasks.phone.summary_focus_${p.focus || 'any'}`),
    p.readyOnly && t('lists.tasks.phone.summary_ready'),
  ]
    .filter(Boolean)
    .join(' · ');
}

export type Status = 'todo' | 'doing' | 'done';
const rankOf = (task: Task) => (typeof task.data.rank === 'number' ? (task.data.rank as number) : null);

/** Board order: hand-placed cards by rank, then the rest by priority, due and title. */
export function byRank(a: Task, b: Task): number {
  const x = rankOf(a);
  const y = rankOf(b);
  if (x !== null && y !== null && x !== y) return x - y;
  if (x !== null && y === null) return -1;
  if (x === null && y !== null) return 1;
  return compareTasks(a.data, b.data);
}

/** The three Board columns: To do and Doing by byRank; Done of the last 14 days, newest first, 30 at most. */
export function boardColumns(visible: Task[], day: string): Record<Status, Task[]> {
  const col = (status: Status) =>
    visible.filter((i) => i.data.status === status && (status !== 'done' || recentlyDone(i.data, day)));
  return {
    todo: col('todo').sort(byRank),
    doing: col('doing').sort(byRank),
    done: col('done').sort(byDoneDesc).slice(0, BOARD_DONE_MAX),
  };
}

export const RANK_STEP = 1024;
export interface Rankable {
  id: string;
  rank?: number;
}

/** The rank saves that put list[from] at index to, keeping every card above it ranked and in order. list is in shown order. */
export function rankMoves(items: Rankable[], from: number, to: number): { id: string; rank: number }[] {
  const moved = items[from];
  const next = items.filter((_, i) => i !== from);
  next.splice(to, 0, moved);
  const out: { id: string; rank: number }[] = [];
  let prev = -Infinity;
  for (let i = 0; i <= to; i += 1) {
    const c = next[i];
    let hi: number | undefined;
    for (let j = i + 1; j < next.length; j += 1) {
      const r = next[j].rank;
      if (next[j] !== moved && typeof r === 'number') {
        hi = r;
        break;
      }
    }
    const keep =
      c !== moved && typeof c.rank === 'number' && c.rank > prev && (hi === undefined || c.rank < hi);
    if (keep) {
      prev = c.rank as number;
      continue;
    }
    const r =
      hi === undefined
        ? prev === -Infinity
          ? 0
          : prev + RANK_STEP
        : prev === -Infinity
          ? hi - RANK_STEP
          : (prev + hi) / 2;
    out.push({ id: c.id, rank: r });
    prev = r;
  }
  return out;
}
