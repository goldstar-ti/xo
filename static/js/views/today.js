import * as store from '../store.js';
import { LINES, PLAN, PLAN_FIRST } from '../content.js';
import { attachContextMenu, rowMenu } from '../ctxmenu.js';
import { editAppointment, editBill, editRoutine, editTask, payBill } from '../forms.js';
import { allTasks, currentPace, toggleTask } from '../taskdata.js';
import { prioDot } from '../taskfields.js';
import { t } from '../text.js';
import * as lkp from '../lkp.js';
import { icon, kindIcon, kindIconValue, screenIcon, SECTION_ICONS } from '../icons.js';
import { plainText } from '../markdown.js';
import { isOn } from '../modules.js';
import { button, callout, chip, disclosure, foldAllButton, leadCard, linkRow, playRing, plainLink, ribbonLayout, tag, tickBox, tint } from '../ui.js';
import { dropFab, fabSheet } from '../sheet.js';
import { enablePush } from './settings.js';
import { LAUNCH_ACTIONS } from '../bridgewidgets.js';
import { inboxList, openCapture } from './inbox.js';
import { openPlanCard } from './plan.js';
import { fmtWith } from '../strftime.js';
import { isActionable, normaliseTask } from '../tasks.js';
import { addDays, daysBetween, fmtDay, fmtDuration, fmtLong, fmtMoney, fmtTime, h, hm, relDay, toast, today, toDate, put } from '../util.js';

const dayHead = (day) => fmtWith(window.XOLook.prefs.dateLines.today, toDate(day), () => fmtLong(day));

export const live = true;

// An item's reference (XO-12) from its project's key, without loading the tracker modules.
const trackerRef = (it) => `${store.get(it.data.project)?.data?.key || '?'}-${it.data.num}`;

export function lineForToday() {
  const own = store.settings().lines.split('\n').map((s) => s.trim()).filter(Boolean);
  const matters = plainText(store.plan().answers.good_matters).trim();
  const pool = [...LINES, ...own, ...own]; // your own lines come up twice as often
  const start = new Date(new Date().getFullYear(), 0, 0);
  const dayOfYear = Math.floor((new Date() - start) / 86400000);
  // Every fourth day, show what you wrote about the life you want.
  if (matters && dayOfYear % 4 === 0) return { label: t('today.matters_label'), text: matters };
  return { text: pool[dayOfYear % pool.length] };
}

// True when yesterday had routine ticks left open and the account has been ticking before then.
function missedYesterday() {
  const yesterday = addDays(today(), -1);
  if (!store.byKind('tick').some((i) => i.day <= yesterday)) return false;
  return dayEntries(yesterday).some((e) => e.kind === 'tick' && !e.done);
}

const offline = () => document.documentElement.dataset.offline === '1';
const canAskNotify = () => 'Notification' in window && Notification.permission === 'default';

export function checkinId(type, day = today()) { return `checkin:${type}:${day}`; }

export function dayEntries(day = today()) {
  const s = store.settings();
  const weekday = toDate(day).getDay();
  const out = [];
  for (const r of isOn('routine') ? store.byKind('routine') : []) {
    if (r.data.active === false) continue;
    out.push({ time: r.data.time, label: r.data.label, kind: 'tick', mod: 'routine', ref: r.id, ico: lkp.iconOf('routine_type', r.data.type), colour: lkp.colourOf('routine_type', r.data.type), done: store.isTicked(r.id, day) });
  }
  for (const o of isOn('obligations') ? store.byKind('obligation') : []) {
    const d = o.data;
    if (d.schedule === 'daily' || (d.schedule === 'weekly' && Number(d.weekday) === weekday))
      out.push({ time: d.time, label: d.title, kind: 'tick', mod: 'obligations', ref: o.id, done: store.isTicked(o.id, day), href: '#/obligations' });
  }
  for (const a of isOn('diary') ? store.byKind('appointment') : []) {
    if (a.data.date !== day) continue;
    const tm = store.apptTimes(a.data);
    const bits = [];
    if (tm.ready < tm.leave) bits.push(t('lists.shared.get_ready', { time: fmtTime(tm.ready) }));
    if (tm.leave < tm.start) bits.push(t('lists.shared.leave', { time: fmtTime(tm.leave) }));
    out.push({ time: a.data.time, label: a.data.title, kind: 'appt', mod: 'diary', item: a, times: tm, sub: [bits.join(', ').replace(/^./, (c) => c.toUpperCase()), a.data.where].filter(Boolean).join('. ') });
  }
  const pace = currentPace();
  for (const task of isOn('tasks.timeblocks') ? allTasks() : []) {
    const d = task.data;
    if (d.today !== day || !d.at || d.archived) continue;
    out.push({ time: d.at, label: d.title, kind: 'task', mod: 'tasks', item: task, done: d.done, sub: d.est > 0 ? t('lists.shared.allow', { duration: fmtDuration(d.est * pace) }) : '' });
  }
  if (isOn('checkin')) {
    out.push({ time: s.morningAt, label: t('today.entries.morning_checkin'), kind: 'checkin', mod: 'checkin', type: 'morning', done: !!store.get(checkinId('morning', day)) });
    out.push({ time: s.eveningAt, label: t('today.entries.evening_checkin'), kind: 'checkin', mod: 'checkin', type: 'evening', done: !!store.get(checkinId('evening', day)) });
  }
  if (isOn('checkin') && weekday === Number(s.weeklyDay))
    out.push({ time: s.weeklyAt, label: t('today.entries.weekly_review'), kind: 'checkin', mod: 'checkin', type: 'weekly', done: !!store.get(checkinId('weekly', day)) });
  return out.sort((a, b) => a.time.localeCompare(b.time));
}

function nextUp(entries) {
  const now = new Date();
  // An appointment you should be getting ready for, or leaving for, comes first.
  for (const e of entries.filter((x) => x.kind === 'appt')) {
    const tm = e.times;
    if (now >= tm.start) continue;
    const base = { module: 'diary', start: tm.start, place: e.item.data.where || '', leave: tm.leave < tm.start ? tm.leave : null, title: e.label, pin: !!e.item.data.where, sub: `${fmtTime(tm.start)}${e.item.data.where ? `, ${e.item.data.where}` : ''}` };
    const dur = (to) => ({ duration: fmtDuration((to - now) / 60000) });
    if (now >= tm.leave && tm.leave < tm.start) return { ...base, head: t('today.next.leave_now'), urgent: true };
    if (now >= tm.ready) return { ...base, head: tm.leave < tm.start ? t('today.next.leave_in', dur(tm.leave)) : t('today.next.starts_in', dur(tm.start)), urgent: (tm.leave - now) < 20 * 60000 };
    if (tm.ready - now < 3 * 3600000) return { ...base, head: t(tm.ready < tm.leave ? 'today.next.get_ready_in' : 'today.next.leave_in', dur(tm.ready)) };
  }
  const nowHm = hm(now);
  const next = entries.find((e) => e.time > nowHm && !e.done);
  if (next) return { module: next.mod, head: next.label, title: t('today.next.at', { time: fmtTime(next.time) }), sub: next.sub || '' };
  const later = (isOn('diary') ? store.byKind('appointment') : [])
    .filter((a) => a.data.date > today())
    .sort((a, b) => (a.data.date + a.data.time).localeCompare(b.data.date + b.data.time))[0];
  if (later) return { head: t('today.next.nothing_timed'), title: t('today.next.next_appt', { title: later.data.title }), sub: `${relDay(later.data.date)}, ${fmtTime(later.data.time)}` };
  return { head: t('today.next.nothing_timed'), title: '', sub: '' };
}

function planNudge() {
  if (!isOn('plan') || !isOn('today.plan')) return null;
  const p = store.plan();
  if (!p.variant) return { text: t('today.nudge.not_started'), done: false, count: '0' };
  const boxes = PLAN[p.variant].flatMap((s) => s.boxes);
  const filled = boxes.filter((b) => (p.answers[b.k] || '').trim());
  if (filled.length === boxes.length) return null;
  const order = [...PLAN_FIRST.map((k) => boxes.find((b) => b.k === k)).filter(Boolean), ...boxes];
  const next = order.find((b) => !(p.answers[b.k] || '').trim());
  return { text: t('today.nudge.progress', { filled: filled.length, total: boxes.length, question: next.q }), count: t('today.phone.n_of', { n: filled.length, total: boxes.length }) };
}

const LAUNCH_ICONS = { capture: 'tabler/inbox', task: 'tabler/checkbox', appointment: 'tabler/calendar-plus', checkin: 'tabler/sun', plan: 'tabler/map', court: 'tabler/gavel', routine: 'tabler/repeat', bill: 'tabler/receipt', duty: 'tabler/scale', report: 'tabler/file-text' };

/** The check-in the Check in card opens: morning before 12:00, evening from 17:00, weekly on the weekly day, else morning. */
function launchCheckin() {
  const hour = new Date().getHours();
  if (new Date().getDay() === Number(store.settings().weeklyDay) && hour >= 12) return 'weekly';
  return hour >= 17 ? 'evening' : 'morning';
}

// A tone for a count against its amber and red limits: 'bad', 'mid' or '' (a limit of 0 is off).
const tone = (n, amber, red) => (red > 0 && n >= red ? 'bad' : amber > 0 && n >= amber ? 'mid' : '');

/** The status tiles: last check-in, tasks today and inbox, each a link. */
function kpiTiles(day) {
  const limits = store.settings().kpi;
  const tile = (key, href, value, sub, kind) => h('a', { class: 'kpi', href, 'data-kpi': key, ...(kind ? { 'data-tone': kind } : {}) },
    h('span', { class: 'kpi-label' }, t(`today.kpi.${key}`)), h('span', { class: 'kpi-value' }, value), sub && h('span', { class: 'kpi-sub' }, sub));
  const tiles = [];
  if (isOn('checkin')) {
    const last = store.byKind('checkin').map((i) => i.day).filter(Boolean).sort().pop();
    tiles.push(tile('checkin', '#/checkin', last ? relDay(last) : t('today.kpi.never')));
  }
  if (isOn('tasks')) {
    const open = allTasks().map((i) => normaliseTask(i.data)).filter((d) => !d.done && isActionable(d, day));
    const todays = open.filter((d) => d.today === day || d.due === day).length;
    const late = open.filter((d) => d.due && d.due < day).length;
    tiles.push(tile('tasks', '#/tasks', String(todays), late > 0 && t('today.kpi.overdue', { n: late }), tone(late, limits.overdueAmber, limits.overdueRed)));
  }
  if (isOn('tasks.inbox')) {
    const n = inboxList().length;
    tiles.push(tile('inbox', '#/inbox', String(n), null, tone(n, limits.inboxAmber, limits.inboxRed)));
  }
  return tiles;
}

/** The quick action cards, in the order chosen in Appearance. */
function launchCards(ids) {
  const run = {
    capture: (el) => openCapture(el),
    checkin: () => { location.hash = `#/checkin/${launchCheckin()}`; },
    plan: () => openPlanCard(),
  };
  return ids.filter((k) => k in run || k in LAUNCH_ACTIONS).filter((k) => (k === 'capture' ? isOn('tasks.inbox') : k === 'checkin' ? isOn('checkin') : true)).map((k) =>
    button([icon(LAUNCH_ICONS[k]), h('span', {}, t(`today.launch.${k}`))], { class: 'launch-card', 'data-launch': k, onclick: (e) => (run[k] ? run[k](e.currentTarget) : LAUNCH_ACTIONS[k][1]()) }));
}

/** The Today blocks as nodes, keyed as in the Appearance block order. Returns { blocks, greeting, day }; a block is false when its switch is off. horizon is how many days ahead Coming up looks. */
export function todayBlocks({ day = today(), horizon = 7 } = {}) {
  const entries = dayEntries(day);
  const line = lineForToday();
  const missed = missedYesterday();
  const up = nextUp(entries);
  const nowHm = hm(new Date());

  const off = offline();
  const lock = off ? { disabled: true } : {};
  // A tick box carries the entry's name as its label; the pop animation hangs on the entry, not the box.
  const tickFor = (e, onchange) => tickBox({ checked: e.done, label: e.label, ...lock, onchange });
  const tick = (e) => tickFor(e, (on) => {
    if (on) sessionStorage.setItem('pop', e.ref);
    store.setTick(e.ref, on).catch((err) => toast(err.message, 'bad'));
  });

  const popped = sessionStorage.getItem('pop');
  sessionStorage.removeItem('pop');
  const rows = [];
  const tiled = ribbonLayout();
  let nowPlaced = false;
  const nowRow = () => h('li', { class: 'now' }, h('span', { class: 't' }, fmtTime(nowHm)), h('span', { class: 'now-rule' }, t('today.day.now')));
  for (const e of entries) {
    if (!nowPlaced && e.time > nowHm) { rows.push(nowRow()); nowPlaced = true; }
    const past = e.time <= nowHm;
    const missed = past && !e.done && e.kind !== 'appt';
    let action = null;
    if (e.kind === 'tick') action = tick(e);
    else if (e.kind === 'task') action = tickFor(e, () => toggleTask(e.item).catch((err) => toast(err.message, 'bad')));
    else if (e.kind === 'checkin') action = e.done
      ? h('a', { class: 'tick on', href: `#/checkin/${e.type}` }, tag(t('today.done'), 'accent'))
      : playRing({ label: t(`today.tick.start_${e.type}`), ...lock, onclick: () => { location.hash = `#/checkin/${e.type}`; } });
    else action = plainLink(t('today.tick.edit'), { 'aria-label': t('today.tick.edit_aria', { label: e.label }), onclick: () => editAppointment(e.item) });
    rows.push(h('li', { 'data-module': e.mod, class: `entry k-${e.kind}${tiled ? ' has-tile' : ''}${e.done ? ' done' : ''}${past ? ' past' : ''}${missed ? ' missed' : ''}${e.ref && e.ref === popped ? ' pop' : ''}` },
      h('span', { class: 't' }, fmtTime(e.time)),
      tiled
        ? h('span', { class: 'what' }, tint(h('span', { class: 'ico entry-tile' }, icon(e.ico || screenIcon(e.mod) || kindIconValue('routine'))), e.colour), h('span', { class: 'entry-text' }, e.href ? h('a', { href: e.href }, e.label) : e.label, e.sub && h('small', {}, e.sub)))
        : h('span', { class: 'what' }, e.href ? h('a', { href: e.href }, e.label) : e.label, e.sub && h('small', {}, e.sub)),
      action));
  }
  if (!nowPlaced) rows.push(nowRow());

  const pace = currentPace();
  const picked = allTasks().filter((i) => i.data.today === day && (i.data.done || isActionable(i.data, day)));
  const needs = picked.filter((i) => !i.data.done && i.data.est > 0).reduce((sum, i) => sum + i.data.est * pace, 0);
  const evening = store.settings().eveningAt || '';
  const left = evening ? (Number(evening.slice(0, 2)) * 60 + Number(evening.slice(3, 5))) - (new Date().getHours() * 60 + new Date().getMinutes()) : 0;
  const three = picked.length
    ? h('div', {},
        h('ul', { class: 'list three' }, picked.map((task) => h('li', { class: task.data.done ? 'done' : '' },
          tickBox({ checked: task.data.done, label: t('lists.shared.done_aria', { title: task.data.title }), onchange: () => toggleTask(task).catch((err) => toast(err.message, 'bad')) }),
          button(h('span', {}, prioDot(task.data.priority), task.data.title), { variant: 'row', class: 'row-main', onclick: () => editTask(task) }),
          (task.data.done || task.data.est > 0) && h('span', { class: 'meta' }, task.data.done ? t('today.three.done') : t('lists.shared.allow', { duration: fmtDuration(task.data.est * pace) }))))),
        needs > 0 && h('p', { class: 'note' }, t('today.three.needs', { duration: fmtDuration(needs) })),
        needs > 0 && left > 0 && needs > left && h('p', { class: 'note late' }, t('today.three.over', { duration: fmtDuration(left) })))
    : h('p', { class: 'empty' }, t('today.three.empty_lead'), ' ', plainLink(t('today.three.choose'), { href: '#/tasks' }), ' ', t('today.three.empty_tail'));

  const payBox = (c) => {
    const box = tickBox({ checked: false, label: t('today.coming.mark_paid', { name: c.name }), ...lock, onchange: () => c.pay().catch((err) => { box.checked = false; toast(err.message, 'bad'); }) });
    return box;
  };

  const limit = addDays(day, horizon);
  const coming = [];
  for (const a of isOn('diary') ? store.byKind('appointment') : [])
    if (a.data.date > day && a.data.date <= addDays(day, a.data.court ? horizon * 2 : horizon))
      coming.push({ day: a.data.date, text: `${a.data.title}, ${fmtTime(a.data.time)}`, kind: 'appointment', entry: { ...a, kind: 'appointment' }, tag: t(a.data.court ? 'today.coming.court' : 'today.coming.appointment'), href: '#/diary', open: () => editAppointment(a) });
  for (const task of isOn('tasks') ? store.byKind('task') : [])
    if (isActionable(normaliseTask(task.data), day) && task.data.due && task.data.due <= limit)
      coming.push({ day: task.data.due, text: task.data.title, prio: task.data.priority, kind: 'task', entry: { ...task, kind: 'task' }, tag: t('today.coming.task_due'), href: '#/tasks', open: () => editTask(task) });
  for (const task of isOn('tasks') ? store.byKind('task') : []) {
    const d = normaliseTask(task.data);
    if (isActionable(d, day) && d.waiting?.who && d.waiting.chase && d.waiting.chase <= day)
      coming.push({ day: d.waiting.chase, text: d.title, kind: 'task', entry: { ...task, kind: 'task' }, tag: t('today.chase', { who: d.waiting.who }), href: '#/tasks/waiting', open: () => editTask(task) });
  }
  for (const b of isOn('bills') ? store.byKind('bill') : [])
    if (!b.data.finished && b.data.due <= limit)
      coming.push({ day: b.data.due, text: `${b.data.name}${b.data.amount ? `, ${fmtMoney(b.data.amount)}` : ''}`, kind: 'bill', entry: { ...b, kind: 'bill' }, tag: t(b.data.autopay ? 'today.coming.bill_auto' : 'today.coming.bill'), name: b.data.name, href: '#/bills', open: () => editBill(b), pay: b.data.autopay ? null : () => payBill(b) });
  for (const it of isOn('tracker') ? store.byKind('pm_item') : [])
    if (it.data.due && !it.data.closed_at && it.data.due <= limit)
      coming.push({ day: it.data.due, text: it.data.title, kind: 'pm_item', entry: { ...it, kind: 'pm_item' }, openRef: () => { location.hash = `#/tracker/${trackerRef(it)}`; }, tag: t('today.coming.tracker', { ref: trackerRef(it) }), href: `#/tracker/${trackerRef(it)}` });
  coming.sort((a, b) => a.day.localeCompare(b.day));

  const nudge = planNudge();

  const prefs = window.XOLook.prefs;
  const hour = new Date().getHours();
  const greeting = prefs.callMe && t(`today.greeting.${hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'}`, { name: prefs.callMe });
  const kpis = kpiTiles(day);
  const launch = launchCards(prefs.launch);
  // Blocks can be hidden and reordered in Appearance.
  const blocks = {
    kpis: isOn('today.kpis') && kpis.length > 0 && h('section', { class: 'kpi-tiles', 'aria-label': t('today.kpi.heading') }, kpis),
    launch: isOn('today.launch') && launch.length > 0 && h('section', { class: 'launch-cards', 'aria-label': t('today.launch.heading') }, launch),
    line: isOn('today.line') && window.XOLook.active().look.line !== 'hidden' && h('p', { class: 'line', 'data-ident-mod': 'plan', style: '--ib: var(--concept-plan)' }, kindIcon('block_line'), !missed && line.label && h('span', { class: 'line-label' }, `${line.label}: `), missed ? t('today.missed_line') : line.text),
    next: isOn('today.next') && h('section', { class: `next${up.urgent ? ' urgent' : ''}`, 'aria-label': t('today.next_up'), 'data-ident-mod': 'tasks', style: '--ib: var(--concept-tasks)' },
      h('p', { class: 'next-head' }, kindIcon('block_next'), up.head),
      up.title && h('p', { class: 'next-title' }, up.title),
      up.sub && h('p', { class: 'next-sub' }, up.pin && [icon('tabler/map-pin'), ' '], up.sub)),
    three: isOn('today.three') && isOn('tasks.three') && h('section', { class: 'col-side', 'data-ident-mod': 'tasks', style: '--ib: var(--concept-tasks)' }, h('div', { class: 'sec-head' }, h('h2', {}, kindIcon('block_three'), t('today.three.heading')), plainLink(t('today.three.all_tasks'), { href: '#/tasks' })), three),
    day: isOn('today.day') && h('section', { class: 'col-day', 'data-ident-mod': 'diary', style: '--ib: var(--concept-diary)' }, h('div', { class: 'sec-head' }, h('h2', {}, kindIcon('block_day'), t('today.day.heading')), isOn('routine') && plainLink(t('today.day.edit_routine'), { href: '#/routine' })),
      h('ol', { class: 'dayline' }, rows)),
    coming: isOn('today.coming') && h('section', { class: 'col-side', 'data-ident-mod': 'diary', style: '--ib: var(--concept-diary)' }, h('div', { class: 'sec-head' }, h('h2', {}, kindIcon('block_coming'), t('today.coming.heading'))),
      coming.length
        ? h('ul', { class: 'list coming' }, coming.map((c) => {
            const late = daysBetween(day, c.day) < 0;
            // The row opens its item in a form (or the tracker); the href keeps it a real link.
            const row = linkRow({ icon: kindIconValue(c.kind) || null, title: c.prio ? h('span', {}, prioDot(c.prio), c.text) : c.text, sub: `${c.tag}, ${late ? t('lists.shared.overdue_since', { day: fmtDay(c.day) }) : relDay(c.day)}`, href: c.href });
            if (c.open) row.addEventListener('click', (ev) => { ev.preventDefault(); c.open(); });
            // Paying is the row's done state, so it is a tick box beside the row, not a worded button.
            const li = h('li', { class: late ? 'late' : '' },
              row,
              c.pay && payBox(c));
            return c.entry ? attachContextMenu(li, () => rowMenu(c.entry, { anchor: li, open: c.openRef }), 'coming') : li;
          }))
        : h('p', { class: 'empty' }, t('today.coming.empty'))),
    plan: nudge && h('section', { class: 'col-side', 'data-ident-mod': 'plan', style: '--ib: var(--concept-plan)' }, h('p', { class: 'nudge' }, kindIcon('block_plan'), nudge.text, ' ', plainLink(t('today.nudge.open'), { href: '#/plan' }))),
  };
  const sittings = entries.filter((e) => e.kind === 'checkin' && e.type !== 'weekly');
  const counts = {
    day: entries.filter((e) => !e.done && e.time > nowHm).length,
    checkins: t('today.phone.n_of', { n: sittings.filter((e) => e.done).length, total: sittings.length }),
    checkinsOn: sittings.length > 0,
    three: t('today.phone.n_of', { n: picked.filter((i) => i.data.done).length, total: picked.length }),
    coming: coming.length,
    plan: nudge ? nudge.count : null,
  };
  return { blocks, greeting, day, up, counts };
}

// Below 40rem Today follows pattern C: Next up as the lead card, a ribbon of jump chips, The day open,
// and the other sections folded up. todayBlocks() is the same on both; only render() lays it out.
const PHONE = '(max-width: 39.99rem)';
const folds = {};
let watching = null;

export const leave = dropFab;

function watchPhone(root, mq) {
  if (watching) watching.mq.removeEventListener('change', watching.fn);
  const fn = () => { if (root.isConnected && root.querySelector('[data-today]')) { root.replaceChildren(); render(root); } };
  mq.addEventListener('change', fn);
  watching = { mq, fn };
}

function jump(id) {
  const el = document.getElementById(id);
  if (!el) return;
  if (el.localName === 'details' || el.localName === 'wa-details') el.open = true;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
}

function addTab({ close }) {
  const go = (fn) => () => { close(); fn(null); };
  const choices = [
    isOn('tasks') && ['add_task', 'tabler/checkbox', editTask],
    isOn('diary') && ['add_appointment', 'tabler/calendar-event', editAppointment],
    isOn('bills') && ['add_bill', 'tabler/receipt', editBill],
    isOn('routine') && ['add_routine', 'tabler/repeat', editRoutine],
  ].filter(Boolean);
  return h('ul', { class: 'fab-choices' }, choices.map(([key, ic, fn]) =>
    h('li', {}, button([icon(ic), t(`today.sheet.${key}`)], { variant: 'ghost', class: 'fab-choice', onclick: go(fn) }))));
}

function checkinTab({ close }) {
  const off = offline();
  return h('ul', { class: 'fab-choices' }, ['morning', 'evening', 'weekly'].map((type) =>
    h('li', { class: 'fab-checkin' },
      playRing({ label: t(`today.tick.start_${type}`), ...(off ? { disabled: true } : {}), onclick: () => { close(); location.hash = `#/checkin/${type}`; } }),
      h('span', {}, t(`today.entries.${type === 'weekly' ? 'weekly_review' : `${type}_checkin`}`)))));
}

/** The Next up lead card: the appointment (or entry) with its time, place and leave time. */
function phoneLead(up) {
  const meta = [];
  if (up.start) meta.push({ icon: 'tabler/clock', text: fmtTime(up.start) });
  if (up.place) meta.push({ icon: 'tabler/map-pin', text: up.place });
  if (up.leave) meta.push({ icon: 'tabler/car', text: t('today.phone.leave_at', { time: fmtTime(up.leave) }) });
  if (!up.start && up.sub) meta.push({ icon: 'tabler/clock', text: up.sub });
  const card = leadCard({
    icon: 'tabler/clock-play', label: t('today.phone.next_label'), pill: up.start ? up.head : up.title || null,
    title: up.start ? up.title : up.head, meta, solid: true, module: up.module || 'today',
  });
  card.classList.toggle('urgent', !!up.urgent);
  return card;
}

function renderPhone(root, { blocks, greeting, day, up, counts }, extras) {
  const prefs = window.XOLook.prefs;
  const hidden = (k) => prefs.hidden.includes(k) || !blocks[k];
  const ribbonStyle = ribbonLayout();
  const lead = !hidden('next') && (ribbonStyle ? phoneLead(up) : blocks.next);
  const planIcon = screenIcon('plan');
  const secIcon = { day: SECTION_ICONS.day, checkins: SECTION_ICONS.checkins, three: SECTION_ICONS.three, coming: SECTION_ICONS.coming, plan: planIcon };
  const folded = [['three', 'today.three.heading'], ['coming', 'today.coming.heading'], ['plan', 'today.phone.plan_heading']].filter(([k]) => !hidden(k));
  const showDay = !hidden('day');
  const targets = [
    showDay && ['today-day', t('today.phone.ribbon_day'), 'day'],
    showDay && counts.checkinsOn && isOn('checkin') && ['today-day', t('today.phone.ribbon_checkins'), 'checkins'],
    ...folded.map(([k]) => [`today-${k}`, t(`today.phone.ribbon_${k}`), k]),
  ].filter(Boolean);
  if (showDay) blocks.day.id = 'today-day';
  put(root,
    greeting && h('p', { class: 'greet' }, greeting),
    h('header', { class: 'page-head', 'data-today': '' }, h('h1', { style: `--mc: var(--month-${Number(day.slice(5, 7))})` }, dayHead(day)), h('div', { class: 'actions' }, foldAllButton(root))),
    ...extras,
    !ribbonStyle && !hidden('line') && blocks.line,
    !hidden('kpis') && blocks.kpis,
    !ribbonStyle && lead,
    !ribbonStyle && !hidden('launch') && blocks.launch,
    targets.length > 1 && h('nav', { class: 'ribbon', 'aria-label': t('today.phone.ribbon') },
      targets.map(([id, label, k]) => { const c = chip(label, { onclick: () => jump(id), icon: secIcon[k], count: counts[k] }); c.removeAttribute('aria-pressed'); return c; })),
    ribbonStyle && lead,
    ribbonStyle && !hidden('line') && blocks.line && (blocks.line.classList.add('today-line'), blocks.line),
    ribbonStyle && !hidden('launch') && blocks.launch,
    showDay && blocks.day,
    folded.map(([k, title], n) => {
      const d = disclosure(t(title), blocks[k], { id: `today-${k}`, icon: secIcon[k], count: counts[k], open: k in folds ? folds[k] : n === 0, onToggle: (o) => { folds[k] = o; } });
      d.classList.add('today-fold');
      return d;
    }));
  const tabs = [
    (isOn('tasks') || isOn('diary') || isOn('bills') || isOn('routine')) && { key: 'add', label: t('today.sheet.add_tab'), body: addTab },
    isOn('checkin') && { key: 'checkin', label: t('today.sheet.checkin_tab'), body: checkinTab },
  ].filter(Boolean);
  if (tabs.length) fabSheet({ label: t('today.sheet.fab'), icon: 'tabler/plus', tabs });
}

export function render(root) {
  dropFab();
  const { blocks, greeting, day, up, counts } = todayBlocks();
  const off = offline();
  const prefs = window.XOLook.prefs;
  const firstRun = store.byKind('tick').length === 0 && canAskNotify();
  const notify = firstRun && h('section', { class: 'callout-slot' }, callout([
    h('p', {}, t('today.notify_body')),
    button(t('today.notify_on'), { class: 'small', onclick: (ev) => enablePush().then(() => ev.target.closest('.callout-slot')?.remove()).catch((err) => toast(err.message, 'bad')) }),
  ], { kind: 'neutral', icon: 'tabler/bell' }));
  const offlineNote = off && h('section', { class: 'callout-slot' }, callout(t('today.offline'), { kind: 'warning', icon: 'tabler/wifi-off' }));
  const mq = window.matchMedia(PHONE);
  watchPhone(root, mq);
  if (mq.matches) return renderPhone(root, { blocks, greeting, day, up, counts }, [offlineNote, notify]);
  put(root,
    greeting && h('p', { class: 'greet' }, greeting),
    h('header', { class: 'page-head', 'data-today': '' }, h('h1', { style: `--mc: var(--month-${Number(day.slice(5, 7))})` }, dayHead(day))),
    offlineNote,
    notify,
    prefs.blocks.filter((k) => !prefs.hidden.includes(k)).map((k) => blocks[k]),
  );
}
