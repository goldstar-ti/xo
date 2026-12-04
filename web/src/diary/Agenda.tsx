// The Diary agenda: appointments by day with month dividers, row menus and the past fold.
import type { CSSProperties } from 'react';
import { fmtTime, relDay, today, toDate, uid } from '/js/core.js';
import { kindIconValue, screenIcon } from '/js/icons.js';
import * as store from '/js/store.js';
import { copyText, useListScreen, type AskDelete } from '../lists/shared';
import { useRowMenu } from '../tasks/TaskRow';
import { Disclosure, LinkRow, Menu, notify, type MenuItem } from '../ui';
import { t } from '../xo/text';
import { allAppts, apptSub, calendarLink, diaryEdit, diaryHead, monthVar, MONTH_YEAR, plainMd, type Item } from './model';

const fail = (err: Error) => notify(err.message, { kind: 'bad' });
const toCalendar = (d: unknown) => window.open(calendarLink(d), '_blank', 'noopener,noreferrer');

/** The menu items for an appointment: Edit, Duplicate, Copy to Google Calendar, Delete and Copy text. */
export function apptMenu(item: Item, { askDelete, editHref }: { askDelete: AskDelete; editHref: string }): MenuItem[] {
  const d = item.data;
  return [
    {
      label: t('common.menu.edit'),
      icon: 'tabler/pencil',
      run: () => {
        location.hash = editHref;
      },
    },
    {
      label: t('common.menu.duplicate'),
      icon: 'tabler/copy',
      run: () =>
        void store
          .save('appointment', uid(), { ...d, title: d.title + t('common.menu.copy_suffix') }, { day: d.date })
          .catch(fail),
    },
    { label: t('lists.diary.to_calendar'), icon: 'tabler/calendar-plus', run: () => void toCalendar(d) },
    { label: t('common.menu.delete'), icon: 'tabler/trash', run: () => askDelete(item, d.title) },
    { label: t('common.menu.copy'), icon: 'tabler/clipboard', run: () => void copyText(`${d.title}, ${d.date} ${d.time}`) },
  ];
}

/** One appointment row. */
export function ApptRow({
  item,
  tiled = false,
  editHref = diaryEdit,
}: {
  item: Item;
  tiled?: boolean;
  editHref?: (id: string) => string;
}) {
  const { askDelete } = useListScreen();
  const { handlers, menu } = useRowMenu(() => apptMenu(item, { askDelete, editHref: editHref(item.id) }));
  const d = item.data;
  return (
    <li data-appt-id={item.id} className={d.court && tiled ? 'tile-court' : undefined} {...handlers}>
      <span className="t">{fmtTime(d.time)}</span>
      <LinkRow
        icon={tiled ? (d.court ? 'tabler/gavel' : screenIcon('diary')) : kindIconValue('appointment') || null}
        tile={tiled}
        href={editHref(item.id)}
        title={
          <>
            {d.title}
            {d.court ? (
              <>
                {' '}
                <span className="tag">{t('lists.shared.court')}</span>
              </>
            ) : null}
          </>
        }
        sub={
          <>
            {apptSub(d)}
            {d.notes ? <small className="md compact">{plainMd(d.notes)}</small> : null}
          </>
        }
      />
      <Menu
        label={t('lists.diary.actions')}
        items={[{ label: t('lists.diary.to_calendar'), icon: 'tabler/calendar-plus', run: () => void toCalendar(d) }]}
      />
      {menu}
    </li>
  );
}

/** Appointments grouped by day, with a divider where the month changes. */
export function ApptGroups({
  list,
  tiled = false,
  editHref = diaryEdit,
}: {
  list: Item[];
  tiled?: boolean;
  editHref?: (id: string) => string;
}) {
  const days: string[] = [];
  for (const a of list) if (days[days.length - 1] !== a.data.date) days.push(a.data.date);
  let month = '';
  return (
    <>
      {days.map((day) => {
        const m = day.slice(0, 7);
        const divider = m !== month;
        month = m;
        return (
          <div key={day} className="diary-day">
            {divider ? <h2 className="month-divider">{MONTH_YEAR.format(toDate(day))}</h2> : null}
            <div className="group" data-day={day} style={{ '--mc': monthVar(day) } as CSSProperties}>
              <h2>
                {diaryHead(day)} <span className="meta">{relDay(day)}</span>
              </h2>
              <ul className="list timed">
                {list
                  .filter((a) => a.data.date === day)
                  .map((a) => (
                    <ApptRow key={a.id} item={a} tiled={tiled} editHref={editHref} />
                  ))}
              </ul>
            </div>
          </div>
        );
      })}
    </>
  );
}

/** The upcoming appointments by day, or the empty line; wide enough, the days flow into columns. */
export function AgendaUpcoming({ tiled = false }: { tiled?: boolean }) {
  const day = today();
  const upcoming = allAppts().filter((a) => a.data.date >= day);
  return (
    <div className="diary-body">
      {upcoming.length ? <ApptGroups list={upcoming} tiled={tiled} /> : <p className="empty">{t('lists.diary.empty')}</p>}
    </div>
  );
}

/** The past appointments in a fold, or nothing when there are none. */
export function AgendaPast({ tiled = false }: { tiled?: boolean }) {
  const day = today();
  const past = allAppts().filter((a) => a.data.date < day).reverse().slice(0, 15);
  if (!past.length) return null;
  return (
    <Disclosure id="diary-past" title={t('lists.diary.past', { count: past.length })}>
      <ApptGroups list={past} tiled={tiled} />
    </Disclosure>
  );
}

/** The agenda: upcoming appointments by day, then the past fold. */
export function Agenda({ tiled = false }: { tiled?: boolean }) {
  return (
    <>
      <AgendaUpcoming tiled={tiled} />
      <AgendaPast tiled={tiled} />
    </>
  );
}
