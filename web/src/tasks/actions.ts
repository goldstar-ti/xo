// Store-bound task actions for XOR: a port of static/js/taskdata.js. Every task write goes through saveTask(),
// so touched, created and done stay right.
import { fmtDay, today, uid } from '/js/core.js';
import * as lkp from '/js/lkp.js';
import { isOn } from '/js/modules.js';
import * as store from '/js/store.js';
import { isBlocked, nextRepeat, normaliseTask, pace, parseQuick } from '/js/tasks.js';
import { notify } from '../ui';
import { t } from '../xo/text';

const nowIso = () => new Date().toISOString();

/** The task lists: the key in the meta object, and the lookup list that holds it. */
export const META_LISTS = {
  tags: 'task_tag',
  places: 'task_place',
  contexts: 'task_context',
  areas: 'task_area',
  projects: 'task_project',
} as const;

/** One category, place, context or area. */
export interface MetaRow {
  id: string;
  name: string;
  icon?: string;
}

/** The task lists in use. Projects are plain names. */
export interface TaskMeta {
  tags: MetaRow[];
  places: MetaRow[];
  contexts: MetaRow[];
  areas: MetaRow[];
  projects: string[];
  projectAreas: Record<string, string>;
}

/** A task item with its data normalised. */
export type Task = store.Item;

function metaWith(all: boolean): TaskMeta {
  const rows = (name: string) => lkp.rows(name, { all });
  const meta = (name: string): MetaRow[] =>
    rows(name).map((r) => (r.icon ? { id: r.id, name: r.name, icon: r.icon } : { id: r.id, name: r.name }));
  return {
    tags: meta(META_LISTS.tags),
    places: meta(META_LISTS.places),
    contexts: meta(META_LISTS.contexts),
    areas: meta(META_LISTS.areas),
    projects: rows(META_LISTS.projects).map((r) => r.name),
    projectAreas: store.get('taskmeta')?.data?.projectAreas || {},
  };
}

/** The categories, places, contexts, areas and project names in use. */
export const taskMeta = (): TaskMeta => metaWith(false);

/** The same including hidden entries, for turning a stored id into a name. */
export const taskMetaAll = (): TaskMeta => metaWith(true);

/** Saves the lists in meta. Hidden rows missing from it are kept; projectAreas stays in taskmeta. */
export async function saveMeta(meta: Partial<TaskMeta>): Promise<void> {
  for (const [key, name] of Object.entries(META_LISTS) as [keyof typeof META_LISTS, string][]) {
    const given = meta[key] as (MetaRow | string)[] | undefined;
    if (!Array.isArray(given)) continue;
    const old = lkp.rows(name, { all: true });
    const byId = new Map(old.map((r) => [r.id, r]));
    const next = given.map((x) => {
      // Projects are plain names, so match them by name.
      const was: Partial<lkp.Row> =
        (typeof x === 'string' ? old.find((r) => r.name === x) : byId.get(x.id)) || {};
      const id = was.id ?? (typeof x === 'string' ? x : x.id);
      const row: lkp.Row = {
        ...was,
        id,
        name: typeof x === 'string' ? x : x.name,
        active: was.active ?? true,
      };
      if (typeof x !== 'string' && x.icon) row.icon = x.icon;
      else delete row.icon;
      return row;
    });
    const kept = old.filter((r) => r.active === false && !next.some((n) => n.id === r.id));
    const list = [...next, ...kept];
    if (JSON.stringify(list) !== JSON.stringify(old)) await lkp.saveRows(name, list, { silent: false });
  }
  const saved = store.get('taskmeta')?.data || {};
  if (
    meta.projectAreas &&
    JSON.stringify(meta.projectAreas) !== JSON.stringify(saved.projectAreas || {})
  ) {
    await store.save('taskmeta', 'taskmeta', { ...saved, projectAreas: meta.projectAreas });
  }
}

/** Every task, with its data normalised. */
export const allTasks = (): Task[] =>
  store.byKind('task').map((i) => ({ ...i, data: normaliseTask(i.data) }));

/** Saves a task payload, setting touched, created and done. */
export function saveTask(id: string, data: any, opts?: { day?: string | null; silent?: boolean }): Promise<void> {
  const now = nowIso();
  const status = normaliseTask(data).status;
  return store.save(
    'task',
    id,
    { ...data, status, done: status === 'done', touched: now, created: data.created || now },
    opts,
  );
}

/** Moves a task to todo, doing or done. Finishing a repeating task adds the next one. */
export async function setStatus(item: Task, status: 'todo' | 'doing' | 'done'): Promise<void> {
  const d = normaliseTask(item.data);
  const finishing = status === 'done' && d.status !== 'done';
  const data: any = {
    ...d,
    status,
    done: status === 'done',
    doneAt: status === 'done' ? (finishing ? nowIso() : d.doneAt || nowIso()) : '',
  };
  let next: any = null;
  if (finishing && isOn('tasks.repeats') && d.repeat.every !== 'none' && !d.spawned) {
    const due = nextRepeat(d.repeat, d.due, today());
    if (due) {
      next = {
        ...normaliseTask({}),
        title: d.title,
        step: d.step || '',
        est: d.est,
        project: d.project || '',
        priority: d.priority,
        tags: [...d.tags],
        energy: d.energy,
        places: [...d.places],
        repeat: { ...d.repeat },
        subtasks: d.subtasks.map((s: any) => ({ ...s, id: uid(), done: false })),
        status: 'todo',
        today: '',
        at: '',
        blockedBy: [],
        actual: 0,
        due,
      };
      const nextId = uid();
      await saveTask(nextId, next);
      data.spawned = nextId;
    }
  }
  await saveTask(item.id, data);
  if (next) {
    notify(t('forms.task.next_added', { day: fmtDay(next.due) }));
  } else if (finishing && isOn('tasks.dependencies')) {
    const all = allTasks();
    const byId = new Map(all.map((i) => [i.id, i.data]));
    const ready = all.find(
      (i) =>
        i.id !== item.id &&
        i.data.status !== 'done' &&
        !i.data.archived &&
        i.data.blockedBy.includes(item.id) &&
        !isBlocked(i.data, byId),
    );
    if (ready) notify(t('forms.task.now_ready', { title: ready.data.title }));
  }
}

/** Flips a task between done and not done. */
export const toggleTask = (item: Task): Promise<void> =>
  setStatus(item, normaliseTask(item.data).done ? 'todo' : 'done');

/** Picks a task for a day (three at most) or unpicks it. */
export async function pickTask(item: Task, day: string = today()): Promise<void> {
  const d = normaliseTask(item.data);
  const picked = d.today === day;
  if (!picked) {
    const count = allTasks().filter((i) => i.data.today === day && !i.data.done).length;
    if (count >= 3) {
      notify(t(day === today() ? 'forms.task.limit' : 'forms.task.limit_tomorrow'), { kind: 'bad' });
      return;
    }
  }
  await saveTask(item.id, { ...d, today: picked ? '' : day, ...(picked ? { at: '' } : {}) });
}

/** Adds a task from one line of text: dates, priority, categories, places and time are read from it. */
export async function quickTask(raw: string, extra: Record<string, unknown> = {}): Promise<void> {
  const meta = taskMeta();
  const parsed = parseQuick(raw, { today: today(), tags: meta.tags, places: meta.places, contexts: meta.contexts });
  if (!parsed.title) return;
  const tags = [...parsed.tags];
  const places = [...parsed.places];
  const contexts = [...parsed.contexts];
  if (parsed.newTags.length || parsed.newPlaces.length || parsed.newContexts.length) {
    const grow = (list: MetaRow[], names: string[], ids: string[]) =>
      names.forEach((name) => {
        const id = uid();
        list.push({ id, name });
        ids.push(id);
      });
    const next = { ...meta, tags: [...meta.tags], places: [...meta.places], contexts: [...meta.contexts] };
    grow(next.tags, parsed.newTags, tags);
    grow(next.places, parsed.newPlaces, places);
    grow(next.contexts, parsed.newContexts, contexts);
    await saveMeta(next);
  }
  await saveTask(uid(), {
    ...normaliseTask({}),
    step: '',
    project: '',
    today: '',
    title: parsed.title,
    est: parsed.est || 30,
    due: parsed.due,
    priority: parsed.priority || 'normal',
    tags,
    places,
    contexts,
    ...extra,
  });
}

/** The ratio to allow on top of a guess, learnt from finished tasks. */
export const currentPace = (): number => pace(allTasks().map((i) => i.data)).ratio;

/** Moves a task into To do or Doing at a hand-picked place: its status and rank, then the ranks of the cards above it. */
export async function moveTask(
  item: Task,
  status: 'todo' | 'doing',
  moves: { id: string; rank: number }[],
): Promise<void> {
  const d = normaliseTask(item.data);
  const mine = moves.find((m) => m.id === item.id);
  await saveTask(item.id, { ...d, status, done: false, doneAt: '', ...(mine ? { rank: mine.rank } : {}) });
  for (const m of moves) {
    if (m.id === item.id) continue;
    const other = store.get(m.id);
    // Only the order changes, so touched stays as it was.
    if (other) await store.save('task', m.id, { ...other.data, rank: m.rank });
  }
}

/** Removes a category, place, context or area from every task that carries it. */
export async function stripLabel(key: 'tags' | 'places' | 'contexts' | 'areas', id: string): Promise<void> {
  for (const i of allTasks()) {
    if (i.data[key].includes(id)) {
      await store.save('task', i.id, { ...i.data, [key]: i.data[key].filter((x: string) => x !== id) });
    }
  }
}
