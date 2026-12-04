// List widgets of the Bridge: tasks, quick add, diary, routine, duties, bills and money (ports of bridgewidgets.js).
// Each one draws the screen's own parts (task sections, appointment groups, bill rows), so a change there shows here too.
import { useMemo, type CSSProperties, type ReactNode } from 'react';
import { addDays, fmtDay, fmtMoney, fmtTime, relDay, today } from '/js/core.js';
import * as lkp from '/js/lkp.js';
import * as store from '/js/store.js';
import { BillRow } from '../../bills/parts';
import { billEdit, openBills, sumOf } from '../../bills/model';
import { ApptGroups } from '../../diary/Agenda';
import { allAppts } from '../../diary/model';
import { dutyBodies } from '../../duties/parts';
import { ListScreen, useDeleteConfirm } from '../../lists/shared';
import { cutoffText, limitText, ruleOf } from '../../routine/rules';
import { QuickAdd } from '../../tasks/QuickAdd';
import { ListView } from '../../tasks/ListView';
import { TaskScreen } from '../../tasks/TaskRow';
import { EMPTY_FILTERS, baseFor, gather, listParts } from '../../tasks/model';
import { Disclosure, LinkRow, PlainLink } from '../../ui';
import { ribbonLayout } from '../../xo/look';
import { t } from '../../xo/text';
import { registerWidget, useTick, type WidgetCtx } from '../registry';
import { CwBody, cw, useLive } from './time';

const go = (hash: string) => () => { location.hash = hash; };

/** What a list widget's rows need from a screen: the delete question for tasks and for the other kinds. */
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

// ---- Tasks ----
function TasksListBody({ ctx }: { ctx: WidgetCtx }) {
  const o = ctx.opts;
  useLive();
  const day = today();
  const tctx = gather(EMPTY_FILTERS);
  // The review, Done and Archived sections are the closed details at the end of the list.
  const parts = listParts(baseFor('list', EMPTY_FILTERS, tctx, day), tctx, day).filter((p) => o.review || !p.fold);
  return (
    <CwBody>
      <ListShell>
        {o.quick ? <QuickAdd preview placeholder={t('lists.tasks.add_placeholder')} /> : null}
        <ListView parts={parts} ctx={tctx} style="rows" />
      </ListShell>
    </CwBody>
  );
}
registerWidget({
  id: 'tasks-list', icon: 'tabler/list-check', group: 'lists', w: 8, h: 18,
  opts: [
    { k: 'quick', type: 'bool', def: true },
    { k: 'review', type: 'bool', def: true },
  ],
  Body: TasksListBody,
});

registerWidget({
  id: 'quick', icon: 'tabler/bolt', group: 'lists', w: 8, h: 5, opts: [],
  Body: () => <CwBody><QuickAdd preview placeholder={t('lists.tasks.add_placeholder')} /></CwBody>,
});

// ---- Diary ----
function DiaryListBody({ ctx }: { ctx: WidgetCtx }) {
  const ahead = Number(ctx.opts.ahead);
  useLive();
  const day = today();
  const last = ahead > 0 ? addDays(day, ahead) : '';
  const list = allAppts();
  const upcoming = list.filter((a) => a.data.date >= day && (!last || a.data.date <= last));
  const past = list.filter((a) => a.data.date < day).reverse().slice(0, 15);
  const tiled = ribbonLayout();
  return (
    <CwBody>
      <ListShell>
        {upcoming.length ? <ApptGroups list={upcoming} tiled={tiled} /> : <p className="empty">{t('lists.diary.empty')}</p>}
        {past.length > 0 && !ahead ? (
          <Disclosure id={`cw-diary-past-${ctx.id}`} title={t('lists.diary.past', { count: past.length })}>
            <ApptGroups list={past} tiled={tiled} />
          </Disclosure>
        ) : null}
      </ListShell>
    </CwBody>
  );
}
registerWidget({
  id: 'diary-list', icon: 'tabler/calendar-event', group: 'lists', w: 8, h: 15,
  opts: [{ k: 'ahead', type: 'choice', def: '30', values: ['7', '14', '30', '90', '0'] }],
  tools: () => [{ key: 'add', ico: 'plus', label: cw('diary.add'), run: go('#/diary/new') }],
  Body: DiaryListBody,
});

// ---- Routine ----
function RoutineListBody() {
  useLive();
  useTick('minute');
  const now = new Date();
  const day = today();
  const days = [...Array(7)].map((_, i) => addDays(day, i - 6));
  const list = store.byKind('routine').sort((a, b) => (a.data.time || '').localeCompare(b.data.time || ''));
  if (!list.length) return <CwBody><p className="empty">{t('lists.routine.empty')}</p></CwBody>;
  return (
    <CwBody>
      <ul className="list timed">
        {list.map((r) => {
          const rule = ruleOf(r.data);
          const colour = lkp.colourOf('routine_type', r.data.type);
          const sub = rule !== 'do' ? t(`forms.routine.rules.${rule}`) : r.data.active === false ? t('lists.routine.reminder_off') : '';
          const ticked = days.filter((d) => store.isTicked(r.id, d)).length;
          return (
            <li key={r.id} className={r.data.active === false ? 'off' : undefined} data-routine-id={r.id} data-rule={rule}>
              <span className="t">{r.data.time ? fmtTime(r.data.time) : ''}</span>
              <LinkRow
                tile
                icon={lkp.iconOf('routine_type', r.data.type) || 'tabler/repeat'}
                title={r.data.label}
                sub={sub}
                href={`#/routine/${r.id}`}
                className={colour ? 'xo-tint' : undefined}
                style={colour ? ({ '--m-src': colour } as CSSProperties) : undefined}
              />
              {rule === 'do' ? (
                <span className="dots" aria-label={t('lists.routine.ticked', { count: ticked })}>
                  {days.map((d) => <i key={d} className={store.isTicked(r.id, d) ? 'on' : undefined} />)}
                </span>
              ) : rule === 'limit' ? (
                <span className="meta">{limitText(store.countOf(r.id, day), Number(r.data.max) || 3)}</span>
              ) : rule === 'cutoff' ? (
                <span className="meta">{cutoffText(r.data.time, now)}</span>
              ) : null}
            </li>
          );
        })}
      </ul>
    </CwBody>
  );
}
registerWidget({
  id: 'routine-list', icon: 'tabler/repeat', group: 'lists', w: 8, h: 14, opts: [],
  tools: () => [{ key: 'add', ico: 'plus', label: cw('routine.add'), run: go('#/routine/new') }],
  Body: RoutineListBody,
});

// ---- Duties ----
const DUTY_PARTS: [string, 'court' | 'tasks' | 'conditions' | 'reports', 'court' | 'condition' | 'report' | null][] = [
  ['court', 'court', 'court'],
  ['courtTasks', 'tasks', null],
  ['conditions', 'conditions', 'condition'],
  ['reports', 'reports', 'report'],
];
function ObligationsListBody({ ctx }: { ctx: WidgetCtx }) {
  useLive();
  const bodies = dutyBodies(ribbonLayout());
  const shown = DUTY_PARTS.filter(([id]) => ctx.opts.part === 'all' || ctx.opts.part === id);
  return (
    <CwBody>
      <ListShell>
        {shown.map(([id, key, add]) => (
          <section key={id} data-duty-part={key}>
            <div className="sec-head">
              <h2>{t(`lists.obligations.${key}_heading`)}</h2>
              {add ? <PlainLink href={`#/obligations/new/${add}`}>{t(`lists.obligations.${key}_add`)}</PlainLink> : null}
            </div>
            {bodies[key]}
          </section>
        ))}
      </ListShell>
    </CwBody>
  );
}
registerWidget({
  id: 'obligations-list', icon: 'tabler/scale', group: 'lists', w: 8, h: 15,
  opts: [{ k: 'part', type: 'choice', def: 'all', values: ['all', 'court', 'courtTasks', 'conditions', 'reports'] }],
  Body: ObligationsListBody,
});

// ---- Bills and money ----
function BillsListBody({ ctx }: { ctx: WidgetCtx }) {
  useLive();
  const day = today();
  const open = openBills(day, Number(ctx.opts.ahead));
  const total = sumOf(open.filter((b) => b.data.due <= addDays(day, 30)));
  return (
    <CwBody>
      <ListShell>
        {open.length > 0 ? <p className="figure"><strong>{fmtMoney(total)}</strong> {t('lists.bills.due_next_30')}</p> : null}
        {open.length ? <ul className="list bills">{open.map((b) => <BillRow key={b.id} item={b} day={day} />)}</ul> : <p className="empty">{t('lists.bills.empty')}</p>}
      </ListShell>
    </CwBody>
  );
}
registerWidget({
  id: 'bills-list', icon: 'tabler/receipt', group: 'money', w: 8, h: 12,
  opts: [{ k: 'ahead', type: 'choice', def: '0', values: ['14', '30', '60', '0'] }],
  tools: () => [{ key: 'add', ico: 'plus', label: cw('bills.add'), run: go('#/bills/new') }],
  Body: BillsListBody,
});

function MoneyBody({ ctx }: { ctx: WidgetCtx }) {
  useLive();
  const day = today();
  const open = store.byKind('bill').filter((b) => !b.data.finished).sort((a, b) => a.data.due.localeCompare(b.data.due));
  const late = open.filter((b) => b.data.due < day);
  const week = open.filter((b) => b.data.due >= day && b.data.due <= addDays(day, 7));
  const month = open.filter((b) => b.data.due >= day && b.data.due <= addDays(day, 30));
  const fig = (label: string, list: store.Item[], cls = '') => (
    <div className={`cw-fig ${cls}`}>
      <strong>{fmtMoney(sumOf(list))}</strong>
      <span>{label}</span>
      <small>{cw(list.length === 1 ? 'money.bills_one' : 'money.bills', { n: list.length })}</small>
    </div>
  );
  return (
    <CwBody>
      <div className="cw-figs">
        {late.length > 0 ? fig(cw('money.overdue'), late, 'late') : null}
        {fig(cw('money.week'), week)}
        {fig(cw('money.month'), month)}
        {fig(cw('money.manual'), month.filter((b) => !b.data.autopay))}
        {fig(cw('money.autopay'), month.filter((b) => b.data.autopay))}
      </div>
      {open.length ? (
        <ul className="list cw-compact">
          {open.slice(0, Number(ctx.opts.count)).map((b) => (
            <li key={b.id} className={b.data.due < day ? 'late' : ''}>
              <a className="row-main" href={billEdit(b.id)}>
                <span>{b.data.name}{b.data.amount > 0 ? <span className="meta">{fmtMoney(b.data.amount)}</span> : null}</span>
                <small>{[b.data.due < day ? t('lists.shared.overdue_since', { day: fmtDay(b.data.due) }) : relDay(b.data.due), b.data.autopay && t('lists.bills.paid_automatically')].filter(Boolean).join(', ')}</small>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">{t('lists.bills.empty')}</p>
      )}
    </CwBody>
  );
}
registerWidget({
  id: 'money', icon: 'tabler/coin', group: 'money', w: 8, h: 14,
  opts: [{ k: 'count', type: 'choice', def: '5', values: ['3', '5', '10', '20'] }],
  Body: MoneyBody,
});
