import { Fragment, useState, type ReactNode } from 'react';
import { addDays, fmtDay, fmtTime, toDate, today } from '/js/core.js';
import { kindIconValue } from '/js/icons.js';
import * as store from '/js/store.js';
import { ScreenGrid, type CardDef } from '../screen/ScreenGrid';
import { JumpChips } from '../lists/shared';
import { Button, Chip, Disclosure, Icon, LeadCard, LinkRow, PlayRing } from '../ui';
import { plainText } from '../xo/markdown';
import { t } from '../xo/text';
import { checkinId, dueNow, mondayOf, TYPES, type CheckinType } from './model';

const NARROW_DOW = new Intl.DateTimeFormat('en-AU', { weekday: 'narrow' });
const SHORT_DOW = new Intl.DateTimeFormat('en-AU', { weekday: 'short' });
const SAVED_KEYS: Record<string, string[]> = {
  morning: ['sleep', 'body', 'fuel', 'goodlife'],
  evening: ['did', 'body', 'ok', 'first'],
};
const start = (type: string) => {
  location.hash = `#/checkin/${type}`;
};

/** The Today or History view of the tiled phone landing, kept while the page is open. */
let landingView: 'today' | 'history' = 'today';
/** The view the tiled phone landing last showed. */
export const getLandingView = () => landingView;
/** Remembers the view the tiled phone landing shows. */
export const setLandingView = (v: 'today' | 'history') => {
  landingView = v;
};
/** Which phone folds the owner changed, by key. */
const folds: Record<string, boolean> = {};

/** A start row: the play ring and the check-in's name. */
export function StartRow({ type, extra }: { type: CheckinType; extra?: ReactNode }) {
  return (
    <div className="checkin-start">
      <PlayRing label={t(`today.tick.start_${type}`)} onClick={() => start(type)} />
      <Icon value={kindIconValue(`checkin_${type}`)} />
      <span>{t(`checkin.landing.${type}`)}</span>
      {extra}
    </div>
  );
}

/** A big start card: the check-in's icon, name and whether today's is saved. */
export function StartCard({ type, day }: { type: CheckinType; day: string }) {
  const done = !!store.get(checkinId(type, day));
  return (
    <a className="checkin-card" href={`#/checkin/${type}`} data-type={type}>
      <Icon value={kindIconValue(`checkin_${type}`)} />
      <strong>{t(`checkin.landing.${type}`)}</strong>
      <span className="checkin-card-sub">{t(done ? 'checkin.landing.done_today' : 'checkin.landing.start')}</span>
    </a>
  );
}

/** One past check-in: done, missed or nothing, linking to that day. */
export function PastRow({ type, d, day }: { type: CheckinType; d: string; day: string }) {
  const saved = !!store.get(checkinId(type, d));
  return (
    <LinkRow
      icon={kindIconValue(`checkin_${type}`) || null}
      title={t(`checkin.landing.${type}`)}
      sub={saved ? t('checkin.landing.done') : d < day ? t('checkin.landing.missed') : ''}
      href={`#/checkin/${type}/${d}`}
    />
  );
}

/** Every day in a card, grouped by week, two weeks at first and two more for each Show more. */
export function WeekHistory({ day }: { day: string }) {
  const [weeks, setWeeks] = useState(2);
  const monday = mondayOf(day);
  return (
    <div className="checkin-past checkin-weeks">
      {Array.from({ length: weeks }, (_, w) => {
        const first = addDays(monday, -7 * w);
        const days = Array.from({ length: 7 }, (__, i) => addDays(first, 6 - i)).filter((d) => d <= day);
        const heading =
          w === 0
            ? t('checkin.landing.this_week')
            : w === 1
              ? t('checkin.landing.last_week')
              : t('checkin.landing.week_of', { date: fmtDay(first) });
        return (
          <section key={first} className="checkin-week">
            <h2>{heading}</h2>
            <div className="checkin-days">
              {days.map((d) => (
                <section key={d} className="checkin-daycard">
                  <h3>{fmtDay(d)}</h3>
                  <PastRow type="morning" d={d} day={day} />
                  <PastRow type="evening" d={d} day={day} />
                  {store.get(checkinId('weekly', d)) ? <PastRow type="weekly" d={d} day={day} /> : null}
                </section>
              ))}
            </div>
          </section>
        );
      })}
      <Button variant="ghost" data-fk="ci-show-more" onClick={() => setWeeks((n) => n + 2)}>
        {t('checkin.landing.show_more')}
      </Button>
    </div>
  );
}

/** The last ten days: a saved check-in says done, an earlier day with none says missed. */
export function HistoryBody({ day }: { day: string }) {
  return (
    <div className="checkin-past">
      {Array.from({ length: 10 }, (_, i) => addDays(day, -i)).map((d) => (
        <div key={d} className="checkin-day">
          <h3>{fmtDay(d)}</h3>
          <PastRow type="morning" d={d} day={day} />
          <PastRow type="evening" d={d} day={day} />
        </div>
      ))}
    </div>
  );
}

/** The desktop landing: three start cards, then the weeks. */
export function LandingDesktop() {
  const day = today();
  const cards: CardDef[] = [
    {
      id: 'start',
      label: t('screen.cards.checkin_start'),
      node: (
        <div className="checkin-cards">
          {TYPES.map((k) => (
            <StartCard key={k} type={k} day={day} />
          ))}
        </div>
      ),
      geo: { x: 0, y: 0, w: 24 },
    },
    { id: 'history', label: t('screen.cards.checkin_history'), node: <WeekHistory day={day} />, geo: { x: 0, y: 1, w: 24 } },
  ];
  return <ScreenGrid screen="checkin" cards={cards} />;
}

/** The phone landing: chips, the check-in due now as the lead, the rest folded up. */
export function LandingPhone() {
  const day = today();
  const due = dueNow();
  const savedToday = !!store.get(checkinId(due, day));
  const others = TYPES.filter((k) => k !== due);
  const sections: [string, ReactNode][] = [
    ...others.map((k): [string, ReactNode] => [k, <StartRow key={k} type={k} />]),
    ['history', <HistoryBody key="history" day={day} />],
  ];
  const keys = ['morning', 'evening', 'weekly', 'history'];
  return (
    <>
      <JumpChips
        label={t('checkin.phone.ribbon')}
        chips={keys.map((k) => ({ key: k, label: t(`checkin.phone.chip_${k}`), target: `checkin-${k}` }))}
      />
      <section className="checkin-lead" id={`checkin-${due}`} aria-label={t('checkin.phone.lead')}>
        <p className="tasks-lead-label">{t('checkin.phone.due_now')}</p>
        <StartRow type={due} extra={savedToday ? <span className="meta">{t('checkin.landing.done')}</span> : null} />
      </section>
      {sections.map(([k, body], n) => (
        <Disclosure
          key={k}
          id={`checkin-${k}`}
          className="checkin-fold"
          title={k === 'history' ? t('checkin.phone.history') : t(`checkin.landing.${k}`)}
          open={k in folds ? folds[k] : n === 0}
          onToggle={(o) => {
            if (o === (n === 0)) delete folds[k];
            else folds[k] = o;
          }}
        >
          {body}
        </Disclosure>
      ))}
    </>
  );
}

/** The answers saved in a check-in as a list, skipping empty ones. */
function SavedSummary({ type, data }: { type: string; data: Record<string, any> }) {
  const rows = SAVED_KEYS[type]
    .map((k): [string, string] | null => {
      const v = data[k];
      const value = Array.isArray(v) ? v.join(', ') : plainText(String(v || '')).trim();
      return value ? [t(`checkin.${type}.${k}`), value] : null;
    })
    .filter((r): r is [string, string] => !!r);
  return (
    <dl className="checkin-saved">
      {rows.map(([k, v]) => (
        <Fragment key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </Fragment>
      ))}
    </dl>
  );
}

/** Morning and evening for the last seven days, a filled circle when saved and a dashed one when not. */
function WeekGrid({ day }: { day: string }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(day, i - 6));
  const types: CheckinType[] = ['morning', 'evening'];
  return (
    <div className="checkin-week" role="group" aria-label={t('checkin.phone.this_week')}>
      <span />
      {days.map((d) => (
        <span key={d} className="week-dow" aria-hidden="true">
          {NARROW_DOW.format(toDate(d))}
        </span>
      ))}
      {types.map((type) => [
        <span key={type} className="week-type">
          <Icon value={kindIconValue(`checkin_${type}`)} />
          <span className="xo-sr">{t(`checkin.phone.chip_${type}`)}</span>
        </span>,
        ...days.map((d) => {
          const saved = !!store.get(checkinId(type, d));
          return (
            <span
              key={`${type}:${d}`}
              className={saved ? 'week-cell on' : 'week-cell'}
              role="img"
              aria-label={t('checkin.phone.cell', {
                type: t(`checkin.phone.chip_${type}`),
                day: fmtDay(d),
                state: t(saved ? 'checkin.phone.saved' : 'checkin.phone.not_saved'),
              })}
            >
              <Icon value={saved ? 'tabler/circle-check' : 'tabler/circle-dashed'} />
            </span>
          );
        }),
      ])}
    </div>
  );
}

/** The tiled phone landing: Today (chips with status, the lead, the week grid, today's answers) or History. */
export function LandingRibbon({ view }: { view: 'today' | 'history' }) {
  const day = today();
  const s = store.settings();
  const due = dueNow();
  const savedToday = (type: string) => store.get(checkinId(type, day));
  const weeklyName = SHORT_DOW.format(new Date(2024, 0, 7 + (Number(s.weeklyDay) || 0))); // 7 Jan 2024 is a Sunday
  const status: Record<string, string> = {
    morning: savedToday('morning') ? t('checkin.phone.done') : fmtTime(s.morningAt),
    evening: savedToday('evening') ? t('checkin.phone.done') : fmtTime(s.eveningAt),
    weekly: weeklyName,
  };
  if (view === 'history')
    return (
      <section className="checkin-fold-body" aria-label={t('checkin.phone.history')}>
        <h2>{t('checkin.phone.history')}</h2>
        <HistoryBody day={day} />
      </section>
    );
  const saved = ['morning', 'evening'].filter((type) => savedToday(type));
  return (
    <>
      <nav className="ribbon" aria-label={t('checkin.phone.ribbon')}>
        {TYPES.map((k) => (
          <Chip key={k} pressed={null} icon={kindIconValue(`checkin_${k}`)} count={status[k]} onClick={() => start(k)}>
            {t(`checkin.phone.chip_${k}`)}
          </Chip>
        ))}
      </nav>
      <LeadCard
        id={`checkin-${due}`}
        className="checkin-lead"
        icon={kindIconValue(`checkin_${due}`)}
        label={t('checkin.phone.due_now')}
        pill={savedToday(due) ? t('checkin.phone.done') : null}
        title={t(`checkin.landing.${due}`)}
        meta={[{ icon: 'tabler/clock', text: fmtTime(s[`${due}At`]) }]}
        solid={document.documentElement.dataset.kit === 'ribbon'}
        module="checkin"
        actions={[
          <Button key="s" variant="primary" onClick={() => start(due)}>
            {t('checkin.phone.start_now')}
          </Button>,
        ]}
      />
      <section className="checkin-week-wrap">
        <div className="checkin-week-head">
          <h2>{t('checkin.phone.this_week')}</h2>
          <p className="meta">{t('checkin.phone.this_week_note')}</p>
        </div>
        <WeekGrid day={day} />
      </section>
      {saved.map((type) => (
        <Disclosure
          key={type}
          id={`checkin-saved-${type}`}
          open
          icon={kindIconValue(`checkin_${type}`)}
          count={t('checkin.phone.saved')}
          title={t(`checkin.phone.this_${type}`)}
        >
          <SavedSummary type={type} data={savedToday(type)?.data || {}} />
        </Disclosure>
      ))}
    </>
  );
}
