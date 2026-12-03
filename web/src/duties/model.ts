// Shared Duties logic for XOR: court appointments and tasks, conditions and reports.
import { fmtTime } from '/js/core.js';
import * as store from '/js/store.js';
import { normaliseTask } from '/js/tasks.js';
import { allAppts, type Item } from '../diary/model';
import { customMetaOf } from '../tasks/custom';
import { t, text } from '../xo/text';

/** The edit route for a duty entry. */
export const dutyEdit = (id: string) => `#/obligations/edit/${id}`;
/** The values a new court appointment starts with. */
export const COURT_PRESET = { court: true, prep: 45, travel: 45 };

/** Court appointments from day on, by date and time. */
export const courtAppts = (day: string): Item[] => allAppts().filter((a) => a.data.court && a.data.date >= day);

const isCourt = (d: any) => String(d.project || '').toLowerCase() === 'court';

/** Open, unarchived tasks in the project Court. */
export const courtTasks = (): Item[] =>
  store.byKind('task').filter((i) => isCourt(i.data) && !normaliseTask(i.data).done && !i.data.archived);

/** Every unarchived court task, done or not (for the progress bar). */
export const courtTasksAll = (): Item[] => store.byKind('task').filter((i) => isCourt(i.data) && !i.data.archived);

/** The conditions, by title. */
export const conditions = (): Item[] =>
  store.byKind('obligation').sort((a, b) => String(a.data.title).localeCompare(String(b.data.title)));

/** The reports, newest first. */
export const reports = (): Item[] =>
  store.byKind('report').sort((a, b) => String(b.data.date).localeCompare(String(a.data.date)));

/** "Every day, 9:00 am" or "Every Monday, 9:00 am", or ''. */
export function whenText(d: any): string {
  if (d.schedule === 'daily') return t('lists.obligations.every_day', { time: fmtTime(d.time) });
  if (d.schedule === 'weekly') {
    const weekday = (text('forms.weekdays') as Record<string, string>)[String(Number(d.weekday))];
    return t('lists.obligations.every_weekday', { weekday, time: fmtTime(d.time) });
  }
  return '';
}

/** A condition's second line: when, contact, custom meta, joined with '. '. */
export const conditionMeta = (d: any) =>
  [whenText(d), d.contact, ...customMetaOf('obligation', d.custom)].filter(Boolean).join('. ');
