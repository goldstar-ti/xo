// The content widgets that came from the Bridge branch: clock, the Today blocks, the week strip, the month
// calendar, list parts, money totals, check-in views, the plan card, shortcuts and a countdown. They are
// registered on the canvas by static/js/widgets.js, which passes in liveWidget.
//
// Each entry is a registry entry (see widgets.js) with `draw(body, opts, ctx)` in place of `render`: draw fills the
// emptied body, and the wrapper in widgets.js keeps it live. Every list or block is drawn by the screen's own part
// (todayBlocks, diaryPart, billsPart, taskSections ...), so a change to a screen shows in its widget too.
// Wording is under `canvas` in content/text/canvas.yaml: names `canvas.widgets.<id>`, descriptions `canvas.about.<id>`,
// option labels `canvas.opts.<id>.<k>`, widget text `canvas.cw.<id>.*`.
import * as store from './store.js';
import { buildClockFace, runClock } from './clockface.js';
import { WEEKLY_QUESTIONS } from './content.js';
import { GRAINS, addAt, addPeriod, convertAt, daysInYear, diff, diffAt, parseAt, unitsAt, yearFacts } from './datecalc.js';
import { editAppointment, editBill, editObligation, editReport, editRoutine, editTask } from './forms.js';
import { strftime } from './strftime.js';
import { t, text } from './text.js';
import { VALUE_RE, icon, iconButton } from './icons.js';
import { formatBuilder } from './formatbuilder.js';
import { openIconPicker } from './iconpicker.js';
import { screenName } from './names.js';
import { isOn } from './modules.js';
import { openPopover } from './popover.js';
import { notify } from './notices.js';
import { button, colourField, input, segmented, select, toggle } from './ui.js';
import { addDays, daysBetween, fmtDay, fmtLong, fmtMoney, fmtTime, h, put, relDay, toDate, today } from './util.js';
import { billsPart, diaryPart, obligationParts, routinePart } from './views/lists.js';
import { openPlanCard, planCardBody } from './views/plan.js';
import { quickAdd, taskSections } from './views/tasks.js';
import { checkinId, lineForToday, todayBlocks } from './views/today.js';

const cw = (key, vars) => t(`canvas.cw.${key}`, vars);
const pad = (n) => String(n).padStart(2, '0');
const CLOCK_FACTS = ['quarter', 'week', 'days_done', 'weeks_done', 'days_left', 'weeks_left'];
const CHECKINS = ['morning', 'evening', 'weekly'];
const tool = (key, ico, label, run) => ({ key, ico, label, run });

// ---- Shortcuts widget ----
// A shortcut is { icon, label, act }. act is one of: new:<kind>, plan:card, checkin:<type>, go:<screen>, route:#/...
// An empty label means the action's own name.
export const LAUNCH_ACTIONS = {
  appointment: ['launcher.appointment', () => editAppointment()],
  court: ['launcher.court', () => editAppointment(null, { court: true, prep: 45, travel: 45 })],
  task: ['launcher.task', () => editTask()],
  routine: ['launcher.routine', () => editRoutine()],
  bill: ['launcher.bill', () => editBill()],
  duty: ['launcher.condition', () => editObligation()],
  report: ['launcher.report', () => editReport()],
};
const MAX_LINKS = 40;
const CHECKIN_ICONS = { morning: 'tabler/sun', evening: 'tabler/moon', weekly: 'tabler/calendar-week' };
const NAV_KEYS = () => Object.keys(text('app.nav') || {});
export const DEFAULT_LINKS = [
  { icon: 'tabler/calendar-plus', label: '', act: 'new:appointment' },
  { icon: 'tabler/gavel', label: '', act: 'new:court' },
  { icon: 'tabler/checkbox', label: '', act: 'new:task' },
  { icon: 'tabler/repeat', label: '', act: 'new:routine' },
  { icon: 'tabler/receipt', label: '', act: 'new:bill' },
  { icon: 'tabler/scale', label: '', act: 'new:duty' },
  { icon: 'tabler/file-text', label: '', act: 'new:report' },
  { icon: 'tabler/map', label: '', act: 'plan:card' },
  ...CHECKINS.map((type) => ({ icon: CHECKIN_ICONS[type], label: '', act: `checkin:${type}` })),
];
function validAct(act) {
  if (typeof act !== 'string') return false;
  const [kind, ...rest] = act.split(':');
  const arg = rest.join(':');
  if (kind === 'new') return arg in LAUNCH_ACTIONS;
  if (kind === 'plan') return arg === 'card';
  if (kind === 'checkin') return CHECKINS.includes(arg);
  if (kind === 'go') return NAV_KEYS().includes(arg);
  if (kind === 'route') return /^#\/\S*$/.test(arg) && arg.length <= 200;
  return false;
}
/** Cleans a stored shortcut list: at most 40 { icon, label, act }, unknown actions and bad icons dropped. */
export function cleanLinks(value) {
  if (!Array.isArray(value)) return undefined;
  return value.filter((l) => l && typeof l === 'object' && validAct(l.act)).slice(0, MAX_LINKS).map((l) => ({
    icon: typeof l.icon === 'string' && VALUE_RE.test(l.icon) ? l.icon : '',
    label: typeof l.label === 'string' ? l.label.trim().slice(0, 40) : '',
    act: l.act,
  }));
}
function actLabel(act) {
  const [kind, ...rest] = act.split(':');
  const arg = rest.join(':');
  if (kind === 'new') return cw(LAUNCH_ACTIONS[arg][0]);
  if (kind === 'plan') return cw('launcher.plan_card');
  if (kind === 'checkin') return t(`checkin.title.${arg}`);
  if (kind === 'go') return screenName(arg);
  return arg;
}
function runAct(act) {
  const [kind, ...rest] = act.split(':');
  const arg = rest.join(':');
  if (kind === 'new') LAUNCH_ACTIONS[arg][1]();
  else if (kind === 'plan') openPlanCard();
  else if (kind === 'checkin') location.hash = `#/checkin/${arg}`;
  else if (kind === 'go') location.hash = `#/${arg}`;
  else if (kind === 'route') location.hash = arg;
}
// The Edit shortcuts popover: one row per shortcut. links is the working copy; save() writes it to the canvas.
function editShortcuts(ctx, opener) {
  let links = cleanLinks(ctx.fresh().links) || [];
  const body = h('div', { class: 'cw-sc-edit' });
  const save = () => { ctx.setOpts({ links }, 'shortcuts'); draw(); };
  const groups = () => [
    [cw('launcher.g_new'), Object.keys(LAUNCH_ACTIONS).map((k) => [`new:${k}`, cw(LAUNCH_ACTIONS[k][0])]).concat([['plan:card', cw('launcher.plan_card')]])],
    [cw('launcher.g_checkins'), CHECKINS.map((c) => [`checkin:${c}`, t(`checkin.title.${c}`)])],
    [cw('launcher.g_screens'), NAV_KEYS().filter(isOn).map((k) => [`go:${k}`, screenName(k)])],
    [cw('launcher.g_other'), [['route:#/', cw('launcher.route_option')]]],
  ];
  function draw() {
    const rows = links.map((l, i) => {
      const isRoute = l.act.startsWith('route:');
      const pick = iconButton(l.icon || 'tabler/photo', cw('launcher.change_icon'), { class: 'cw-sc-ico' });
      pick.addEventListener('click', () => openIconPicker(pick, {
        value: l.icon, def: '', title: actLabel(l.act),
        onpick: (v) => { links[i] = { ...l, icon: v || '' }; save(); },
      }));
      const label = input({ type: 'text', value: l.label, maxlength: '40', placeholder: actLabel(l.act), 'aria-label': cw('launcher.label'), class: 'cw-sc-label' });
      label.addEventListener('change', () => { links[i] = { ...l, label: label.value }; save(); });
      const sel = select(groups(), { 'aria-label': cw('launcher.action'), class: 'cw-sc-act' });
      sel.value = isRoute ? 'route:#/' : l.act;
      sel.addEventListener('change', () => { links[i] = { ...l, act: sel.value }; save(); });
      const route = isRoute && input({ type: 'text', value: l.act.slice(6), maxlength: '200', 'aria-label': cw('launcher.route'), placeholder: cw('launcher.route'), class: 'cw-sc-route' });
      if (route) route.addEventListener('change', () => { links[i] = { ...l, act: `route:${route.value.trim() || '#/'}` }; save(); });
      const move = (d) => { const j = i + d; if (j < 0 || j >= links.length) return; [links[i], links[j]] = [links[j], links[i]]; save(); };
      const up = iconButton('tabler/chevron-up', cw('launcher.up'), { onclick: () => move(-1) });
      const down = iconButton('tabler/chevron-down', cw('launcher.down'), { onclick: () => move(1) });
      up.disabled = i === 0;
      down.disabled = i === links.length - 1;
      const del = iconButton('tabler/trash', cw('launcher.remove'), { onclick: () => { links.splice(i, 1); save(); } });
      return h('li', { class: 'cw-sc-row' }, pick, label, sel, route, up, down, del);
    });
    const add = button(cw('launcher.add'), { onclick: () => { links.push({ icon: 'tabler/checkbox', label: '', act: 'new:task' }); save(); } });
    add.disabled = links.length >= MAX_LINKS;
    const reset = button(cw('launcher.reset'), { variant: 'row', class: 'link', onclick: () => { links = cleanLinks(DEFAULT_LINKS); save(); } });
    body.replaceChildren(...[h('ul', { class: 'cw-sc-list' }, rows), h('div', { class: 'row' }, add, reset)]);
  }
  draw();
  openPopover({ title: cw('launcher.edit'), body, anchor: opener?.isConnected ? opener : null, form: false, wide: true });
}

// ---- Clock lines ----
// A clock with no saved `rows` keeps the look it always had (time by hour24 and seconds, date by date). Saving lines
// in the builder switches it to rows: each row is a strftime(3) pattern, the first in the large time style.
export const DEFAULT_ROWS = ['%-I:%M %p', '%A %-d %B'];
const cleanRows = (v) => (Array.isArray(v) ? v.filter((r) => typeof r === 'string').slice(0, 20).map((r) => r.slice(0, 120)) : undefined);
function editClockRows(ctx, opener) {
  const body = h('div', { class: 'cw-fmt-edit' });
  const draw = () => {
    const saved = cleanRows(ctx.fresh().rows);
    const builder = formatBuilder({ rows: saved || DEFAULT_ROWS, onChange: (rows) => ctx.setOpts({ rows }, 'clock_rows') });
    const resetAll = button(t('canvas.fmt.reset'), { variant: 'row', class: 'link', onclick: () => { ctx.setOpts({ rows: null, colours: null }, 'clock_rows'); draw(); } });
    body.replaceChildren(builder, h('div', { class: 'row' }, resetAll), colourSection());
  };
  const colourSection = () => {
    const sec = h('div', { class: 'cw-clk' }, h('h3', {}, t('canvas.clockc.heading')));
    const cur = () => cleanClockColours(ctx.fresh().colours) || { from: 'app', theme: '', ...Object.fromEntries(CLOCK_PARTS.map((k) => [k, ''])) };
    const save = (patch) => ctx.setOpts({ colours: { ...cur(), ...patch } }, 'clock_colours');
    const from = segmented(t('canvas.clockc.from'), [['app', t('canvas.clockc.from_app')], ['family', t('canvas.clockc.from_family')], ['own', t('canvas.clockc.from_own')]], {
      value: cur().from,
      onchange: (v) => { save({ from: v }); sec.replaceWith(colourSection()); },
    });
    put(sec, from);
    if (cur().from === 'family') {
      const pick = select([['', '']], { 'aria-label': t('canvas.clockc.theme'), 'data-fk': 'clock-theme' });
      const fill = (m) => {
        const opts = [['', t('canvas.clockc.theme')], ...m.FAMILIES.map((f) => [f.name, f.themes.map((th) => [th.id, th.name])])];
        const fresh = select(opts, { 'aria-label': t('canvas.clockc.theme'), 'data-fk': 'clock-theme' });
        fresh.addEventListener('change', () => save({ theme: fresh.value }));
        pick.replaceWith(fresh);
        fresh.value = cur().theme;
      };
      import('./family-themes.js').then((m) => { familyMod = m; fill(m); });
      put(sec, pick);
    } else if (cur().from === 'own') {
      const grid = h('div', { class: 'cw-clk-own' });
      for (const k of CLOCK_PARTS) {
        const label = t(`canvas.clockc.${k}`);
        const field = colourField({ value: cur()[k] || '#808080', label, 'data-fk': `clock-col-${k}`, onchange: (v) => save({ [k]: v }) });
        const clear = h('button', { type: 'button', class: 'xo-link', 'data-fk': `clock-col-${k}-reset`, onclick: () => { save({ [k]: '' }); sec.replaceWith(colourSection()); } }, t('canvas.clockc.clear'));
        put(grid, h('div', { class: 'cw-clk-row' }, h('span', {}, label), field, clear));
      }
      put(sec, grid);
    }
    return sec;
  };
  draw();
  openPopover({ title: t('canvas.fmt.title'), body, anchor: opener?.isConnected ? opener : null, form: false, wide: true });
}

// ---- Clock colours ----
// colours: { from: 'app' | 'family' | 'own', theme: 'fam:...', face, rim, tick, quarter, num, hand, sec, hub, text }.
// A family colours the whole clock through the theme numbers (a .themed root); own sets one variable per part.
const CLOCK_PARTS = ['face', 'rim', 'tick', 'quarter', 'num', 'hand', 'sec', 'hub', 'text'];
const HEX_RE = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;
const cleanClockColours = (v) => {
  if (!v || typeof v !== 'object' || !['app', 'family', 'own'].includes(v.from)) return undefined;
  const out = { from: v.from, theme: typeof v.theme === 'string' ? v.theme.slice(0, 60) : '' };
  for (const k of CLOCK_PARTS) out[k] = typeof v[k] === 'string' && HEX_RE.test(v[k]) ? v[k].toLowerCase() : '';
  return out;
};
const THEME_VARS = ['nh', 'nc', 'ah', 'ac', 'wh', 'al', 'ad', 'pl'];
let familyMod = null;
const findTheme = (id) => familyMod?.FAMILIES.flatMap((f) => f.themes).find((th) => th.id === id);
// Puts the colours on the clock root. A family waits for family-themes.js the first time, then paints again.
function paintClockColours(root, colours) {
  const c = cleanClockColours(colours);
  const th = c?.from === 'family' ? findTheme(c.theme) : null;
  root.classList.toggle('themed', !!th);
  for (const k of THEME_VARS) { if (th) root.style.setProperty(`--${k}`, String(th.c[k])); else root.style.removeProperty(`--${k}`); }
  for (const k of CLOCK_PARTS) {
    if (c?.from === 'own' && c[k]) root.style.setProperty(`--clk-${k}`, c[k]); else root.style.removeProperty(`--clk-${k}`);
  }
  root.classList.toggle('has-text', c?.from === 'own' && !!c.text);
  if (c?.from === 'family' && c.theme && !familyMod) import('./family-themes.js').then((m) => { familyMod = m; if (root.isConnected) paintClockColours(root, colours); });
}

// Appointments, bills and tasks that fall on one day, for the week strip and the month calendar.
export function dayItems(day) {
  const out = [];
  for (const a of store.byKind('appointment'))
    if (a.data.date === day) out.push({ kind: a.data.court ? 'court' : 'appt', time: a.data.time, text: a.data.title, open: () => editAppointment(a) });
  for (const b of store.byKind('bill'))
    if (!b.data.finished && b.data.due === day) out.push({ kind: 'bill', time: '', text: `${b.data.name}${b.data.amount ? `, ${fmtMoney(b.data.amount)}` : ''}`, open: () => editBill(b) });
  for (const task of store.byKind('task'))
    if (!task.data.done && task.data.due === day) out.push({ kind: 'task', time: '', text: task.data.title, open: () => editTask(task) });
  return out.sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
}
const itemRow = (it) => h('li', { class: `cw-ev k-${it.kind}` },
  button([it.time && h('span', { class: 'cw-ev-t' }, fmtTime(it.time)), h('span', {}, it.text)], { variant: 'row', class: 'row-main', onclick: it.open }));

// A label for one answer in a saved check-in.
export function answerLabel(type, k) {
  if (type === 'weekly') return WEEKLY_QUESTIONS.find((q) => q.k === k)?.q || k;
  return (text('canvas.cw.history.fields') || {})[k] || k;
}

const DC_OUT = ['days', 'weeks', 'months', 'years', 'ymd', 'weekdays'];
const DC_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DC_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DC_WEEKDAY = new Intl.DateTimeFormat('en-AU', { weekday: 'long' });
const dcLong = (d) => `${DC_DAYS[d.getDay()]} ${d.getDate()} ${DC_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
const dcNum = (n) => String(n);
const dcUnit = (n, unit) => `${dcNum(n)} ${cw(`datecalc.unit_${unit}${String(n) === '1' ? '' : 's'}`)}`;
// A value at a grain as words: the date as dcLong draws it, then the time down to the grain.
const dcShow = (grain, v) => {
  if (grain === 'year') return v;
  if (grain === 'month') return `${DC_MONTHS[Number(v.slice(5, 7)) - 1]} ${v.slice(0, 4)}`;
  const day = dcLong(toDate(v.slice(0, 10)));
  if (grain === 'day') return day;
  return `${day} ${grain === 'hour' ? `${v.slice(11, 13)}:00` : v.slice(11)}`;
};
const dcCopy = (value) => {
  const done = () => notify(cw('datecalc.copied'), { kind: 'done' });
  const fail = () => notify(cw('datecalc.copy_failed'), { kind: 'bad' });
  try { navigator.clipboard.writeText(value).then(done, fail); } catch { fail(); }
};

const blocksFor = (opts) => todayBlocks(opts).blocks;

// The analogue face kept for each clock body, so a redraw puts the same svg back.
const FACES = new WeakMap();

// [id, entry]: the 23 widgets, in the order the Widgets list shows them inside each group.
export const BRIDGE_WIDGETS = [
  ['clock', {
    icon: 'tabler/clock',
    group: 'time', w: 6, h: 13, tick: 'second',
    opts: [
      { k: 'face', type: 'choice', def: 'both', values: ['digital', 'analogue', 'both'] },
      { k: 'dial', type: 'choice', def: 'ticks', values: ['ticks', 'minutes', 'numerals', 'roman', 'plain'] },
      { k: 'hands', type: 'choice', def: 'classic', values: ['classic', 'slim', 'block'] },
      { k: 'sweep', type: 'bool', def: true },
      { k: 'animate', type: 'bool', def: true },
      { k: 'hour24', type: 'bool', def: false },
      { k: 'seconds', type: 'bool', def: false },
      { k: 'date', type: 'bool', def: true },
      { k: 'greet', type: 'bool', def: true },
      { k: 'scale', type: 'choice', def: 'm', values: ['s', 'm', 'l', 'xl'] },
      ...CLOCK_FACTS.map((f) => ({ k: `f_${f}`, type: 'bool', def: true })),
      { k: 'rows', type: 'list', def: null, clean: cleanRows, hidden: true },
      { k: 'colours', type: 'list', def: null, clean: cleanClockColours, hidden: true },
    ],
    tools: (ctx) => (ctx.canvasId ? [tool('format', 'tabler/clock-edit', cw('clock.format'), (e) => editClockRows(ctx, e?.currentTarget))] : []),
    draw(el, o) {
      const now = new Date();
      const prefs = window.XOLook.prefs;
      const hour = now.getHours();
      const greet = o.greet && prefs.callMe && t(`today.greeting.${hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'}`, { name: prefs.callMe });
      const hhmm = `${pad(hour)}:${pad(now.getMinutes())}`;
      const facts = yearFacts(now);
      const factLines = CLOCK_FACTS.filter((f) => o[`f_${f}`]).map((f) => h('p', { class: 'cw-fact' }, cw(`clock.${f}`, {
        n: { quarter: facts.quarter, week: facts.week, days_done: facts.daysDone, weeks_done: facts.weeksDone, days_left: facts.daysLeft, weeks_left: facts.weeksLeft }[f],
        total: daysInYear(now.getFullYear()),
      })));
      const lines = Array.isArray(o.rows)
        ? o.rows.map((pattern, i) => h('p', { class: i === 0 ? 'cw-time cw-row' : 'cw-date cw-row' }, strftime(pattern, now)))
        : [
          h('p', { class: 'cw-time' }, o.hour24 ? hhmm : fmtTime(hhmm), o.seconds && h('span', { class: 'cw-sec' }, pad(now.getSeconds()))),
          o.date && h('p', { class: 'cw-date' }, fmtLong(today())),
        ];
      const digital = o.face !== 'analogue' && [
        ...lines,
        greet && h('p', { class: 'cw-greet' }, greet),
      ];
      let analogue = false;
      if (o.face !== 'digital') {
        // The face stays on the widget body between draws, so the hands keep moving and can transition.
        const key = `${o.dial}|${o.hands}`;
        let kept = FACES.get(el);
        if (!kept || kept.key !== key) {
          const made = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          buildClockFace(made, { dial: o.dial, hands: o.hands, label: cw('clock.label') });
          kept = { key, svg: made };
          FACES.set(el, kept);
        }
        const svg = kept.svg;
        runClock(svg, { sweep: o.sweep, animate: o.animate });
        analogue = h('div', { class: 'cw-face' }, svg);
      }
      const root = h('div', { class: `cw-clock s-${o.scale} f-${o.face}` }, analogue, digital && h('div', { class: 'cw-digital' }, ...digital), factLines.length > 0 && h('div', { class: 'cw-facts' }, ...factLines));
      paintClockColours(root, o.colours);
      put(el, root);
    },
  }],
  ['datecalc', {
    icon: 'tabler/calendar-stats',
    group: 'time', w: 6, h: 10,
    opts: [
      { k: 'mode', type: 'choice', def: 'between', values: ['between', 'add'] },
      { k: 'grain', type: 'choice', def: 'day', values: GRAINS },
      ...DC_OUT.map((k) => ({ k: `o_${k}`, type: 'bool', def: true })),
    ],
    // The inputs live in ctx.state (not saved), so a redraw keeps them; they start at today.
    draw(el, o, ctx) {
      const st = ctx.state;
      const now = today();
      Object.assign(st, { from: now, to: now, start: now, at: 'day', end: false, take: false, years: 0, months: 0, weeks: 0, days: 0, hours: 0, minutes: 0, seconds: 0, micros: 0, ...st });
      if (st.modeFor !== o.mode) Object.assign(st, { modeFor: o.mode, mode: o.mode });
      if (st.grainFor !== o.grain) Object.assign(st, { grainFor: o.grain, grain: o.grain });
      // Switching Precision converts From, To and Start together, so they always match.
      const setGrain = (g) => {
        for (const k of ['from', 'to', 'start']) st[k] = convertAt(st.at, g, st[k]);
        Object.assign(st, { at: g, grain: g });
      };
      if (st.at !== st.grain) setGrain(st.grain);
      let mode = st.mode;
      const results = h('div', { class: 'cw-dc-out', 'aria-live': 'polite' });
      const row = (label, value) => h('li', { class: 'cw-dc-row' },
        h('span', { class: 'cw-dc-label' }, label), h('strong', {}, value),
        iconButton('tabler/copy', `${cw('datecalc.copy')}: ${label}`, { onclick: () => dcCopy(value) }));
      const pick = () => { results.replaceChildren(); put(results, h('p', { class: 'note' }, cw('datecalc.pick'))); };
      // The rows for two values finer or coarser than a day.
      const gapRows = (g, d) => {
        if (g === 'year') return [row(cw('datecalc.r_years'), dcUnit(d.years, 'year'))];
        if (g === 'month') return [row(cw('datecalc.r_ym'), `${dcUnit(d.years, 'year')} ${dcUnit(d.months, 'month')}`), row(cw('datecalc.r_months'), dcUnit(d.totalMonths, 'month'))];
        const mix = [dcUnit(d.days, 'day'), dcUnit(d.hours, 'hour')];
        const totals = [row(cw('datecalc.r_hours'), dcUnit(d.totalHours, 'hour'))];
        if (d.minutes !== undefined) { mix.push(dcUnit(d.minutes, 'minute')); totals.push(row(cw('datecalc.r_minutes'), dcUnit(d.totalMinutes, 'minute'))); }
        if (d.seconds !== undefined) { mix.push(dcUnit(d.seconds, 'second')); totals.push(row(cw('datecalc.r_seconds'), dcUnit(d.totalSeconds, 'second'))); }
        if (d.micros !== undefined) { mix.push(dcUnit(d.micros, 'micro')); totals.push(row(cw('datecalc.r_micros'), dcUnit(d.totalMicros, 'micro'))); }
        return [row(cw('datecalc.r_dhms'), mix.join(' ')), ...totals];
      };
      const paint = () => {
        const rows = [];
        const g = st.grain;
        const ok = (d) => d instanceof Date && !Number.isNaN(d.getTime());
        if (mode === 'between') {
          if (g !== 'day') {
            const a = parseAt(g, st.from);
            const b = parseAt(g, st.to);
            if (!a || !b) return pick();
            rows.push(...gapRows(g, diffAt(g, a, b)));
            results.replaceChildren();
            put(results, h('ul', { class: 'cw-dc-list' }, rows));
            return;
          }
          const a = toDate(st.from || now);
          let b = toDate(st.to || now);
          if (!st.from || !st.to || !ok(a) || !ok(b)) return pick();
          if (st.end) b = addPeriod(b, { days: st.to < st.from ? -1 : 1 });
          const d = diff(a, b);
          if (o.o_days) rows.push(row(cw('datecalc.days'), dcUnit(d.days, 'day')));
          if (o.o_weeks) rows.push(row(cw('datecalc.weeks'), cw('datecalc.weeks_value', { w: dcUnit(d.weeks, 'week'), d: dcUnit(d.restDays, 'day') })));
          if (o.o_months) rows.push(row(cw('datecalc.months'), cw('datecalc.months_value', { m: dcUnit(d.months, 'month'), d: dcUnit(d.monthRestDays, 'day') })));
          if (o.o_years) rows.push(row(cw('datecalc.years'), cw('datecalc.years_value', { n: d.years.toFixed(2) })));
          if (o.o_ymd) rows.push(row(cw('datecalc.ymd'), cw('datecalc.ymd_value', { y: d.ymd.y, m: d.ymd.m, d: d.ymd.d })));
          if (o.o_weekdays) rows.push(row(cw('datecalc.weekdays'), dcUnit(d.weekdays, 'weekday')));
        } else {
          if (!parseAt(g, st.start)) return pick();
          const k = st.take ? -1 : 1;
          const n = (v) => k * Math.max(0, Math.floor(Number(v) || 0));
          let r = st.start;
          for (const u of unitsAt(g)) r = addAt(g, r, n(st[u]), u);
          rows.push(row(cw('datecalc.result'), dcShow(g, r)));
          if (g === 'month') rows[rows.length - 1].querySelector('strong').prepend(h('i', { class: 'cw-mdot', style: `--mc: var(--month-${Number(r.slice(5, 7))})` }));
          if (g !== 'year' && g !== 'month') rows.push(row(cw('datecalc.weekday'), DC_WEEKDAY.format(toDate(r.slice(0, 10)))));
        }
        results.replaceChildren();
        put(results, h('ul', { class: 'cw-dc-list' }, rows));
      };
      // One date field at the current Precision: a single input, or a date with the hour or microseconds beside it.
      const date = (key, label) => {
        const id = `dc-${key}-${ctx.id}`;
        const g = st.grain;
        const v = String(st[key] ?? '');
        const write = (x) => { st[key] = x; paint(); };
        if (g === 'year' || g === 'month' || g === 'day') {
          const type = { year: 'number', month: 'month', day: 'date' }[g];
          const extra = g === 'year' ? { min: '1', max: '9999', step: '1', inputmode: 'numeric' } : {};
          return h('div', { class: 'cw-dc-field' }, h('label', { for: id }, label),
            input({ id, type, ...extra, value: v, oninput: (e) => write(e.target.value) }));
        }
        const withSecs = (x) => (g !== 'minute' && x.length === 16 ? `${x}:00` : x);
        const main = input(g === 'hour'
          ? { id, class: 'cw-dc-main', type: 'date', value: v.slice(0, 10) }
          : { id, class: 'cw-dc-main', type: 'datetime-local', step: g === 'minute' ? '60' : '1', value: g === 'micro' ? v.slice(0, 19) : v });
        const extraAttrs = g === 'hour'
          ? { class: 'cw-dc-extra', type: 'number', min: '0', max: '23', step: '1', inputmode: 'numeric', 'aria-label': cw('datecalc.hour'), placeholder: cw('datecalc.hour'), value: String(Number(v.slice(11, 13)) || 0) }
          : g === 'micro'
            ? { class: 'cw-dc-extra', type: 'number', min: '0', max: '999999', step: '1', inputmode: 'numeric', 'aria-label': cw('datecalc.micros'), placeholder: cw('datecalc.micros'), value: String(Number(v.slice(20)) || 0) }
            : null;
        const extra = extraAttrs && input(extraAttrs);
        const sync = () => {
          const m = main.value;
          if (!extra) return write(m ? withSecs(m) : '');
          const x = extra.value;
          if (!m || x === '' || !/^\d+$/.test(x)) return write('');
          write(g === 'hour' ? `${m}T${pad(Number(x))}` : `${withSecs(m)}.${x.padStart(6, '0')}`);
        };
        main.oninput = sync;
        if (extra) extra.oninput = sync;
        return h('div', { class: 'cw-dc-field' }, h('label', { for: id }, label), main, extra);
      };
      const num = (key, label) => h('div', { class: 'cw-dc-field' }, h('label', { for: `dc-${key}-${ctx.id}` }, label),
        input({ id: `dc-${key}-${ctx.id}`, type: 'number', min: '0', step: '1', inputmode: 'numeric', value: String(st[key]), oninput: (e) => { st[key] = e.target.value; paint(); } }));
      const again = () => { el.replaceChildren(); draw(el); };
      const precision = () => {
        const id = `dc-grain-${ctx.id}`;
        const sel = select(GRAINS.map((g) => [g, cw(`datecalc.grains.${g}`)]), { id, onchange: (e) => { setGrain(e.target.value); again(); } });
        sel.value = st.grain;
        return h('div', { class: 'cw-dc-field' }, h('label', { for: id }, cw('datecalc.grain')), sel);
      };
      const draw = (host) => {
        const form = mode === 'between'
          ? [date('from', cw('datecalc.from')), date('to', cw('datecalc.to')),
            st.grain === 'day' && toggle(cw('datecalc.end_day'), { checked: st.end, onchange: (v) => { st.end = v; paint(); } })]
          : [date('start', cw('datecalc.start')),
            segmented(cw('datecalc.direction'), [['add', cw('datecalc.add')], ['take', cw('datecalc.take')]], { value: st.take ? 'take' : 'add', bare: true, onchange: (v) => { st.take = v === 'take'; paint(); } }),
            h('div', { class: 'cw-dc-nums' }, unitsAt(st.grain).map((u) => num(u, cw(`datecalc.n_${u}`))))];
        put(host, h('div', { class: 'cw-dc' },
          segmented(cw('datecalc.mode'), [['between', cw('datecalc.between')], ['add', cw('datecalc.addmode')]], {
            value: mode, bare: true,
            onchange: (v) => { mode = v; st.mode = v; again(); },
          }),
          precision(), ...form, results));
        paint();
      };
      draw(el);
    },
  }],
  ['week', {
    icon: 'tabler/calendar-week',
    group: 'time', w: 16, h: 12, tick: 'minute',
    opts: [
      { k: 'from', type: 'choice', def: 'today', values: ['today', 'monday'] },
      { k: 'days', type: 'choice', def: '7', values: ['5', '7', '14'] },
    ],
    draw(el, o) {
      const now = today();
      let first = now;
      if (o.from === 'monday') first = addDays(now, -((toDate(now).getDay() + 6) % 7));
      const days = [...Array(Number(o.days))].map((_, i) => addDays(first, i));
      put(el, h('ol', { class: 'cw-week', style: `--n: ${Math.min(days.length, 7)}` }, days.map((d) => {
        const items = dayItems(d);
        return h('li', { class: `cw-day${d === now ? ' is-today' : ''}${d < now ? ' is-past' : ''}` },
          h('p', { class: 'cw-day-head' }, h('strong', {}, fmtDay(d)), h('small', {}, relDay(d))),
          items.length ? h('ul', {}, items.map(itemRow)) : h('p', { class: 'cw-quiet' }, cw('week.free')));
      })));
    },
  }],
  ['month', {
    icon: 'tabler/calendar-month',
    group: 'time', w: 16, h: 22, tick: 'minute',
    opts: [
      { k: 'weekStart', type: 'choice', def: 'monday', values: ['monday', 'sunday'] },
      { k: 'detail', type: 'choice', def: 'titles', values: ['dots', 'titles'] },
    ],
    tools(ctx) {
      const shift = (n) => { ctx.state.offset = (ctx.state.offset || 0) + n; ctx.redraw(); };
      return [
        tool('prev', 'caret-left', cw('month.previous'), () => shift(-1)),
        tool('this', 'calendar-blank', cw('month.this_month'), () => { ctx.state.offset = 0; ctx.redraw(); }),
        tool('next', 'caret-right', cw('month.next'), () => shift(1)),
      ];
    },
    draw(el, o, ctx) {
      const now = today();
      const base = toDate(now);
      const shown = new Date(base.getFullYear(), base.getMonth() + (ctx.state.offset || 0), 1);
      const firstDay = `${shown.getFullYear()}-${pad(shown.getMonth() + 1)}-01`;
      const lead = o.weekStart === 'monday' ? (shown.getDay() + 6) % 7 : shown.getDay();
      const start = addDays(firstDay, -lead);
      const names = text('canvas.cw.month.weekdays') || [];
      const order = o.weekStart === 'monday' ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6];
      const title = new Intl.DateTimeFormat('en-AU', { month: 'long', year: 'numeric' }).format(shown);
      const mc = `--mc: var(--month-${shown.getMonth() + 1})`;
      const cells = [...Array(42)].map((_, i) => {
        const d = addDays(start, i);
        const items = dayItems(d);
        const inMonth = toDate(d).getMonth() === shown.getMonth();
        return h('li', { class: `cw-cell${inMonth ? '' : ' out'}${d === now ? ' is-today' : ''}${d < now ? ' is-past' : ''}` },
          h('span', { class: 'cw-cell-n' }, String(toDate(d).getDate())),
          items.length > 0 && (o.detail === 'dots'
            ? h('span', { class: 'cw-dots', 'aria-label': cw('month.count', { n: items.length }) }, items.slice(0, 6).map((it) => h('i', { class: `k-${it.kind}` })))
            : h('ul', {}, items.slice(0, 4).map(itemRow), items.length > 4 && h('li', { class: 'cw-more' }, cw('month.more', { n: items.length - 4 })))));
      });
      put(el,
        h('p', { class: 'cw-month-title', style: mc }, title),
        h('ol', { class: 'cw-month', style: mc }, order.map((n) => h('li', { class: 'cw-wd', 'aria-hidden': 'true' }, names[n] || '')), cells));
    },
  }],
  ['countdown', {
    icon: 'tabler/hourglass',
    group: 'time', w: 8, h: 9, tick: 'minute',
    opts: [{ k: 'what', type: 'choice', def: 'court', values: ['court', 'appointments', 'bills', 'all'] }],
    draw(el, o) {
      // Days until each coming date, in order. Sequence is information.
      const day = today();
      const list = [];
      for (const a of store.byKind('appointment'))
        if (a.data.date >= day && (o.what === 'all' || o.what === 'appointments' || (o.what === 'court' && a.data.court)))
          list.push({ d: a.data.date, text: a.data.title, open: () => editAppointment(a) });
      if (o.what === 'bills' || o.what === 'all')
        for (const b of store.byKind('bill')) if (!b.data.finished && b.data.due >= day) list.push({ d: b.data.due, text: b.data.name, open: () => editBill(b) });
      list.sort((a, b) => a.d.localeCompare(b.d));
      if (!list.length) { put(el, h('p', { class: 'empty' }, cw('countdown.empty'))); return; }
      put(el, h('ul', { class: 'cw-count' }, list.slice(0, 12).map((x) => {
        const n = daysBetween(day, x.d);
        return h('li', {}, h('strong', { class: 'num' }, String(n)), h('span', {}, cw(n === 1 ? 'countdown.day' : 'countdown.days')),
          button(h('span', {}, `${x.text}, ${fmtDay(x.d)}`), { variant: 'row', class: 'row-main', onclick: x.open }));
      })));
    },
  }],

  ['next', {
    icon: 'tabler/arrow-right-circle',
    group: 'today', w: 8, h: 10, tick: 'minute', opts: [],
    draw(el) { put(el, blocksFor().next); },
  }],
  ['dayline', {
    icon: 'tabler/timeline',
    group: 'today', w: 8, h: 27, tick: 'minute',
    opts: [{ k: 'past', type: 'choice', def: 'show', values: ['show', 'fade', 'hide'] }],
    draw(el, o) { el.dataset.past = o.past; put(el, blocksFor().day); },
  }],
  ['three', {
    icon: 'tabler/layout-columns',
    group: 'today', w: 8, h: 11, opts: [],
    draw(el) { put(el, blocksFor().three); },
  }],
  ['coming', {
    icon: 'tabler/calendar-due',
    group: 'today', w: 8, h: 14,
    opts: [{ k: 'ahead', type: 'choice', def: '7', values: ['7', '14', '30', '60'] }],
    draw(el, o) { put(el, blocksFor({ horizon: Number(o.ahead) }).coming); },
  }],
  ['line', {
    icon: 'tabler/chart-line',
    group: 'today', w: 8, h: 6, opts: [],
    draw(el) {
      const line = lineForToday();
      put(el, h('p', { class: 'line cw-line' }, line.label && h('span', { class: 'line-label' }, `${line.label}: `), line.text));
    },
  }],

  ['tasks-list', {
    icon: 'tabler/list-check',
    group: 'lists', w: 8, h: 18,
    opts: [
      { k: 'quick', type: 'bool', def: true },
      { k: 'review', type: 'bool', def: true },
    ],
    draw(el, o) {
      // The review, Done and Archived sections are the closed details at the end of the list.
      const sections = taskSections().filter((s) => o.review || !s?.matches?.('details'));
      put(el, o.quick && quickAdd(t('lists.tasks.add_placeholder'), {}, 'task-widget', { preview: true }), sections);
    },
  }],
  ['quick', {
    icon: 'tabler/bolt',
    group: 'lists', w: 8, h: 5, opts: [],
    draw(el) { put(el, quickAdd(t('lists.tasks.add_placeholder'), {}, 'task-quick', { preview: true })); },
  }],
  ['diary-list', {
    icon: 'tabler/calendar-event',
    group: 'lists', w: 8, h: 15,
    opts: [{ k: 'ahead', type: 'choice', def: '30', values: ['7', '14', '30', '90', '0'] }],
    tools: () => [tool('add', 'plus', cw('diary.add'), () => editAppointment())],
    draw(el, o) { put(el, diaryPart({ ahead: Number(o.ahead) })); },
  }],
  ['routine-list', {
    icon: 'tabler/repeat',
    group: 'lists', w: 8, h: 14, opts: [],
    tools: () => [tool('add', 'plus', cw('routine.add'), () => editRoutine())],
    draw(el) { put(el, routinePart()); },
  }],
  ['obligations-list', {
    icon: 'tabler/scale',
    group: 'lists', w: 8, h: 15,
    opts: [{ k: 'part', type: 'choice', def: 'all', values: ['all', 'court', 'courtTasks', 'conditions', 'reports'] }],
    draw(el, o) {
      const p = obligationParts();
      put(el, o.part === 'all' ? [p.court, p.courtTasks, p.conditions, p.reports] : p[o.part]);
    },
  }],

  ['bills-list', {
    icon: 'tabler/receipt',
    group: 'money', w: 8, h: 12,
    opts: [{ k: 'ahead', type: 'choice', def: '0', values: ['14', '30', '60', '0'] }],
    tools: () => [tool('add', 'plus', cw('bills.add'), () => editBill())],
    draw(el, o) { put(el, billsPart({ ahead: Number(o.ahead) })); },
  }],
  ['money', {
    icon: 'tabler/coin',
    group: 'money', w: 8, h: 14,
    opts: [{ k: 'count', type: 'choice', def: '5', values: ['3', '5', '10', '20'] }],
    draw(el, o) {
      const day = today();
      const open = store.byKind('bill').filter((b) => !b.data.finished).sort((a, b) => a.data.due.localeCompare(b.data.due));
      const sum = (list) => list.reduce((s, b) => s + (Number(b.data.amount) || 0), 0);
      const late = open.filter((b) => b.data.due < day);
      const week = open.filter((b) => b.data.due >= day && b.data.due <= addDays(day, 7));
      const month = open.filter((b) => b.data.due >= day && b.data.due <= addDays(day, 30));
      const fig = (label, list, cls = '') => h('div', { class: `cw-fig ${cls}` },
        h('strong', {}, fmtMoney(sum(list))), h('span', {}, label), h('small', {}, cw(list.length === 1 ? 'money.bills_one' : 'money.bills', { n: list.length })));
      put(el,
        h('div', { class: 'cw-figs' },
          late.length > 0 && fig(cw('money.overdue'), late, 'late'),
          fig(cw('money.week'), week),
          fig(cw('money.month'), month),
          fig(cw('money.manual'), month.filter((b) => !b.data.autopay)),
          fig(cw('money.autopay'), month.filter((b) => b.data.autopay))),
        open.length
          ? h('ul', { class: 'list cw-compact' }, open.slice(0, Number(o.count)).map((b) => h('li', { class: b.data.due < day ? 'late' : '' },
              button([h('span', {}, b.data.name, b.data.amount > 0 && h('span', { class: 'meta' }, fmtMoney(b.data.amount))),
                h('small', {}, [b.data.due < day ? t('lists.shared.overdue_since', { day: fmtDay(b.data.due) }) : relDay(b.data.due), b.data.autopay && t('lists.bills.paid_automatically')].filter(Boolean).join(', '))],
              { variant: 'row', class: 'row-main', onclick: () => editBill(b) }))))
          : h('p', { class: 'empty' }, t('lists.bills.empty')));
    },
  }],

  ['checkins-week', {
    icon: 'tabler/heartbeat',
    group: 'checkins', w: 8, h: 11, tick: 'minute',
    opts: [{ k: 'days', type: 'choice', def: '7', values: ['3', '7', '14', '28'] }],
    draw(el, o) {
      const day = today();
      const days = [...Array(Number(o.days))].map((_, i) => addDays(day, -i));
      put(el,
        h('div', { class: 'row cw-launch' }, CHECKINS.map((type) => {
          const done = !!store.get(checkinId(type, day));
          return h('a', { class: done ? 'ghost' : 'primary', href: `#/checkin/${type}` }, done ? cw('checkins.done_today', { title: t(`checkin.title.${type}`) }) : t(`checkin.title.${type}`));
        })),
        h('table', { class: 'history cw-history' },
          h('thead', {}, h('tr', {}, h('th', {}, t('checkin.landing.day')), h('th', {}, t('checkin.landing.col_morning')), h('th', {}, t('checkin.landing.col_evening')))),
          h('tbody', {}, days.map((d) => h('tr', {}, h('td', {}, fmtDay(d)),
            ['morning', 'evening'].map((type) => h('td', {}, h('a', { href: `#/checkin/${type}/${d}`, class: store.get(checkinId(type, d)) ? 'yes' : 'no' },
              t(store.get(checkinId(type, d)) ? 'checkin.landing.done' : 'checkin.landing.open')))))))));
    },
  }],
  ['history', {
    icon: 'tabler/history',
    group: 'checkins', w: 8, h: 18,
    opts: [
      { k: 'type', type: 'choice', def: 'all', values: ['all', 'morning', 'evening', 'weekly'] },
      { k: 'days', type: 'choice', def: '7', values: ['3', '7', '14', '35'] },
    ],
    draw(el, o) {
      const from = addDays(today(), -Number(o.days));
      const list = store.byKind('checkin')
        .map((c) => { const [, type, d] = c.id.split(':'); return { c, type, d }; })
        .filter((x) => (o.type === 'all' || x.type === o.type) && x.d > from)
        .sort((a, b) => b.d.localeCompare(a.d) || CHECKINS.indexOf(a.type) - CHECKINS.indexOf(b.type));
      if (!list.length) { put(el, h('p', { class: 'empty' }, cw('history.empty'))); return; }
      put(el, list.map(({ c, type, d }) => h('article', { class: 'cw-answers' },
        h('h3', {}, h('a', { href: `#/checkin/${type}/${d}` }, `${t(`checkin.title.${type}`)}, ${fmtDay(d)}`)),
        h('dl', {}, Object.entries(c.data).filter(([k, v]) => k !== 'type' && k !== 'at' && (Array.isArray(v) ? v.length : String(v ?? '').trim()))
          .map(([k, v]) => [h('dt', {}, answerLabel(type, k)), h('dd', { class: 'own' }, Array.isArray(v) ? v.join(', ') : String(v))])))));
    },
  }],
  ['body', {
    icon: 'tabler/user',
    group: 'checkins', w: 8, h: 9,
    opts: [{ k: 'days', type: 'choice', def: '7', values: ['3', '7', '14'] }],
    draw(el, o) {
      // What you picked for "What is your body doing", day by day, as you picked it. No totals.
      const days = [...Array(Number(o.days))].map((_, i) => addDays(today(), -i));
      const rows = days.flatMap((d) => ['morning', 'evening'].map((type) => ({ d, type, picked: store.get(checkinId(type, d))?.data.body || [] })))
        .filter((r) => r.picked.length);
      if (!rows.length) { put(el, h('p', { class: 'empty' }, cw('body.empty'))); return; }
      put(el, h('ul', { class: 'cw-body-log' }, rows.map((r) => h('li', {},
        h('span', { class: 'cw-ev-t' }, `${fmtDay(r.d)}, ${t(`checkin.landing.col_${r.type}`)}`),
        h('span', { class: 'chips' }, r.picked.map((p) => h('span', { class: 'chip on' }, p)))))));
    },
  }],

  ['plancard', {
    icon: 'tabler/lifebuoy',
    group: 'plan', w: 8, h: 21, opts: [],
    tools: () => [tool('open', 'arrow-square-out', cw('plancard.open'), openPlanCard)],
    draw(el) { put(el, planCardBody()); },
  }],
  ['nudge', {
    icon: 'tabler/bell-ringing',
    group: 'plan', w: 8, h: 6, opts: [],
    draw(el) { put(el, blocksFor().plan || h('p', { class: 'note' }, cw('nudge.complete'))); },
  }],
  ['launcher', {
    icon: 'tabler/rocket',
    group: 'plan', w: 8, h: 9,
    opts: [
      { k: 'show', type: 'choice', def: 'both', values: ['both', 'icons', 'labels'] },
      { k: 'links', type: 'list', def: DEFAULT_LINKS, clean: cleanLinks, hidden: true },
    ],
    tools: (ctx) => (ctx.canvasId ? [tool('edit', 'tabler/pencil', cw('launcher.edit'), (e) => editShortcuts(ctx, e?.currentTarget))] : []),
    draw(el, o) {
      put(el, h('div', { class: 'cw-launch' }, (cleanLinks(o.links) || DEFAULT_LINKS).map((l) => {
        const name = l.label || actLabel(l.act);
        const showIcon = o.show !== 'labels' && l.icon;
        const showLabel = o.show !== 'icons' || !l.icon;
        return button([showIcon && icon(l.icon), showLabel && h('span', {}, name)].filter(Boolean),
          { onclick: () => runAct(l.act), title: name, 'aria-label': name, class: 'cw-sc' });
      })));
    },
  }],
];
