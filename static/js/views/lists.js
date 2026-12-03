// The plain list screens: diary, routine, bills, obligations. Tasks has its own screen (views/tasks.js).
import { attachContextMenu, rowMenu } from '../ctxmenu.js';
import { customMeta } from '../customfields.js';
import * as store from '../store.js';
import * as lkp from '../lkp.js';
import { calendarLink, editAppointment, editBill, editObligation, editReport, editRoutine, payBill } from '../forms.js';
import { screenName } from '../names.js';
import { t, text } from '../text.js';
import { icon, kindIconValue, screenIcon, SECTION_ICONS } from '../icons.js';
import { renderMarkdown } from '../markdown.js';
import { button, callout, chip, disclosure, foldAllButton, leadCard as xoLead, linkRow, menu, progress, ribbonLayout, segmented, tickBox, tint } from '../ui.js';
import { dropFab, fabSheet } from '../sheet.js';
import { quickAdd, taskRow } from './tasks.js';
import { fmtWith } from '../strftime.js';
import { addDays, daysBetween, fmtDay, fmtLong, fmtMoney, fmtTime, h, hm, relDay, toast, today, toDate, put } from '../util.js';

const fail = (err) => toast(err.message, 'bad');
const cap = (value) => value.charAt(0).toUpperCase() + value.slice(1);
const addBtn = (label, onclick, extra = '') => button([icon('tabler/plus'), label], { variant: 'ghost', class: `small add-btn ${extra}`.trim(), onclick });
// A whole-row link that opens a form: the href keeps it a real link, the click opens the form instead.
const openRow = (props, open) => {
  const row = linkRow(props);
  row.addEventListener('click', (ev) => { ev.preventDefault(); open(); });
  return row;
};
const sortAppts = (a, b) => (a.data.date + a.data.time).localeCompare(b.data.date + b.data.time);

function apptRow(a, tiled = false) {
  const d = a.data;
  const tm = store.apptTimes(d);
  const bits = [];
  if (tm.ready < tm.leave) bits.push(t('lists.shared.get_ready', { time: fmtTime(tm.ready) }));
  if (tm.leave < tm.start) bits.push(t('lists.shared.leave', { time: fmtTime(tm.leave) }));
  const sub = [d.where, cap(bits.join(', ')), ...customMeta('appointment', d.custom)].filter(Boolean).join('. ');
  // The row opens the edit form; the href keeps it a real link. Copy to calendar sits in the row's menu.
  const row = linkRow({
    icon: tiled ? (d.court ? 'tabler/gavel' : screenIcon('diary')) : kindIconValue('appointment') || null,
    ...(tiled ? { tile: true } : {}),
    title: [d.title, d.court && h('span', { class: 'tag' }, t('lists.shared.court'))],
    sub: [sub, d.notes && h('small', { class: 'md compact' }, renderMarkdown(d.notes))],
    href: '#/diary',
  });
  row.addEventListener('click', (ev) => { ev.preventDefault(); editAppointment(a); });
  const li = h('li', { class: d.court && tiled ? 'tile-court' : '' },
    h('span', { class: 't' }, fmtTime(d.time)),
    row,
    menu({ label: t('lists.diary.actions'), items: [{ label: t('lists.diary.to_calendar'), icon: 'tabler/calendar-plus', run: () => window.open(calendarLink(d), '_blank', 'noopener,noreferrer') }] }));
  return attachContextMenu(li, () => rowMenu({ ...a, kind: 'appointment' }, { anchor: li }), 'appointment');
}

// Month colours: the style that gives a day's heading its month colour, and a heading where the month changes.
const MONTH_YEAR = new Intl.DateTimeFormat('en-AU', { month: 'long', year: 'numeric' });
const monthStyle = (day) => `--mc: var(--month-${Number(day.slice(5, 7))})`;
const monthDivider = (day, prev) => (prev && prev.slice(0, 7) !== day.slice(0, 7) ? h('h2', { class: 'month-divider' }, MONTH_YEAR.format(toDate(day))) : null);

const diaryHead = (day) => fmtWith(window.XOLook.prefs.dateLines.diary, toDate(day), () => fmtLong(day));

function apptGroups(list, tiled = false) {
  const days = [...new Set(list.map((a) => a.data.date))];
  return days.map((day, n) => [
    monthDivider(day, days[n - 1]),
    h('div', { class: 'group', style: monthStyle(day) },
      h('h2', {}, diaryHead(day), h('span', { class: 'meta' }, relDay(day))),
      h('ul', { class: 'list timed' }, list.filter((a) => a.data.date === day).map((a) => apptRow(a, tiled)))),
  ]);
}

/** The diary list: upcoming days, then a Past disclosure. ahead is a number of days; 0 shows every upcoming appointment. Returns an array of nodes. */
export function diaryPart({ ahead = 0 } = {}) {
  const day = today();
  const last = ahead > 0 ? addDays(day, ahead) : '';
  const appts = store.byKind('appointment').sort(sortAppts);
  const upcoming = appts.filter((a) => a.data.date >= day && (!last || a.data.date <= last));
  const past = appts.filter((a) => a.data.date < day).reverse().slice(0, 15);
  return [
    upcoming.length ? apptGroups(upcoming) : h('p', { class: 'empty' }, t('lists.diary.empty')),
    past.length > 0 && !ahead && disclosure(t('lists.diary.past', { count: past.length }), apptGroups(past)),
  ];
}

// Below 40rem the Diary follows pattern C: a view switch (Agenda or Week), chips for Today, Tomorrow,
// This week and Later, the next appointment as the lead card, and each other day folded up. diaryPart()
// is the same on both; only render() lays it out.
export const PHONE = '(max-width: 39.99rem)';
const folds = {};
let mode = 'agenda';
let watching = null;

export function watchPhone(root, mq, view, marker) {
  if (watching) watching.mq.removeEventListener('change', watching.fn);
  const fn = () => { if (root.isConnected && root.querySelector(marker)) { root.replaceChildren(); view.render(root); } };
  mq.addEventListener('change', fn);
  watching = { mq, fn };
}

export function jump(id) {
  const el = document.getElementById(id);
  if (!el) return;
  if (el.localName === 'details' || el.localName === 'wa-details') el.open = true;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
}

/** The next appointment from now: later today (or tomorrow onward), else null. */
function nextAppt(upcoming, day) {
  const now = hm(new Date());
  return upcoming.find((a) => a.data.date > day || a.data.time >= now) || null;
}

function leadCard(a) {
  const d = a.data;
  const tm = store.apptTimes(d);
  const bits = [];
  if (tm.ready < tm.leave) bits.push(t('lists.shared.get_ready', { time: fmtTime(tm.ready) }));
  if (tm.leave < tm.start) bits.push(t('lists.shared.leave', { time: fmtTime(tm.leave) }));
  const row = linkRow({
    icon: kindIconValue('appointment') || null,
    title: [d.title, d.court && h('span', { class: 'tag' }, t('lists.shared.court'))],
    sub: [d.where, cap(bits.join(', '))].filter(Boolean).join('. '),
    href: '#/diary',
  });
  row.addEventListener('click', (ev) => { ev.preventDefault(); editAppointment(a); });
  return h('section', { class: 'diary-lead', 'aria-label': t('lists.diary.phone.lead') },
    h('p', { class: 'diary-lead-when' }, fmtTime(d.time), ' ', h('span', { class: 'meta' }, `${fmtLong(d.date)}, ${relDay(d.date)}`)),
    h('div', { class: 'diary-lead-row' }, row,
      menu({ label: t('lists.diary.actions'), items: [{ label: t('lists.diary.to_calendar'), icon: 'tabler/calendar-plus', run: () => window.open(calendarLink(d), '_blank', 'noopener,noreferrer') }] })));
}

// The Ribbon-layout lead: the shared lead card with the time, place and leave time, and the row menu.
function leadCardRibbon(a, day) {
  const d = a.data;
  const tm = store.apptTimes(d);
  const meta = [{ icon: 'tabler/clock', text: fmtTime(d.time) }];
  if (d.where) meta.push({ icon: 'tabler/map-pin', text: d.where });
  if (tm.leave < tm.start) meta.push({ icon: 'tabler/car', text: t('lists.shared.leave', { time: fmtTime(tm.leave) }) });
  const title = h('a', { href: '#/diary', onclick: (ev) => { ev.preventDefault(); editAppointment(a); } }, d.title);
  const card = xoLead({
    icon: d.court ? 'tabler/gavel' : screenIcon('diary'), label: t('lists.diary.phone.lead'), pill: d.date === day ? fmtLong(d.date) : `${fmtLong(d.date)}, ${relDay(d.date)}`,
    title: [title, d.court && h('span', { class: 'tag' }, t('lists.shared.court'))], meta, solid: document.documentElement.dataset.kit === 'ribbon', module: 'diary',
    actions: [menu({ label: t('lists.diary.actions'), items: [{ label: t('lists.diary.to_calendar'), icon: 'tabler/calendar-plus', run: () => window.open(calendarLink(d), '_blank', 'noopener,noreferrer') }] })],
  });
  card.id = 'diary-lead';
  return card;
}

const DOW = new Intl.DateTimeFormat('en-AU', { weekday: 'short' });

// Seven buttons from today: weekday, day number and a dot when the day has an appointment.
function dateStrip(appts, day) {
  const busy = new Set(appts.map((a) => a.data.date));
  return h('div', { class: 'diary-strip', role: 'group', 'aria-label': t('lists.diary.phone.strip_aria') },
    [...Array(7)].map((_, i) => {
      const d = addDays(day, i);
      const b = h('button', { type: 'button', class: `diary-strip-day${i === 0 ? ' now' : ''}${busy.has(d) ? ' busy' : ''}`, 'aria-label': fmtLong(d) },
        h('span', { class: 'dow' }, DOW.format(toDate(d))), h('strong', {}, String(Number(d.slice(8, 10)))), h('i', { class: 'dot', 'aria-hidden': 'true' }));
      b.addEventListener('click', () => jump(document.getElementById(`diary-day-${d}`) ? `diary-day-${d}` : 'diary-lead'));
      return b;
    }));
}

function renderPhone(root) {
  const tiled = ribbonLayout();
  const day = today();
  const appts = store.byKind('appointment').sort(sortAppts);
  const upcoming = appts.filter((a) => a.data.date >= day);
  const lead = nextAppt(upcoming, day);
  const weekEnd = addDays(day, 6);
  const rest = upcoming.filter((a) => a !== lead && (mode !== 'week' || a.data.date <= weekEnd));
  const past = mode === 'agenda' ? appts.filter((a) => a.data.date < day).reverse().slice(0, 15) : [];
  const days = [...new Set(rest.map((a) => a.data.date))];
  const buckets = [
    ['today', (d) => d === day],
    ['tomorrow', (d) => d === addDays(day, 1)],
    ['week', (d) => d > addDays(day, 1) && d <= weekEnd],
    ['later', (d) => d > weekEnd],
  ].map(([k, test]) => [k, days.find(test), test]);
  const onDay = (d) => rest.filter((a) => a.data.date === d).length;
  const modeSwitch = segmented(t('lists.diary.phone.view_aria'),
    tiled
      ? [['agenda', [icon('tabler/list-details'), h('span', { class: 'xo-sr' }, t('lists.diary.phone.agenda'))]], ['week', [icon('tabler/calendar-week'), h('span', { class: 'xo-sr' }, t('lists.diary.phone.week'))]]]
      : [['agenda', t('lists.diary.phone.agenda')], ['week', t('lists.diary.phone.week')]],
    { value: mode, bare: tiled, onchange: (v) => { mode = v; root.replaceChildren(); diary.render(root); } });
  put(root,
    h('header', { class: 'page-head', 'data-diary': '' }, h('h1', {}, screenName('diary')),
      h('div', { class: 'actions' }, [modeSwitch, foldAllButton(root)]),
      // On its own row so the switch keeps its full width.
      !tiled && addBtn(t('lists.diary.add'), () => editAppointment(), 'diary-add')),
    h('nav', { class: 'ribbon', 'aria-label': t('lists.diary.phone.ribbon') },
      buckets.map(([k, target, test]) => {
        const c = chip(t(`lists.diary.phone.chip_${k}`), {
          onclick: () => jump(`diary-day-${target}`), ...(target ? {} : { disabled: true }),
          ...(tiled ? { icon: SECTION_ICONS[k], count: days.filter(test).reduce((sum, d) => sum + onDay(d), 0) } : {}),
        });
        c.removeAttribute('aria-pressed');
        return c;
      })),
    tiled && dateStrip(upcoming, day),
    lead ? (tiled ? leadCardRibbon(lead, day) : leadCard(lead)) : h('p', { class: 'empty' }, t('lists.diary.empty')),
    days.map((d, n) => {
      const prevDay = n > 0 ? days[n - 1] : null;
      const bucket = buckets.find(([, , test]) => test(d))?.[0];
      const fold = disclosure(diaryHead(d), h('ul', { class: 'list timed' }, rest.filter((a) => a.data.date === d).map((a) => apptRow(a, tiled))), {
        id: `diary-day-${d}`, badge: h('span', { class: 'meta' }, relDay(d)),
        ...(tiled ? { icon: SECTION_ICONS[bucket], count: onDay(d) } : {}),
        open: d in folds ? folds[d] : n === 0, onToggle: (o) => { folds[d] = o; },
      });
      fold.classList.add('diary-fold');
      fold.style.setProperty('--mc', `var(--month-${Number(d.slice(5, 7))})`);
      return [monthDivider(d, prevDay), fold];
    }),
    past.length > 0 && Object.assign(disclosure(t('lists.diary.past', { count: past.length }), apptGroups(past, tiled), {
      id: 'diary-past', open: !!folds.past, onToggle: (o) => { folds.past = o; },
    }), { className: 'xo-disc diary-fold' }));
  fabSheet({
    label: t('lists.diary.phone.fab'),
    icon: tiled ? 'tabler/calendar-plus' : 'tabler/plus',
    tabs: [
      { key: 'new', label: t('lists.diary.phone.new_tab'), body: ({ close }) => h('ul', { class: 'fab-choices' },
        h('li', {}, button([icon('tabler/calendar-event'), t('lists.diary.add')], { variant: 'ghost', class: 'fab-choice', onclick: () => { close(); editAppointment(); } }))) },
      lead && { key: 'copy', label: t('lists.diary.phone.copy_tab'), body: ({ close }) => h('div', { class: 'diary-copy' },
        h('p', {}, `${lead.data.title}, ${fmtLong(lead.data.date)} ${fmtTime(lead.data.time)}`),
        button([icon('tabler/calendar-plus'), t('lists.diary.to_calendar')], { variant: 'ghost', class: 'fab-choice', onclick: () => { close(); window.open(calendarLink(lead.data), '_blank', 'noopener,noreferrer'); } })) },
    ].filter(Boolean),
  });
}

export const diary = {
  live: true,
  leave: dropFab,
  render(root) {
    dropFab();
    const mq = window.matchMedia(PHONE);
    watchPhone(root, mq, diary, '[data-diary]');
    if (mq.matches) return renderPhone(root);
    put(root,
      h('header', { class: 'page-head', 'data-diary': '' }, h('h1', {}, screenName('diary')), h('div', { class: 'actions' }, foldAllButton(root), addBtn(t('lists.diary.add'), () => editAppointment()))),
      diaryPart(),
    );
  },
};

const byTime = (a, b) => (a.data.time || '').localeCompare(b.data.time || '');
const isDo = (r) => store.ruleOf(r.data) === 'do';

// One routine row: its time, a whole-row link that opens its editor, and the seven-day dots.
function routineRow(r, days, tiled = ribbonLayout()) {
  const meta = customMeta('routine', r.data.custom);
  const sub = [r.data.active === false && t('lists.routine.reminder_off'), ...meta].filter(Boolean).join(', ');
  // The row opens its editor; the href keeps it a real link.
  const row = linkRow({ title: r.data.label, sub, href: '#/routine', ...(tiled ? { icon: lkp.iconOf('routine_type', r.data.type) || screenIcon('routine'), tile: true } : {}) });
  tint(row.querySelector('.link-row-tile'), lkp.colourOf('routine_type', r.data.type));
  row.addEventListener('click', (ev) => { ev.preventDefault(); editRoutine(r); });
  const li = h('li', { class: r.data.active === false ? 'off' : '' },
    h('span', { class: 't' }, fmtTime(r.data.time)),
    row,
    isDo(r)
      ? h('span', { class: 'dots', 'aria-label': t('lists.routine.ticked', { count: days.filter((d) => store.isTicked(r.id, d)).length }) },
        days.map((d) => h('i', { class: store.isTicked(r.id, d) ? 'on' : '' })))
      : h('span', { class: 'meta' }, t(`forms.routine.rules.${store.ruleOf(r.data)}`)));
  return attachContextMenu(li, () => rowMenu({ ...r, kind: 'routine' }, { anchor: li }), 'routine');
}

const routineDays = () => [...Array(7)].map((_, i) => addDays(today(), i - 6));
const routineList = (list, tiled = false) => h('ul', { class: 'list timed' }, list.map((r) => routineRow(r, routineDays(), tiled || ribbonLayout())));

/** The routine list with its seven-day dots, or an empty note. Returns one node. */
export function routinePart() {
  const list = store.byKind('routine').sort(byTime);
  if (!list.length) return h('p', { class: 'empty' }, t('lists.routine.empty'));
  return routineList(list);
}

// Below 40rem Routine follows pattern C: no view switch; chips that jump to Morning, Afternoon and
// Evening (before noon, noon to 5 pm, after); the next item still to tick as the lead card, with its tick
// box; the three parts of the day folded up (first open); a sheet with New routine item.
const routineFolds = {};
const PARTS = [['morning', (time) => time < '12:00'], ['afternoon', (time) => time >= '12:00' && time < '17:00'], ['evening', (time) => time >= '17:00']];

function renderRoutinePhone(root) {
  const tiled = ribbonLayout();
  const list = store.byKind('routine').sort(byTime);
  const now = hm(new Date());
  const todo = list.filter((r) => isDo(r) && r.data.active !== false && !store.isTicked(r.id));
  const lead = todo.find((r) => r.data.time >= now) || todo[0] || null;
  const parts = PARTS.map(([k, test]) => [k, list.filter((r) => test(r.data.time))]).filter(([, items]) => items.length);
  const left = (k) => (parts.find(([p]) => p === k)?.[1] || []).filter((r) => isDo(r) && r.data.active !== false && !store.isTicked(r.id)).length;
  let leadNode = h('p', { class: 'empty' }, t('lists.routine.empty'));
  if (lead) {
    const box = tickBox({ checked: false, label: t('lists.routine.phone.mark_done', { name: lead.data.label }), onchange: () => store.setTick(lead.id, true).catch((err) => { box.checked = false; fail(err); }) });
    const row = linkRow({ title: lead.data.label, sub: fmtTime(lead.data.time), href: '#/routine' });
    row.addEventListener('click', (ev) => { ev.preventDefault(); editRoutine(lead); });
    leadNode = tiled
      ? xoLead({
        icon: 'tabler/clock-play', label: t('lists.routine.phone.next'), module: 'routine',
        title: h('a', { href: '#/routine', onclick: (ev) => { ev.preventDefault(); editRoutine(lead); } }, lead.data.label),
        meta: [{ icon: 'tabler/clock', text: fmtTime(lead.data.time) }], actions: [box],
      })
      : h('section', { class: 'routine-lead', 'aria-label': t('lists.routine.phone.lead') },
        h('p', { class: 'tasks-lead-label' }, t('lists.routine.phone.next')),
        h('div', { class: 'tasks-lead-row' }, box, row));
  } else if (list.length) leadNode = h('section', { class: 'routine-lead', 'aria-label': t('lists.routine.phone.lead') }, h('p', { class: 'note' }, t('lists.routine.phone.all_done')));
  put(root,
    h('header', { class: 'page-head', 'data-routine': '' }, h('h1', {}, screenName('routine')), h('div', { class: 'actions' }, foldAllButton(root))),
    h('nav', { class: 'ribbon', 'aria-label': t('lists.routine.phone.ribbon') },
      PARTS.map(([k]) => {
        const c = chip(t(`lists.routine.phone.chip_${k}`), {
          onclick: () => jump(`routine-${k}`), ...(parts.some(([p]) => p === k) ? {} : { disabled: true }),
          ...(tiled ? { icon: SECTION_ICONS[k], count: left(k) } : {}),
        });
        c.removeAttribute('aria-pressed');
        return c;
      })),
    leadNode,
    parts.map(([k, items], n) => {
      const fold = disclosure(t(`lists.routine.phone.fold_${k}`), routineList(items, tiled), {
        id: `routine-${k}`,
        ...(tiled
          ? { icon: SECTION_ICONS[k], count: t('today.phone.n_of', { n: items.filter(isDo).filter((r) => store.isTicked(r.id)).length, total: items.filter(isDo).length }) }
          : { badge: h('span', { class: 'meta' }, String(items.length)) }),
        open: k in routineFolds ? routineFolds[k] : n === 0, onToggle: (o) => { if (o === (n === 0)) delete routineFolds[k]; else routineFolds[k] = o; },
      });
      fold.classList.add('routine-fold');
      return fold;
    }));
  fabSheet({
    label: t('lists.routine.phone.fab'),
    icon: 'tabler/plus',
    tabs: [
      { key: 'new', label: t('lists.routine.phone.new_tab'), body: ({ close }) => h('ul', { class: 'fab-choices' },
        h('li', {}, button([icon('tabler/clock-plus'), t('lists.routine.add')], { variant: 'ghost', class: 'fab-choice', onclick: () => { close(); editRoutine(); } }))) },
    ],
  });
}

export const routine = {
  live: true,
  leave: dropFab,
  render(root) {
    dropFab();
    const mq = window.matchMedia(PHONE);
    if (document.body.dataset.view === 'routine') {
      watchPhone(root, mq, routine, '[data-routine]');
      if (mq.matches) return renderRoutinePhone(root);
    }
    put(root,
      h('header', { class: 'page-head', 'data-routine': '' }, h('h1', {}, screenName('routine')), h('div', { class: 'actions' }, addBtn(t('lists.routine.add'), () => editRoutine()))),
      h('p', { class: 'note' }, t('lists.routine.note')),
      routinePart(),
    );
  },
};

const openBills = (day, ahead = 0) => store.byKind('bill').filter((b) => !b.data.finished && (!ahead || b.data.due <= addDays(day, ahead))).sort((a, b) => a.data.due.localeCompare(b.data.due));
const sumOf = (list) => list.reduce((sum, b) => sum + (Number(b.data.amount) || 0), 0);

function billRow(b, day, tiled = false) {
  const d = b.data;
  const late = d.due < day;
  const due = t('lists.bills.due', { when: relDay(d.due) }) + (daysBetween(day, d.due) > 6 ? '' : `, ${fmtDay(d.due)}`);
  const sub = [late ? t('lists.bills.overdue_since', { day: fmtDay(d.due) }) : due,
    d.autopay && t('lists.bills.paid_automatically'), d.repeat !== 'none' && d.repeat, ...customMeta('bill', d.custom)].filter(Boolean).join(', ');
  const box = tickBox({ checked: false, label: t('lists.bills.mark_paid', { name: d.name }), onchange: () => payBill(b).catch((err) => { box.checked = false; fail(err); }) });
  const li = h('li', { class: late ? 'late' : '' },
    box,
    openRow({ title: d.name, sub, href: '#/bills', ...(tiled ? { icon: screenIcon('bills'), tile: true } : {}) }, () => editBill(b)),
    h('span', { class: tiled && d.amount > 0 ? 'amount amount-pill' : 'amount' }, d.amount > 0 ? fmtMoney(d.amount) : ''));
  return attachContextMenu(li, () => rowMenu({ ...b, kind: 'bill' }, { anchor: li }), 'bill');
}

/** The open bills: a due-in-30-days figure, then the list. ahead is a number of days; 0 shows every open bill. Returns an array of nodes. */
export function billsPart({ ahead = 0, flow = false } = {}) {
  const day = today();
  const open = openBills(day, ahead);
  const total = sumOf(open.filter((b) => b.data.due <= addDays(day, 30)));
  return [
    open.length > 0 && h('p', { class: 'figure' }, h('strong', {}, fmtMoney(total)), ' ', t('lists.bills.due_next_30')),
    open.length ? h('ul', { class: flow ? 'list bills flow' : 'list bills' }, open.map((b) => billRow(b, day))) : h('p', { class: 'empty' }, t('lists.bills.empty')),
  ];
}

// Below 40rem Bills follows pattern C: no view switch; filter chips (Due this week, Due this month,
// Paid by hand, Automatic; one at a time, each narrows the fold-ups); the next bill and the 30 day
// total as the lead card; Due soon, Later and Paid recently folded up; a sheet with New bill and Totals.
const billFolds = {};
let billFilter = '';
const BILL_FILTERS = {
  week: (b, day) => b.data.due <= addDays(day, 6),
  month: (b, day) => b.data.due.slice(0, 7) <= day.slice(0, 7),
  hand: (b) => !b.data.autopay,
  auto: (b) => !!b.data.autopay,
};

// The Ribbon-layout lead: the bill to pay next, with a tick to say it is paid.
let billTab = 'open';

function billLead(b, day) {
  const d = b.data;
  const late = d.due < day;
  const n = daysBetween(d.due, day);
  const pill = late ? (n === 1 ? t('lists.bills.phone.late_one') : t('lists.bills.phone.late', { n })) : d.due === day ? t('lists.bills.phone.due_today') : null;
  const meta = [{ icon: 'tabler/calendar-due', text: late ? t('lists.bills.overdue_since', { day: fmtDay(d.due) }) : t('lists.bills.due', { when: relDay(d.due) }) + (daysBetween(day, d.due) > 6 ? '' : `, ${fmtDay(d.due)}`) }];
  if (d.repeat && d.repeat !== 'none') meta.push({ icon: 'tabler/repeat', text: d.repeat });
  meta.push(d.autopay ? { icon: 'tabler/credit-card', text: t('lists.bills.paid_automatically') } : { icon: 'tabler/hand-finger', text: t('lists.bills.phone.by_hand') });
  const box = tickBox({ checked: false, label: t('lists.bills.mark_paid', { name: d.name }), onchange: () => payBill(b).catch((err) => { box.checked = false; fail(err); }) });
  const card = xoLead({
    icon: 'tabler/receipt', label: t('lists.bills.phone.pay_next'), pill,
    title: h('a', { href: '#/bills', onclick: (ev) => { ev.preventDefault(); editBill(b); } }, d.amount > 0 ? `${d.name}, ${fmtMoney(d.amount)}` : d.name),
    meta, solid: document.documentElement.dataset.kit === 'ribbon', module: 'bills',
    actions: [h('label', { class: 'lead-tick' }, box, t('lists.bills.phone.tick_paid')),
      menu({ label: t('lists.diary.actions'), items: [{ label: t('common.menu.edit'), icon: 'tabler/pencil', run: () => editBill(b) }] })],
  });
  card.id = 'bills-lead';
  return card;
}

function renderBillsRibbon(root) {
  const day = today();
  const open = openBills(day);
  const month = day.slice(0, 7);
  const paidAll = store.byKind('bill').filter((b) => b.data.lastPaid && b.data.lastPaid.slice(0, 7) === month).sort((a, b) => b.data.lastPaid.localeCompare(a.data.lastPaid));
  const keep = (b) => (billTab === 'overdue' ? b.data.due < day : billTab === 'autopay' ? !!b.data.autopay : true);
  const shown = billTab === 'paid' ? [] : open.filter(keep);
  const lead = shown[0] || null;
  const rest = shown.slice(1);
  const soon = rest.filter((b) => b.data.due <= addDays(day, 6));
  const later = rest.filter((b) => b.data.due > addDays(day, 6));
  const paid = billTab === 'overdue' ? [] : paidAll.filter((b) => billTab !== 'autopay' || b.data.autopay);
  const stat = (k, list, extra = '') => h('div', { class: `bill-stat ${extra}`.trim() }, h('span', { class: 'bill-stat-label' }, t(`lists.bills.phone.${k}`)), h('strong', {}, fmtMoney(sumOf(list))));
  const upTo = (n) => open.filter((b) => b.data.due >= day && b.data.due <= addDays(day, n));
  const total7 = sumOf(open.filter((b) => b.data.due <= addDays(day, 6)));
  const total30 = sumOf(open.filter((b) => b.data.due <= addDays(day, 30)));
  const totalHand = sumOf(open.filter((b) => b.data.due <= addDays(day, 30) && !b.data.autopay));
  const chips = [['open', open.length], ['overdue', open.filter((b) => b.data.due < day).length], ['autopay', open.filter((b) => b.data.autopay).length], ['paid', paidAll.length]];
  const sections = [
    ['soon', soon, (list) => h('ul', { class: 'list bills' }, list.map((b) => billRow(b, day, true)))],
    ['later', later, (list) => h('ul', { class: 'list bills' }, list.map((b) => billRow(b, day, true)))],
    ['paid', paid, (list) => h('ul', { class: 'list bills paid' }, list.map((b) => h('li', {},
      openRow({ title: b.data.name, sub: t('lists.bills.phone.paid_on', { day: fmtDay(b.data.lastPaid) }), href: '#/bills', icon: screenIcon('bills'), tile: true }, () => editBill(b)),
      h('span', { class: b.data.amount > 0 ? 'amount amount-pill' : 'amount' }, b.data.amount > 0 ? fmtMoney(b.data.amount) : '')))), () => fmtMoney(sumOf(paid))],
  ].filter(([, list]) => list.length);
  const fold = (k) => (k === 'paid' ? 'fold_paid_month' : `fold_${k}`);
  put(root,
    h('header', { class: 'page-head', 'data-bills': '' }, h('h1', {}, screenName('bills')), h('div', { class: 'actions' }, foldAllButton(root))),
    h('nav', { class: 'ribbon', 'aria-label': t('lists.bills.phone.ribbon') },
      chips.map(([k, count]) => chip(t(`lists.bills.phone.${k}`), {
        pressed: billTab === k, icon: SECTION_ICONS[k], count, tick: false,
        onclick: () => { billTab = billTab === k ? 'open' : k; root.replaceChildren(); bills.render(root); },
      }))),
    h('div', { class: 'bill-stats', role: 'group', 'aria-label': t('lists.bills.phone.stats_aria') },
      stat('overdue', open.filter((b) => b.data.due < day), 'late'), stat('next7', upTo(6)), stat('next30', upTo(29))),
    lead ? billLead(lead, day) : h('p', { class: 'empty' }, open.length ? t('lists.bills.phone.filter_empty') : t('lists.bills.empty')),
    sections.map(([k, list, body, total], n) => {
      const f = disclosure(t(`lists.bills.phone.${fold(k)}`), body(list), {
        id: `bills-${k}`, icon: SECTION_ICONS[k], count: k === 'paid' ? total() : list.length,
        open: k in billFolds ? billFolds[k] : n === 0, onToggle: (o) => { if (o === (n === 0)) delete billFolds[k]; else billFolds[k] = o; },
      });
      f.classList.add('bills-fold');
      return f;
    }));
  billFab(total7, total30, totalHand);
}

function billFab(total7, total30, totalHand) {
  const choice = (iconName, label, run) => h('li', {}, button([icon(iconName), label], { variant: 'ghost', class: 'fab-choice', onclick: run }));
  fabSheet({
    label: t('lists.bills.phone.fab'),
    icon: 'tabler/plus',
    tabs: [
      { key: 'new', label: t('lists.bills.phone.new_tab'), body: ({ close }) => h('ul', { class: 'fab-choices' },
        choice('tabler/receipt', t('lists.bills.add'), () => { close(); editBill(); })) },
      { key: 'totals', label: t('lists.bills.phone.totals_tab'), body: () => h('ul', { class: 'bills-totals' },
        [[t('lists.bills.phone.total_7'), total7], [t('lists.bills.phone.total_30'), total30], [t('lists.bills.phone.total_hand'), totalHand]]
          .map(([label, sum]) => h('li', {}, h('span', {}, label), h('strong', {}, fmtMoney(sum))))) },
    ],
  });
}

function renderBillsPhone(root) {
  if (ribbonLayout()) return renderBillsRibbon(root);
  const day = today();
  const open = openBills(day);
  const lead = open[0] || null;
  const keep = (b) => !billFilter || BILL_FILTERS[billFilter](b, day);
  const rest = open.filter((b) => b !== lead && keep(b));
  const soon = rest.filter((b) => b.data.due <= addDays(day, 6));
  const later = rest.filter((b) => b.data.due > addDays(day, 6));
  const since = addDays(day, -30);
  const paid = !billFilter || billFilter === 'hand' || billFilter === 'auto'
    ? store.byKind('bill').filter((b) => b.data.lastPaid && b.data.lastPaid >= since && keep(b)).sort((a, b) => b.data.lastPaid.localeCompare(a.data.lastPaid)) : [];
  const total30 = sumOf(open.filter((b) => b.data.due <= addDays(day, 30)));
  const total7 = sumOf(open.filter((b) => b.data.due <= addDays(day, 6)));
  const totalHand = sumOf(open.filter((b) => b.data.due <= addDays(day, 30) && !b.data.autopay));
  const sections = [
    ['soon', soon, (list) => h('ul', { class: 'list bills' }, list.map((b) => billRow(b, day)))],
    ['later', later, (list) => h('ul', { class: 'list bills' }, list.map((b) => billRow(b, day)))],
    ['paid', paid, (list) => h('ul', { class: 'list bills paid' }, list.map((b) => h('li', {},
      openRow({ title: b.data.name, sub: t('lists.bills.phone.paid_on', { day: fmtDay(b.data.lastPaid) }), href: '#/bills' }, () => editBill(b)),
      h('span', { class: 'amount' }, b.data.amount > 0 ? fmtMoney(b.data.amount) : ''))))],
  ].filter(([, list]) => list.length);
  put(root,
    h('header', { class: 'page-head', 'data-bills': '' }, h('h1', {}, screenName('bills')), h('div', { class: 'actions' }, foldAllButton(root))),
    h('nav', { class: 'ribbon', 'aria-label': t('lists.bills.phone.ribbon') },
      Object.keys(BILL_FILTERS).map((k) => chip(t(`lists.bills.phone.chip_${k}`), {
        pressed: billFilter === k, onclick: () => { billFilter = billFilter === k ? '' : k; root.replaceChildren(); bills.render(root); },
      }))),
    lead ? h('section', { class: 'bills-lead', 'aria-label': t('lists.bills.phone.lead') },
      h('p', { class: 'figure' }, h('strong', {}, fmtMoney(total30)), ' ', t('lists.bills.due_next_30')),
      h('p', { class: 'tasks-lead-label' }, t('lists.bills.phone.next')),
      h('ul', { class: 'list bills' }, billRow(lead, day))) : h('p', { class: 'empty' }, t('lists.bills.empty')),
    billFilter && !sections.length && h('p', { class: 'empty' }, t('lists.bills.phone.filter_empty')),
    sections.map(([k, list, body], n) => {
      const fold = disclosure(t(`lists.bills.phone.fold_${k}`), body(list), {
        id: `bills-${k}`, badge: h('span', { class: 'meta' }, String(list.length)),
        open: k in billFolds ? billFolds[k] : n === 0, onToggle: (o) => { if (o === (n === 0)) delete billFolds[k]; else billFolds[k] = o; },
      });
      fold.classList.add('bills-fold');
      return fold;
    }));
  billFab(total7, total30, totalHand);
}

export const bills = {
  live: true,
  leave: dropFab,
  render(root) {
    dropFab();
    const mq = window.matchMedia(PHONE);
    watchPhone(root, mq, bills, '[data-bills]');
    if (mq.matches) return renderBillsPhone(root);
    put(root,
      h('header', { class: 'page-head', 'data-bills': '' }, h('h1', {}, screenName('bills')), h('div', { class: 'actions' }, addBtn(t('lists.bills.add'), () => editBill()))),
      billsPart({ flow: true }),
    );
  },
};

/** The four Duties sections as nodes: { court, courtTasks, conditions, reports }. Each is a section element with its own heading and add button. */
export function obligationParts({ tiled = false } = {}) {
  const day = today();
  const court = store.byKind('appointment').filter((a) => a.data.court && a.data.date >= day).sort(sortAppts);
  const courtTasks = store.byKind('task').filter((task) => (task.data.project || '').toLowerCase() === 'court' && !task.data.done && !task.data.archived);
  const conditions = store.byKind('obligation').sort((a, b) => a.data.title.localeCompare(b.data.title));
  const reports = store.byKind('report').sort((a, b) => b.data.date.localeCompare(a.data.date));
  const when = (d) => d.schedule === 'daily' ? t('lists.obligations.every_day', { time: fmtTime(d.time) })
    : d.schedule === 'weekly' ? t('lists.obligations.every_weekday', { weekday: text('forms.weekdays')[String(Number(d.weekday))], time: fmtTime(d.time) }) : '';
  const meta = (o) => [when(o.data), o.data.contact, ...customMeta('obligation', o.data.custom)].filter(Boolean).join('. ');
  return {
    court: h('section', {}, h('div', { class: 'sec-head' }, h('h2', {}, t('lists.obligations.court_heading')), addBtn(t('lists.obligations.court_add'), () => editAppointment(null, { court: true, prep: 45, travel: 45 }))),
      court.length ? apptGroups(court, tiled) : h('p', { class: 'empty' }, t('lists.obligations.court_empty'))),
    courtTasks: h('section', {}, h('div', { class: 'sec-head' }, h('h2', {}, t('lists.obligations.tasks_heading'))),
      quickAdd(t('lists.obligations.tasks_placeholder'), { project: 'Court' }, 'court'),
      courtTasks.length ? h('ul', { class: 'list' }, courtTasks.map((task) => taskRow(task))) : h('p', { class: 'empty' }, t('lists.obligations.tasks_empty'))),
    conditions: h('section', {}, h('div', { class: 'sec-head' }, h('h2', {}, t('lists.obligations.conditions_heading')), addBtn(t('lists.obligations.conditions_add'), () => editObligation())),
      conditions.length ? h('ul', { class: 'list' }, conditions.map((o) => {
        const li = h('li', {},
          openRow({
            title: o.data.title,
            sub: [o.data.detail && h('small', { class: 'md compact' }, renderMarkdown(o.data.detail)),
              meta(o) && h('small', {}, meta(o))],
            href: '#/obligations',
            ...(tiled ? { icon: o.data.contact ? 'tabler/phone' : screenIcon('obligations'), tile: true } : {}),
          }, () => editObligation(o)));
        return attachContextMenu(li, () => rowMenu({ ...o, kind: 'obligation' }, { anchor: li }), 'obligation');
      }))
        : h('p', { class: 'empty' }, t('lists.obligations.conditions_empty'))),
    reports: h('section', {}, h('div', { class: 'sec-head' }, h('h2', {}, t('lists.obligations.reports_heading')), addBtn(t('lists.obligations.reports_add'), () => editReport())),
      reports.length ? h('ul', { class: 'list timed' }, reports.map((r) => h('li', {},
        h('span', { class: 't' }, fmtDay(r.data.date)),
        openRow({
          title: h('span', { class: 'md compact' }, renderMarkdown(r.data.what)),
          sub: [r.data.who && h('small', {}, t('lists.obligations.told', { who: r.data.who })),
            customMeta('report', r.data.custom).length > 0 && h('small', {}, customMeta('report', r.data.custom).join(', '))],
          href: '#/obligations',
          ...(tiled ? { icon: SECTION_ICONS.reports, tile: true } : {}),
        }, () => editReport(r)))))
        : h('p', { class: 'empty' }, t('lists.obligations.reports_empty'))),
  };
}

// Below 40rem Duties follows pattern C: no view switch; chips that jump to Court dates, To do for court,
// Conditions and Reporting record; the next court date as the lead card (later ones listed under it);
// the other three sections folded up with the first open; a sheet with Court date, Condition and Record.
const dutyFolds = {};

function courtLead(court, day) {
  const lead = nextAppt(court, day) || court[0];
  const later = court.filter((a) => a !== lead);
  const d = lead.data;
  const tm = store.apptTimes(d);
  const bits = [];
  if (tm.ready < tm.leave) bits.push(t('lists.shared.get_ready', { time: fmtTime(tm.ready) }));
  if (tm.leave < tm.start) bits.push(t('lists.shared.leave', { time: fmtTime(tm.leave) }));
  const row = linkRow({ title: d.title, sub: [d.where, cap(bits.join(', '))].filter(Boolean).join('. '), href: '#/obligations' });
  row.addEventListener('click', (ev) => { ev.preventDefault(); editAppointment(lead); });
  return h('section', { class: 'diary-lead duties-lead', id: 'duties-court', 'aria-label': t('lists.obligations.phone.lead') },
    h('p', { class: 'diary-lead-when' }, fmtTime(d.time), ' ', h('span', { class: 'meta' }, `${fmtLong(d.date)}, ${relDay(d.date)}`)),
    row,
    d.notes && h('div', { class: 'md compact' }, renderMarkdown(d.notes)),
    later.length > 0 && h('p', { class: 'tasks-lead-label' }, t('lists.obligations.phone.later')),
    later.length > 0 && h('ul', { class: 'list timed' }, later.map((a) => apptRow(a))));
}

// The Ribbon-layout lead: the next court date, with how far the court tasks have got.
function courtLeadRibbon(court, day) {
  const lead = nextAppt(court, day) || court[0];
  const d = lead.data;
  const tm = store.apptTimes(d);
  const n = daysBetween(day, d.date);
  const pill = n <= 0 ? t('lists.obligations.phone.today') : n === 1 ? t('lists.obligations.phone.tomorrow') : t('lists.obligations.phone.days', { n });
  const meta = [{ icon: 'tabler/clock', text: `${fmtLong(d.date)}, ${fmtTime(d.time)}` }];
  if (d.where) meta.push({ icon: 'tabler/map-pin', text: d.where });
  if (tm.ready < tm.leave) meta.push({ icon: 'tabler/progress-check', text: t('lists.obligations.phone.get_ready', { time: fmtTime(tm.ready) }) });
  const tasks = store.byKind('task').filter((task) => (task.data.project || '').toLowerCase() === 'court' && !task.data.archived);
  const done = tasks.filter((task) => task.data.done).length;
  const go = h('a', { class: 'lead-progress', href: '#/obligations', 'aria-label': t('lists.obligations.phone.progress_aria') },
    h('span', { class: 'lead-progress-text' }, h('strong', {}, t('lists.obligations.phone.getting_ready')), h('span', {}, t('lists.obligations.phone.done_of', { n: done, total: tasks.length }))),
    progress(tasks.length ? done / tasks.length : 0, t('lists.obligations.phone.getting_ready')),
    icon('tabler/chevron-right'));
  go.addEventListener('click', (ev) => { ev.preventDefault(); jump('duties-tasks'); });
  const card = xoLead({
    icon: 'tabler/gavel', label: t('lists.obligations.phone.next_court'), pill, module: 'obligations',
    title: h('a', { href: '#/obligations', onclick: (ev) => { ev.preventDefault(); editAppointment(lead); } }, d.title),
    meta, solid: document.documentElement.dataset.kit === 'ribbon', actions: tasks.length ? [go] : [],
  });
  card.id = 'duties-court';
  const later = court.filter((a) => a !== lead);
  return [card, later.length > 0 && h('p', { class: 'tasks-lead-label' }, t('lists.obligations.phone.later')),
    later.length > 0 && h('ul', { class: 'list timed' }, later.map((a) => apptRow(a, true)))];
}

function renderDutiesPhone(root) {
  const tiled = ribbonLayout();
  const day = today();
  const parts = obligationParts({ tiled });
  const court = store.byKind('appointment').filter((a) => a.data.court && a.data.date >= day).sort(sortAppts);
  const folds = [['tasks', 'courtTasks', 'tasks_heading'], ['conditions', 'conditions', 'conditions_heading'], ['reports', 'reports', 'reports_heading']];
  const note = callout(t('lists.obligations.note'), { kind: 'neutral', icon: 'tabler/info-circle' });
  const counts = {
    court: court.length, conditions: store.byKind('obligation').length, reports: store.byKind('report').length,
    tasks: store.byKind('task').filter((task) => (task.data.project || '').toLowerCase() === 'court' && !task.data.done && !task.data.archived).length,
  };
  const foldIcons = { tasks: SECTION_ICONS.court_tasks, conditions: SECTION_ICONS.conditions, reports: SECTION_ICONS.reports };
  const chipList = tiled
    ? [['all', 'view'], ['court', 'duties-court'], ['conditions', 'duties-conditions'], ['reports', 'duties-reports']]
    : [['court', 'duties-court'], ...folds.map(([k]) => [k, `duties-${k}`])];
  put(root,
    h('header', { class: 'page-head', 'data-duties': '' }, h('h1', {}, screenName('obligations')), h('div', { class: 'actions' }, foldAllButton(root))),
    h('nav', { class: 'ribbon', 'aria-label': t('lists.obligations.phone.ribbon') },
      chipList.map(([k, id]) => {
        const c = chip(t(k === 'all' ? 'lists.obligations.phone.all' : `lists.obligations.phone.chip_${k}`), {
          onclick: () => (id === 'view' ? root.scrollIntoView({ block: 'start' }) : jump(id)),
          ...(tiled && k !== 'all' ? { icon: SECTION_ICONS[k], count: counts[k] } : {}),
        });
        c.removeAttribute('aria-pressed');
        return c;
      })),
    !tiled && note,
    court.length ? (tiled ? courtLeadRibbon(court, day) : courtLead(court, day)) : h('p', { class: 'empty', id: 'duties-court' }, t('lists.obligations.court_empty')),
    folds.map(([k, part, heading], n) => {
      const fold = disclosure(t(`lists.obligations.${heading}`), parts[part], {
        id: `duties-${k}`, open: k in dutyFolds ? dutyFolds[k] : n === 0, onToggle: (o) => { if (o === (n === 0)) delete dutyFolds[k]; else dutyFolds[k] = o; },
        ...(tiled ? { icon: foldIcons[k], count: counts[k] } : {}),
      });
      fold.classList.add('duties-fold');
      return fold;
    }),
    tiled && note);
  const choice = (iconName, label, run) => h('li', {}, button([icon(iconName), label], { variant: 'ghost', class: 'fab-choice', onclick: run }));
  fabSheet({
    label: t('lists.obligations.phone.fab'),
    icon: 'tabler/plus',
    tabs: [
      { key: 'court', label: t('lists.obligations.phone.court_tab'), body: ({ close }) => h('ul', { class: 'fab-choices' },
        choice('tabler/gavel', t('lists.obligations.court_add'), () => { close(); editAppointment(null, { court: true, prep: 45, travel: 45 }); })) },
      { key: 'condition', label: t('lists.obligations.phone.condition_tab'), body: ({ close }) => h('ul', { class: 'fab-choices' },
        choice('tabler/list-check', t('lists.obligations.conditions_add'), () => { close(); editObligation(); })) },
      { key: 'record', label: t('lists.obligations.phone.record_tab'), body: ({ close }) => h('ul', { class: 'fab-choices' },
        choice('tabler/notebook', t('lists.obligations.reports_add'), () => { close(); editReport(); })) },
    ],
  });
}

export const obligations = {
  live: true,
  leave: dropFab,
  render(root) {
    dropFab();
    const mq = window.matchMedia(PHONE);
    watchPhone(root, mq, obligations, '[data-duties]');
    if (mq.matches) return renderDutiesPhone(root);
    const parts = obligationParts();
    put(root,
      h('header', { class: 'page-head', 'data-duties': '' }, h('h1', {}, screenName('obligations')), h('div', { class: 'actions' })),
      callout(t('lists.obligations.note'), { kind: 'neutral', icon: 'tabler/info-circle' }),
      parts.court, parts.courtTasks, parts.conditions, parts.reports,
    );
  },
};
