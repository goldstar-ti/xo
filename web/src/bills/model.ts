// Shared Bills logic for XOR: open bills, due dates, paying and row text.
import { addDays, daysBetween, fmtDay, relDay, toDate, today, ymd } from '/js/core.js';
import * as store from '/js/store.js';
import { notify } from '../ui';
import { customMetaOf } from '../tasks/custom';
import { t, text } from '../xo/text';

export type Item = store.Item;

/** The edit route for a bill. */
export const billEdit = (id: string) => `#/bills/edit/${id}`;

/** Open bills by due date; ahead (days) limits them, 0 means all. */
export function openBills(day: string, ahead = 0): Item[] {
  return store
    .byKind('bill')
    .filter((b) => !b.data.finished && (!ahead || b.data.due <= addDays(day, ahead)))
    .sort((a, b) => String(a.data.due).localeCompare(String(b.data.due)));
}

/** The total of the bills' amounts. */
export const sumOf = (list: Item[]) => list.reduce((n, b) => n + (Number(b.data.amount) || 0), 0);

/** The next due date for a repeat, or null when it does not repeat. */
export function nextDue(due: string, repeat: string): string | null {
  if (repeat === 'weekly') return addDays(due, 7);
  if (repeat === 'fortnightly') return addDays(due, 14);
  const months = ({ monthly: 1, quarterly: 3, yearly: 12 } as Record<string, number>)[repeat];
  if (!months) return null;
  const d = toDate(due);
  const target = new Date(d.getFullYear(), d.getMonth() + months, 1);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(d.getDate(), last));
  return ymd(target);
}

/** Marks a bill paid: the next due date for a repeat, else finished; lastPaid is today. */
export async function payBill(item: Item): Promise<void> {
  const d = item.data;
  const next = nextDue(d.due, d.repeat);
  await store.save(
    'bill',
    item.id,
    next ? { ...d, due: next, lastPaid: today() } : { ...d, finished: true, lastPaid: today() },
  );
  notify(t(next ? 'forms.bill.paid_next' : 'forms.bill.paid'), { kind: 'done' });
}

/** The repeat as its label in lower case ("monthly", "every 3 months"), or '' for none. */
export const repeatText = (r: string) =>
  r && r !== 'none' ? String((text('forms.bill.repeats') as Record<string, string>)?.[r] || r).toLowerCase() : '';

/** "Due tomorrow, Fri 5 Dec" or "Overdue since Tue 24 Nov". */
export function dueText(d: any, day: string): string {
  if (d.due < day) return t('lists.bills.overdue_since', { day: fmtDay(d.due) });
  return t('lists.bills.due', { when: relDay(d.due) }) + (daysBetween(day, d.due) > 6 ? '' : `, ${fmtDay(d.due)}`);
}

/** A row's second line: dueText, paid automatically, repeatText, custom meta, joined with ', '. */
export function billSub(d: any, day: string): string {
  return [
    dueText(d, day),
    d.autopay && t('lists.bills.paid_automatically'),
    repeatText(d.repeat),
    ...customMetaOf('bill', d.custom),
  ]
    .filter(Boolean)
    .join(', ');
}

/** The plain phone filters. */
export const BILL_FILTERS: Record<'week' | 'month' | 'hand' | 'auto', (b: Item, day: string) => boolean> = {
  week: (b, day) => b.data.due <= addDays(day, 6),
  month: (b, day) => b.data.due.slice(0, 7) <= day.slice(0, 7),
  hand: (b) => !b.data.autopay,
  auto: (b) => !!b.data.autopay,
};

/** Bills paid this calendar month, newest first (tiled phone). */
export function paidThisMonth(day: string): Item[] {
  const month = day.slice(0, 7);
  return store
    .byKind('bill')
    .filter((b) => b.data.lastPaid && String(b.data.lastPaid).slice(0, 7) === month)
    .sort((a, b) => String(b.data.lastPaid).localeCompare(String(a.data.lastPaid)));
}

/** Bills paid in the last 30 days, newest first (plain phone). */
export function paidRecently(day: string): Item[] {
  const since = addDays(day, -30);
  return store
    .byKind('bill')
    .filter((b) => b.data.lastPaid && b.data.lastPaid >= since)
    .sort((a, b) => String(b.data.lastPaid).localeCompare(String(a.data.lastPaid)));
}
