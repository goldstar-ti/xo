import { useEffect, useRef } from 'react';
import { hashQuery, today } from '/js/core.js';
import { screenName } from '/js/names.js';
import * as store from '/js/store.js';
import { Agenda } from '../diary/Agenda';
import { AppointmentForm } from '../diary/AppointmentForm';
import { WeekGrid } from '../diary/WeekGrid';
import { isDay, readDiaryView, weekOf, writeDiaryView, type DiaryView } from '../diary/model';
import { ListScreen, useDeleteConfirm } from '../lists/shared';
import { Button, FoldAllButton, Segmented, notify } from '../ui';
import { useLook } from '../xo/look';
import { useStore } from '../xo/store';
import { t } from '../xo/text';

let lastWeek = '';

/** Diary screen in XOR (/r/#/diary): the agenda and the appointment form. */
export default function Diary({ params }: { params: string[] }) {
  useStore((s) => s.version(), []);
  useLook();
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

  return (
    <ListScreen.Provider value={{ askDelete }}>
      <div className="diary-screen" data-diary-screen="" data-view={view}>
        <header className="page-head" data-diary="">
          <h1>{screenName('diary')}</h1>
          <div className="actions" ref={actionsRef}>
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
            {view === 'agenda' ? <FoldAllButton scopeRef={bodyRef} /> : null}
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
          {view === 'week' ? (
            <WeekGrid
              week={week}
              onWeek={(w) => {
                location.hash = `#/diary/week/${w}`;
              }}
            />
          ) : (
            <Agenda />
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
