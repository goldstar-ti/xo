import { isActionable } from '/js/tasks.js';
import { saveTask, allTasks, pickTask } from '../tasks/actions';
import { Chip, notify, PlainLink, Select } from '../ui';
import { useStore } from '../xo/store';
import { t } from '../xo/text';
import { screenName } from '/js/names.js';
import { daySlots, inboxCount } from './model';

const fail = (err: Error) => notify(err.message, { kind: 'bad' });

/** The inbox count as one line with a link to the Inbox view. */
export function InboxLine() {
  const n = inboxCount();
  return (
    <p className="note">
      {n ? t('checkin.plan_day.inbox', { n }) : t('checkin.plan_day.inbox_none')}{' '}
      <PlainLink href="#/tasks/inbox">{screenName('inbox')}</PlainLink>
    </p>
  );
}

/** Plan the day: the inbox, Today's three and a list of start times. Every tap saves at once. */
export function PlanDay({ day }: { day: string }) {
  const version = useStore((s) => s.version(), []);
  void version;
  const all = allTasks().filter((i) => !i.data.archived);
  const picked = all.filter((i) => i.data.today === day && !i.data.done);
  const candidates = all
    .filter((i) => i.data.status === 'todo' && !i.data.today && isActionable(i.data, day))
    .slice(0, 12);
  const slots = daySlots();
  return (
    <div className="plan-day">
      <InboxLine />
      <h3>{t('checkin.plan_day.three')}</h3>
      <div className="chips" role="group" aria-label={t('checkin.plan_day.three')}>
        {picked.map((i) => (
          <Chip key={i.id} pressed onClick={() => pickTask(i, day).catch(fail)}>
            {i.data.title}
          </Chip>
        ))}
        {candidates.map((i) => (
          <Chip key={i.id} pressed={false} onClick={() => pickTask(i, day).catch(fail)}>
            {i.data.title}
          </Chip>
        ))}
      </div>
      {picked.length > 0 ? (
        <>
          <ul className="list plan-picked">
            {picked.map((i) => (
              <li key={i.id} data-task={i.id}>
                <span className="row-main">{i.data.title}</span>
                <Select
                  aria-label={t('checkin.plan_day.slot_label', { title: i.data.title })}
                  value={slots.includes(i.data.at) ? i.data.at : ''}
                  options={[['', t('checkin.plan_day.no_time')], ...slots.map((v): [string, string] => [v, v])]}
                  onChange={(e) => saveTask(i.id, { ...i.data, at: e.target.value }).catch(fail)}
                />
              </li>
            ))}
          </ul>
          <ul className="list plan-slots">
            {slots.map((v) => (
              <li key={v} className="plan-slot" data-slot={v}>
                <span className="meta">{v}</span>
                {picked
                  .filter((i) => i.data.at === v)
                  .map((i) => (
                    <span key={i.id} className="row-main">
                      {i.data.title}
                    </span>
                  ))}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}
