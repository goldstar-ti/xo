import { addDays, toDate } from '/js/core.js';
import * as store from '/js/store.js';
import { isActionable } from '/js/tasks.js';
import { WEEKLY_QUESTIONS } from '/js/content.js';
import { allTasks, taskMeta } from '../tasks/actions';
import { checkinId } from '../today/data';
import { text } from '../xo/text';

export { checkinId };

/** The three kinds of check-in. */
export type CheckinType = 'morning' | 'evening' | 'weekly';
export const TYPES: CheckinType[] = ['morning', 'evening', 'weekly'];

/** True for a check-in type name. */
export const isType = (s: unknown): s is CheckinType => TYPES.includes(s as CheckinType);

/** Morning before noon, evening after. */
export const dueNow = (): 'morning' | 'evening' => (new Date().getHours() < 12 ? 'morning' : 'evening');

/** The three answers to the warning signs question: none, yes, not sure. */
export const SIGNS = (): string[] => text('checkin.signs_chips');

/** The fuel chips. */
export const FUEL = (): string[] => text('checkin.fuel_chips');

/** Lookup group to chip tone. */
export const TONES: Record<string, 'good' | 'mid' | 'bad'> = { positive: 'good', neutral: 'mid', negative: 'bad' };

/** The answers a new check-in of a type starts with. */
export function emptyValues(type: CheckinType): Record<string, any> {
  if (type === 'morning') return { sleep: '', body: [], fuel: '', goodlife: '', custom: {} };
  if (type === 'evening') return { did: [], body: [], signs: '', signsAction: '', ok: '', first: '', custom: {} };
  const out: Record<string, any> = { review: { inbox: false, projects: false, waiting: false, week: false }, custom: {} };
  for (const item of WEEKLY_QUESTIONS) out[item.k] = '';
  return out;
}

/** Saves a check-in: earlier answers, then these, then type and time. */
export async function saveCheckin(type: CheckinType, day: string, values: Record<string, any>): Promise<void> {
  const before = store.get(checkinId(type, day))?.data || {};
  await store.save('checkin', checkinId(type, day), { ...before, ...values, type, at: new Date().toISOString() }, { day });
}

/** Half-hour start times from the morning check-in to the evening one (port of daySlots in checkin.js). */
export function daySlots(): string[] {
  const mins = (v: unknown, fallback: number) => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(v || ''));
    return m ? Number(m[1]) * 60 + Number(m[2]) : fallback;
  };
  const s = store.settings();
  const from = Math.floor(mins(s.morningAt, 540) / 30) * 30;
  const to = Math.max(from + 30, mins(s.eveningAt, 1290));
  const out: string[] = [];
  for (let m = from; m <= to && m < 1440; m += 30)
    out.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  return out;
}

/** The weekly review's counts (port of reviewLines in checkin.js). */
export function reviewLines(day: string): { bare: string[]; waiting: number; someday: number; appts: number; due: number } {
  const all = allTasks().filter((i) => !i.data.archived && !i.data.done);
  const bare = taskMeta().projects.filter(
    (name) => !all.some((i) => i.data.project === name && i.data.status === 'todo' && isActionable(i.data, day)),
  );
  const waiting = all.filter((i) => i.data.waiting).length;
  const someday = all.filter((i) => i.data.someday).length;
  const end = addDays(day, 6);
  const appts = store.byKind('appointment').filter((a) => a.data.date >= day && a.data.date <= end).length;
  const due = all.filter((i) => i.data.due && i.data.due >= day && i.data.due <= end).length;
  return { bare, waiting, someday, appts, due };
}

/** How many thoughts wait in the inbox. */
export const inboxCount = (): number => store.byKind('inbox').length;

/** The Monday on or before a day. */
export const mondayOf = (d: string): string => addDays(d, -((toDate(d).getDay() + 6) % 7));
