import { useEffect, useRef, useState } from 'react';
import { today } from '/js/core.js';
import { SECTION_ICONS } from '/js/icons.js';
import { screenName } from '/js/names.js';
import * as store from '/js/store.js';
import { AppointmentForm } from '../diary/AppointmentForm';
import { ConditionForm, ReportForm } from '../duties/DutyForms';
import { COURT_PRESET, conditions, courtAppts, courtTasks, reports } from '../duties/model';
import { CourtLead, dutyBodies, dutySectionList } from '../duties/parts';
import { ArrangeButton, ScreenGrid, type CardDef } from '../screen/ScreenGrid';
import { JumpChips, ListScreen, useDeleteConfirm } from '../lists/shared';
import { usePhone } from '../tasks/PhoneList';
import { editHash } from '../tasks/model';
import { TaskScreen } from '../tasks/TaskRow';
import { Callout, Disclosure, FoldAllButton, Menu, notify } from '../ui';
import { ribbonLayout, useLook } from '../xo/look';
import { useStore } from '../xo/store';
import { t } from '../xo/text';

type Kind = 'court' | 'condition' | 'report';

/** Duties screen in XOR (/r/#/obligations): court dates, court tasks, conditions and the reporting record. */
export default function Duties({ params }: { params: string[] }) {
  useStore((s) => s.version(), []);
  useLook();
  const phone = usePhone();
  const tiled = ribbonLayout();
  const actionsRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [folds, setFolds] = useState<Record<string, boolean>>({});
  const { askDelete, dialog } = useDeleteConfirm();
  const sub = params[0] || '';

  const editing = sub === 'edit' ? store.get(params[1] || '') : undefined;
  const editKind = editing?.kind;
  const missing =
    sub === 'edit' && (!editing || !['appointment', 'obligation', 'report', 'task'].includes(editing.kind));
  useEffect(() => {
    if (missing && store.all().length) {
      notify(t('lists.obligations.r.not_found'));
      location.hash = '#/obligations';
    }
  }, [missing]);
  useEffect(() => {
    if (editing && editKind === 'task') location.hash = editHash(editing.id);
  }, [editing, editKind]);

  const close = () => {
    location.hash = '#/obligations';
  };
  const add = (kind: Kind) => {
    location.hash = `#/obligations/new/${kind}`;
  };

  const day = today();
  const court = courtAppts(day);
  const conds = conditions();
  const reps = reports();
  const bodies = phone ? dutyBodies(tiled) : null;
  const setFold = (k: string, open: boolean) => setFolds((f) => (f[k] === open ? f : { ...f, [k]: open }));
  const note = (
    <Callout kind="neutral" icon="tabler/info-circle">
      {t('lists.obligations.note')}
    </Callout>
  );

  const cards: CardDef[] = phone
    ? []
    : [
        { id: 'note', label: t('screen.cards.duties_note'), node: note, geo: { x: 0, y: 0, w: 24 } },
        ...dutySectionList(tiled, add).map((sec, i) => ({
          id: sec.key,
          label: t(`lists.obligations.${sec.key}_heading`),
          node: sec.node,
          geo: { x: (i % 2) * 12, y: 1 + Math.floor(i / 2), w: 12 },
        })),
      ];

  const chips = tiled
    ? [
        { key: 'all', label: t('lists.obligations.phone.all'), target: 'duties-top' },
        {
          key: 'court',
          label: t('lists.obligations.phone.chip_court'),
          target: court.length ? 'duties-court' : null,
          icon: SECTION_ICONS.court,
          count: court.length,
        },
        {
          key: 'conditions',
          label: t('lists.obligations.phone.chip_conditions'),
          target: 'duties-conditions',
          icon: SECTION_ICONS.conditions,
          count: conds.length,
        },
        {
          key: 'reports',
          label: t('lists.obligations.phone.chip_reports'),
          target: 'duties-reports',
          icon: SECTION_ICONS.reports,
          count: reps.length,
        },
      ]
    : (['court', 'tasks', 'conditions', 'reports'] as const).map((k) => ({
        key: k,
        label: t(`lists.obligations.phone.chip_${k}`),
        target: k === 'court' ? (court.length ? 'duties-court' : null) : `duties-${k}`,
      }));

  const fold = (k: 'tasks' | 'conditions' | 'reports', n: number, count: number, body: React.ReactNode) => (
    <Disclosure
      key={k}
      id={`duties-${k}`}
      className="duties-fold"
      title={t(`lists.obligations.${k}_heading`)}
      {...(tiled ? { icon: SECTION_ICONS[k === 'tasks' ? 'court_tasks' : k], count } : {})}
      open={k in folds ? folds[k] : n === 0}
      onToggle={(o) => setFold(k, o)}
    >
      {body}
    </Disclosure>
  );

  return (
    <ListScreen.Provider value={{ askDelete }}>
      <TaskScreen.Provider value={{ askDelete: (task) => askDelete(task, task.data.title) }}>
        <div className="screen screen-fit duties-screen" id="duties-top" data-duties-screen="">
          <header className="page-head" data-duties="">
            <h1>{screenName('obligations')}</h1>
            <div className="actions" ref={actionsRef}>
              {phone ? (
                <>
                  <FoldAllButton scopeRef={bodyRef} />
                  <Menu
                    data-fk="duties-add"
                    icon="tabler/plus"
                    label={t('lists.obligations.phone.fab')}
                    items={[
                      { label: t('lists.obligations.court_add'), icon: 'tabler/gavel', run: () => add('court') },
                      { label: t('lists.obligations.conditions_add'), icon: 'tabler/list-check', run: () => add('condition') },
                      { label: t('lists.obligations.reports_add'), icon: 'tabler/notebook', run: () => add('report') },
                    ]}
                  />
                </>
              ) : (
                <ArrangeButton screen="duties" />
              )}
            </div>
          </header>
          <div ref={bodyRef}>
            {phone && bodies ? (
              <>
                <JumpChips label={t('lists.obligations.phone.ribbon')} chips={chips} />
                {tiled ? null : note}
                {court.length ? (
                  <CourtLead court={court} day={day} tiled={tiled} />
                ) : (
                  <p className="empty" id="duties-court">
                    {t('lists.obligations.court_empty')}
                  </p>
                )}
                {fold('tasks', 0, courtTasks().length, bodies.tasks)}
                {fold('conditions', 1, conds.length, bodies.conditions)}
                {fold('reports', 2, reps.length, bodies.reports)}
                {tiled ? note : null}
              </>
            ) : (
              <ScreenGrid screen="duties" cards={cards} />
            )}
          </div>
          {sub === 'new' && params[1] === 'court' ? (
            <AppointmentForm key="new-court" preset={COURT_PRESET} anchorRef={actionsRef} onClose={close} />
          ) : null}
          {sub === 'new' && params[1] === 'condition' ? (
            <ConditionForm key="new-condition" anchorRef={actionsRef} onClose={close} />
          ) : null}
          {sub === 'new' && params[1] === 'report' ? (
            <ReportForm key="new-report" anchorRef={actionsRef} onClose={close} />
          ) : null}
          {editing && editKind === 'appointment' ? (
            <AppointmentForm key={editing.id} item={editing} anchorRef={actionsRef} onClose={close} />
          ) : null}
          {editing && editKind === 'obligation' ? (
            <ConditionForm key={editing.id} item={editing} anchorRef={actionsRef} onClose={close} />
          ) : null}
          {editing && editKind === 'report' ? (
            <ReportForm key={editing.id} item={editing} anchorRef={actionsRef} onClose={close} />
          ) : null}
          {dialog}
        </div>
      </TaskScreen.Provider>
    </ListScreen.Provider>
  );
}
