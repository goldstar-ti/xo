// Shared Diary logic for XOR: view preference, appointment text, calendar link and moves.
import { addDays, addMinutes, fmtDuration, fmtLong, fmtTime, hm, toDate } from '/js/core.js';
import * as store from '/js/store.js';
import { fmtWith } from '/js/strftime.js';
import { customMetaOf } from '../tasks/custom';
import { t } from '../xo/text';

export type Item = store.Item;
export type DiaryView = 'agenda' | 'week';
export const DIARY_PREFS = 'xo-diary-r';

/** The Diary view this browser last used. */
export function readDiaryView(): DiaryView {
  try {
    const v = JSON.parse(localStorage.getItem(DIARY_PREFS) || '{}')?.view;
    return v === 'week' ? 'week' : 'agenda';
  } catch {
    return 'agenda';
  }
}

/** Saves the Diary view for this browser. */
export function writeDiaryView(view: DiaryView): void {
  try {
    localStorage.setItem(DIARY_PREFS, JSON.stringify({ view }));
  } catch {
    // Storage may be blocked; the view then resets on reload.
  }
}

/** The edit route for an appointment. */
export const diaryEdit = (id: string) => `#/diary/edit/${id}`;
/** True for a YYYY-MM-DD string. */
export const isDay = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
/** Sorts appointments by date, then time. */
export const sortAppts = (a: Item, b: Item) => (a.data.date + a.data.time).localeCompare(b.data.date + b.data.time);
/** Every appointment, by date and time. */
export const allAppts = (): Item[] => store.byKind('appointment').sort(sortAppts);
/** How long an appointment lasts, in minutes: mins, else 60, kept between 5 and 720. */
export const lengthOf = (d: any): number => Math.max(5, Math.min(720, Math.round(Number(d?.mins) || 60)));

/** "Get ready 8:45 am, leave 9:15 am", or ''. */
export function readyText(d: any): string {
  const tm = store.apptTimes(d);
  const bits: string[] = [];
  if (tm.ready < tm.leave) bits.push(t('lists.shared.get_ready', { time: fmtTime(tm.ready) }));
  if (tm.leave < tm.start) bits.push(t('lists.shared.leave', { time: fmtTime(tm.leave) }));
  return bits.join(', ').replace(/^./, (c) => c.toUpperCase());
}

/** A row's second line: where, readyText, "about 45 min" when mins is set, then custom meta, joined with '. '. */
export function apptSub(d: any): string {
  const about = typeof d.mins === 'number' ? t('lists.diary.r.about', { duration: fmtDuration(lengthOf(d)) }) : '';
  return [d.where, readyText(d), about, ...customMetaOf('appointment', d.custom)].filter(Boolean).join('. ');
}

/** The day heading from the look's Diary date line, else the long date. */
export const diaryHead = (day: string) =>
  fmtWith((window as any).XOLook?.prefs?.dateLines?.diary || '', toDate(day), () => fmtLong(day));
/** Formats a month and year. */
export const MONTH_YEAR = new Intl.DateTimeFormat('en-AU', { month: 'long', year: 'numeric' });
/** The month colour variable for a day. */
export const monthVar = (day: string) => `var(--month-${Number(day.slice(5, 7))})`;

/** The next appointment from now: later today, or any later day. */
export function nextAppt(upcoming: Item[], day: string): Item | null {
  const now = hm(new Date());
  return upcoming.find((a) => a.data.date > day || a.data.time >= now) || null;
}

/** A Google Calendar link with the entry filled in, as long as the appointment. */
export function calendarLink(d: any): string {
  const stamp = (date: Date) =>
    `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}T` +
    `${String(date.getHours()).padStart(2, '0')}${String(date.getMinutes()).padStart(2, '0')}00`;
  const start = toDate(d.date, d.time);
  const end = addMinutes(start, lengthOf(d));
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: d.title || '',
    dates: `${stamp(start)}/${stamp(end)}`,
    location: d.where || '',
  });
  return `https://calendar.google.com/calendar/render?${q}`;
}

/** The line under the reminder switch in the form. */
export function toldText(v: any): string {
  if (v.remind === false) return t('forms.appointment.r.told_off');
  if (!isDay(v.date) || !/^\d\d:\d\d$/.test(v.time || '')) return '';
  const tm = store.apptTimes(v);
  if (tm.ready < tm.leave) {
    return t('forms.appointment.r.told', { ready: fmtTime(tm.ready), leave: fmtTime(tm.leave) });
  }
  if (tm.leave < tm.start) return t('forms.appointment.r.told_leave', { leave: fmtTime(tm.leave) });
  return t('forms.appointment.r.told_soon', { soon: fmtTime(addMinutes(tm.start, -15)) });
}

/** Text with Markdown marks (* _ ` # >) taken out, trimmed. */
export const plainMd = (s: unknown) => String(s || '').replace(/[*_`#>]/g, '').trim();

/** Moves an appointment to a new date and start time; store.save recomputes its reminders. */
export async function moveAppt(item: Item, to: { date: string; time: string }): Promise<void> {
  await store.save('appointment', item.id, { ...item.data, date: to.date, time: to.time }, { day: to.date });
}

/** The Monday of the week holding day. */
export const weekOf = (day: string) => addDays(day, -((toDate(day).getDay() + 6) % 7));
/** The seven days from a Monday. */
export const weekDays = (monday: string) => [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(monday, i));
