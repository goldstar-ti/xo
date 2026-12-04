import { useEffect, useRef, useState } from 'react';
import { today } from '/js/core.js';
import { screenName } from '/js/names.js';
import * as store from '/js/store.js';
import { Button, ConfirmDialog, FoldAllButton, Menu, Segmented, StackGroup, notify } from '../ui';
import { t } from '../xo/text';
import { useLook } from '../xo/look';
import { useStore } from '../xo/store';
import type { Task } from '../tasks/actions';
import { Board } from '../tasks/Board';
import { FilterBar } from '../tasks/FilterBar';
import { ArrangeButton, ScreenGrid, type CardDef } from '../screen/ScreenGrid';
import { ListView, PartSection, partShows } from '../tasks/ListView';
import { Manage } from '../tasks/Manage';
import { InboxView, ProjectsView, SomedayView, WaitingView } from '../tasks/OtherViews';
import { C3List, PhoneCards, usePhone } from '../tasks/PhoneList';
import { QuickAdd } from '../tasks/QuickAdd';
import { RightNow } from '../tasks/RightNow';
import { TaskForm } from '../tasks/TaskForm';
import { TaskTable } from '../tasks/TaskTable';
import { TaskScreen } from '../tasks/TaskRow';
import { useTaskKeys } from '../tasks/keys';
import { anyFilter, baseFor, filtersOf, gather, listParts, matches, usePrefs, viewsOn, VIEW_ICONS, type TaskView } from '../tasks/model';

const fail = (err: unknown) => notify(err instanceof Error ? err.message : String(err), { kind: 'bad' });

/** Tasks screen in XOR (/r/#/tasks): the list and the task form. Later steps add the other views. */
export default function Tasks({ params }: { params: string[] }) {
  useStore((s) => s.version(), []);
  const [p, setP] = usePrefs();
  const actionsRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [deleting, setDeleting] = useState<Task | null>(null);
  const [manage, setManage] = useState(false);
  const [rightNow, setRightNow] = useState(false);
  useLook();
  const phone = usePhone();
  const ribbon = document.documentElement.dataset.kit === 'ribbon';
  const views = viewsOn();
  const sub = params[0] || '';
  const screenRef = useRef<HTMLDivElement>(null);
  useTaskKeys(() => screenRef.current, views);
  const fromHash = (views as string[]).includes(sub) ? sub : '';
  const mode = fromHash || ((views as string[]).includes(p.view) ? p.view : 'list');

  useEffect(() => {
    if (fromHash && fromHash !== p.view) setP({ view: fromHash as typeof p.view });
  }, [fromHash, p.view]); // eslint-disable-line react-hooks/exhaustive-deps

  const formId = sub === 'edit' ? params[1] || '' : '';
  const editing = formId ? store.get(formId) : undefined;
  const missing = !!formId && (!editing || editing.kind !== 'task');
  useEffect(() => {
    if (missing && store.all().length) {
      notify(t('forms.task.r.not_found'));
      location.hash = '#/tasks';
    }
  }, [missing]);

  const close = () => {
    location.hash = `#/tasks/${mode}`;
  };

  const day = today();
  const ctx = gather(p);
  const base = baseFor(mode as never, p, ctx, day);
  const visible = base.filter((i) => matches(i.data, p, ctx));
  const hidden = base.length - visible.length;

  const parts = mode === 'list' ? listParts(visible, ctx, day) : [];
  const quickNode = <QuickAdd />;
  const filterNode =
    mode !== 'inbox' ? (
      <FilterBar
        p={filtersOf(p)}
        ctx={ctx}
        set={setP}
        variant={phone ? (ribbon ? 'c3' : 'phone') : 'desktop'}
        onSummary={() => setRightNow(true)}
      />
    ) : null;
  const hiddenNode =
    mode !== 'inbox' && anyFilter(p) && hidden > 0 ? (
      <p className="note" data-fk="tasks-hidden">
        {t('lists.tasks.filter.hidden', { count: hidden })}
      </p>
    ) : null;
  const viewNode =
    mode === 'projects' ? (
      <ProjectsView visible={visible} ctx={ctx} />
    ) : mode === 'inbox' ? (
      <InboxView />
    ) : mode === 'waiting' ? (
      <WaitingView visible={visible} ctx={ctx} day={day} />
    ) : mode === 'someday' ? (
      <SomedayView visible={visible} ctx={ctx} />
    ) : mode === 'board' ? (
      <Board visible={visible} ctx={ctx} day={day} />
    ) : mode === 'table' ? (
      <TaskTable visible={visible} ctx={ctx} day={day} p={p} set={setP} />
    ) : null;
  const phoneBody = (
    <div ref={bodyRef} className={mode === 'list' ? undefined : `tasks-${mode}`}>
      {viewNode ??
        (ribbon ? (
          <C3List parts={parts} ctx={ctx} day={day} />
        ) : (
          <PhoneCards parts={parts} ctx={ctx} />
        ))}
    </div>
  );
  const cards: CardDef[] = [
    { id: 'quick', label: t('screen.cards.tasks_quick'), node: quickNode, geo: { x: 0, y: 0, w: 24 } },
    ...(filterNode
      ? [
          {
            id: 'filters',
            label: t('screen.cards.tasks_filters'),
            node: (
              <>
                {filterNode}
                {hiddenNode}
              </>
            ),
            geo: { x: 0, y: 1, w: 24 },
          },
        ]
      : []),
    ...(viewNode || p.listStyle === 'cards'
      ? [
          {
            id: 'view',
            label: t('screen.cards.tasks_view'),
            node: viewNode ?? <ListView parts={parts} ctx={ctx} style="cards" />,
            geo: { x: 0, y: 2, w: 24 },
          },
        ]
      : parts.filter(partShows).map((s, i) => ({
          id: `part:${s.id}`,
          label: s.title,
          node: <PartSection part={s} ctx={ctx} />,
          geo: { x: (i % 2) * 12, y: 2 + Math.floor(i / 2), w: 12 },
        }))),
  ];

  return (
    <TaskScreen.Provider value={{ askDelete: setDeleting }}>
      <div className="screen screen-fit tasks-screen" ref={screenRef} data-tasks-screen="" data-mode={mode}>
        <header className="page-head" data-tasks="">
          <h1>{screenName('tasks')}</h1>
          <div className="actions" ref={actionsRef}>
            {views.length > 1 ? (
              phone ? (
                <StackGroup
                  size="sm"
                  fk="tasks-view"
                  label={t('lists.tasks.view_aria')}
                  options={views.map((v) => ({ value: v, label: t(`lists.tasks.views.${v}`), icon: VIEW_ICONS[v as TaskView] }))}
                  value={mode}
                  onChange={(v) => {
                    setP({ view: v as typeof p.view });
                    location.hash = `#/tasks/${v}`;
                  }}
                />
              ) : (
                <Segmented
                  label={t('lists.tasks.view_aria')}
                  options={views.map((v) => [v, t(`lists.tasks.views.${v}`)])}
                  value={mode}
                  fk="tasks-view"
                  onChange={(v) => {
                    setP({ view: v as typeof p.view });
                    location.hash = `#/tasks/${v}`;
                  }}
                />
              )
            ) : null}
            {mode === 'list' && !phone ? (
              <Segmented
                label={t('lists.tasks.style')}
                options={[
                  ['rows', t('lists.tasks.style_rows')],
                  ['cards', t('lists.tasks.style_cards')],
                ]}
                value={p.listStyle}
                fk="tasks-style"
                onChange={(v) => setP({ listStyle: v as typeof p.listStyle })}
              />
            ) : null}
            <Menu
              data-fk="tasks-menu"
              label={t('lists.tasks.screen_menu')}
              items={[{ label: t('lists.tasks.manage'), icon: 'tabler/tags', run: () => setManage(true) }]}
            />
            {phone ? null : <FoldAllButton scopeRef={bodyRef} />}
            {phone ? null : <ArrangeButton screen="tasks" />}
            <Button
              variant="primary"
              data-fk="tasks-add"
              onClick={() => {
                location.hash = '#/tasks/new';
              }}
            >
              {t('lists.tasks.r.add')}
            </Button>
          </div>
        </header>
        {phone ? (
          <>
            {quickNode}
            {filterNode}
            {hiddenNode}
            {phoneBody}
          </>
        ) : (
          <div ref={bodyRef} className={mode === 'list' ? undefined : `tasks-${mode}`}>
            <ScreenGrid screen="tasks" cards={cards} />
          </div>
        )}
        <RightNow
          open={rightNow}
          p={filtersOf(p)}
          ctx={ctx}
          base={base}
          anchorRef={actionsRef}
          set={setP}
          onClose={() => setRightNow(false)}
        />
        <Manage open={manage} anchorRef={actionsRef} onClose={() => setManage(false)} />
        {sub === 'new' ? <TaskForm anchorRef={actionsRef} onClose={close} /> : null}
        {editing && editing.kind === 'task' ? (
          <TaskForm key={editing.id} item={editing} anchorRef={actionsRef} onClose={close} />
        ) : null}
        <ConfirmDialog
          open={!!deleting}
          title={t('lists.tasks.r.delete_title')}
          body={t('lists.tasks.r.delete_body', { title: deleting?.data.title || '' })}
          confirmLabel={t('common.delete')}
          onConfirm={() => {
            if (deleting) {
              store
                .remove(deleting.id)
                .then(() => notify(t('forms.deleted')))
                .catch(fail);
            }
          }}
          onClose={() => setDeleting(null)}
        />
      </div>
    </TaskScreen.Provider>
  );
}
