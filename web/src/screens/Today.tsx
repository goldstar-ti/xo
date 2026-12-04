import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { daysBetween, fmtDay, fmtDuration, fmtLong, relDay, toDate, today } from '/js/core.js';
import { kindIconValue } from '/js/icons.js';
import { isOn } from '/js/modules.js';
import { fmtWith } from '/js/strftime.js';
import * as store from '/js/store.js';
import { isActionable } from '/js/tasks.js';
import { t, text } from '../xo/text';
import { ArrangeButton, ScreenGrid, type CardDef } from '../screen/ScreenGrid';
import { useLook } from '../xo/look';
import { useStore } from '../xo/store';
import { Icon, LinkRow, PlainLink, StackButton, TickBox, notify } from '../ui';
import { DayFolds } from '../today/DayFolds';
import { UpNextCard } from '../today/UpNextCard';
import {
  allTasks,
  comingUp,
  currentPace,
  dayEntries,
  kpiData,
  limitEntries,
  lineForToday,
  missedYesterday,
  payBillItem,
  planNudgeData,
  toggleTaskItem,
  upNextQueue,
} from '../today/data';

const LAUNCH_META: Record<string, { icon: string; mod: string; href: string }> = {
  capture: { icon: 'tabler/inbox', mod: 'tasks', href: '#/inbox' },
  task: { icon: 'tabler/checkbox', mod: 'tasks', href: '#/tasks/new' },
  appointment: { icon: 'tabler/calendar-plus', mod: 'diary', href: '#/diary/new' },
  checkin: { icon: 'tabler/sun', mod: 'checkin', href: '#/checkin' },
  plan: { icon: 'tabler/map', mod: 'plan', href: '#/plan' },
  court: { icon: 'tabler/gavel', mod: 'diary', href: '#/obligations/new/court' },
  routine: { icon: 'tabler/repeat', mod: 'routine', href: '#/routine' },
  bill: { icon: 'tabler/receipt', mod: 'bills', href: '#/bills/new' },
  duty: { icon: 'tabler/scale', mod: 'obligations', href: '#/obligations/new/condition' },
  report: { icon: 'tabler/file-text', mod: 'obligations', href: '#/obligations/new/report' },
};

/** Today screen in XOR (/r/#/today), built to the Ribbon 2 boards. */
export default function Today() {
  const { look, prefs } = useLook();
  useStore((s) => s.version(), []);
  const [now, setNow] = useState(() => new Date());
  const [snoozeTick, setSnoozeTick] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(id);
  }, []);

  const day = today();
  const entries = dayEntries(day);
  const queue = upNextQueue(entries, now, day);
  // Reference snoozeTick so local "Later" snooze recomputes cleanly.
  void snoozeTick;

  const line = lineForToday();
  const missed = missedYesterday(day);
  const kpi = kpiData(day);
  const coming = comingUp(day, 7);
  const nudge = planNudgeData();

  const paceFactor = currentPace();
  const picked = isOn('tasks')
    ? allTasks().filter((i) => i.data.today === day && (i.data.done || isActionable(i.data, day)))
    : [];
  const needs = picked
    .filter((i) => !i.data.done && i.data.est > 0)
    .reduce((sum, i) => sum + i.data.est * paceFactor, 0);
  const evening = store.settings().eveningAt || '';
  const minsLeft = evening
    ? Number(evening.slice(0, 2)) * 60 + Number(evening.slice(3, 5)) - (now.getHours() * 60 + now.getMinutes())
    : 0;

  const hour = now.getHours();
  const greeting = prefs.callMe
    ? t(`today.greeting.${hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'}`, { name: prefs.callMe })
    : '';
  const heading = fmtWith(prefs.dateLines?.today || '', toDate(day), () => fmtLong(day));

  const launchCounts: Record<string, number | string | null> = {
    capture: kpi.inboxCount > 0 ? kpi.inboxCount : null,
    task: kpi.tasksToday > 0 ? kpi.tasksToday : null,
    appointment: coming.filter((c) => c.kind === 'appointment').length || null,
    checkin: entries.filter((e) => e.kind === 'checkin' && !e.done).length || null,
    routine: entries.filter((e) => e.mod === 'routine' && e.kind === 'tick' && !e.done).length || null,
    bill: coming.filter((c) => c.kind === 'bill').length || null,
    duty: entries.filter((e) => e.mod === 'obligations' && !e.done).length || null,
    plan: nudge?.count || null,
  };

  const launchIds: string[] = (Array.isArray(prefs.launch) ? prefs.launch : []).filter((k) => {
    if (!(k in LAUNCH_META)) return false;
    if (k === 'capture') return isOn('tasks.inbox');
    if (k === 'checkin') return isOn('checkin');
    return true;
  });

  const checkinTarget = () => {
    if (now.getDay() === Number(store.settings().weeklyDay) && hour >= 12) return '#/checkin/weekly';
    return hour >= 17 ? '#/checkin/evening' : '#/checkin/morning';
  };

  const blocks: Record<string, ReactNode> = {
    line:
      isOn('today.line') && look.line !== 'hidden' ? (
        <p className="line" data-ident-mod="plan" style={{ '--ib': 'var(--concept-plan)' } as CSSProperties}>
          {!missed && line.label ? <span className="line-label">{line.label}: </span> : null}
          {missed ? t('today.missed_line') : line.text}
        </p>
      ) : null,

    kpis: isOn('today.kpis') ? (
      <section className="kpi-tiles" aria-label={t('today.kpi.heading')}>
        {isOn('checkin') ? (
          <a className="kpi" href="#/checkin" data-kpi="checkin">
            <span className="kpi-label">{t('today.kpi.checkin')}</span>
            <span className="kpi-value">{kpi.lastCheckin}</span>
          </a>
        ) : null}
        {isOn('tasks') ? (
          <a className="kpi" href="#/tasks" data-kpi="tasks" data-tone={kpi.tasksTone || undefined}>
            <span className="kpi-label">{t('today.kpi.tasks')}</span>
            <span className="kpi-value">{String(kpi.tasksToday)}</span>
            {kpi.overdue > 0 ? <span className="kpi-sub">{t('today.kpi.overdue', { n: kpi.overdue })}</span> : null}
          </a>
        ) : null}
        {isOn('tasks.inbox') ? (
          <a className="kpi" href="#/inbox" data-kpi="inbox" data-tone={kpi.inboxTone || undefined}>
            <span className="kpi-label">{t('today.kpi.inbox')}</span>
            <span className="kpi-value">{String(kpi.inboxCount)}</span>
          </a>
        ) : null}
      </section>
    ) : null,

    next: isOn('today.next') ? (
      <UpNextCard queue={queue} now={now} onSnooze={() => setSnoozeTick((n) => n + 1)} />
    ) : null,

    launch:
      isOn('today.launch') && launchIds.length > 0 ? (
        <section className="today-actions" aria-label={t('today.launch.heading')} data-fk="today-actions">
          <div className="today-stack-grid">
            {launchIds.map((k) => {
              const meta = LAUNCH_META[k];
              return (
                <StackButton
                  key={k}
                  icon={meta.icon}
                  label={t(`today.launch.${k}`)}
                  count={launchCounts[k] ?? null}
                  className="today-stack-btn"
                  data-launch={k}
                  data-module={meta.mod}
                  data-fk={`launch:${k}`}
                  style={{ '--concept': `var(--concept-${meta.mod})` } as CSSProperties}
                  onClick={() => {
                    location.hash = k === 'checkin' ? checkinTarget() : meta.href;
                  }}
                />
              );
            })}
          </div>
        </section>
      ) : null,

    three:
      isOn('today.three') && isOn('tasks.three') ? (
        <section className="col-side" data-ident-mod="tasks" style={{ '--ib': 'var(--concept-tasks)' } as CSSProperties}>
          <div className="sec-head">
            <h2>{t('today.three.heading')}</h2>
            <PlainLink href="#/tasks">{t('today.three.all_tasks')}</PlainLink>
          </div>
          {picked.length > 0 ? (
            <div>
              <ul className="list three">
                {picked.map((task) => (
                  <li key={task.id} className={task.data.done ? 'done' : undefined}>
                    <TickBox
                      checked={!!task.data.done}
                      label={t('lists.shared.done_aria', { title: task.data.title })}
                      onChange={() =>
                        toggleTaskItem(task).catch((err: Error) => notify(err.message, { kind: 'bad' }))
                      }
                    />
                    <a className="row-main" href={`#/tasks/edit/${task.id}`}>
                      <span>{task.data.title}</span>
                    </a>
                    {task.data.done || task.data.est > 0 ? (
                      <span className="meta">
                        {task.data.done
                          ? t('today.three.done')
                          : t('lists.shared.allow', { duration: fmtDuration(task.data.est * paceFactor) })}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
              {needs > 0 ? <p className="note">{t('today.three.needs', { duration: fmtDuration(needs) })}</p> : null}
              {needs > 0 && minsLeft > 0 && needs > minsLeft ? (
                <p className="note late">{t('today.three.over', { duration: fmtDuration(minsLeft) })}</p>
              ) : null}
            </div>
          ) : (
            <p className="empty">
              {t('today.three.empty_lead')}{' '}
              <PlainLink href="#/tasks">{t('today.three.choose')}</PlainLink>{' '}
              {t('today.three.empty_tail')}
            </p>
          )}
        </section>
      ) : null,

    day: isOn('today.day') ? <DayFolds entries={entries} now={now} limits={limitEntries(day)} /> : null,

    coming: isOn('today.coming') ? (
      <section className="col-side" data-ident-mod="diary" style={{ '--ib': 'var(--concept-diary)' } as CSSProperties}>
        <div className="sec-head">
          <h2>{t('today.coming.heading')}</h2>
        </div>
        {coming.length > 0 ? (
          <ul className="list coming">
            {coming.map((c) => {
              const late = daysBetween(day, c.day) < 0;
              return (
                <li key={c.id} className={late ? 'late' : undefined}>
                  <LinkRow
                    icon={kindIconValue(c.kind) || undefined}
                    title={c.text}
                    sub={`${c.tag}, ${late ? t('lists.shared.overdue_since', { day: fmtDay(c.day) }) : relDay(c.day)}`}
                    href={c.href}
                  />
                  {c.canPay && c.item ? (
                    <TickBox
                      checked={false}
                      label={t('today.coming.mark_paid', { name: c.name || c.text })}
                      onChange={() =>
                        payBillItem(c.item).catch((err: Error) => notify(err.message, { kind: 'bad' }))
                      }
                    />
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="empty">{t('today.coming.empty')}</p>
        )}
      </section>
    ) : null,

    plan: nudge ? (
      <section className="col-side" data-ident-mod="plan" style={{ '--ib': 'var(--concept-plan)' } as CSSProperties}>
        <p className="nudge">
          <Icon value={kindIconValue('block_plan') || 'tabler/map'} />{' '}
          {nudge.text}{' '}
          <PlainLink href="#/plan">{t('today.nudge.open')}</PlainLink>
        </p>
      </section>
    ) : null,
  };

  const blockNames: Record<string, string> = text('appearance.blocks') || {};
  const hiddenList: string[] = Array.isArray(prefs.hidden) ? prefs.hidden : [];
  const order: string[] = Array.isArray(prefs.blocks) && prefs.blocks.length
    ? prefs.blocks
    : ['line', 'kpis', 'next', 'launch', 'three', 'day', 'coming', 'plan'];
  const GEO: Record<string, { x: number; y: number; w: number }> = {
    line: { x: 0, y: 0, w: 24 },
    kpis: { x: 0, y: 1, w: 24 },
    next: { x: 0, y: 2, w: 14 },
    launch: { x: 14, y: 2, w: 10 },
    day: { x: 0, y: 3, w: 14 },
    three: { x: 14, y: 3, w: 10 },
    coming: { x: 14, y: 4, w: 10 },
    plan: { x: 14, y: 5, w: 10 },
  };
  const cards: CardDef[] = order
    .filter((k) => blocks[k])
    .map((k, i) => ({
      id: k,
      label: blockNames[k] || k,
      node: blocks[k],
      geo: GEO[k] || { x: 0, y: 10 + i, w: 24 },
    }));
  const setHidden = (k: string, hide: boolean) =>
    window.XOLook.change((s: any) => {
      const cur: string[] = Array.isArray(s.prefs.hidden) ? s.prefs.hidden : [];
      s.prefs.hidden = hide ? [...cur.filter((x) => x !== k), k] : cur.filter((x) => x !== k);
    });

  return (
    <div className="screen screen-fit today-screen" data-today="">
      {greeting ? <p className="greet">{greeting}</p> : null}
      <header className="page-head">
        <h1 style={{ '--mc': `var(--month-${Number(day.slice(5, 7))})` } as CSSProperties}>{heading}</h1>
        <div className="actions">
          <ArrangeButton screen="today" />
        </div>
      </header>
      <ScreenGrid
        screen="today"
        cards={cards}
        hidden={hiddenList}
        onHide={(k) => setHidden(k, true)}
        onShow={(k) => setHidden(k, false)}
      />
    </div>
  );
}
