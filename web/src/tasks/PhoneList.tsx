// The Tasks list on a phone: cards in the xo kit (design B) and the C3 layout in the Ribbon kit.
// Ported from phoneSections() and c3List() in static/js/views/tasks.js.
import { useState, useSyncExternalStore } from 'react';
import { fmtDuration, relDay } from '/js/core.js';
import { isOn } from '/js/modules.js';
import { placeIcon } from '/js/taskicons.js';
import { Button, Disclosure, Icon, IconButton, LeadCard, PlainLink, TickBox, notify } from '../ui';
import { t } from '../xo/text';
import { setStatus, toggleTask, type Task } from './actions';
import { CardSections, RowFor } from './ListView';
import type { Ctx, Part } from './model';
import { editHash } from './model';

const PHONE = '(max-width: 39.99rem)';
const fail = (err: unknown) => notify(err instanceof Error ? err.message : String(err), { kind: 'bad' });
const FOLD_ICONS: Record<string, string> = {
  doing: 'tabler/player-play',
  soon: 'tabler/calendar-due',
  ready: 'tabler/circle-check',
  waiting: 'tabler/hourglass',
  stale: 'tabler/clock-pause',
};

const subscribe = (cb: () => void) => {
  const mq = window.matchMedia(PHONE);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
};

/** True below 40rem wide. */
export function usePhone(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(PHONE).matches);
}

/** The phone list in the xo kit: the sections as cards. */
export function PhoneCards({ parts, ctx }: { parts: Part[]; ctx: Ctx }) {
  return (
    <div className="tasks-cards">
      <CardSections parts={parts} ctx={ctx} gridClass="task-card-list" />
    </div>
  );
}

/** The Do this now lead: the first doing task, else the first ready one, skipping any set aside with Not now. */
function DoNow({ parts, ctx, day }: { parts: Part[]; ctx: Ctx; day: string }) {
  const [skipped, setSkipped] = useState<string[]>([]);
  const pool = [...(parts.find((s) => s.id === 'doing')?.list || []), ...(parts.find((s) => s.id === 'ready')?.ready || [])];
  const task = pool.find((i) => !skipped.includes(i.id)) || pool[0];
  if (!task) return null;
  const d = ctx.byId.get(task.id) || task.data;
  const item: Task = { ...task, data: d };
  const late = !!d.due && d.due < day;
  const place = ctx.all.places.find((x) => x.id === d.places[0]);
  const meta = [
    d.est > 0 ? { icon: 'tabler/clock', text: fmtDuration(d.est * ctx.pace) } : null,
    place ? { icon: placeIcon(place.id, ctx.all.places), text: place.name } : null,
    d.created ? { icon: 'tabler/calendar-plus', text: t('lists.tasks.phone.since', { when: relDay(d.created.slice(0, 10)) }) } : null,
  ].filter((m): m is { icon: string; text: string } => !!m);
  return (
    <LeadCard
      icon="tabler/bolt"
      label={t('lists.tasks.phone.do_now')}
      pill={late ? t('lists.tasks.phone.overdue') : null}
      title={d.title}
      meta={meta}
      solid
      module="tasks"
      className="do-now"
      data-late={late ? '' : undefined}
      actions={[
        <Button
          key="start"
          variant="primary"
          className="do-now-start"
          onClick={() => void setStatus(item, 'doing').catch(fail)}
        >
          {d.est > 0 ? t('lists.tasks.phone.start', { n: d.est }) : t('lists.tasks.phone.start_plain')}
        </Button>,
        <div key="side" className="do-now-side">
          <TickBox
            label={t('lists.shared.done_aria', { title: d.title })}
            checked={false}
            onChange={() => void toggleTask(item).catch(fail)}
          />
          <IconButton
            icon="tabler/player-skip-forward"
            className="do-now-skip"
            label={t('lists.tasks.phone.not_now')}
            onClick={() => setSkipped([...skipped, task.id])}
          />
        </div>,
      ]}
    />
  );
}

/** Today's three as three slots: a picked task or a dashed Pick a task. */
function ThreeSlots({ parts, ctx }: { parts: Part[]; ctx: Ctx }) {
  const picked = (parts.find((s) => s.id === 'three')?.list || []).slice(0, 3);
  return (
    <div className="three-block">
      <p className="tasks-lead-label">{t('lists.tasks.todays_three')}</p>
      <ol className="three-slots">
        {[0, 1, 2].map((n) => {
          const i = picked[n];
          if (!i) {
            return (
              <li key={n} className="slot empty">
                <Button
                  className="slot-pick"
                  onClick={() => {
                    const f = document.getElementById('tasks-ready') as HTMLDetailsElement | null;
                    if (f) {
                      f.open = true;
                      f.scrollIntoView({ block: 'start' });
                    }
                  }}
                >
                  <Icon value="tabler/star" />
                  {t('lists.tasks.phone.pick')}
                </Button>
              </li>
            );
          }
          const d = ctx.byId.get(i.id) || i.data;
          return (
            <li key={n} className={`slot${d.done ? ' done' : ''}`}>
              <Button
                variant="row"
                className="row-main"
                onClick={() => {
                  location.hash = editHash(i.id);
                }}
              >
                {d.title}
              </Button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** The phone list in the Ribbon kit (design C3): Do this now, the three slots, then the sections as folds. */
export function C3List({ parts, ctx, day }: { parts: Part[]; ctx: Ctx; day: string }) {
  const [folds, setFolds] = useState<Record<string, boolean>>({});
  const [showDone, setShowDone] = useState(false);
  const live = parts.filter((s) => s.id !== 'three' && s.id !== 'done' && s.id !== 'archived' && s.list.length);
  const done = parts.find((s) => s.id === 'done');
  const archived = parts.find((s) => s.id === 'archived');
  const fold = (s: Part, open: boolean) => (
    <Disclosure
      key={s.id}
      id={`tasks-${s.id}`}
      title={s.title}
      icon={FOLD_ICONS[s.id] || 'tabler/list'}
      count={s.list.length}
      open={s.id in folds ? folds[s.id] : open}
      onToggle={(o) => setFolds((f) => (f[s.id] === o ? f : { ...f, [s.id]: o }))}
    >
      {s.note ? <p className="note">{s.note}</p> : null}
      <div className="task-card-list">
        {s.list.map((i) => (
          <RowFor key={i.id} part={s} task={i} ctx={ctx} card tagChips />
        ))}
      </div>
    </Disclosure>
  );
  const empty = !live.length ? parts.find((s) => s.id === 'ready')?.empty : null;
  return (
    <div className="tasks-cards tasks-c3">
      <DoNow parts={parts} ctx={ctx} day={day} />
      {isOn('tasks.three') ? <ThreeSlots parts={parts} ctx={ctx} /> : null}
      {live.map((s) => fold(s, ['doing', 'soon', 'ready'].includes(s.id)))}
      {empty ? <p className="empty">{empty}</p> : null}
      {done ? (
        <p className="task-done-link">
          <PlainLink aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
            {t('lists.tasks.done_link', { n: done.list.length })}
          </PlainLink>
        </p>
      ) : null}
      {showDone ? [done, archived].filter((s): s is Part => !!s).map((s) => fold(s, true)) : null}
    </div>
  );
}
