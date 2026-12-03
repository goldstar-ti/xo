import { LINES, PLAN, PLAN_FIRST } from '/js/content.js';
import { addDays, fmtDuration, fmtMoney, fmtTime, hm, relDay, toDate, today } from '/js/core.js';
import * as lkp from '/js/lkp.js';
import { isOn } from '/js/modules.js';
import * as store from '/js/store.js';
import { isActionable, normaliseTask, pace } from '/js/tasks.js';
import { t } from '../xo/text';
import { cutoffText, ruleOf, type Rule } from '../routine/rules';

export type SxKindKey = 'routine' | 'duty' | 'appt' | 'task' | 'checkin' | 'cue' | 'limit' | 'cutoff';

export interface DayEntry {
  id: string;
  time: string;
  label: string;
  kind: 'tick' | 'appt' | 'task' | 'checkin' | 'cue' | 'cutoff';
  sxKind: SxKindKey;
  mod: string;
  ref?: string;
  ico?: string;
  colour?: string;
  done: boolean;
  href?: string;
  sub?: string;
  item?: any;
  times?: { start: Date; leave: Date; ready: Date };
  checkinType?: 'morning' | 'evening' | 'weekly';
  rule?: Rule;
}

export interface UpNextItem {
  entry: DayEntry;
  target: Date;
  head: string;
  title: string;
  countdown: string;
  sub: string;
  place: string;
  leave: Date | null;
  urgent: boolean;
  progress: number;
}

const LATER_KEY = 'xo-later';

function readLater(): Record<string, number> {
  try {
    const raw = JSON.parse(localStorage.getItem(LATER_KEY) || '{}');
    if (!raw || typeof raw !== 'object') return {};
    const now = Date.now();
    const clean: Record<string, number> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (typeof v === 'number' && v > now) clean[k] = v;
    }
    return clean;
  } catch {
    return {};
  }
}

/** Returns epoch ms until which an entry is stepped on via "Later" on this device, or 0. */
export function laterUntil(id: string): number {
  return readLater()[id] || 0;
}

/** Steps an entry on by 15 minutes on this device only. */
export function snoozeLater(id: string, minutes = 15): number {
  const map = readLater();
  const until = Date.now() + minutes * 60000;
  map[id] = until;
  try { localStorage.setItem(LATER_KEY, JSON.stringify(map)); } catch { /* ignore */ }
  return until;
}

/** Formats a check-in item id for a day. */
export const checkinId = (type: string, day = today()) => `checkin:${type}:${day}`;

/** Strips basic markdown syntax to plain text for the daily line. */
function plainText(md: string): string {
  return String(md || '').replace(/[*_`>#\[\]]/g, '').replace(/\s+/g, ' ').trim();
}

/** Returns the daily line (or "What matters most" every 4th day). */
export function lineForToday(): { label?: string; text: string } {
  const own = String(store.settings().lines || '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  const matters = plainText(store.plan().answers?.good_matters || '');
  const pool = [...(LINES || []), ...own, ...own];
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((now.getTime() - start.getTime()) / 86400000);
  if (matters && dayOfYear % 4 === 0) return { label: t('today.matters_label'), text: matters };
  return { text: pool.length ? pool[dayOfYear % pool.length] : '' };
}

/** True when yesterday had routine ticks left open and the account has been ticking before then. */
export function missedYesterday(day = today()): boolean {
  const yesterday = addDays(day, -1);
  if (!store.byKind('tick').some((i) => i.day && i.day <= yesterday)) return false;
  return dayEntries(yesterday).some((e) => e.kind === 'tick' && !e.done);
}

/** Returns all tasks with normalised data. */
export function allTasks() {
  return store.byKind('task').map((i) => ({ ...i, data: normaliseTask(i.data) }));
}

/** Computes the current pacing factor from completed tasks. */
export function currentPace(): number {
  const tasks = allTasks().map((i) => i.data);
  return pace(tasks).ratio;
}

export interface LimitEntry {
  id: string;
  label: string;
  max: number;
  count: number;
  noneAfter: string;
  ico?: string;
  colour?: string;
}

/** The day's Limits, for the counter strip; none while Routine or Limits is off. */
export function limitEntries(day = today()): LimitEntry[] {
  if (!isOn('routine') || !isOn('routine.limits')) return [];
  return store
    .byKind('routine')
    .filter((r) => r.data.active !== false && ruleOf(r.data) === 'limit')
    .map((r) => ({
      id: r.id,
      label: r.data.label,
      max: Math.max(1, Math.min(99, Number(r.data.max) || 3)),
      count: store.countOf(r.id, day),
      noneAfter: r.data.noneAfter || '',
      ico: lkp.iconOf('routine_type', r.data.type) || undefined,
      colour: lkp.colourOf('routine_type', r.data.type) || undefined,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

/** Builds the sorted list of timed entries for a given day. */
export function dayEntries(day = today()): DayEntry[] {
  const s = store.settings();
  const weekday = toDate(day).getDay();
  const out: DayEntry[] = [];

  for (const r of isOn('routine') ? store.byKind('routine') : []) {
    if (r.data.active === false) continue;
    const rule = ruleOf(r.data);
    if (rule === 'limit') continue;
    if (rule === 'cutoff' && !isOn('routine.limits')) continue;
    const ico = lkp.iconOf('routine_type', r.data.type) || undefined;
    const colour = lkp.colourOf('routine_type', r.data.type) || undefined;
    if (rule === 'cue' || rule === 'cutoff') {
      const passed = day < today() || (day === today() && r.data.time <= hm(new Date()));
      out.push({
        id: r.id,
        time: r.data.time,
        label: r.data.label,
        kind: rule,
        sxKind: rule,
        mod: 'routine',
        ico,
        colour,
        done: passed,
        href: `#/routine/${r.id}`,
        sub: rule === 'cutoff' ? cutoffText(r.data.time) : t('today.rules.cue'),
        rule,
      });
      continue;
    }
    out.push({
      id: r.id,
      time: r.data.time,
      label: r.data.label,
      kind: 'tick',
      sxKind: 'routine',
      mod: 'routine',
      ref: r.id,
      ico,
      colour,
      done: store.isTicked(r.id, day),
      href: `#/routine/${r.id}`,
    });
  }

  for (const o of isOn('obligations') ? store.byKind('obligation') : []) {
    const d = o.data;
    if (d.schedule === 'daily' || (d.schedule === 'weekly' && Number(d.weekday) === weekday)) {
      out.push({
        id: o.id,
        time: d.time,
        label: d.title,
        kind: 'tick',
        sxKind: 'duty',
        mod: 'obligations',
        ref: o.id,
        done: store.isTicked(o.id, day),
        href: '#/obligations',
      });
    }
  }

  for (const a of isOn('diary') ? store.byKind('appointment') : []) {
    if (a.data.date !== day) continue;
    const tm = store.apptTimes(a.data);
    const bits: string[] = [];
    if (tm.ready < tm.leave) bits.push(t('lists.shared.get_ready', { time: fmtTime(tm.ready) }));
    if (tm.leave < tm.start) bits.push(t('lists.shared.leave', { time: fmtTime(tm.leave) }));
    const sub = [bits.join(', ').replace(/^./, (c) => c.toUpperCase()), a.data.where].filter(Boolean).join('. ');
    out.push({
      id: a.id,
      time: a.data.time,
      label: a.data.title,
      kind: 'appt',
      sxKind: 'appt',
      mod: 'diary',
      item: a,
      times: tm,
      done: false,
      sub,
    });
  }

  const p = currentPace();
  for (const task of isOn('tasks.timeblocks') ? allTasks() : []) {
    const d = task.data;
    if (d.today !== day || !d.at || d.archived) continue;
    out.push({
      id: task.id,
      time: d.at,
      label: d.title,
      kind: 'task',
      sxKind: 'task',
      mod: 'tasks',
      item: task,
      done: !!d.done,
      sub: d.est > 0 ? t('lists.shared.allow', { duration: fmtDuration(d.est * p) }) : '',
    });
  }

  if (isOn('checkin')) {
    out.push({
      id: checkinId('morning', day),
      time: s.morningAt,
      label: t('today.entries.morning_checkin'),
      kind: 'checkin',
      sxKind: 'checkin',
      mod: 'checkin',
      checkinType: 'morning',
      done: !!store.get(checkinId('morning', day)),
    });
    out.push({
      id: checkinId('evening', day),
      time: s.eveningAt,
      label: t('today.entries.evening_checkin'),
      kind: 'checkin',
      sxKind: 'checkin',
      mod: 'checkin',
      checkinType: 'evening',
      done: !!store.get(checkinId('evening', day)),
    });
    if (weekday === Number(s.weeklyDay)) {
      out.push({
        id: checkinId('weekly', day),
        time: s.weeklyAt,
        label: t('today.entries.weekly_review'),
        kind: 'checkin',
        sxKind: 'checkin',
        mod: 'checkin',
        checkinType: 'weekly',
        done: !!store.get(checkinId('weekly', day)),
      });
    }
  }

  return out.sort((a, b) => a.time.localeCompare(b.time));
}

/** Builds the ordered queue of upcoming entries for the Up next card, honouring device-only "Later" snoozes. */
export function upNextQueue(entries: DayEntry[], now = new Date(), day = today()): UpNextItem[] {
  const later = readLater();
  const nowMs = now.getTime();
  const nowHm = hm(now);

  const candidates = entries.filter((e) => {
    if (e.done) return false;
    if (later[e.id] && later[e.id] > nowMs) return false;
    if (e.kind === 'appt' && e.times) return e.times.start.getTime() > nowMs;
    return e.time > nowHm;
  });

  // Sort urgent appointments first if we are inside their get-ready window.
  const scored = candidates.map((e) => {
    const target = e.kind === 'appt' && e.times ? e.times.start : toDate(day, e.time);
    const diffMin = Math.max(0, Math.round((target.getTime() - nowMs) / 60000));
    let head = e.label;
    let urgent = false;
    let countdown = t('today.next.in_at', { duration: fmtDuration(Math.max(1, diffMin)), time: fmtTime(target) });
    let place = '';
    let leave: Date | null = null;

    if (e.kind === 'appt' && e.times) {
      const tm = e.times;
      place = e.item?.data?.where || '';
      leave = tm.leave < tm.start ? tm.leave : null;
      if (now >= tm.leave && tm.leave < tm.start) {
        head = t('today.next.leave_now');
        urgent = true;
      } else if (now >= tm.ready) {
        const to = tm.leave < tm.start ? tm.leave : tm.start;
        head = tm.leave < tm.start
          ? t('today.next.leave_in', { duration: fmtDuration(Math.max(1, (to.getTime() - nowMs) / 60000)) })
          : t('today.next.starts_in', { duration: fmtDuration(Math.max(1, (to.getTime() - nowMs) / 60000)) });
        urgent = tm.leave.getTime() - nowMs < 20 * 60000;
      } else if (tm.ready.getTime() - nowMs < 3 * 3600000) {
        head = t(tm.ready < tm.leave ? 'today.next.get_ready_in' : 'today.next.leave_in', {
          duration: fmtDuration(Math.max(1, (tm.ready.getTime() - nowMs) / 60000)),
        });
      }
    }

    // Ring fills over the final 3 hours (180 min) leading up to the target time.
    const windowMin = 180;
    const progress = Math.max(0.04, Math.min(1, 1 - Math.min(diffMin, windowMin) / windowMin));

    return {
      entry: e,
      target,
      head,
      title: e.label,
      countdown,
      sub: e.sub || '',
      place,
      leave,
      urgent,
      progress,
    };
  });

  scored.sort((a, b) => {
    if (a.urgent !== b.urgent) return a.urgent ? -1 : 1;
    return a.target.getTime() - b.target.getTime();
  });

  return scored;
}

/** Computes a smoothly rotating gradient angle (deg) from the time of day. */
export function dayGradientAngle(now = new Date()): number {
  const frac = (now.getHours() * 60 + now.getMinutes()) / 1440;
  return Math.round(95 + frac * 180);
}

/** Toggles a task item's done state in the shared store. */
export async function toggleTaskItem(item: any): Promise<void> {
  const done = !item.data.done;
  const status = done ? 'done' : item.data.status === 'done' ? 'todo' : item.data.status || 'todo';
  await store.save('task', item.id, {
    ...item.data,
    done,
    status,
    done_at: done ? new Date().toISOString() : null,
    touched: new Date().toISOString(),
  });
}

/** Toggles whether an appointment sends reminders. */
export async function toggleApptRemind(item: any, remind: boolean): Promise<void> {
  await store.save('appointment', item.id, { ...item.data, remind });
}

/** Marks a bill paid for its current due date (advancing repeating bills). */
export async function payBillItem(item: any): Promise<void> {
  const d = item.data;
  if (d.repeat && d.repeat !== 'once') {
    const next = addDays(d.due, d.repeat === 'weekly' ? 7 : d.repeat === 'fortnightly' ? 14 : 30);
    await store.save('bill', item.id, { ...d, due: next, last_paid: today() });
  } else {
    await store.save('bill', item.id, { ...d, finished: true, last_paid: today() });
  }
}

/** Builds the upcoming items list for the next `horizon` days. */
export function comingUp(day = today(), horizon = 7) {
  const limit = addDays(day, horizon);
  const out: {
    id: string;
    day: string;
    text: string;
    kind: string;
    tag: string;
    href: string;
    item?: any;
    canPay?: boolean;
    name?: string;
  }[] = [];

  for (const a of isOn('diary') ? store.byKind('appointment') : []) {
    if (a.data.date > day && a.data.date <= addDays(day, a.data.court ? horizon * 2 : horizon)) {
      out.push({
        id: a.id,
        day: a.data.date,
        text: `${a.data.title}, ${fmtTime(a.data.time)}`,
        kind: 'appointment',
        tag: t(a.data.court ? 'today.coming.court' : 'today.coming.appointment'),
        href: '#/diary',
        item: a,
      });
    }
  }

  for (const task of isOn('tasks') ? store.byKind('task') : []) {
    const d = normaliseTask(task.data);
    if (isActionable(d, day) && d.due && d.due <= limit) {
      out.push({
        id: `${task.id}:due`,
        day: d.due,
        text: d.title,
        kind: 'task',
        tag: t('today.coming.task_due'),
        href: '#/tasks',
        item: task,
      });
    }
    if (isActionable(d, day) && d.waiting?.who && d.waiting.chase && d.waiting.chase <= day) {
      out.push({
        id: `${task.id}:chase`,
        day: d.waiting.chase,
        text: d.title,
        kind: 'task',
        tag: t('today.chase', { who: d.waiting.who }),
        href: '#/tasks/waiting',
        item: task,
      });
    }
  }

  for (const b of isOn('bills') ? store.byKind('bill') : []) {
    if (!b.data.finished && b.data.due <= limit) {
      out.push({
        id: b.id,
        day: b.data.due,
        text: `${b.data.name}${b.data.amount ? `, ${fmtMoney(b.data.amount)}` : ''}`,
        kind: 'bill',
        tag: t(b.data.autopay ? 'today.coming.bill_auto' : 'today.coming.bill'),
        href: '#/bills',
        item: b,
        canPay: !b.data.autopay,
        name: b.data.name,
      });
    }
  }

  for (const it of isOn('tracker') ? store.byKind('pm_item') : []) {
    if (it.data.due && !it.data.closed_at && it.data.due <= limit) {
      const ref = `${store.get(it.data.project)?.data?.key || '?'}-${it.data.num}`;
      out.push({
        id: it.id,
        day: it.data.due,
        text: it.data.title,
        kind: 'pm_item',
        tag: t('today.coming.tracker', { ref }),
        href: `#/tracker/${ref}`,
      });
    }
  }

  return out.sort((a, b) => a.day.localeCompare(b.day));
}

/** Computes KPI counts and tones for Today's status tiles. */
export function kpiData(day = today()) {
  const limits = store.settings().kpi || { overdueAmber: 1, overdueRed: 3, inboxAmber: 5, inboxRed: 15 };
  const tone = (n: number, amber: number, red: number) =>
    red > 0 && n >= red ? 'bad' : amber > 0 && n >= amber ? 'mid' : '';

  const openTasks = isOn('tasks')
    ? allTasks()
        .map((i) => i.data)
        .filter((d) => !d.done && isActionable(d, day))
    : [];
  const tasksToday = openTasks.filter((d) => d.today === day || d.due === day).length;
  const overdue = openTasks.filter((d) => d.due && d.due < day).length;

  const inboxCount = isOn('tasks.inbox')
    ? store.byKind('task').filter((i) => {
        const d = normaliseTask(i.data);
        return !d.done && !d.archived && d.inbox;
      }).length
    : 0;

  const lastCheckin = isOn('checkin')
    ? store
        .byKind('checkin')
        .map((i) => i.day)
        .filter(Boolean)
        .sort()
        .pop() || null
    : null;

  return {
    lastCheckin: lastCheckin ? relDay(lastCheckin) : t('today.kpi.never'),
    tasksToday,
    overdue,
    tasksTone: tone(overdue, limits.overdueAmber, limits.overdueRed),
    inboxCount,
    inboxTone: tone(inboxCount, limits.inboxAmber, limits.inboxRed),
  };
}

/** Computes My plan nudge text and progress count, or null if complete/off. */
export function planNudgeData() {
  if (!isOn('plan') || !isOn('today.plan')) return null;
  const p = store.plan();
  if (!p.variant || !PLAN?.[p.variant]) return { text: t('today.nudge.not_started'), count: '0' };
  const boxes = PLAN[p.variant].flatMap((s) => s.boxes);
  const filled = boxes.filter((b) => (p.answers?.[b.k] || '').trim());
  if (filled.length === boxes.length) return null;
  const order = [...(PLAN_FIRST || []).map((k) => boxes.find((b) => b.k === k)).filter(Boolean), ...boxes];
  const next = order.find((b) => b && !(p.answers?.[b.k] || '').trim());
  return {
    text: t('today.nudge.progress', { filled: filled.length, total: boxes.length, question: next?.q || '' }),
    count: t('today.phone.n_of', { n: filled.length, total: boxes.length }),
  };
}
