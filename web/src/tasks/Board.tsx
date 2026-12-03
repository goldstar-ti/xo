// The Board: three columns of cards moved by touch, mouse or keyboard with dnd-kit. Ported from boardView() in views/tasks.js.
import { useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { motionStill } from '/js/core.js';
import { Button, Icon, Menu, notify } from '../ui';
import { t } from '../xo/text';
import { moveTask, setStatus, type Task } from './actions';
import { PrioDot } from './fields';
import { boardColumns, editHash, metaParts, rankMoves, type Ctx, type Status } from './model';
import { Meta, PickChip, taskMenu, useRowMenu, useTaskScreen } from './TaskRow';

const STATUSES: Status[] = ['todo', 'doing', 'done'];
const fail = (err: unknown) => notify(err instanceof Error ? err.message : String(err), { kind: 'bad' });

const MOVES: Record<Status, [string, Status][]> = {
  todo: [['start', 'doing']],
  doing: [
    ['finish', 'done'],
    ['back', 'todo'],
  ],
  done: [['reopen', 'todo']],
};

/** One draggable card. */
function BoardCard({ task, ctx }: { task: Task; ctx: Ctx }) {
  const d = ctx.byId.get(task.id) || task.data;
  const { askDelete } = useTaskScreen();
  const { handlers, menu } = useRowMenu(() => taskMenu(task, askDelete));
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    transition: motionStill() ? null : undefined,
  });
  const meta = metaParts(d, ctx);
  const status = (d.status || 'todo') as Status;
  const label = t('lists.tasks.r.drag', { title: d.title });
  return (
    <article
      ref={setNodeRef}
      className={['tw:border tw:border-line tw:rounded-xo tw:bg-surface tw:p-2', isDragging && 'task-card-dragging']
        .filter(Boolean)
        .join(' ')}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      data-task-id={task.id}
      tabIndex={-1}
      {...handlers}
    >
      <div className="task-card-head">
        <button
          type="button"
          className="xo-icon-btn task-drag"
          data-fk="task-drag"
          ref={setActivatorNodeRef}
          aria-label={label}
          title={label}
          {...attributes}
          {...listeners}
        >
          <Icon value="tabler/grip-vertical" />
        </button>
        <Button
          variant="row"
          className="row-main"
          onClick={() => {
            location.hash = editHash(task.id);
          }}
        >
          <span>
            <PrioDot p={d.priority} />
            {d.title}
          </span>
        </Button>
      </div>
      {meta.length > 0 ? (
        <small>
          <Meta parts={meta} />
        </small>
      ) : null}
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:mt-2">
        {status !== 'done' ? <PickChip task={task} /> : null}
        <Menu
          label={t('lists.tasks.row_menu', { title: d.title })}
          className="tw:ml-auto"
          items={MOVES[status].map(([key, to]) => ({
            label: t(`lists.tasks.move.${key}`),
            run: () => void setStatus(task, to).catch(fail),
          }))}
        />
      </div>
      {menu}
    </article>
  );
}

/** One column. An empty column is a drop target; a full one drops onto its cards. */
function Column({ status, list, ctx }: { status: Status; list: Task[]; ctx: Ctx }) {
  const { setNodeRef, isOver } = useDroppable({ id: `col:${status}`, disabled: list.length > 0 });
  return (
    <section
      ref={setNodeRef}
      className="tw:border tw:border-line tw:rounded-xo tw:p-2"
      data-status={status}
      data-over={isOver ? '' : undefined}
    >
      <h2>
        {t(`lists.tasks.columns.${status}`)} <span className="meta">{list.length}</span>
      </h2>
      <SortableContext items={list.map((i) => i.id)} strategy={verticalListSortingStrategy}>
        {list.length > 0 ? (
          <div className="task-cards">
            {list.map((i) => (
              <BoardCard key={i.id} task={i} ctx={ctx} />
            ))}
          </div>
        ) : (
          <p className="empty">{t('lists.tasks.column_empty')}</p>
        )}
      </SortableContext>
    </section>
  );
}

/** The Board view. */
export function Board({ visible, ctx, day }: { visible: Task[]; ctx: Ctx; day: string }) {
  const [dragId, setDragId] = useState<string | null>(null);
  const cols = boardColumns(visible, day);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const titleOf = (id: unknown) => String(visible.find((i) => i.id === id)?.data.title || '');
  const columnOf = (id: unknown): string => {
    const s = String(id);
    const status = s.startsWith('col:') ? s.slice(4) : visible.find((i) => i.id === s)?.data.status;
    return t(`lists.tasks.columns.${status || 'todo'}`);
  };
  const announcements: Announcements = {
    onDragStart: ({ active }) => t('lists.tasks.r.drag_start', { title: titleOf(active.id) }),
    onDragOver: ({ active, over }) =>
      over ? t('lists.tasks.r.drag_over', { title: titleOf(active.id), column: columnOf(over.id) }) : undefined,
    onDragEnd: ({ active, over }) =>
      over
        ? t('lists.tasks.r.drag_drop', { title: titleOf(active.id), column: columnOf(over.id) })
        : t('lists.tasks.r.drag_cancel', { title: titleOf(active.id) }),
    onDragCancel: ({ active }) => t('lists.tasks.r.drag_cancel', { title: titleOf(active.id) }),
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDragId(null);
    if (!over) return;
    const id = String(active.id);
    const overId = String(over.id);
    const task = visible.find((i) => i.id === id);
    if (!task) return;
    const from = task.data.status as Status;
    const onCol = overId.startsWith('col:');
    const to = (onCol ? overId.slice(4) : visible.find((i) => i.id === overId)?.data.status) as Status | undefined;
    if (!to) return;
    if (to === 'done') {
      if (from !== 'done') setStatus(task, 'done').catch(fail);
      return;
    }
    const col = cols[to];
    const rankable = (i: Task) => ({ id: i.id, rank: typeof i.data.rank === 'number' ? (i.data.rank as number) : undefined });
    let moves;
    if (from === to) {
      const oldIndex = col.findIndex((i) => i.id === id);
      const newIndex = onCol ? col.length - 1 : col.findIndex((i) => i.id === overId);
      if (newIndex < 0 || oldIndex === newIndex) return;
      moves = rankMoves(col.map(rankable), oldIndex, newIndex);
    } else {
      const list = [...col, task];
      const at = onCol ? col.length : Math.max(0, col.findIndex((i) => i.id === overId));
      moves = rankMoves(list.map(rankable), list.length - 1, at);
    }
    moveTask(task, to, moves).catch(fail);
  };

  const dragged = dragId ? visible.find((i) => i.id === dragId) : undefined;
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={({ active }: DragStartEvent) => setDragId(String(active.id))}
      onDragEnd={onDragEnd}
      onDragCancel={() => setDragId(null)}
      accessibility={{ announcements, screenReaderInstructions: { draggable: t('lists.tasks.r.drag_help') } }}
    >
      <div className="task-board">
        {STATUSES.map((s) => (
          <Column key={s} status={s} list={cols[s]} ctx={ctx} />
        ))}
      </div>
      <DragOverlay dropAnimation={motionStill() ? null : undefined}>
        {dragged ? (
          <article className="tw:border tw:border-line tw:rounded-xo tw:bg-surface tw:p-2 task-card-ghost">
            {dragged.data.title}
          </article>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
