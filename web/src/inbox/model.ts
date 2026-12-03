// The Inbox's data: entries, capture, and filing an entry as a task, project, note, Someday, Waiting for or Tickler.
import { fmtDay, today, uid } from '/js/core.js';
import * as store from '/js/store.js';
import { normaliseTask, parseQuick } from '/js/tasks.js';
import { notify } from '../ui';
import { saveMeta, saveTask, taskMeta, type MetaRow } from '../tasks/actions';
import { notifyUndo, tracked } from '../xo/undo';
import { t } from '../xo/text';

/** The item kind of an inbox entry (`inbox:<uuid>`). */
export const KIND = 'inbox';
/** The undo scope for filing entries. */
export const SCOPE = 'inbox';

/** One entry as the screen uses it. */
export interface InboxEntry { id: string; text: string; at: string; source: string }

/** Where an entry can be filed without opening a form. */
export type FileTo = 'project' | 'note' | 'someday' | 'waiting' | 'tickler' | 'bin';

/** Every inbox entry, newest first. */
export function inboxList(): InboxEntry[] {
  return store
    .byKind(KIND)
    .map((i) => ({ at: '', source: 'capture', text: '', ...i.data, id: i.id }) as InboxEntry)
    .sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

/** Saves a thought to the inbox. Returns the new entry's id, or null when the text was empty. */
export async function captureText(text: string, source = 'capture'): Promise<string | null> {
  const clean = String(text || '').trim();
  if (!clean) return null;
  const id = `${KIND}:${uid()}`;
  await store.save(KIND, id, { text: clean, at: new Date().toISOString(), source });
  notify(t(source === 'share' ? 'inbox.shared' : 'inbox.captured'), { kind: 'done', cat: 'saved' });
  return id;
}

/** The task fields a quick-add line names, with any new category, place or context created as quickTask does. */
export async function taskPreset(raw: string): Promise<Record<string, unknown>> {
  const meta = taskMeta();
  const p = parseQuick(raw, { today: today(), tags: meta.tags, places: meta.places, contexts: meta.contexts });
  const tags = [...p.tags];
  const places = [...p.places];
  const contexts = [...p.contexts];
  if (p.newTags.length || p.newPlaces.length || p.newContexts.length) {
    const next = { ...meta, tags: [...meta.tags], places: [...meta.places], contexts: [...meta.contexts] };
    const grow = (list: MetaRow[], names: string[], ids: string[]) =>
      names.forEach((name) => {
        const id = uid();
        list.push({ id, name });
        ids.push(id);
      });
    grow(next.tags, p.newTags, tags);
    grow(next.places, p.newPlaces, places);
    grow(next.contexts, p.newContexts, contexts);
    await saveMeta(next);
  }
  return { title: p.title || raw, due: p.due, priority: p.priority || 'normal', est: p.est || 30, tags, places, contexts };
}

/** Files an entry (its text, possibly edited) as the chosen thing, with one undo step and a toast with Undo. */
export async function fileAs(
  entry: InboxEntry,
  to: FileTo,
  extra: { text?: string; who?: string; chase?: string; day?: string } = {},
): Promise<void> {
  const body = (extra.text ?? entry.text).trim() || entry.text;
  const drop = () => store.remove(entry.id);
  const say = (key: string, vars?: Record<string, string>) => t(`inbox.r.${key}`, vars);
  if (to === 'bin') {
    await tracked(SCOPE, say('binned'), [entry.id], drop);
    notifyUndo(SCOPE, say('binned'));
    return;
  }
  if (to === 'project') {
    await tracked(SCOPE, say('filed_project'), [entry.id, 'lkp_task_project'], async () => {
      const meta = taskMeta();
      if (!meta.projects.includes(body)) await saveMeta({ ...meta, projects: [...meta.projects, body] });
      await drop();
    }, { lkp_task_project: 'lkp' });
    notifyUndo(SCOPE, say('filed_project'));
    return;
  }
  if (to === 'note') {
    const id = `note:${uid()}`;
    await tracked(SCOPE, say('filed_note'), [entry.id, id], async () => {
      const now = new Date().toISOString();
      await store.save('note', id, {
        title: body.split('\n')[0].slice(0, 80), body, pinned: false, folder: '', tags: [], custom: {}, created: now, updated: now,
      });
      await drop();
    }, { [id]: 'note' });
    notifyUndo(SCOPE, say('filed_note'));
    return;
  }
  const id = uid();
  const label = to === 'tickler' ? say('filed_tickler', { day: fmtDay(extra.day || today()) }) : say(`filed_${to}`);
  await tracked(SCOPE, label, [entry.id, id], async () => {
    const preset = await taskPreset(body);
    const more: Record<string, unknown> =
      to === 'someday'
        ? { someday: true }
        : to === 'waiting'
          ? { waiting: { who: (extra.who || '').trim(), since: today(), chase: extra.chase || '' } }
          : { deferUntil: extra.day || '' };
    await saveTask(id, { ...normaliseTask({}), step: '', project: '', today: '', ...preset, ...more });
    await drop();
  }, { [id]: 'task' });
  notifyUndo(SCOPE, label);
}
