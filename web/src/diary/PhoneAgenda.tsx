// The Diary agenda on a phone: jump chips, the seven-day strip, the lead card, day folds and the past fold.
import { useState, type CSSProperties } from 'react';
import { addDays, fmtLong, fmtTime, relDay, toDate, today } from '/js/core.js';
import { kindIconValue, SECTION_ICONS, screenIcon } from '/js/icons.js';
import { jump, JumpChips } from '../lists/shared';
import { Disclosure, LeadCard, LinkRow, Menu, type MenuItem } from '../ui';
import { t } from '../xo/text';
import { ApptGroups, ApptRow } from './Agenda';
import { allAppts, apptSub, calendarLink, diaryEdit, diaryHead, monthVar, MONTH_YEAR, nextAppt, type Item } from './model';
import * as store from '/js/store.js';

const DOW = new Intl.DateTimeFormat('en-AU', { weekday: 'short' });
const BUCKETS = ['today', 'tomorrow', 'week', 'later'] as const;

/** Seven buttons from today: weekday, day number and a dot when the day has an appointment. */
function DateStrip({ appts, day }: { appts: Item[]; day: string }) {
  const busy = new Set(appts.map((a) => a.data.date));
  return (
    <div className="diary-strip" role="group" aria-label={t('lists.diary.phone.strip_aria')}>
      {[0, 1, 2, 3, 4, 5, 6].map((i) => {
        const d = addDays(day, i);
        return (
          <button
            key={d}
            type="button"
            className={`diary-strip-day${i === 0 ? ' now' : ''}${busy.has(d) ? ' busy' : ''}`}
            aria-label={fmtLong(d)}
            onClick={() => jump(document.getElementById(`diary-day-${d}`) ? `diary-day-${d}` : 'diary-lead')}
          >
            <span className="dow">{DOW.format(toDate(d))}</span>
            <strong>{String(Number(d.slice(8, 10)))}</strong>
            <i className="dot" aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}

/** The agenda for a phone: chips, strip (tiled), lead card, day folds and the past fold. */
export function PhoneAgenda({ tiled = false }: { tiled?: boolean }) {
  const [folds, setFolds] = useState<Record<string, boolean>>({});
  const day = today();
  const list = allAppts();
  const upcoming = list.filter((a) => a.data.date >= day);
  const lead = nextAppt(upcoming, day);
  const rest = upcoming.filter((a) => a !== lead);
  const past = list.filter((a) => a.data.date < day).reverse().slice(0, 15);
  const days = [...new Set(rest.map((a) => a.data.date))];
  const weekEnd = addDays(day, 6);
  const bucketOf = (d: string): (typeof BUCKETS)[number] =>
    d === day ? 'today' : d === addDays(day, 1) ? 'tomorrow' : d <= weekEnd ? 'week' : 'later';
  const onDay = (d: string) => rest.filter((a) => a.data.date === d).length;
  const setFold = (k: string, open: boolean) => setFolds((f) => (f[k] === open ? f : { ...f, [k]: open }));

  const chips = BUCKETS.map((k) => {
    const inBucket = days.filter((d) => bucketOf(d) === k);
    return {
      key: k,
      label: t(`lists.diary.phone.chip_${k}`),
      target: inBucket.length ? `diary-day-${inBucket[0]}` : null,
      ...(tiled ? { icon: SECTION_ICONS[k], count: inBucket.reduce((n, d) => n + onDay(d), 0) } : {}),
    };
  });

  const calendarItems = (d: any): MenuItem[] => [
    {
      label: t('lists.diary.to_calendar'),
      icon: 'tabler/calendar-plus',
      run: () => void window.open(calendarLink(d), '_blank', 'noopener,noreferrer'),
    },
  ];

  let leadNode = <p className="empty">{t('lists.diary.empty')}</p>;
  if (lead) {
    const d = lead.data;
    const tm = store.apptTimes(d);
    const menu = <Menu key="m" label={t('lists.diary.actions')} items={calendarItems(d)} />;
    leadNode = tiled ? (
      <LeadCard
        id="diary-lead"
        icon={d.court ? 'tabler/gavel' : screenIcon('diary')}
        label={t('lists.diary.phone.lead')}
        pill={d.date === day ? fmtLong(d.date) : `${fmtLong(d.date)}, ${relDay(d.date)}`}
        title={<a href={diaryEdit(lead.id)}>{d.title}</a>}
        meta={[
          { icon: 'tabler/clock', text: fmtTime(d.time) },
          ...(d.where ? [{ icon: 'tabler/map-pin', text: d.where }] : []),
          ...(tm.leave < tm.start ? [{ icon: 'tabler/car', text: t('lists.shared.leave', { time: fmtTime(tm.leave) }) }] : []),
        ]}
        solid={document.documentElement.dataset.kit === 'ribbon'}
        module="diary"
        actions={[menu]}
      />
    ) : (
      <section className="diary-lead" id="diary-lead" aria-label={t('lists.diary.phone.lead')}>
        <p className="diary-lead-when">
          {fmtTime(d.time)} <span className="meta">{`${fmtLong(d.date)}, ${relDay(d.date)}`}</span>
        </p>
        <div className="diary-lead-row">
          <LinkRow icon={kindIconValue('appointment') || null} href={diaryEdit(lead.id)} title={d.title} sub={apptSub(d)} />
          {menu}
        </div>
      </section>
    );
  }

  let month = '';
  return (
    <>
      <JumpChips label={t('lists.diary.phone.ribbon')} chips={chips} />
      {tiled ? <DateStrip appts={upcoming} day={day} /> : null}
      {leadNode}
      {days.map((d, n) => {
        const m = d.slice(0, 7);
        const divider = m !== month;
        month = m;
        return (
          <div key={d}>
            {divider ? <h2 className="month-divider">{MONTH_YEAR.format(toDate(d))}</h2> : null}
            <Disclosure
              id={`diary-day-${d}`}
              className="diary-fold"
              style={{ '--mc': monthVar(d) } as CSSProperties}
              title={diaryHead(d)}
              badge={<span className="meta">{relDay(d)}</span>}
              {...(tiled ? { icon: SECTION_ICONS[bucketOf(d)], count: onDay(d) } : {})}
              open={d in folds ? folds[d] : n === 0}
              onToggle={(o) => setFold(d, o)}
            >
              <ul className="list timed">
                {rest
                  .filter((a) => a.data.date === d)
                  .map((a) => (
                    <ApptRow key={a.id} item={a} tiled={tiled} />
                  ))}
              </ul>
            </Disclosure>
          </div>
        );
      })}
      {past.length ? (
        <Disclosure
          id="diary-past"
          className="diary-fold"
          title={t('lists.diary.past', { count: past.length })}
          open={!!folds.past}
          onToggle={(o) => setFold('past', o)}
        >
          <ApptGroups list={past} tiled={tiled} />
        </Disclosure>
      ) : null}
    </>
  );
}
