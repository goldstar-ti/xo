// Duties screen parts: condition and record rows, the four sections, the court lead and the phone bodies.
import type { ReactNode } from 'react';
import { daysBetween, fmtDay, fmtLong, fmtTime, relDay, today } from '/js/core.js';
import { SECTION_ICONS, screenIcon } from '/js/icons.js';
import * as store from '/js/store.js';
import { nextAppt, plainMd, type Item } from '../diary/model';
import { ApptGroups, ApptRow } from '../diary/Agenda';
import { copyText, jump, useListScreen, type AskDelete } from '../lists/shared';
import { customMetaOf } from '../tasks/custom';
import { EMPTY_FILTERS, gather } from '../tasks/model';
import { QuickAdd } from '../tasks/QuickAdd';
import { TaskRow, useRowMenu } from '../tasks/TaskRow';
import { Button, Icon, LeadCard, LinkRow, Progress, type MenuItem } from '../ui';
import { t } from '../xo/text';
import { conditionMeta, conditions, courtAppts, courtTasks, courtTasksAll, dutyEdit, reports } from './model';

/** The menu items for a condition: Edit, Copy text and Delete. */
export function conditionMenu(item: Item, askDelete: AskDelete): MenuItem[] {
  const d = item.data;
  return [
    {
      label: t('common.menu.edit'),
      icon: 'tabler/pencil',
      run: () => {
        location.hash = dutyEdit(item.id);
      },
    },
    { label: t('common.menu.copy'), icon: 'tabler/clipboard', run: () => void copyText(d.title) },
    { label: t('common.menu.delete'), icon: 'tabler/trash', run: () => askDelete(item, d.title) },
  ];
}

/** One condition row. */
export function ConditionRow({ item, tiled = false }: { item: Item; tiled?: boolean }) {
  const { askDelete } = useListScreen();
  const { handlers, menu } = useRowMenu(() => conditionMenu(item, askDelete));
  const d = item.data;
  const meta = conditionMeta(d);
  return (
    <li data-duty-id={item.id} {...handlers}>
      <LinkRow
        title={d.title}
        href={dutyEdit(item.id)}
        tile={tiled}
        icon={tiled ? (d.contact ? 'tabler/phone' : screenIcon('obligations')) : undefined}
        sub={
          <>
            {d.detail ? <small className="md compact">{plainMd(d.detail)}</small> : null}
            {meta ? <small>{meta}</small> : null}
          </>
        }
      />
      {menu}
    </li>
  );
}

/** One line of the reporting record. */
export function ReportRow({ item, tiled = false }: { item: Item; tiled?: boolean }) {
  const d = item.data;
  const custom = customMetaOf('report', d.custom).join(', ');
  return (
    <li data-report-id={item.id}>
      <span className="t">{fmtDay(d.date)}</span>
      <LinkRow
        title={<span className="md compact">{plainMd(d.what)}</span>}
        href={dutyEdit(item.id)}
        tile={tiled}
        icon={tiled ? SECTION_ICONS.reports : undefined}
        sub={
          <>
            {d.who ? <small>{t('lists.obligations.told', { who: d.who })}</small> : null}
            {custom ? <small>{custom}</small> : null}
          </>
        }
      />
    </li>
  );
}

/** The four section bodies, as nodes. */
export function dutyBodies(tiled: boolean) {
  const day = today();
  const court = courtAppts(day);
  const tasks = courtTasks();
  const conds = conditions();
  const reps = reports();
  const ctx = gather(EMPTY_FILTERS);
  return {
    court: court.length ? (
      <ApptGroups list={court} tiled={tiled} editHref={dutyEdit} />
    ) : (
      <p className="empty">{t('lists.obligations.court_empty')}</p>
    ),
    tasks: (
      <>
        <QuickAdd preview={false} placeholder={t('lists.obligations.tasks_placeholder')} extra={{ project: 'Court' }} />
        {tasks.length ? (
          <ul className="list">
            {tasks.map((task) => (
              <TaskRow key={task.id} task={task} ctx={ctx} />
            ))}
          </ul>
        ) : (
          <p className="empty">{t('lists.obligations.tasks_empty')}</p>
        )}
      </>
    ),
    conditions: conds.length ? (
      <ul className="list">
        {conds.map((c) => (
          <ConditionRow key={c.id} item={c} tiled={tiled} />
        ))}
      </ul>
    ) : (
      <p className="empty">{t('lists.obligations.conditions_empty')}</p>
    ),
    reports: reps.length ? (
      <ul className="list timed">
        {reps.map((r) => (
          <ReportRow key={r.id} item={r} tiled={tiled} />
        ))}
      </ul>
    ) : (
      <p className="empty">{t('lists.obligations.reports_empty')}</p>
    ),
  };
}

/** The four desktop sections as separate nodes, each with a heading and, for three of them, an add button. */
export function dutySectionList(
  tiled: boolean,
  onAdd: (kind: 'court' | 'condition' | 'report') => void,
): { key: 'court' | 'tasks' | 'conditions' | 'reports'; node: ReactNode }[] {
  const bodies = dutyBodies(tiled);
  const section = (key: keyof typeof bodies, add?: 'court' | 'condition' | 'report'): ReactNode => (
    <section key={key} data-duty-part={key}>
      <div className="sec-head">
        <h2>{t(`lists.obligations.${key}_heading`)}</h2>
        {add ? (
          <Button variant="ghost" className="small add-btn" data-fk={`duty-add-${add}`} onClick={() => onAdd(add)}>
            <Icon value="tabler/plus" />
            {t(`lists.obligations.${key}_add`)}
          </Button>
        ) : null}
      </div>
      {bodies[key]}
    </section>
  );
  return [
    { key: 'court', node: section('court', 'court') },
    { key: 'tasks', node: section('tasks') },
    { key: 'conditions', node: section('conditions', 'condition') },
    { key: 'reports', node: section('reports', 'report') },
  ];
}

/** The four sections for the desktop, in one fragment. */
export function DutySections({ tiled, onAdd }: { tiled: boolean; onAdd: (kind: 'court' | 'condition' | 'report') => void }) {
  return <>{dutySectionList(tiled, onAdd).map((s) => s.node)}</>;
}

/** The next court date as the phone lead, with the later court dates under it. */
export function CourtLead({ court, day, tiled }: { court: Item[]; day: string; tiled: boolean }) {
  const lead = nextAppt(court, day) || court[0];
  const later = court.filter((a) => a !== lead);
  const d = lead.data;
  const tm = store.apptTimes(d);
  const laterNodes = later.length ? (
    <>
      <p className="tasks-lead-label">{t('lists.obligations.phone.later')}</p>
      <ul className="list timed">
        {later.map((a) => (
          <ApptRow key={a.id} item={a} tiled={tiled} editHref={dutyEdit} />
        ))}
      </ul>
    </>
  ) : null;
  if (!tiled) {
    const bits: string[] = [];
    if (tm.ready < tm.leave) bits.push(t('lists.shared.get_ready', { time: fmtTime(tm.ready) }));
    if (tm.leave < tm.start) bits.push(t('lists.shared.leave', { time: fmtTime(tm.leave) }));
    const line = bits.join(', ');
    const sub = [d.where, line ? line.charAt(0).toUpperCase() + line.slice(1) : ''].filter(Boolean).join('. ');
    return (
      <section className="diary-lead duties-lead" id="duties-court" aria-label={t('lists.obligations.phone.lead')}>
        <p className="diary-lead-when">
          {fmtTime(d.time)} <span className="meta">{`${fmtLong(d.date)}, ${relDay(d.date)}`}</span>
        </p>
        <LinkRow title={d.title} sub={sub} href={dutyEdit(lead.id)} />
        {d.notes ? <div className="md compact">{plainMd(d.notes)}</div> : null}
        {laterNodes}
      </section>
    );
  }
  const n = daysBetween(day, d.date);
  const pill =
    n <= 0
      ? t('lists.obligations.phone.today')
      : n === 1
        ? t('lists.obligations.phone.tomorrow')
        : t('lists.obligations.phone.days', { n });
  const meta = [
    { icon: 'tabler/clock', text: `${fmtLong(d.date)}, ${fmtTime(d.time)}` },
    ...(d.where ? [{ icon: 'tabler/map-pin', text: d.where }] : []),
    ...(tm.ready < tm.leave
      ? [{ icon: 'tabler/progress-check', text: t('lists.obligations.phone.get_ready', { time: fmtTime(tm.ready) }) }]
      : []),
  ];
  const all = courtTasksAll();
  const done = all.filter((x) => x.data.done).length;
  const progress = all.length ? (
    <a
      key="p"
      className="lead-progress"
      href="#/obligations"
      aria-label={t('lists.obligations.phone.progress_aria')}
      onClick={(e) => {
        e.preventDefault();
        jump('duties-tasks');
      }}
    >
      <span className="lead-progress-text">
        <strong>{t('lists.obligations.phone.getting_ready')}</strong>
        <span>{t('lists.obligations.phone.done_of', { n: done, total: all.length })}</span>
      </span>
      <Progress value={done / all.length} label={t('lists.obligations.phone.getting_ready')} />
      <Icon value="tabler/chevron-right" />
    </a>
  ) : null;
  return (
    <>
      <LeadCard
        id="duties-court"
        icon="tabler/gavel"
        label={t('lists.obligations.phone.next_court')}
        pill={pill}
        title={<a href={dutyEdit(lead.id)}>{d.title}</a>}
        meta={meta}
        solid={document.documentElement.dataset.kit === 'ribbon'}
        module="obligations"
        actions={progress ? [progress] : []}
      />
      {laterNodes}
    </>
  );
}
