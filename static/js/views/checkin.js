import * as store from '../store.js';
import { GUARD_TEXT, WEEKLY_QUESTIONS } from '../content.js';
import * as lookups from '../lookups.js';
import { isActionable } from '../tasks.js';
import { addDays, fmtDay, fmtDuration, fmtLong, fmtTime, h, toast, today, toDate, uid, withPhoneLinks, ymd, put } from '../util.js';
import { allTasks, pickTask, saveTask, taskMeta } from '../taskdata.js';
import { button, callout, chip, disclosure, foldAllButton, leadCard as xoLead, linkRow, pager, playRing, plainLink, progress, ribbonLayout, segmented, select, tickBox } from '../ui.js';
import { inboxList } from './inbox.js';
import { mdEditor } from '../mdeditor.js';
import { plainText } from '../markdown.js';
import { isOn } from '../modules.js';
import { screenName } from '../names.js';
import { t, text } from '../text.js';
import { icon, kindIcon, kindIconValue } from '../icons.js';
import { customEditor } from '../customfields.js';
import { checkinId, dayEntries } from './today.js';
import { openPlanCard } from './plan.js';
import { closeTabOf } from '../pane.js';
import { PHONE, jump, watchPhone } from './lists.js';

const SIGNS = text('checkin.signs_chips');
const FUEL = text('checkin.fuel_chips');

export const live = false;

const TONES = { positive: 'good', neutral: 'mid', negative: 'bad' };

function chips(options, state, name, { multi = true, onchange, toneOf } = {}) {
  const wrap = h('div', { class: 'chips', role: 'group' });
  const draw = () => {
    wrap.replaceChildren(...options.map((opt) => {
      const on = multi ? (state[name] || []).includes(opt) : state[name] === opt;
      return chip(opt, {
        pressed: on,
        tone: toneOf?.(opt),
        onclick: () => {
          if (multi) {
            const set = new Set(state[name] || []);
            set.has(opt) ? set.delete(opt) : set.add(opt);
            state[name] = [...set];
          } else state[name] = on ? '' : opt;
          draw();
          onchange?.();
        },
      });
    }));
  };
  draw();
  return wrap;
}

// Tick boxes for a list of choices that can all be true at once.
function checks(options, state, name) {
  const wrap = h('div', { class: 'checks', role: 'group' });
  options.forEach((opt) => {
    wrap.append(tickBox({
      checked: (state[name] || []).includes(opt),
      label: opt,
      showLabel: true,
      onchange: (on) => {
        const set = new Set(state[name] || []);
        on ? set.add(opt) : set.delete(opt);
        state[name] = [...set];
      },
    }));
  });
  return wrap;
}

// Chips for an editable lookup list, under its group names when the list has groups and the
// setting is on. A saved answer that is no longer in the list still shows, so it can be seen and cleared.
function lookupChips(key, state, name, options = {}) {
  const { as = chips } = options;
  const rows = lookups.rows(key);
  const groupOf = new Map(rows.map((r) => [r.text, r.group]));
  const opts = { ...options, toneOf: (opt) => TONES[groupOf.get(opt)] };
  const known = new Set(rows.map((r) => r.text));
  const extra = [].concat(state[name] || []).filter((v) => v && !known.has(v));
  if (!lookups.grouped(key)) return as([...known, ...extra], state, name, opts);
  const names = lookups.groupNames();
  const sets = Object.entries(names).map(([g, label]) => [label, rows.filter((r) => r.group === g).map((r) => r.text)]);
  const loose = rows.filter((r) => !(r.group in names)).map((r) => r.text);
  if (loose.length) sets[sets.length - 1]?.[1].push(...loose);
  if (extra.length) sets.push([t('checkin.earlier'), extra]);
  if (!store.settings().groupHeadings) return as(sets.flatMap(([, list]) => list), state, name, opts);
  return h('div', { class: 'chip-groups' }, sets.filter(([, list]) => list.length).map(([label, list]) =>
    h('div', { class: 'chip-group' }, h('h3', {}, label), as(list, state, name, opts))));
}

function textBox(state, name, label, { rows = 3 } = {}) {
  return mdEditor({ rows, value: state[name] || '', label, onInput: (v) => { state[name] = v; } }).node;
}

// The custom fields for check-ins, as a section above the save bar. Nothing when none are defined.
function customSection(state) {
  const editor = customEditor('checkin', state.custom || {}, (c) => { state.custom = c; });
  return editor && h('section', { class: 'question' }, h('h2', {}, t('fields.kinds.checkin')), editor);
}

const q = (label, control, hint, { span = false } = {}) => h('div', { class: span ? 'question span' : 'question' }, h('h2', {}, label), hint && h('p', { class: 'hint' }, hint), control);

function saveBar(type, day, state) {
  const btn = button(t('checkin.save'), { variant: 'primary', class: 'big' });
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    const host = btn.closest('.pane-body'); // the pane tab holding this check-in, kept in case the save redraws it
    try {
      await store.save('checkin', checkinId(type, day), { ...state, type, at: new Date().toISOString() }, { day });
      toast(t('checkin.saved_toast'));
      // In the pane the tab closes; on its own screen the check-in hands over to Today; as a canvas widget it stays put.
      if (host && closeTabOf(host)) return;
      if (location.hash.startsWith('#/checkin')) location.hash = '#/today';
    } catch (err) { toast(err.message, 'bad'); btn.disabled = false; }
  });
  return h('div', { class: 'savebar pinned' }, btn);
}

// The inbox count as one line with a link to the Inbox screen.
function inboxLine() {
  const n = inboxList().length;
  return h('p', { class: 'note' }, n ? t('checkin.plan_day.inbox', { n }) : t('checkin.plan_day.inbox_none'), ' ', plainLink(screenName('inbox'), { href: '#/inbox' }));
}

// Half-hour start times from the morning check-in to the evening one, as 'HH:MM'.
function daySlots() {
  const mins = (v, fallback) => { const m = /^(\d{1,2}):(\d{2})$/.exec(v || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : fallback; };
  const s = store.settings();
  const from = Math.floor(mins(s.morningAt, 540) / 30) * 30;
  const to = Math.max(from + 30, mins(s.eveningAt, 1290));
  const out = [];
  for (let m = from; m <= to && m < 1440; m += 30) out.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  return out;
}

// "Plan the day": the inbox, Today's three, and a day line of half-hour slots a picked task can be dragged onto.
function planDay(day) {
  const wrap = h('div', { class: 'plan-day' });
  const fail = (err) => toast(err.message, 'bad');
  const act = (promise) => promise.then(() => draw()).catch(fail);
  const slots = daySlots();
  function draw() {
    const all = allTasks().filter((i) => !i.data.archived);
    const picked = all.filter((i) => i.data.today === day && !i.data.done);
    const candidates = all.filter((i) => i.data.status === 'todo' && !i.data.today && isActionable(i.data, day)).slice(0, 12);
    const setAt = (i, at) => act(saveTask(i.id, { ...i.data, at }));
    const timeSelect = (i) => {
      const sel = select([['', t('checkin.plan_day.no_time')], ...slots.map((v) => [v, v])], { 'aria-label': t('checkin.plan_day.slot_label', { title: i.data.title }) });
      sel.value = slots.includes(i.data.at) ? i.data.at : '';
      sel.addEventListener('change', () => setAt(i, sel.value));
      return sel;
    };
    const slotRow = (v) => {
      const here = picked.filter((i) => i.data.at === v);
      const row = h('li', { class: 'plan-slot', 'data-slot': v }, h('span', { class: 'meta' }, v), here.map((i) => h('span', { class: 'row-main' }, i.data.title)));
      row.addEventListener('dragover', (e) => { e.preventDefault(); row.classList.add('over'); });
      row.addEventListener('dragleave', () => row.classList.remove('over'));
      row.addEventListener('drop', (e) => {
        e.preventDefault();
        row.classList.remove('over');
        const dragged = picked.find((i) => i.id === e.dataTransfer.getData('text/plain'));
        if (dragged) setAt(dragged, v);
      });
      return row;
    };
    wrap.replaceChildren();
    put(wrap,
      inboxLine(),
      h('h3', {}, t('checkin.plan_day.three')),
      h('div', { class: 'chips', role: 'group' },
        picked.map((i) => chip(i.data.title, { pressed: true, onclick: () => act(pickTask(i, day)) })),
        candidates.map((i) => chip(i.data.title, { pressed: false, onclick: () => act(pickTask(i, day)) }))),
      picked.length > 0 && h('ul', { class: 'list plan-picked' }, picked.map((i) => {
        const li = h('li', { draggable: 'true', 'data-task': i.id }, h('span', { class: 'row-main' }, i.data.title), timeSelect(i));
        li.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/plain', i.id));
        return li;
      })),
      picked.length > 0 && h('p', { class: 'hint' }, t('checkin.plan_day.drag_hint')),
      picked.length > 0 && h('ul', { class: 'list plan-slots' }, slots.map(slotRow)));
  }
  draw();
  return wrap;
}

// The weekly review's live lines: counts with a link to where each is dealt with.
function reviewLines(day) {
  const all = allTasks().filter((i) => !i.data.archived && !i.data.done);
  const projects = taskMeta().projects.map((p) => (typeof p === 'string' ? p : p.name));
  const bare = projects.filter((name) => !all.some((i) => i.data.project === name && i.data.status === 'todo' && isActionable(i.data, day)));
  const waiting = all.filter((i) => i.data.waiting).length;
  const someday = all.filter((i) => i.data.someday).length;
  const end = addDays(day, 6);
  const appts = store.byKind('appointment').filter((a) => a.data.date >= day && a.data.date <= end).length;
  const due = all.filter((i) => i.data.due && i.data.due >= day && i.data.due <= end).length;
  return { bare, waiting, someday, appts, due };
}

// "Weekly review": four tick boxes saved as state.review, each with a live line.
function weeklyReview(day, state) {
  const review = state.review = { inbox: false, projects: false, waiting: false, week: false, ...(state.review || {}) };
  const lines = reviewLines(day);
  const n = inboxList().length;
  const row = (key, line) => h('div', { class: 'review-row' },
    tickBox({ checked: !!review[key], label: t(`checkin.review.${key}`), showLabel: true, onchange: (on) => { review[key] = on; } }), line);
  return q(t('checkin.review.heading'), h('div', { class: 'review' },
    row('inbox', h('p', { class: 'hint' }, n ? t('checkin.plan_day.inbox', { n }) : t('checkin.plan_day.inbox_none'), ' ', plainLink(screenName('inbox'), { href: '#/inbox' }))),
    row('projects', h('p', { class: 'hint' }, lines.bare.length ? lines.bare.join(', ') : t('checkin.review.projects_none'), ' ', plainLink(t('checkin.review.open_projects'), { href: '#/tasks/projects' }))),
    row('waiting', h('p', { class: 'hint' }, t('checkin.review.waiting_counts', { waiting: lines.waiting, someday: lines.someday }), ' ',
      plainLink(t('checkin.review.open_waiting'), { href: '#/tasks/waiting' }), ' ', plainLink(t('checkin.review.open_someday'), { href: '#/tasks/someday' }))),
    row('week', h('p', { class: 'hint' }, t('checkin.review.week_counts', { appts: lines.appts, tasks: lines.due }), ' ', plainLink(screenName('diary'), { href: '#/diary' })))));
}

function morning(root, day, state) {
  const plan = store.plan();
  const picked = store.byKind('task').filter((task) => task.data.today === day).length;
  put(root, 
    q(t('checkin.morning.sleep'), lookupChips('sleep', state, 'sleep', { multi: false })),
    q(t('checkin.morning.body'), lookupChips('body', state, 'body'), t('checkin.morning.body_hint')),
    q(t('checkin.morning.fuel'), chips(FUEL, state, 'fuel', { multi: false }), t('checkin.morning.fuel_hint')),
    q(t('checkin.morning.goodlife'), textBox(state, 'goodlife', t('checkin.morning.goodlife'), { rows: 2 }),
      plan.answers.good_ways ? t('checkin.morning.from_plan', { text: plainText(plan.answers.good_ways) }) : ''),
    q(t('checkin.plan_day.heading'), planDay(day)),
    h('p', { class: 'note' }, picked ? t('checkin.morning.picked', { n: picked }) : t('checkin.morning.none_picked'), plainLink(t('checkin.morning.choose_tasks'), { href: '#/tasks' })),
    customSection(state),
    saveBar('morning', day, state),
  );
}

function signsBlock(state) {
  const plan = store.plan();
  const signs = (plan.answers.signs || '').trim();
  if (!signs)
    return q(t('checkin.signs.heading'), h('p', { class: 'note' }, t('checkin.signs.not_written'), plainLink(t('checkin.signs.open_plan'), { href: '#/plan' })));
  const extra = h('div', { class: 'reveal' });
  const draw = () => {
    extra.replaceChildren();
    if (state.signs !== SIGNS[1] && state.signs !== SIGNS[2]) return;
    const team = plainText(plan.answers.team).trim();
    put(extra, 
      callout([h('strong', {}, t('checkin.signs.instead')), h('p', { class: 'own' }, plainText(plan.answers.instead).trim() || t('checkin.signs.instead_missing'))], { kind: 'brand', icon: 'tabler/lifebuoy' }),
      h('h3', {}, t('checkin.signs.people')),
      h('p', { class: 'own' }, team ? withPhoneLinks(team) : t('checkin.signs.people_missing')),
      plainLink(t('checkin.signs.open_card'), { onclick: openPlanCard }),
      h('h3', {}, t('checkin.signs.action')),
      textBox(state, 'signsAction', t('checkin.signs.action'), { rows: 3 }),
      store.settings().showGuard && h('p', { class: 'hint' }, GUARD_TEXT),
    );
  };
  draw();
  return q(t('checkin.signs.question'),
    h('div', {}, h('p', { class: 'own' }, signs), segmented(t('checkin.signs.heading'), SIGNS.map((v) => [v, v]), { value: state.signs, onchange: (v) => { state.signs = v; draw(); } }), extra),
    t('checkin.signs.hint'));
}

// The close-the-day step of the evening check-in. Every tap saves at once and redraws this section only.
function shutdown(day) {
  const tomorrow = addDays(day, 1);
  const wrap = h('section', { class: 'shutdown' });
  const fail = (err) => toast(err.message, 'bad');
  const redraw = () => draw();
  const act = (promise) => promise.then(redraw).catch(fail);
  // Made once, so picking a task (which redraws this section) keeps the page and the filter.
  const pg = pager({
    label: t('checkin.shutdown.tomorrow_heading'),
    filterLabel: t('checkin.pager.filter'),
    filter: (i, query) => String(i.data.title || '').toLowerCase().includes(query.trim().toLowerCase()),
    render: (i) => h('li', {},
      h('span', { class: 'row-main' }, i.data.title),
      chip(t(i.data.today === tomorrow ? 'checkin.shutdown.picked' : 'checkin.shutdown.pick'), { class: 'small', pressed: i.data.today === tomorrow, onclick: () => act(pickTask(i, tomorrow)) })),
  });
  const draw = () => {
    const all = allTasks().filter((i) => !i.data.archived);
    const open = all.filter((i) => i.data.today === day && !i.data.done);
    const plannedTomorrow = all.filter((i) => i.data.today === tomorrow && !i.data.done);
    const carry = (i) => {
      if (plannedTomorrow.length >= 3) { toast(t('forms.task.limit_tomorrow'), 'bad'); return; }
      act(saveTask(i.id, { ...i.data, today: tomorrow, at: '' }));
    };
    const needActual = all.filter((i) => i.data.done && i.data.doneAt && ymd(new Date(i.data.doneAt)) === day && i.data.est > 0 && !i.data.actual);
    const options = (est) => [...new Set([0.5, 1, 1.5, 2, 3].map((f) => Math.max(5, Math.round((est * f) / 5) * 5)))];
    const candidates = all.filter((i) => i.data.status === 'todo' && !i.data.today && isActionable(i.data, day));
    wrap.replaceChildren();
    pg.redraw([...plannedTomorrow, ...candidates]);
    const chase = all.filter((i) => !i.data.done && i.data.waiting && i.data.waiting.chase === tomorrow);
    put(wrap,
      q(t('checkin.loops.heading'), h('div', {}, inboxLine(),
        chase.length > 0 && h('ul', { class: 'list' }, chase.map((i) => h('li', {}, h('span', { class: 'row-main' }, t('checkin.loops.chase', { who: i.data.waiting.who })), h('span', { class: 'meta' }, i.data.title)))))),
      q(t('checkin.shutdown.heading'),
        open.length
          ? h('ul', { class: 'list' }, open.map((i) => h('li', {},
              h('span', { class: 'row-main' }, i.data.title),
              chip(t('checkin.shutdown.carry'), { class: 'small', onclick: () => carry(i) }),
              chip(t('checkin.shutdown.drop'), { class: 'small', onclick: () => act(saveTask(i.id, { ...i.data, today: '', at: '' })) }))))
          : h('p', { class: 'note' }, t('checkin.shutdown.none_open')),
        t('checkin.shutdown.carry_note')),
      needActual.length > 0 && q(t('checkin.shutdown.actual_heading'),
        h('ul', { class: 'list' }, needActual.map((i) => h('li', {},
          h('span', { class: 'row-main' }, i.data.title),
          options(i.data.est).map((mins) => chip(fmtDuration(mins), { class: 'small', onclick: () => act(saveTask(i.id, { ...i.data, actual: mins })) }))))),
        t('checkin.shutdown.actual_hint')),
      isOn('tasks.three') && q(t('checkin.shutdown.tomorrow_heading'),
        pg.node,
        t('checkin.shutdown.tomorrow_note', { n: plannedTomorrow.length })));
  };
  draw();
  return wrap;
}

function evening(root, day, state) {
  const entries = dayEntries(day).filter((e) => e.kind === 'tick');
  const ticked = entries.filter((e) => e.done).length;
  const three = isOn('tasks.three') ? store.byKind('task').filter((task) => task.data.today === day) : [];
  const summary = [
    entries.length && t('checkin.evening.routine', { done: ticked, total: entries.length }),
    three.length && t('checkin.evening.three', { done: three.filter((task) => task.data.done).length, total: three.length }),
  ].filter(Boolean).join('. ');
  put(root, 
    summary && h('p', { class: 'note' }, summary + '.'),
    store.settings().shutdown && isOn('tasks.closeday') && shutdown(day),
    q(t('checkin.evening.did'), lookupChips('did', state, 'did', { as: checks }), t('checkin.evening.did_hint'), { span: true }),
    q(t('checkin.evening.body'), lookupChips('body', state, 'body')),
    store.settings().logSigns && signsBlock(state),
    q(t('checkin.evening.ok'), textBox(state, 'ok', t('checkin.evening.ok'), { rows: 2 }), t('checkin.evening.ok_hint')),
    q(t('checkin.evening.first'), textBox(state, 'first', t('checkin.evening.first'), { rows: 2 })),
    customSection(state),
    saveBar('evening', day, state),
  );
}

function weekly(root, day, state) {
  const week = [...Array(7)].map((_, i) => addDays(day, -i));
  const evenings = week.map((d) => store.get(checkinId('evening', d))).filter(Boolean);
  const flagged = evenings.filter((c) => c.data.signs === SIGNS[1] || c.data.signs === SIGNS[2]).length;
  put(root, 
    h('p', { class: 'note' }, t('checkin.weekly.summary', { done: evenings.length, flagged, days: t(flagged === 1 ? 'checkin.weekly.day_one' : 'checkin.weekly.day_other') })),
    weeklyReview(day, state),
    WEEKLY_QUESTIONS.map((item, i) => q(t('checkin.numbered', { n: i + 1, text: item.q }), textBox(state, item.k, item.q, { rows: 3 }))),
    store.settings().showGuard && callout(GUARD_TEXT, { kind: 'neutral', icon: 'tabler/lock' }),
    customSection(state),
    saveBar('weekly', day, state),
  );
}

// A start row: the play ring and the check-in's name.
const startRow = (type, extra) => h('div', { class: 'checkin-start' },
  playRing({ label: t(`today.tick.start_${type}`), onclick: () => { location.hash = `#/checkin/${type}`; } }),
  kindIcon(`checkin_${type}`), h('span', {}, t(`checkin.landing.${type}`)), extra);

// A big start card: the check-in's icon, name and whether today's is saved.
const startCard = (type, day) => h('a', { class: 'checkin-card', href: `#/checkin/${type}`, 'data-type': type },
  kindIcon(`checkin_${type}`),
  h('strong', {}, t(`checkin.landing.${type}`)),
  h('span', { class: 'checkin-card-sub' }, store.get(checkinId(type, day)) ? t('checkin.landing.done_today') : t('checkin.landing.start')));

// The Monday on or before a day.
function mondayOf(d) {
  const wd = (toDate(d).getDay() + 6) % 7;
  return addDays(d, -wd);
}

// Every day in a card, grouped by week (This week, Last week, then older weeks): the desktop landing's history.
// Show more adds two weeks and redraws in place.
function weekHistory(day, weeks = 2) {
  const wrap = h('div', { class: 'checkin-past checkin-weeks' });
  const past = (type, d) => {
    const saved = !!store.get(checkinId(type, d));
    return linkRow({ icon: kindIconValue(`checkin_${type}`) || null, title: t(`checkin.landing.${type}`), sub: saved ? t('checkin.landing.done') : d < day ? t('checkin.landing.missed') : '', href: `#/checkin/${type}/${d}` });
  };
  const monday = mondayOf(day);
  const sections = [...Array(weeks)].map((_, w) => {
    const start = addDays(monday, -7 * w);
    const days = [...Array(7)].map((__, i) => addDays(start, 6 - i)).filter((d) => d <= day);
    const heading = w === 0 ? t('checkin.landing.this_week') : w === 1 ? t('checkin.landing.last_week') : t('checkin.landing.week_of', { date: fmtDay(start) });
    return h('section', { class: 'checkin-week' }, h('h2', {}, heading),
      h('div', { class: 'checkin-days' }, days.map((d) => h('section', { class: 'checkin-daycard' },
        h('h3', {}, fmtDay(d)), past('morning', d), past('evening', d),
        store.get(checkinId('weekly', d)) && past('weekly', d)))));
  });
  put(wrap, sections, button(t('checkin.landing.show_more'), { variant: 'ghost', onclick: () => wrap.replaceWith(weekHistory(day, weeks + 2)) }));
  return wrap;
}

// The last ten days: a saved check-in says "done", an earlier day with none says "missed", and every row opens that check-in.
function historyBody(day) {
  const days = [...Array(10)].map((_, i) => addDays(day, -i));
  const past = (type, d) => {
    const saved = !!store.get(checkinId(type, d));
    return linkRow({ icon: kindIconValue(`checkin_${type}`) || null, title: t(`checkin.landing.${type}`), sub: saved ? t('checkin.landing.done') : d < day ? t('checkin.landing.missed') : '', href: `#/checkin/${type}/${d}` });
  };
  return h('div', { class: 'checkin-past' }, days.map((d) => h('div', { class: 'checkin-day' },
    h('h3', {}, fmtDay(d)), past('morning', d), past('evening', d))));
}

// Below 40rem the landing follows pattern C: chips, the check-in due now as the lead card (morning
// before noon, evening after), the other check-ins and the last ten days folded up (first open).
const folds = {};

// The Ribbon layout's landing: Today or History (a view switch), the three check-ins as chips with their status,
// the check-in due now as the lead, the week grid, and the answers saved today.
let landingView = 'today';
const NARROW_DOW = new Intl.DateTimeFormat('en-AU', { weekday: 'narrow' });
const SHORT_DOW = new Intl.DateTimeFormat('en-AU', { weekday: 'short' });
const SAVED_KEYS = { morning: ['sleep', 'body', 'fuel', 'goodlife'], evening: ['did', 'body', 'ok', 'first'] };

// The answers saved in a check-in as a dl, skipping empty ones.
function savedSummary(type, saved) {
  const rows = SAVED_KEYS[type].map((k) => {
    const v = saved.data[k];
    const value = Array.isArray(v) ? v.join(', ') : plainText(String(v || '')).trim();
    return value && [t(`checkin.${type}.${k}`), value];
  }).filter(Boolean);
  return h('dl', { class: 'checkin-saved' }, rows.map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));
}

// Morning and evening for the last seven days, a filled circle when saved and a dashed one when not.
function weekGrid(day) {
  const days = [...Array(7)].map((_, i) => addDays(day, i - 6));
  const cells = [h('span'), ...days.map((d) => h('span', { class: 'week-dow', 'aria-hidden': 'true' }, NARROW_DOW.format(toDate(d))))];
  ['morning', 'evening'].forEach((type) => {
    cells.push(h('span', { class: 'week-type' }, kindIcon(`checkin_${type}`), h('span', { class: 'xo-sr' }, t(`checkin.phone.chip_${type}`))));
    days.forEach((d) => {
      const saved = !!store.get(checkinId(type, d));
      cells.push(h('span', {
        class: saved ? 'week-cell on' : 'week-cell', role: 'img',
        'aria-label': t('checkin.phone.cell', { type: t(`checkin.phone.chip_${type}`), day: fmtDay(d), state: t(saved ? 'checkin.phone.saved' : 'checkin.phone.not_saved') }),
      }, icon(saved ? 'tabler/circle-check' : 'tabler/circle-dashed')));
    });
  });
  return h('div', { class: 'checkin-week', role: 'group', 'aria-label': t('checkin.phone.this_week') }, cells);
}

function landingPhoneRibbon(root) {
  const day = today();
  const s = store.settings();
  const due = new Date().getHours() < 12 ? 'morning' : 'evening';
  const savedToday = (type) => store.get(checkinId(type, day));
  const start = (type) => { location.hash = `#/checkin/${type}`; };
  const weeklyName = SHORT_DOW.format(new Date(2024, 0, 7 + (Number(s.weeklyDay) || 0))); // 7 Jan 2024 is a Sunday
  const status = { morning: savedToday('morning') ? t('checkin.phone.done') : fmtTime(s.morningAt), evening: savedToday('evening') ? t('checkin.phone.done') : fmtTime(s.eveningAt), weekly: weeklyName };
  const view = segmented(t('checkin.phone.view_aria'),
    [['today', [icon('tabler/sun'), h('span', { class: 'xo-sr' }, t('checkin.phone.today'))]], ['history', [icon('tabler/history'), h('span', { class: 'xo-sr' }, t('checkin.phone.history'))]]],
    { value: landingView, bare: true, onchange: (v) => { landingView = v; root.replaceChildren(); render(root); } });
  const saved = ['morning', 'evening'].filter((type) => savedToday(type));
  const lead = xoLead({
    icon: kindIconValue(`checkin_${due}`), label: t('checkin.phone.due_now'), pill: savedToday(due) ? t('checkin.phone.done') : null,
    title: t(`checkin.landing.${due}`), meta: [{ icon: 'tabler/clock', text: fmtTime(s[`${due}At`]) }],
    solid: document.documentElement.dataset.kit === 'ribbon', module: 'checkin',
    actions: [button(t('checkin.phone.start_now'), { variant: 'primary', onclick: () => start(due) })],
  });
  lead.classList.add('checkin-lead');
  lead.id = `checkin-${due}`;
  put(root,
    h('header', { class: 'page-head', 'data-checkin-landing': '' }, h('h1', {}, screenName('checkin')), h('div', { class: 'actions' }, view)),
    landingView === 'history'
      ? h('section', { class: 'checkin-fold-body', 'aria-label': t('checkin.phone.history') }, h('h2', {}, t('checkin.phone.history')), historyBody(day))
      : [
        h('nav', { class: 'ribbon', 'aria-label': t('checkin.phone.ribbon') },
          ['morning', 'evening', 'weekly'].map((k) => {
            const c = chip(t(`checkin.phone.chip_${k}`), { icon: kindIconValue(`checkin_${k}`), count: status[k], onclick: () => start(k) });
            c.removeAttribute('aria-pressed');
            return c;
          })),
        lead,
        h('section', { class: 'checkin-week-wrap' },
          h('div', { class: 'checkin-week-head' }, h('h2', {}, t('checkin.phone.this_week')), h('p', { class: 'meta' }, t('checkin.phone.this_week_note'))),
          weekGrid(day)),
        saved.map((type) => disclosure(t(`checkin.phone.this_${type}`), savedSummary(type, savedToday(type)), {
          id: `checkin-saved-${type}`, open: true, icon: kindIconValue(`checkin_${type}`), count: t('checkin.phone.saved'),
        })),
      ]);
}

function landingPhone(root) {
  if (ribbonLayout()) return landingPhoneRibbon(root);
  const day = today();
  const due = new Date().getHours() < 12 ? 'morning' : 'evening';
  const savedToday = !!store.get(checkinId(due, day));
  const others = ['morning', 'evening', 'weekly'].filter((k) => k !== due);
  const sections = [...others.map((k) => [k, startRow(k)]), ['history', historyBody(day)]];
  put(root,
    h('header', { class: 'page-head', 'data-checkin-landing': '' }, h('h1', {}, screenName('checkin')), h('div', { class: 'actions' }, foldAllButton(root))),
    h('nav', { class: 'ribbon', 'aria-label': t('checkin.phone.ribbon') },
      ['morning', 'evening', 'weekly', 'history'].map((k) => {
        const c = chip(t(`checkin.phone.chip_${k}`), { onclick: () => jump(`checkin-${k}`) });
        c.removeAttribute('aria-pressed');
        return c;
      })),
    h('section', { class: 'checkin-lead', id: `checkin-${due}`, 'aria-label': t('checkin.phone.lead') },
      h('p', { class: 'tasks-lead-label' }, t('checkin.phone.due_now')),
      startRow(due, savedToday && h('span', { class: 'meta' }, t('checkin.landing.done')))),
    sections.map(([k, body], n) => {
      const fold = disclosure(k === 'history' ? t('checkin.phone.history') : t(`checkin.landing.${k}`), body, {
        id: `checkin-${k}`, open: k in folds ? folds[k] : n === 0,
        onToggle: (o) => { if (o === (n === 0)) delete folds[k]; else folds[k] = o; },
      });
      fold.classList.add('checkin-fold');
      return fold;
    }));
}

function landing(root) {
  const day = today();
  const onPage = document.body.dataset.view === 'checkin';
  if (onPage) {
    const mq = window.matchMedia(PHONE);
    watchPhone(root, mq, { render }, '[data-checkin-landing]');
    if (mq.matches) return landingPhone(root);
  }
  put(root, 
    h('header', { class: 'page-head' }, h('h1', {}, screenName('checkin'))),
    h('div', { class: 'checkin-cards' }, startCard('morning', day), startCard('evening', day), startCard('weekly', day)),
    weekHistory(day),
  );
}

// Below 40rem (or always, or never: Settings, Evening check-in) a check-in shows one question at a time:
// a progress bar, Back and Next links, and the save bar on the last question. From 40rem a tab strip
// names the questions. Every answer stays in the same form, so Save still saves everything.
// Canvas widgets (.xo-w-body) never step. The width is watched, so a tab that resizes switches modes.
const TABS_FROM = 40 * 16;

// A row of segments, filled up to the current question (the Ribbon layout's progress).
function stepBar(at, total) {
  return h('div', { class: 'step-bar', role: 'progressbar', 'aria-label': t('checkin.phone.progress_label'), 'aria-valuemin': '1', 'aria-valuemax': String(total), 'aria-valuenow': String(at + 1) },
    [...Array(total)].map((_, i) => h('span', { class: i <= at ? 'on' : null })));
}

function stepper(body, bar) {
  const kids = [...body.children].filter((c) => c !== bar);
  const steps = [];
  let pending = [];
  kids.forEach((c) => {
    if (c.classList.contains('question') || c.classList.contains('shutdown')) { steps.push([...pending, c]); pending = []; } else pending.push(c);
  });
  if (pending.length) { if (steps.length) steps[steps.length - 1].push(...pending); else steps.push(pending); }
  if (steps.length < 2) return;
  const wraps = steps.map((nodes) => h('div', { class: 'checkin-step', id: `ci-${uid().slice(0, 8)}` }, nodes));
  const last = wraps.length - 1;
  let at = 0;
  const head = h('div', { class: 'checkin-progress' });
  const tiled = ribbonLayout();
  const back = tiled ? button(t('checkin.phone.back'), { variant: 'ghost', onclick: () => go(at - 1) }) : plainLink(t('checkin.phone.back'), { onclick: () => go(at - 1) });
  const next = tiled ? button(t('checkin.phone.next'), { variant: 'primary', onclick: () => go(at + 1) }) : plainLink(t('checkin.phone.next'), { onclick: () => go(at + 1) });
  const nav = h('div', { class: 'checkin-nav' }, back, next);
  const names = wraps.map((w, i) => w.querySelector('h2')?.textContent.trim() || t('checkin.phone.step_of', { n: i + 1, total: wraps.length }));
  const tabs = h('div', { class: 'checkin-tabs', role: 'tablist', 'aria-label': t('checkin.steps.tabs_label') });
  const tabBtns = wraps.map((w, i) => {
    const tab = h('button', { type: 'button', role: 'tab', class: 'checkin-tab', id: `${w.id}-tab`, 'aria-controls': w.id, title: names[i], onclick: () => go(i) }, names[i]);
    tab.addEventListener('keydown', (e) => {
      const to = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: last }[e.key];
      if (to === undefined || e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      go(to, true);
    });
    return tab;
  });
  tabs.append(...tabBtns);
  let on = null;
  let showTabs = null;
  function paint() {
    wraps.forEach((w, i) => {
      w.hidden = on && i !== at;
      if (showTabs) { w.setAttribute('role', 'tabpanel'); w.setAttribute('aria-labelledby', `${w.id}-tab`); } else { w.removeAttribute('role'); w.removeAttribute('aria-labelledby'); }
    });
    tabs.hidden = !showTabs;
    head.hidden = nav.hidden = !on;
    back.hidden = at === 0;
    next.hidden = at === last;
    bar.hidden = on && at !== last;
    tabBtns.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === at));
      tab.tabIndex = i === at ? 0 : -1;
    });
    head.replaceChildren(tiled ? stepBar(at, wraps.length) : progress((at + 1) / wraps.length, t('checkin.phone.progress_label')),
      h('span', { class: 'meta' }, t('checkin.phone.step_of', { n: at + 1, total: wraps.length })));
  }
  function measure() {
    const mode = store.settings().checkinSteps || 'auto';
    const width = body.isConnected ? body.clientWidth : 0;
    // Not laid out yet (still detached, or mid-transition): keep what is shown, or guess from the viewport the first time.
    if (!width && on !== null) return;
    const inWidget = !!body.closest('.xo-w-body');
    const narrow = width ? width < TABS_FROM : window.matchMedia(PHONE).matches;
    const nowOn = !inWidget && (mode === 'always' || (mode === 'auto' && narrow));
    const nowTabs = nowOn && width >= TABS_FROM;
    if (nowOn === on && nowTabs === showTabs) return;
    on = nowOn;
    showTabs = nowTabs;
    body.classList.toggle('stepping', on);
    paint();
  }
  function go(i, focusTab = false) {
    at = Math.min(last, Math.max(0, i));
    paint();
    if (focusTab) tabBtns[at].focus(); else head.scrollIntoView({ block: 'start' });
  }
  body.replaceChildren(tabs, head, ...wraps, nav, bar);
  const watch = new ResizeObserver(() => {
    if (!body.isConnected) { watch.disconnect(); return; }
    measure();
  });
  watch.observe(body);
  measure();
}

export function render(root, type, dayParam) {
  if (!['morning', 'evening', 'weekly'].includes(type)) return landing(root);
  const day = /^\d{4}-\d{2}-\d{2}$/.test(dayParam || '') ? dayParam : today();
  const existing = store.get(checkinId(type, day));
  const state = existing ? structuredClone(existing.data) : {};
  const title = t(`checkin.title.${type}`);
  put(root, h('header', { class: 'page-head' }, h('h1', {}, title), h('p', { class: 'meta' }, fmtLong(day) + (existing ? t('checkin.saved_suffix') : ''))));
  const body = h('div', { class: 'checkin' });
  put(root, h('div', { class: 'checkin-host' }, body));
  ({ morning, evening, weekly })[type](body, day, state);
  const bar = body.querySelector(':scope > .savebar');
  if (bar) stepper(body, bar);
}
