// The Tasks keys (port of taskKeys() in static/js/views/tasks.js): move over the rows, edit, finish, pick, change priority.
import { isOn } from '/js/modules.js';
import { matchKey } from '/js/keymap.js';
import { PRIORITIES, STATUSES } from '/js/tasks.js';
import { notify } from '../ui';
import { useScreenKeys } from '../shell/keys';
import { allTasks, pickTask, saveTask, setStatus, toggleTask } from './actions';
import { editHash, writePrefs, type TaskView } from './model';

const fail = (err: unknown) => notify(err instanceof Error ? err.message : String(err), { kind: 'bad' });

const VIEW_KEYS: Record<string, TaskView> = {
  'tasks.view_list': 'list',
  'tasks.view_board': 'board',
  'tasks.view_table': 'table',
  'tasks.view_projects': 'projects',
  'tasks.view_inbox': 'inbox',
  'tasks.view_waiting': 'waiting',
  'tasks.view_someday': 'someday',
};

// The task the keys act on and the address it was chosen at: a redraw refocuses it, a change of screen forgets it.
let focused: { id: string; hash: string } | null = null;

const rowEls = (root: ParentNode): HTMLElement[] => [...root.querySelectorAll<HTMLElement>('[data-task-id]')];

function currentId(root: HTMLElement): string {
  const el = document.activeElement?.closest<HTMLElement>('[data-task-id]');
  if (el && root.contains(el)) return el.dataset.taskId || '';
  return focused && focused.hash === location.hash ? focused.id : '';
}

function stepFocus(root: HTMLElement, dir: number): void {
  const els = rowEls(root).filter((el) => el.offsetParent !== null);
  if (!els.length) return;
  const at = els.findIndex((el) => el.dataset.taskId === currentId(root));
  const el = els[at < 0 ? (dir > 0 ? 0 : els.length - 1) : Math.min(els.length - 1, Math.max(0, at + dir))];
  focused = { id: el.dataset.taskId || '', hash: location.hash };
  el.focus();
  el.scrollIntoView?.({ block: 'nearest' });
}

/** Handles one key for the Tasks screen; true when the key was used. views are the views switched on. */
function taskKeys(root: HTMLElement | null, views: string[], e: KeyboardEvent): boolean {
  if (!root || document.querySelector('.xo-menu')) return false;
  const action = matchKey('tasks', e);
  if (!action) return false;
  if (action === 'tasks.new') {
    location.hash = '#/tasks/new';
    return true;
  }
  if (action === 'tasks.next' || action === 'tasks.next_alt') {
    stepFocus(root, 1);
    return true;
  }
  if (action === 'tasks.prev' || action === 'tasks.prev_alt') {
    stepFocus(root, -1);
    return true;
  }
  const view = VIEW_KEYS[action];
  if (view) {
    if (!views.includes(view)) return false;
    writePrefs({ view });
    location.hash = `#/tasks/${view}`;
    return true;
  }
  if (action === 'tasks.edit_alt' && (e.target as HTMLElement).closest?.('button, a, summary, [role="button"]')) return false;
  const id = currentId(root);
  const item = id ? allTasks().find((i) => i.id === id) : undefined;
  if (!item) return false;
  const d = item.data;
  if (action === 'tasks.edit' || action === 'tasks.edit_alt') location.hash = editHash(item.id);
  else if (action === 'tasks.done') toggleTask(item).catch(fail);
  else if (action === 'tasks.pick' && isOn('tasks.three')) pickTask(item).catch(fail);
  else if (action === 'tasks.priority')
    saveTask(item.id, { ...d, priority: PRIORITIES[(PRIORITIES.indexOf(d.priority) + 1) % PRIORITIES.length] }).catch(fail);
  else if (action === 'tasks.left' || action === 'tasks.right') {
    const to = STATUSES[STATUSES.indexOf(d.status) + (action === 'tasks.right' ? 1 : -1)];
    if (to) setStatus(item, to as 'todo' | 'doing' | 'done').catch(fail);
  } else return false;
  return true;
}

/** While the Tasks screen shows, makes the tasks scope live and answers its keys. root is the screen's element. */
export function useTaskKeys(root: () => HTMLElement | null, views: string[]): void {
  useScreenKeys('tasks', (e) => taskKeys(root(), views, e));
}
