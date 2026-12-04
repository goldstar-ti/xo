// Today widgets of the Bridge: next up, the day line, today's three, coming up, the daily line (ports of bridgewidgets.js).
// Each one draws the Today screen's own parts, so a change to Today shows here too.
import { useState, type CSSProperties } from 'react';
import { daysBetween, fmtDay, fmtDuration, relDay, today } from '/js/core.js';
import { kindIconValue } from '/js/icons.js';
import { isOn } from '/js/modules.js';
import * as store from '/js/store.js';
import { isActionable } from '/js/tasks.js';
import { DayFolds } from '../../today/DayFolds';
import { UpNextCard } from '../../today/UpNextCard';
import { allTasks, comingUp, currentPace, dayEntries, limitEntries, lineForToday, payBillItem, toggleTaskItem, upNextQueue } from '../../today/data';
import { LinkRow, PlainLink, TickBox, notify } from '../../ui';
import { t } from '../../xo/text';
import { registerWidget, useTick, type WidgetCtx } from '../registry';
import { CwBody, useLive } from './time';

const fail = (err: Error) => notify(err.message, { kind: 'bad' });
const block = (mod: string) => ({ '--ib': `var(--concept-${mod})` }) as CSSProperties;

function NextBody() {
  useLive();
  useTick('minute');
  const [, again] = useState(0);
  const now = new Date();
  const day = today();
  const queue = upNextQueue(dayEntries(day), now, day);
  return <CwBody><UpNextCard queue={queue} now={now} onSnooze={() => again((n) => n + 1)} /></CwBody>;
}
registerWidget({ id: 'next', icon: 'tabler/arrow-right-circle', group: 'today', w: 8, h: 10, tick: 'minute', opts: [], Body: NextBody });

function DaylineBody({ ctx }: { ctx: WidgetCtx }) {
  useLive();
  useTick('minute');
  const day = today();
  return (
    <CwBody data-past={ctx.opts.past}>
      <DayFolds entries={dayEntries(day)} now={new Date()} limits={limitEntries(day)} />
    </CwBody>
  );
}
registerWidget({
  id: 'dayline', icon: 'tabler/timeline', group: 'today', w: 8, h: 27, tick: 'minute',
  opts: [{ k: 'past', type: 'choice', def: 'show', values: ['show', 'fade', 'hide'] }],
  Body: DaylineBody,
});

function ThreeBody() {
  useLive();
  const day = today();
  const on = isOn('today.three') && isOn('tasks.three');
  const pace = currentPace();
  const picked = isOn('tasks') ? allTasks().filter((i) => i.data.today === day && (i.data.done || isActionable(i.data, day))) : [];
  const needs = picked.filter((i) => !i.data.done && i.data.est > 0).reduce((sum, i) => sum + i.data.est * pace, 0);
  const evening = store.settings().eveningAt || '';
  const now = new Date();
  const left = evening ? Number(evening.slice(0, 2)) * 60 + Number(evening.slice(3, 5)) - (now.getHours() * 60 + now.getMinutes()) : 0;
  if (!on) return <CwBody />;
  return (
    <CwBody>
      <section className="col-side" data-ident-mod="tasks" style={block('tasks')}>
        <div className="sec-head">
          <h2>{t('today.three.heading')}</h2>
          <PlainLink href="#/tasks">{t('today.three.all_tasks')}</PlainLink>
        </div>
        {picked.length > 0 ? (
          <div>
            <ul className="list three">
              {picked.map((task) => (
                <li key={task.id} className={task.data.done ? 'done' : undefined}>
                  <TickBox checked={!!task.data.done} label={t('lists.shared.done_aria', { title: task.data.title })} onChange={() => toggleTaskItem(task).catch(fail)} />
                  <a className="row-main" href={`#/tasks/edit/${task.id}`}><span>{task.data.title}</span></a>
                  {task.data.done || task.data.est > 0 ? (
                    <span className="meta">{task.data.done ? t('today.three.done') : t('lists.shared.allow', { duration: fmtDuration(task.data.est * pace) })}</span>
                  ) : null}
                </li>
              ))}
            </ul>
            {needs > 0 ? <p className="note">{t('today.three.needs', { duration: fmtDuration(needs) })}</p> : null}
            {needs > 0 && left > 0 && needs > left ? <p className="note late">{t('today.three.over', { duration: fmtDuration(left) })}</p> : null}
          </div>
        ) : (
          <p className="empty">{t('today.three.empty_lead')} <PlainLink href="#/tasks">{t('today.three.choose')}</PlainLink> {t('today.three.empty_tail')}</p>
        )}
      </section>
    </CwBody>
  );
}
registerWidget({ id: 'three', icon: 'tabler/layout-columns', group: 'today', w: 8, h: 11, opts: [], Body: ThreeBody });

function ComingBody({ ctx }: { ctx: WidgetCtx }) {
  useLive();
  const day = today();
  const coming = isOn('today.coming') ? comingUp(day, Number(ctx.opts.ahead)) : null;
  if (!coming) return <CwBody />;
  return (
    <CwBody>
      <section className="col-side" data-ident-mod="diary" style={block('diary')}>
        <div className="sec-head"><h2>{t('today.coming.heading')}</h2></div>
        {coming.length > 0 ? (
          <ul className="list coming">
            {coming.map((c: any) => {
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
                    <TickBox checked={false} label={t('today.coming.mark_paid', { name: c.name || c.text })} onChange={() => payBillItem(c.item).catch(fail)} />
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="empty">{t('today.coming.empty')}</p>
        )}
      </section>
    </CwBody>
  );
}
registerWidget({
  id: 'coming', icon: 'tabler/calendar-due', group: 'today', w: 8, h: 14,
  opts: [{ k: 'ahead', type: 'choice', def: '7', values: ['7', '14', '30', '60'] }],
  Body: ComingBody,
});

function LineBody() {
  useLive();
  const line = lineForToday();
  return (
    <CwBody>
      <p className="line cw-line">{line.label ? <span className="line-label">{line.label}: </span> : null}{line.text}</p>
    </CwBody>
  );
}
registerWidget({ id: 'line', icon: 'tabler/chart-line', group: 'today', w: 8, h: 6, opts: [], Body: LineBody });
