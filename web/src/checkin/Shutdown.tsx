import { addDays, fmtDuration, ymd } from '/js/core.js';
import { isOn } from '/js/modules.js';
import { isActionable } from '/js/tasks.js';
import { allTasks, pickTask, saveTask } from '../tasks/actions';
import { Chip, notify, Pager } from '../ui';
import { useStore } from '../xo/store';
import { t } from '../xo/text';
import { Question } from './fields';
import { InboxLine } from './PlanDay';

const fail = (err: Error) => notify(err.message, { kind: 'bad' });
const sizes = (est: number): number[] => [
  ...new Set([0.5, 1, 1.5, 2, 3].map((f) => Math.max(5, Math.round((est * f) / 5) * 5))),
];

/** The close-the-day step of the evening check-in. Every tap saves at once. */
export function Shutdown({ day }: { day: string }) {
  const version = useStore((s) => s.version(), []);
  void version;
  const tomorrow = addDays(day, 1);
  const all = allTasks().filter((i) => !i.data.archived);
  const open = all.filter((i) => i.data.today === day && !i.data.done);
  const plannedTomorrow = all.filter((i) => i.data.today === tomorrow && !i.data.done);
  const needActual = all.filter(
    (i) => i.data.done && i.data.doneAt && ymd(new Date(i.data.doneAt)) === day && i.data.est > 0 && !i.data.actual,
  );
  const candidates = all.filter((i) => i.data.status === 'todo' && !i.data.today && isActionable(i.data, day));
  const chase = all.filter((i) => !i.data.done && i.data.waiting && i.data.waiting.chase === tomorrow);
  const carry = (i: (typeof all)[number]) => {
    if (plannedTomorrow.length >= 3) {
      notify(t('forms.task.limit_tomorrow'), { kind: 'bad' });
      return;
    }
    saveTask(i.id, { ...i.data, today: tomorrow, at: '' }).catch(fail);
  };
  return (
    <section className="shutdown">
      <Question q="loops" label={t('checkin.loops.heading')}>
        <InboxLine />
        {chase.length > 0 ? (
          <ul className="list">
            {chase.map((i) => (
              <li key={i.id}>
                <span className="row-main">{t('checkin.loops.chase', { who: i.data.waiting.who })}</span>
                <span className="meta">{i.data.title}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </Question>
      <Question q="close" label={t('checkin.shutdown.heading')} hint={t('checkin.shutdown.carry_note')}>
        {open.length ? (
          <ul className="list">
            {open.map((i) => (
              <li key={i.id}>
                <span className="row-main">{i.data.title}</span>
                <Chip className="small" onClick={() => carry(i)}>
                  {t('checkin.shutdown.carry')}
                </Chip>
                <Chip className="small" onClick={() => saveTask(i.id, { ...i.data, today: '', at: '' }).catch(fail)}>
                  {t('checkin.shutdown.drop')}
                </Chip>
              </li>
            ))}
          </ul>
        ) : (
          <p className="note">{t('checkin.shutdown.none_open')}</p>
        )}
      </Question>
      {needActual.length > 0 ? (
        <Question q="actual" label={t('checkin.shutdown.actual_heading')} hint={t('checkin.shutdown.actual_hint')}>
          <ul className="list">
            {needActual.map((i) => (
              <li key={i.id}>
                <span className="row-main">{i.data.title}</span>
                {sizes(i.data.est).map((mins) => (
                  <Chip key={mins} className="small" onClick={() => saveTask(i.id, { ...i.data, actual: mins }).catch(fail)}>
                    {fmtDuration(mins)}
                  </Chip>
                ))}
              </li>
            ))}
          </ul>
        </Question>
      ) : null}
      {isOn('tasks.three') ? (
        <Question
          q="tomorrow"
          label={t('checkin.shutdown.tomorrow_heading')}
          hint={t('checkin.shutdown.tomorrow_note', { n: plannedTomorrow.length })}
        >
          <Pager
            items={[...plannedTomorrow, ...candidates]}
            label={t('checkin.shutdown.tomorrow_heading')}
            filterLabel={t('checkin.pager.filter')}
            filter={(i, query) => String(i.data.title || '').toLowerCase().includes(query.trim().toLowerCase())}
            render={(i) => (
              <li key={i.id}>
                <span className="row-main">{i.data.title}</span>
                <Chip
                  className="small"
                  pressed={i.data.today === tomorrow}
                  onClick={() => pickTask(i, tomorrow).catch(fail)}
                >
                  {t(i.data.today === tomorrow ? 'checkin.shutdown.picked' : 'checkin.shutdown.pick')}
                </Chip>
              </li>
            )}
          />
        </Question>
      ) : null}
    </section>
  );
}
