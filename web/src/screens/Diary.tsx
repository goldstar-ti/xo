import { useEffect, useRef } from 'react';
import { hashQuery, today } from '/js/core.js';
import { screenName } from '/js/names.js';
import * as store from '/js/store.js';
import { AgendaPast, AgendaUpcoming } from '../diary/Agenda';
import { ArrangeButton, ScreenGrid, type CardDef } from '../screen/ScreenGrid';
import { PhoneAgenda } from '../diary/PhoneAgenda';
import { AppointmentForm } from '../diary/AppointmentForm';
import { WeekGrid } from '../diary/WeekGrid';
import { allAppts, isDay, readDiaryView, weekOf, writeDiaryView, type DiaryView } from '../diary/model';
import { ListScreen, useDeleteConfirm } from '../lists/shared';
import { usePhone } from '../tasks/PhoneList';
import { Button, FoldAllButton, Segmented, StackGroup, notify } from '../ui';
import { ribbonLayout, useLook } from '../xo/look';
import { useStore } from '../xo/store';
import { t } from '../xo/text';

let lastWeek = '';

/** Diary screen in XOR (/r/#/diary): the agenda and the appointment form. */
export default function Diary({ params }: { params: string[] }) {
  useStore((s) => s.version(), []);
  useLook();
  const phone = usePhone();
  const tiled = ribbonLayout();
  const actionsRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const { askDelete, dialog } = useDeleteConfirm();
  const sub = params[0] || '';
  const view: DiaryView = sub === 'agenda' || sub === 'week' ? sub : readDiaryView();
  const week = weekOf(isDay(params[1]) && sub === 'week' ? params[1] : lastWeek || today());

  useEffect(() => {
    if ((sub === 'agenda' || sub === 'week') && sub !== readDiaryView()) writeDiaryView(sub);
  }, [sub]);
  useEffect(() => {
    lastWeek = week;
  }, [week]);

  const editing = sub === 'edit' ? store.get(params[1] || '') : undefined;
  const missing = sub === 'edit' && (!editing || editing.kind !== 'appointment');
  useEffect(() => {
    if (missing && store.all().length) {
      notify(t('lists.diary.r.not_found'));
      location.hash = '#/diary';
    }
  }, [missing]);

  const close = () => {
    location.hash = view === 'week' ? `#/diary/week/${week}` : '#/diary/agenda';
  };
  const q = sub === 'new' ? hashQuery() : null;
  const preset: Record<string, unknown> = {};
  if (q) {
    if (isDay(q.get('date'))) preset.date = q.get('date');
    if (/^\d\d:\d\d$/.test(q.get('time') || '')) preset.time = q.get('time');
    if (q.get('court') === '1') preset.court = true;
  }

  const goWeek = (w: string) => {
    location.hash = `#/diary/week/${w}`;
  };
  const day = today();
  const hasPast = allAppts().some((a) => a.data.date < day);
  const cards: CardDef[] =
    view === 'week'
      ? [{ id: 'week', label: t('screen.cards.diary_week'), node: <WeekGrid week={week} onWeek={goWeek} />, geo: { x: 0, y: 0, w: 24 } }]
      : [
          { id: 'upcoming', label: t('screen.cards.diary_upcoming'), node: <AgendaUpcoming />, geo: { x: 0, y: 0, w: 24 } },
          ...(hasPast
            ? [{ id: 'past', label: t('screen.cards.diary_past'), node: <AgendaPast />, geo: { x: 0, y: 1, w: 24 } }]
            : []),
        ];

  return (
    <ListScreen.Provider value={{ askDelete }}>
      <div className="screen screen-fit diary-screen" data-diary-screen="" data-view={view}>
        <header className="page-head" data-diary="">
          <h1>{screenName('diary')}</h1>
          <div className="actions" ref={actionsRef}>
            {phone ? (
              <StackGroup
                size="sm"
                label={t('lists.diary.phone.view_aria')}
                fk="diary-view"
                options={[
                  { value: 'agenda', label: t('lists.diary.phone.agenda'), icon: 'tabler/list-details' },
                  { value: 'week', label: t('lists.diary.phone.week'), icon: 'tabler/calendar-week' },
                ]}
                value={view}
                onChange={(v) => {
                  location.hash = v === 'week' ? `#/diary/week/${week}` : '#/diary/agenda';
                }}
              />
            ) : (
              <Segmented
                label={t('lists.diary.phone.view_aria')}
                options={[
                  ['agenda', t('lists.diary.phone.agenda')],
                  ['week', t('lists.diary.phone.week')],
                ]}
                value={view}
                fk="diary-view"
                onChange={(v) => {
                  location.hash = v === 'week' ? `#/diary/week/${week}` : '#/diary/agenda';
                }}
              />
            )}
            {view === 'agenda' ? <FoldAllButton scopeRef={bodyRef} /> : null}
            {phone ? null : <ArrangeButton screen="diary" />}
            <Button
              variant="primary"
              data-fk="diary-add"
              onClick={() => {
                location.hash = '#/diary/new';
              }}
            >
              {t('lists.diary.add')}
            </Button>
          </div>
        </header>
        <div ref={bodyRef}>
          {phone ? (
            view === 'week' ? (
              <WeekGrid week={week} onWeek={goWeek} />
            ) : (
              <PhoneAgenda tiled={tiled} />
            )
          ) : (
            <ScreenGrid screen="diary" cards={cards} />
          )}
        </div>
        {sub === 'new' ? <AppointmentForm key="new" preset={preset} anchorRef={actionsRef} onClose={close} /> : null}
        {editing && editing.kind === 'appointment' ? (
          <AppointmentForm key={editing.id} item={editing} anchorRef={actionsRef} onClose={close} />
        ) : null}
        {dialog}
      </div>
    </ListScreen.Provider>
  );
}
