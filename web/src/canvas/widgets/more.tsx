// More widgets of the Bridge: the time, routine and check-in strips, the timer, reports, court, calls, bills, the plan boxes,
// the messages, the inbox and the scratch pad (ports of morewidgets.js).
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { PLAN, PLAN_FIRST } from '/js/content.js';
import { addDays, fmtDay, fmtLong, fmtMoney, fmtTime, relDay, toDate, today } from '/js/core.js';
import * as store from '/js/store.js';
import { Markdown, PhoneText } from '../../editor/Markdown';
import { billEdit } from '../../bills/model';
import { dutyBodies } from '../../duties/parts';
import { captureText, inboxList } from '../../inbox/model';
import { ListScreen, useDeleteConfirm } from '../../lists/shared';
import { CatFilter, MutedList, NoticeList } from '../../shell/Notices';
import { TaskScreen } from '../../tasks/TaskRow';
import { allTasks, checkinId } from '../../today/data';
import { Button, Input, LinkRow, PlainLink, PlayRing, Textarea } from '../../ui';
import { ribbonLayout } from '../../xo/look';
import { clearAll } from '../../xo/notices';
import { t, text } from '../../xo/text';
import { registerWidget, useTick, type WidgetCtx } from '../registry';
import { answerLabel } from './checkins';
import { CwBody, askEdit, cw, dayItems, useEditAsk, useLive } from './time';

const pad = (n: number) => String(n).padStart(2, '0');
const mondayOf = (day: string) => addDays(day, -((toDate(day).getDay() + 6) % 7));
const weekdayName = (day: string) => ((text('canvas.cw.month.weekdays') || []) as string[])[toDate(day).getDay()] || '';
const go = (hash: string) => () => { location.hash = hash; };
const SCRATCH_ID = 'note:scratch';
const SCRATCH_MS = 600;

interface Box { k: string; q: string; section: { n: number | string; title: string } }
/** The plan's boxes for the chosen version, with the section each sits in, or null before a version is chosen. */
function planBoxes(): { answers: Record<string, string>; boxes: Box[]; filled: (b: Box) => boolean } | null {
  const p = store.plan();
  if (!p.variant || !PLAN[p.variant]) return null;
  const boxes = (PLAN[p.variant] as any[]).flatMap((s) => s.boxes.map((b: { k: string; q: string }) => ({ ...b, section: s })));
  return { answers: p.answers || {}, boxes, filled: (b) => !!String(p.answers?.[b.k] || '').trim() };
}
const PlanLink = ({ label }: { label: string }) => <PlainLink href="#/plan">{label}</PlainLink>;

/** The delete question the list rows of a widget may ask, for the widgets that draw a screen's own rows. */
function ListShell({ children }: { children: ReactNode }) {
  const { askDelete, dialog } = useDeleteConfirm();
  const lists = useMemo(() => ({ askDelete }), [askDelete]);
  const tasks = useMemo(() => ({ askDelete: (task: store.Item) => askDelete(task, task.data.title) }), [askDelete]);
  return (
    <ListScreen.Provider value={lists}>
      <TaskScreen.Provider value={tasks}>
        {children}
        {dialog}
      </TaskScreen.Provider>
    </ListScreen.Provider>
  );
}

/** One saved check-in day as a read-only list of answers. */
function AnswersList({ type, data }: { type: string; data: Record<string, any> }) {
  const rows = Object.entries(data).filter(([k, v]) => k !== 'type' && k !== 'at' && (Array.isArray(v) ? v.length : String(v ?? '').trim()));
  return (
    <dl className="cw-answers-dl">
      {rows.map(([k, v]) => (
        <div key={k} style={{ display: 'contents' }}>
          <dt>{answerLabel(type, k)}</dt>
          <dd className="own">{Array.isArray(v) ? v.join(', ') : String(v)}</dd>
        </div>
      ))}
    </dl>
  );
}

// ---- Now ----
function NowBody({ ctx }: { ctx: WidgetCtx }) {
  useLive();
  useTick(ctx.opts.seconds ? 'second' : 'minute');
  const now = new Date();
  const day = today();
  const days = [...Array(7)].map((_, i) => addDays(day, i));
  return (
    <CwBody>
      <div className="cw-now">
        <p className="cw-time">{fmtTime(`${pad(now.getHours())}:${pad(now.getMinutes())}`)}{ctx.opts.seconds ? <span className="cw-sec">{pad(now.getSeconds())}</span> : null}</p>
        <p className="cw-date">{fmtLong(day)}</p>
        <ol className="cw-strip7">
          {days.map((d) => {
            const n = dayItems(d).length;
            return (
              <li key={d} className={d === day ? 'is-today' : ''} aria-label={`${fmtDay(d)}, ${cw('now.entries', { n })}`}>
                <span className="cw-s7-wd" aria-hidden="true">{weekdayName(d)}</span>
                <span className="cw-s7-n" aria-hidden="true">{String(toDate(d).getDate())}</span>
                <span className="cw-s7-dots" aria-hidden="true">{[...Array(Math.min(n, 4))].map((_, i) => <i key={i} />)}</span>
              </li>
            );
          })}
        </ol>
      </div>
    </CwBody>
  );
}
registerWidget({
  id: 'now', icon: 'tabler/sun-high', group: 'time', w: 8, h: 9, tick: 'second',
  opts: [{ k: 'seconds', type: 'bool', def: false }],
  Body: NowBody,
});

// ---- Routine this week ----
function RoutineWeekBody() {
  useLive();
  useTick('minute');
  const day = today();
  const days = [...Array(7)].map((_, i) => addDays(mondayOf(day), i));
  const list = store.byKind('routine').filter((r) => r.data.active !== false && store.ruleOf(r.data) === 'do')
    .sort((a, b) => String(a.data.time || '').localeCompare(String(b.data.time || '')));
  if (!list.length) return <CwBody><p className="empty">{t('lists.routine.empty')}</p></CwBody>;
  return (
    <CwBody>
      <ul className="cw-rw">
        <li className="cw-rw-head" aria-hidden="true"><span /><span className="cw-rw-days">{days.map((d) => <span key={d}>{weekdayName(d).slice(0, 1)}</span>)}</span></li>
        {list.map((r) => {
          const n = days.filter((d) => store.isTicked(r.id, d)).length;
          return (
            <li key={r.id}>
              <a className="row-main" href={`#/routine/${r.id}`}>
                <span className="cw-ev-t">{fmtTime(r.data.time)}</span>
                <span>{r.data.label}</span>
              </a>
              <span className="cw-rw-days" role="img" aria-label={cw('routine-week.ticked', { n })}>
                {days.map((d) => <i key={d} className={`${store.isTicked(r.id, d) ? 'on' : ''}${d > day ? ' later' : ''}`} />)}
              </span>
            </li>
          );
        })}
      </ul>
    </CwBody>
  );
}
registerWidget({
  id: 'routine-week', icon: 'tabler/calendar-repeat', group: 'lists', w: 8, h: 12, tick: 'minute', opts: [],
  tools: () => [{ key: 'add', ico: 'plus', label: cw('routine.add'), run: go('#/routine/new') }],
  Body: RoutineWeekBody,
});

// ---- Last 28 days and four weeks ----
function Last28Body() {
  useLive();
  useTick('minute');
  const day = today();
  const days = [...Array(28)].map((_, i) => addDays(day, i - 27));
  return (
    <CwBody>
      <div className="cw-l28">
        {(['morning', 'evening'] as const).map((type) => {
          const done = days.filter((d) => store.get(checkinId(type, d))).length;
          return (
            <div key={type} className="cw-l28-row">
              <p className="cw-l28-name">{t(`checkin.title.${type}`)}<small>{cw('last-28.count', { n: done })}</small></p>
              <span className="cw-strip28" role="img" aria-label={cw('last-28.row', { title: t(`checkin.title.${type}`), n: done })}>
                {days.map((d) => <i key={d} className={store.get(checkinId(type, d)) ? 'done' : d === day ? 'open' : 'miss'} title={fmtDay(d)} />)}
              </span>
            </div>
          );
        })}
        <p className="cw-quiet">{cw('last-28.key')}</p>
      </div>
    </CwBody>
  );
}
registerWidget({ id: 'last-28', icon: 'tabler/calendar-stats', group: 'checkins', w: 8, h: 8, tick: 'minute', opts: [], Body: Last28Body });

function FourWeeksBody() {
  useLive();
  useTick('minute');
  const day = today();
  const first = addDays(mondayOf(day), -21);
  const weeks = [0, 1, 2, 3].map((w) => [...Array(7)].map((_, i) => addDays(first, w * 7 + i)));
  return (
    <CwBody>
      <ol className="cw-4w">
        <li className="cw-4w-head" aria-hidden="true"><span />{weeks[0].map((d) => <span key={d}>{weekdayName(d).slice(0, 1)}</span>)}</li>
        {weeks.map((days) => {
          const done = days.reduce((s, d) => s + (store.get(checkinId('morning', d)) ? 1 : 0) + (store.get(checkinId('evening', d)) ? 1 : 0), 0);
          return (
            <li key={days[0]} aria-label={cw('four-weeks.week', { day: fmtDay(days[0]), n: done })}>
              <span className="cw-4w-name" aria-hidden="true">{fmtDay(days[0])}</span>
              {days.map((d) => (
                <span key={d} className={`cw-4w-day${d > day ? ' later' : ''}`} aria-hidden="true">
                  {(['morning', 'evening'] as const).map((type) => <i key={type} className={store.get(checkinId(type, d)) ? 'done' : d < day ? 'miss' : 'open'} />)}
                </span>
              ))}
            </li>
          );
        })}
        <li className="cw-quiet cw-4w-key">{cw('four-weeks.key')}</li>
      </ol>
    </CwBody>
  );
}
registerWidget({ id: 'four-weeks', icon: 'tabler/calendar-month', group: 'checkins', w: 8, h: 11, tick: 'minute', opts: [], Body: FourWeeksBody });

// ---- Timer ----
// The time is kept per widget id outside the component, so redrawing or moving the widget does not lose it. It ticks each
// second only while it runs and never sends a notification.
interface TimerState { total: number; left: number; endAt: number; over: boolean }
const TIMERS = new Map<string, TimerState>();
const clockOf = (secs: number) => `${pad(Math.floor(secs / 60))}:${pad(secs % 60)}`;

function TimerBody({ ctx }: { ctx: WidgetCtx }) {
  const [, bump] = useState(0);
  const total = Number(ctx.opts.minutes) * 60;
  let st = TIMERS.get(ctx.id);
  if (!st) { st = { total, left: total, endAt: 0, over: false }; TIMERS.set(ctx.id, st); }
  if (st.total !== total) Object.assign(st, { total, left: total, endAt: 0, over: false });
  const s = st;
  const left = () => (s.endAt ? Math.max(0, Math.ceil((s.endAt - Date.now()) / 1000)) : s.left);
  useEffect(() => {
    if (!s.endAt) return undefined;
    const id = window.setInterval(() => {
      if (s.endAt && left() <= 0) Object.assign(s, { endAt: 0, left: 0, over: true });
      bump((n) => n + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [s.endAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const secs = left();
  if (s.endAt && secs <= 0) Object.assign(s, { endAt: 0, left: 0, over: true });
  const running = !!s.endAt;
  const pause = () => { s.left = left(); s.endAt = 0; bump((n) => n + 1); };
  const start = () => {
    if (s.over || s.left <= 0) Object.assign(s, { left: s.total, over: false });
    s.endAt = Date.now() + s.left * 1000;
    bump((n) => n + 1);
  };
  const reset = () => { Object.assign(s, { left: s.total, endAt: 0, over: false }); bump((n) => n + 1); };
  return (
    <CwBody>
      <div className="cw-timer">
        <p className="cw-timer-time" role="timer">{clockOf(running ? secs : s.left)}</p>
        <div className="cw-launch">
          <Button variant="primary" onClick={running ? pause : start}>
            {running ? cw('timer.pause') : s.left > 0 && s.left < s.total ? cw('timer.resume') : cw('timer.start')}
          </Button>
          <Button onClick={reset}>{cw('timer.reset')}</Button>
        </div>
        <p className="cw-quiet" role="status">{s.over ? cw('timer.over') : running ? cw('timer.running') : s.left < s.total ? cw('timer.paused') : ''}</p>
      </div>
    </CwBody>
  );
}
registerWidget({
  id: 'timer', icon: 'tabler/stopwatch', group: 'time', w: 8, h: 7,
  opts: [{ k: 'minutes', type: 'choice', def: '10', values: ['5', '10', '15', '25', '45', '60'] }],
  Body: TimerBody,
});

// ---- Reports to the officer ----
function ReportsBody() {
  useLive();
  return <CwBody><ListShell>{dutyBodies(ribbonLayout()).reports}</ListShell></CwBody>;
}
registerWidget({ id: 'reports', icon: 'tabler/file-text', group: 'lists', w: 8, h: 12, opts: [], Body: ReportsBody });

// ---- Next court date ----
function NextCourtBody() {
  useLive();
  useTick('minute');
  const day = today();
  const next = store.byKind('appointment').filter((a) => a.data.court && a.data.date >= day)
    .sort((a, b) => (a.data.date + a.data.time).localeCompare(b.data.date + b.data.time))[0];
  if (!next) {
    return (
      <CwBody>
        <p className="empty">{cw('next-court.empty')}</p>
        <Button onClick={go('#/diary/new?court=1')}>{cw('next-court.add')}</Button>
      </CwBody>
    );
  }
  const d = next.data;
  const tm = store.apptTimes(d);
  const bits: string[] = [];
  if (tm.ready < tm.leave) bits.push(t('lists.shared.get_ready', { time: fmtTime(tm.ready) }));
  if (tm.leave < tm.start) bits.push(t('lists.shared.leave', { time: fmtTime(tm.leave) }));
  const tasks = store.byKind('task').filter((k) => String(k.data.project || '').toLowerCase() === 'court' && !k.data.done && !k.data.archived);
  return (
    <CwBody>
      <p className="cw-court-when"><strong>{relDay(d.date)}</strong><span>{`${fmtLong(d.date)}, ${fmtTime(d.time)}`}</span></p>
      <a className="row-main cw-court-row" href={`#/diary/edit/${next.id}`}>
        <span>{d.title}</span>
        {d.where ? <small>{d.where}</small> : null}
        {bits.length > 0 ? <small>{bits.join(', ')}</small> : null}
      </a>
      <h3 className="cw-sub">{cw('next-court.todo')}</h3>
      {tasks.length ? (
        <ul className="cw-todo">
          {tasks.map((k) => <li key={k.id}><a className="row-main" href={`#/tasks/edit/${k.id}`}><span>{k.data.title}</span></a></li>)}
        </ul>
      ) : <p className="empty">{cw('next-court.todo_empty')}</p>}
    </CwBody>
  );
}
registerWidget({ id: 'next-court', icon: 'tabler/gavel', group: 'lists', w: 8, h: 13, tick: 'minute', opts: [], Body: NextCourtBody });

// ---- Who to call ----
function WhoToCallBody() {
  useLive();
  const lines = String(store.plan().answers?.team || '').split('\n').map((l) => l.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '').trim()).filter(Boolean);
  if (!lines.length) return <CwBody><p className="empty">{cw('who-to-call.empty')} <PlanLink label={cw('who-to-call.open')} /></p></CwBody>;
  return <CwBody><ul className="cw-calls">{lines.map((l, i) => <li key={i} className="own"><PhoneText text={l} /></li>)}</ul></CwBody>;
}
registerWidget({ id: 'who-to-call', icon: 'tabler/phone', group: 'plan', w: 8, h: 9, opts: [], Body: WhoToCallBody });

// ---- Bills: next 30 days, by bill, add ----
function Next30Body() {
  useLive();
  useTick('minute');
  const day = today();
  const list = store.byKind('bill').filter((b) => !b.data.finished && b.data.due >= day && b.data.due <= addDays(day, 30))
    .sort((a, b) => a.data.due.localeCompare(b.data.due));
  if (!list.length) return <CwBody><p className="empty">{cw('next-30.empty')}</p></CwBody>;
  const top = Math.max(...list.map((b) => Number(b.data.amount) || 0), 1);
  const sum = list.reduce((s, b) => s + (Number(b.data.amount) || 0), 0);
  return (
    <CwBody>
      <p className="figure"><strong>{fmtMoney(sum)}</strong> {cw('next-30.total', { n: list.length })}</p>
      <ul className="cw-bars">
        {list.map((b) => {
          const pct = Math.max(2, Math.round(((Number(b.data.amount) || 0) / top) * 100));
          return (
            <li key={b.id}>
              <a className="row-main" href={billEdit(b.id)}>
                <span className="cw-bar-head"><span>{b.data.name}</span><small>{`${fmtDay(b.data.due)}, ${relDay(b.data.due)}`}</small></span>
                <span className="cw-bar-row">
                  <span className="cw-bar" aria-hidden="true"><span className="cw-bar-fill" style={{ width: `${pct}%` } as CSSProperties} /></span>
                  <span className="cw-bar-amt">{b.data.amount > 0 ? fmtMoney(b.data.amount) : ''}</span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </CwBody>
  );
}
registerWidget({ id: 'next-30', icon: 'tabler/calendar-time', group: 'money', w: 8, h: 14, tick: 'minute', opts: [], Body: Next30Body });

function ByBillBody() {
  useLive();
  const list = store.byKind('bill').filter((b) => !b.data.finished).sort((a, b) => String(a.data.name).localeCompare(String(b.data.name)));
  if (!list.length) return <CwBody><p className="empty">{t('lists.bills.empty')}</p></CwBody>;
  const day = today();
  return (
    <CwBody>
      <table className="cw-bybill">
        <colgroup><col className="n" /><col className="d" /><col className="a" /></colgroup>
        <thead><tr><th>{cw('by-bill.bill')}</th><th>{cw('by-bill.due')}</th><th className="amt">{cw('by-bill.amount')}</th></tr></thead>
        <tbody>
          {list.map((b) => (
            <tr key={b.id} className={b.data.due < day ? 'late' : ''}>
              <td><a className="row-main" href={billEdit(b.id)}>{b.data.name}</a></td>
              <td>{fmtDay(b.data.due)}</td>
              <td className="amt">{b.data.amount > 0 ? fmtMoney(b.data.amount) : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </CwBody>
  );
}
registerWidget({
  id: 'by-bill', icon: 'tabler/receipt-2', group: 'money', w: 8, h: 14, opts: [],
  tools: () => [{ key: 'add', ico: 'plus', label: cw('bills.add'), run: go('#/bills/new') }],
  Body: ByBillBody,
});

registerWidget({
  id: 'add-bill', icon: 'tabler/receipt-2', group: 'money', w: 8, h: 6, opts: [],
  Body: () => <CwBody><div className="cw-launch"><Button variant="primary" onClick={go('#/bills/new')}>{cw('add-bill.button')}</Button></div></CwBody>,
});

// ---- The plan's boxes ----
function OwnWordsBody() {
  useLive();
  const plan = planBoxes();
  if (!plan) return <CwBody><p className="empty">{cw('own.not_started')} <PlanLink label={cw('own.open')} /></p></CwBody>;
  const pick = plan.boxes.find((b) => b.k === 'good_matters' && plan.filled(b)) || plan.boxes.find((b) => plan.filled(b));
  if (!pick) return <CwBody><p className="empty">{cw('own.empty')} <PlanLink label={cw('own.open')} /></p></CwBody>;
  return (
    <CwBody>
      <p className="cw-quiet">{pick.q}</p>
      <div className="own"><Markdown text={plan.answers[pick.k]} /></div>
    </CwBody>
  );
}
registerWidget({ id: 'in-my-own-words', icon: 'tabler/quote', group: 'plan', w: 8, h: 12, opts: [], Body: OwnWordsBody });

function WriteNextBoxBody() {
  useLive();
  const plan = planBoxes();
  if (!plan) return <CwBody><p className="empty">{cw('own.not_started')} <PlanLink label={cw('own.open')} /></p></CwBody>;
  const order = [...PLAN_FIRST.map((k: string) => plan.boxes.find((b) => b.k === k)).filter(Boolean) as Box[], ...plan.boxes];
  const next = order.find((b) => !plan.filled(b));
  if (!next) return <CwBody><p className="note">{cw('boxes.complete')}</p></CwBody>;
  return (
    <CwBody>
      <div className="cw-start">
        <PlayRing label={cw('write-next-box.open')} onClick={go('#/plan')} />
        <p><small>{cw('write-next-box.next')}</small><strong>{next.q}</strong></p>
      </div>
    </CwBody>
  );
}
registerWidget({ id: 'write-next-box', icon: 'tabler/pencil', group: 'plan', w: 8, h: 8, opts: [], Body: WriteNextBoxBody });

function BoxesToWriteBody({ ctx }: { ctx: WidgetCtx }) {
  useLive();
  const plan = planBoxes();
  if (!plan) return <CwBody><p className="empty">{cw('own.not_started')} <PlanLink label={cw('own.open')} /></p></CwBody>;
  const empty = plan.boxes.filter((b) => !plan.filled(b));
  if (!empty.length) return <CwBody><p className="note">{cw('boxes.complete')}</p></CwBody>;
  const shown = Number(ctx.opts.count) ? empty.slice(0, Number(ctx.opts.count)) : empty;
  return (
    <CwBody>
      <p className="figure"><strong>{String(empty.length)}</strong> {cw(empty.length === 1 ? 'boxes-to-write.one' : 'boxes-to-write.many', { total: plan.boxes.length })}</p>
      <ul className="list">
        {shown.map((b) => <li key={b.k}><LinkRow title={b.q} sub={t('plan.section_heading', { n: b.section.n, title: b.section.title })} href="#/plan" /></li>)}
      </ul>
      {shown.length < empty.length ? <p className="cw-quiet">{cw('boxes-to-write.more', { n: empty.length - shown.length })}</p> : null}
    </CwBody>
  );
}
registerWidget({
  id: 'boxes-to-write', icon: 'tabler/writing', group: 'plan', w: 8, h: 14,
  opts: [{ k: 'count', type: 'choice', def: '5', values: ['5', '10', '0'] }],
  Body: BoxesToWriteBody,
});

// ---- Messages ----
function NoticesBody({ ctx }: { ctx: WidgetCtx }) {
  const [cat, setCat] = useState('');
  const [anchor, filtering, setFiltering] = useEditAsk(ctx.id, 'filter');
  const [, muted, setMuted] = useEditAsk(ctx.id, 'muted');
  const anchorRef = useRef<HTMLElement | null>(null);
  anchorRef.current = anchor;
  return (
    <CwBody>
      <div className="cw-notices">
        {muted ? <MutedList onClose={() => setMuted(false)} /> : <NoticeList tools header={false} cat={cat} />}
      </div>
      {filtering ? <CatFilter anchorRef={anchorRef} current={cat} onPick={setCat} onClose={() => setFiltering(false)} /> : null}
    </CwBody>
  );
}
registerWidget({
  id: 'notices', icon: 'tabler/bell', group: 'today', w: 8, h: 14, tick: 'minute', opts: [],
  tools: (ctx) => [
    { key: 'clear-all', ico: 'tabler/clear-all', label: t('notices.clear_all'), run: () => { void clearAll(); } },
    { key: 'muted', ico: 'tabler/bell-off', label: t('notices.muted_list'), run: (a?: HTMLElement) => askEdit(ctx.id, 'muted', a) },
    { key: 'filter', ico: 'tabler/filter', label: t('notices.filter'), run: (a?: HTMLElement) => askEdit(ctx.id, 'filter', a) },
  ],
  Body: NoticesBody,
});

// ---- Yesterday evening and the weekly check-in ----
function YesterdayEveningBody() {
  useLive();
  useTick('minute');
  const day = addDays(today(), -1);
  const c = store.get(checkinId('evening', day));
  if (!c) return <CwBody><p className="empty">{cw('yesterday-evening.empty')} <PlainLink href={`#/checkin/evening/${day}`}>{cw('yesterday-evening.open')}</PlainLink></p></CwBody>;
  return <CwBody><p className="cw-quiet">{fmtLong(day)}</p><AnswersList type="evening" data={c.data} /></CwBody>;
}
registerWidget({ id: 'yesterday-evening', icon: 'tabler/moon', group: 'checkins', w: 8, h: 11, tick: 'minute', opts: [], Body: YesterdayEveningBody });

function WeeklyCheckinBody() {
  useLive();
  useTick('minute');
  const last = store.byKind('checkin').map((c) => c.id.split(':')).filter((p) => p[1] === 'weekly').map((p) => p[2]).sort().pop();
  return (
    <CwBody>
      <div className="cw-start">
        <PlayRing label={t('today.tick.start_weekly')} onClick={go('#/checkin/weekly')} />
        <p><strong>{t('checkin.title.weekly')}</strong><small>{last ? cw('weekly-checkin.last', { day: fmtLong(last) }) : cw('weekly-checkin.never')}</small></p>
      </div>
    </CwBody>
  );
}
registerWidget({ id: 'weekly-checkin', icon: 'tabler/calendar-check', group: 'checkins', w: 8, h: 7, tick: 'minute', opts: [], Body: WeeklyCheckinBody });

// ---- Inbox ----
// A capture box, how many entries wait, a Process link and the waiting tasks whose chase day is today or earlier.
function InboxBody() {
  useLive();
  useTick('minute');
  const day = today();
  const [v, setV] = useState('');
  const save = async () => {
    const text = v.trim();
    if (!text) return;
    setV('');
    await captureText(text, 'capture');
  };
  const chase = allTasks().filter((i: store.Item) => i.data.status !== 'done' && !i.data.archived && i.data.waiting?.who && i.data.waiting.chase && i.data.waiting.chase <= day);
  return (
    <CwBody>
      <div className="cw-inbox">
        <div className="cw-inbox-add">
          <Input
            type="text"
            className="cw-inbox-box"
            aria-label={cw('inbox.label')}
            placeholder={cw('inbox.placeholder')}
            autoComplete="off"
            value={v}
            onChange={(e) => setV(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void save(); } }}
          />
          <Button variant="primary" onClick={() => { void save(); }}>{cw('inbox.add')}</Button>
        </div>
        <p className="cw-quiet">{cw('inbox.count', { n: inboxList().length })} <PlainLink href="#/inbox">{cw('inbox.process')}</PlainLink></p>
        {chase.length > 0 ? (
          <section>
            <h3>{t('lists.tasks.chase_today')}</h3>
            <ul className="list">
              {chase.map((i: store.Item) => (
                <li key={i.id}><a className="row-main" href={`#/tasks/edit/${i.id}`}><span>{i.data.title}</span> <small>{i.data.waiting.who}</small></a></li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </CwBody>
  );
}
registerWidget({ id: 'inbox', icon: 'tabler/inbox', group: 'lists', w: 8, h: 12, tick: 'minute', opts: [], Body: InboxBody });

// ---- Scratch pad ----
// A text area on a note of its own (note:scratch), saved as you type. The draft holds text that is typed but not yet saved,
// so a redraw from the store cannot show older text while you type.
function ScratchBody() {
  useLive();
  const [draft, setDraft] = useState<string | undefined>(undefined);
  const draftRef = useRef<string | undefined>(undefined);
  const timer = useRef(0);
  const save = useCallback(async () => {
    window.clearTimeout(timer.current);
    timer.current = 0;
    const sent = draftRef.current;
    if (sent === undefined) return;
    const was = store.get(SCRATCH_ID)?.data;
    const now = new Date().toISOString();
    try {
      await store.save('note', SCRATCH_ID, { title: cw('scratch.title'), pinned: false, custom: {}, created: now, ...was, body: sent, updated: now }, { silent: true });
      if (draftRef.current === sent) { draftRef.current = undefined; setDraft(undefined); }
    } catch (err) { console.error('scratch pad not saved', (err as Error).message); }
  }, []);
  useEffect(() => () => { void save(); }, [save]);
  return (
    <CwBody>
      <Textarea
        rows={8}
        className="cw-scratch"
        aria-label={cw('scratch.label')}
        placeholder={cw('scratch.placeholder')}
        value={draft ?? store.get(SCRATCH_ID)?.data?.body ?? ''}
        onChange={(e) => {
          draftRef.current = e.target.value;
          setDraft(e.target.value);
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(() => { void save(); }, SCRATCH_MS);
        }}
        onBlur={() => { void save(); }}
      />
      <p className="cw-quiet">{cw('scratch.saved')}</p>
    </CwBody>
  );
}
registerWidget({ id: 'scratch', icon: 'tabler/notes', group: 'lists', w: 8, h: 12, opts: [], Body: ScratchBody });
