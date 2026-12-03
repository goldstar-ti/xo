import { useEffect, useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import * as M from '/js/tracker/model.js';
import { fmtDay, motionStill } from '/js/core.js';
import { notify } from '../ui';
import { t } from '../xo/text';
import { visible } from './ListView';
import { useItemMenu, type RowHandlers } from './menu';
import type { Ctx } from './state';

const fail = (err: Error) => notify(err.message, { kind: 'bad' });

/** The statuses to draw as columns: the project's, or every project's together on All projects. */
function statuses(project: string): string[] {
  const ids = project === 'all' ? M.projects().map((p) => p.id) : [project];
  return [...new Set(ids.flatMap((id) => M.values(id, 'status')))];
}

/** The markup of a card: reference, priority, title, due date, checklist progress and labels. */
export function CardFace({ it }: { it: M.PmItem }) {
  const done = (it.checklist || []).filter((c) => c.done).length;
  return (
    <>
      <span className="tw:flex tw:justify-between tw:gap-2 tw:text-xs tw:text-muted">
        <span className="tw:font-figures">{M.ref(it)}</span>
        <span>{it.priority}</span>
      </span>
      <span className="tw:font-semibold tw:text-ink">{it.title || t('tracker.untitled')}</span>
      <span className="tw:flex tw:flex-wrap tw:gap-2 tw:text-xs tw:text-muted">
        {it.due ? <span className={M.isOverdue(it) ? 'tw:text-danger tw:font-semibold' : ''}>{t('tracker.board.due', { day: fmtDay(it.due) })}</span> : null}
        {(it.checklist || []).length ? <span>{t('tracker.checklist_progress', { done, all: it.checklist.length })}</span> : null}
        {(it.labels || []).length ? <span>{it.labels.join(', ')}</span> : null}
      </span>
    </>
  );
}

/** The classes of a card on the board and in the Handover view. */
export const CARD_CLASS = 'tw:flex tw:w-full tw:flex-col tw:gap-1 tw:rounded-xo tw:border-rule tw:border-line tw:bg-paper tw:p-2 tw:text-left tw:cursor-pointer';

/** A card that opens its item on a click and moves to another column by drag, touch or keyboard. */
export function Card({ it, ctx, draggable = true, menu }: { it: M.PmItem; ctx: Ctx; draggable?: boolean; menu?: RowHandlers }) {
  const can = draggable && !it.readOnly;
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: it.id, disabled: !can });
  return (
    <button
      ref={setNodeRef}
      type="button"
      className={`${CARD_CLASS} ${ctx.ui.selected === it.id ? 'tw:bg-leaf-soft' : ''}`}
      data-id={it.id}
      data-dragging={isDragging ? '' : undefined}
      style={isDragging ? { opacity: 0.4 } : undefined}
      onClick={() => ctx.select(it.id)}
      {...menu}
      {...(can ? attributes : {})}
      {...(can ? listeners : {})}
      onTouchStart={(e) => { menu?.onTouchStart(e); (listeners as Record<string, ((ev: React.TouchEvent) => void) | undefined> | undefined)?.onTouchStart?.(e); }}
    >
      <CardFace it={it} />
    </button>
  );
}

function Column({ status, rows, ctx, menu }: { status: string; rows: M.PmItem[]; ctx: Ctx; menu: (id: string) => RowHandlers }) {
  const { setNodeRef, isOver } = useDroppable({ id: `col:${status}` });
  return (
    <section
      ref={setNodeRef}
      className="tw:flex tw:w-64 tw:flex-none tw:flex-col tw:gap-2 tw:rounded-xo tw:bg-surface tw:p-2"
      role="listitem"
      aria-label={t('tracker.board.column', { status, n: rows.length })}
      data-status={status}
      data-over={isOver ? '' : undefined}
    >
      <h3 className="tw:flex tw:justify-between tw:text-sm">
        <span>{status}</span>
        <span className="tw:text-muted">{rows.length}</span>
      </h3>
      {rows.map((it) => <Card key={it.id} it={it} ctx={ctx} menu={menu(it.id)} />)}
    </section>
  );
}

/** The Board view: one column per status. Drag a card to another column to change its status, or focus a card and press Alt with the left or right arrow. */
export function BoardView({ ctx }: { ctx: Ctx }) {
  const { ui } = ctx;
  const menu = useItemMenu(ctx);
  const [dragId, setDragId] = useState<string | null>(null);
  // The board shows open and closed items alike, but keeps the other list filters.
  const rows = useMemo(
    () => visible({ project: ui.project, filters: { ...ui.filters, open: false }, sort: { key: 'priority', dir: 1 } }),
    [ui.project, ui.filters, ctx.rev], // eslint-disable-line react-hooks/exhaustive-deps
  );
  useEffect(() => { ctx.setOrder(rows.map((r) => r.id)); }, [rows]); // eslint-disable-line react-hooks/exhaustive-deps
  const cols = statuses(ui.project);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    // Enter stays free to open the card, so only Space picks it up.
    useSensor(KeyboardSensor, { keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] } }),
  );
  const move = (id: string, status: string) => {
    const it = M.item(id);
    if (!it || it.status === status) return;
    if (!M.values(it.project, 'status').includes(status)) { notify(t('tracker.board.no_status', { status }), { kind: 'bad' }); return; }
    M.updateItem(id, { status }).catch(fail);
  };
  const titleOf = (id: unknown) => String(M.item(String(id))?.title || '');
  const colOf = (id: unknown) => String(id).replace(/^col:/, '');
  const announcements: Announcements = {
    onDragStart: ({ active }) => t('lists.tasks.r.drag_start', { title: titleOf(active.id) }),
    onDragOver: ({ active, over }) => (over ? t('lists.tasks.r.drag_over', { title: titleOf(active.id), column: colOf(over.id) }) : undefined),
    onDragEnd: ({ active, over }) => (over ? t('lists.tasks.r.drag_drop', { title: titleOf(active.id), column: colOf(over.id) }) : t('lists.tasks.r.drag_cancel', { title: titleOf(active.id) })),
    onDragCancel: ({ active }) => t('lists.tasks.r.drag_cancel', { title: titleOf(active.id) }),
  };
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDragId(null);
    if (over && String(over.id).startsWith('col:')) move(String(active.id), colOf(over.id));
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!e.altKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    const id = (e.target as HTMLElement).closest<HTMLElement>('[data-id]')?.dataset.id;
    const it = id ? M.item(id) : null;
    if (!id || !it || it.readOnly) return;
    e.preventDefault();
    const next = cols[cols.indexOf(it.status) + (e.key === 'ArrowRight' ? 1 : -1)];
    if (next) move(id, next);
  };
  const dragged = dragId ? M.item(dragId) : null;
  return (
    <>
      <p className="tw:text-muted tw:text-sm">{t('tracker.board.hint')}</p>
      <DndContext
        sensors={sensors}
        onDragStart={({ active }: DragStartEvent) => setDragId(String(active.id))}
        onDragEnd={onDragEnd}
        onDragCancel={() => setDragId(null)}
        accessibility={{ announcements, screenReaderInstructions: { draggable: t('lists.tasks.r.drag_help') } }}
      >
        <div className="tw:flex tw:gap-3 tw:overflow-x-auto tw:pb-2" role="list" aria-label={t('tracker.board.aria')} onKeyDown={onKeyDown}>
          {cols.map((status) => <Column key={status} status={status} rows={rows.filter((r) => r.status === status)} ctx={ctx} menu={menu.on} />)}
        </div>
        <DragOverlay dropAnimation={motionStill() ? null : undefined}>
          {dragged ? <div className={CARD_CLASS}><CardFace it={dragged} /></div> : null}
        </DragOverlay>
      </DndContext>
      {menu.node}
    </>
  );
}
