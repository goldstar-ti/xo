// Talks to the server and works out reminder times for each kind of item.
import { DEFAULT_SETTINGS } from './content.js';
import { t } from './text.js';
import { addDays, addMinutes, hm, toDate, today } from './core.js';

const items = new Map(); // id -> { id, kind, day, data }
const listeners = new Set();
// XOR's view of the items: a revision that goes up on every change to the map (silent saves and loads too),
// and listeners told each time. onChange and emit, which the current screens use, are unchanged.
let rev = 0;
const watchers = new Set();
export const version = () => rev;
export const watch = (fn) => { watchers.add(fn); return () => watchers.delete(fn); };
const bump = () => { rev += 1; watchers.forEach((fn) => fn()); };

export async function api(method, path, body) {
  let res;
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-XO': '1' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error(t('common.not_saved_offline'));
  }
  if (res.status === 401 && !path.startsWith('/api/auth/')) {
    window.dispatchEvent(new Event('xo:signed-out'));
    throw new Error('Signed out. Sign in again.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Something went wrong on the server.');
  return data;
}

export const onChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = () => listeners.forEach((fn) => fn());

export async function load() {
  items.clear();
  // Ticks and check-ins older than five weeks are left on the server.
  const rows = await api('GET', `/api/items?from_day=${addDays(today(), -35)}`);
  for (const row of rows) items.set(row.id, { id: row.id, kind: row.kind, day: row.day, data: row.payload || {} });
  bump();
}

export const get = (id) => items.get(id);
export const byKind = (kind) => [...items.values()].filter((i) => i.kind === kind);
export const all = () => [...items.values()];

// Decides whether a reminder kind is sent at all; modules.js sets it so a module that is off stops its reminders.
let reminderGate = () => true;
export const setReminderGate = (fn) => { reminderGate = fn; };

const saving = new Map();

export async function save(kind, id, data, { day = null, silent = false } = {}) {
  const builder = REMINDERS[kind];
  const body = { kind, day, payload: data };
  if (builder) body.reminders = builder(data).filter((r) => reminderGate(r.kind)).filter((r) => r.repeat !== 'none' || new Date(r.fire_at) > new Date());
  // Saves to one item go one after another, so the last call is the one that stays.
  const run = (saving.get(id) || Promise.resolve()).catch(() => {}).then(async () => {
    await api('PUT', `/api/items/${encodeURIComponent(id)}`, body);
    items.set(id, { id, kind, day, data });
    bump();
    if (!silent) emit();
  });
  saving.set(id, run);
  run.finally(() => { if (saving.get(id) === run) saving.delete(id); }).catch(() => {});
  return run;
}

// Saves every item of these kinds again so the server's reminders match the gate. Always redraws once.
export async function resyncReminders(kinds) {
  try {
    for (const kind of kinds) {
      if (!REMINDERS[kind]) continue;
      for (const it of byKind(kind)) await save(kind, it.id, it.data, { day: it.day, silent: true });
    }
  } finally {
    emit();
  }
}

export async function remove(id) {
  await api('DELETE', `/api/items/${encodeURIComponent(id)}`);
  items.delete(id);
  bump();
  emit();
}

// Deletes many items at once, in batches the server accepts. Returns how many were deleted.
export async function removeMany(ids) {
  let deleted = 0;
  for (let i = 0; i < ids.length; i += 500) {
    const part = ids.slice(i, i + 500);
    deleted += (await api('POST', '/api/items/bulk-delete', { ids: part })).deleted;
    part.forEach((id) => items.delete(id));
  }
  bump();
  emit();
  return deleted;
}

// ---- ticks: "did it today" marks for routines and daily conditions ----
export const tickId = (ref, day) => `tick:${ref}:${day}`;
export const isTicked = (ref, day = today()) => items.has(tickId(ref, day));
export async function setTick(ref, on, day = today()) {
  const id = tickId(ref, day);
  if (on) {
    await api('PUT', `/api/items/${id}`, { kind: 'tick', day, payload: null });
    items.set(id, { id, kind: 'tick', day, data: {} });
    bump();
  } else {
    await api('DELETE', `/api/items/${id}`);
    items.delete(id);
    bump();
  }
  emit();
}

/** The rule of a routine item, from its payload: 'do' (tick it), 'cue', 'limit' or 'cutoff'. */
export const ruleOf = (d) => (['cue', 'limit', 'cutoff'].includes(d?.rule) ? d.rule : 'do');

// ---- counts: each tap on a Limit is a tick `tick:<ref>:<day>:<n>` ----
const countNo = (id) => Number(id.slice(id.lastIndexOf(':') + 1)) || 0;
const countIds = (ref, day) => {
  const prefix = `${tickId(ref, day)}:`;
  return [...items.keys()].filter((id) => id.startsWith(prefix));
};
/** How many taps a Limit has on a day. */
export const countOf = (ref, day = today()) => countIds(ref, day).length;
/** Adds one tap to a Limit's count for the day. */
export async function addCount(ref, day = today()) {
  const n = Math.max(0, ...countIds(ref, day).map(countNo)) + 1;
  const id = `${tickId(ref, day)}:${n}`;
  await api('PUT', `/api/items/${id}`, { kind: 'tick', day, payload: null });
  items.set(id, { id, kind: 'tick', day, data: {} });
  bump();
  emit();
}
/** Takes the last tap off a Limit's count for the day. Does nothing at 0. */
export async function dropCount(ref, day = today()) {
  const ids = countIds(ref, day).sort((a, b) => countNo(b) - countNo(a));
  if (!ids.length) return;
  await api('DELETE', `/api/items/${ids[0]}`);
  items.delete(ids[0]);
  bump();
  emit();
}

// ---- single documents ----
export const settings = () => ({ ...DEFAULT_SETTINGS, ...(items.get('settings')?.data || {}) });
export const plan = () => ({ variant: '', answers: {}, ...(items.get('plan')?.data || {}) });

// ---- reminder times ----
const at = (date, kind, repeat = 'none') => ({ fire_at: date.toISOString(), kind, repeat });

function nextDaily(time) {
  let d = toDate(today(), time);
  if (d <= new Date()) d = toDate(addDays(today(), 1), time);
  return d;
}
function nextWeekly(weekday, time) {
  let day = today();
  for (let i = 0; i < 8; i++) {
    const d = toDate(day, time);
    if (d.getDay() === Number(weekday) && d > new Date()) return d;
    day = addDays(day, 1);
  }
  return toDate(day, time);
}

export function apptTimes(d) {
  const start = toDate(d.date, d.time);
  const leave = addMinutes(start, -(Number(d.travel) || 0));
  const ready = addMinutes(leave, -(Number(d.prep) || 0));
  return { start, leave, ready };
}

const REMINDERS = {
  appointment(d) {
    if (!d.date || !d.time || d.remind === false) return [];
    const { start, leave, ready } = apptTimes(d);
    const out = [at(toDate(addDays(d.date, -1), '20:00'), 'appt_eve')];
    if (d.court) out.push(at(toDate(addDays(d.date, -7), '18:00'), 'appt_week'));
    if (ready < leave) out.push(at(ready, 'appt_ready'));
    if (leave < start) out.push(at(leave, 'appt_leave'));
    else out.push(at(addMinutes(start, -15), 'appt_soon'));
    return out;
  },
  task(d) {
    if (d.done || d.status === 'done' || d.archived) return [];
    const out = [];
    if (d.due) out.push(at(toDate(addDays(d.due, -1), '17:00'), 'task_soon'), at(toDate(d.due, '10:00'), 'task_due'));
    if (d.today && d.at) out.push(at(toDate(d.today, d.at), 'task_block'));
    if (d.waiting && d.waiting.chase) out.push(at(toDate(d.waiting.chase, '09:00'), 'waiting'));
    return out;
  },
  routine(d) {
    if (d.active === false) return [];
    const rule = ruleOf(d);
    if (rule === 'limit') return d.time ? [at(nextDaily(d.time), 'limit', 'daily')] : [];
    if (!d.time) return [];
    if (rule === 'cue') return [at(nextDaily(d.time), 'cue', 'daily')];
    if (rule === 'cutoff') {
      const out = [at(nextDaily(d.time), 'cutoff', 'daily')];
      const soon = Math.min(180, Math.max(0, Number(d.soon) || 0));
      if (soon) out.push(at(nextDaily(hm(addMinutes(toDate(today(), d.time), -soon))), 'cutoff_soon', 'daily'));
      return out;
    }
    const out = [at(nextDaily(d.time), 'routine', 'daily')];
    const re = { on: false, after: 20, ...(settings().renudge || {}) };
    if (d.nudge === 'on' || (d.nudge !== 'off' && re.on)) {
      const mins = Math.min(180, Math.max(5, Number(d.nudgeAfter) || Number(re.after) || 20));
      out.push(at(addMinutes(nextDaily(d.time), mins), 'routine_nudge', 'daily'));
    }
    return out;
  },
  // Tracker items: the day before at 17:00 and on the day at 09:00, until the item is closed.
  pm_item(d) {
    if (!d.due || d.closed_at) return [];
    return [at(toDate(addDays(d.due, -1), '17:00'), 'pm_soon'), at(toDate(d.due, '09:00'), 'pm_due')];
  },
  bill(d) {
    if (d.finished || !d.due) return [];
    if (d.autopay) return [at(toDate(addDays(d.due, -1), '10:00'), 'bill_auto')];
    return [at(toDate(addDays(d.due, -3), '10:00'), 'bill_soon'), at(toDate(d.due, '10:00'), 'bill_due')];
  },
  obligation(d) {
    if (!d.time) return [];
    if (d.schedule === 'daily') return [at(nextDaily(d.time), 'obligation', 'daily')];
    if (d.schedule === 'weekly') return [at(nextWeekly(d.weekday, d.time), 'obligation', 'weekly')];
    return [];
  },
  settings(d) {
    const s = { ...DEFAULT_SETTINGS, ...d };
    return [
      at(nextDaily(s.morningAt), 'checkin_morning', 'daily'),
      at(nextDaily(s.eveningAt), 'checkin_evening', 'daily'),
      at(nextWeekly(s.weeklyDay, s.weeklyAt), 'checkin_weekly', 'weekly'),
    ];
  },
};
