// List rows and cards for a task, ported from taskRow() and taskCard() in static/js/views/tasks.js.
import { createPortal } from 'react-dom';
import { createContext, useContext, useRef, useState, type ReactNode } from 'react';
import { addDays, today, uid } from '/js/core.js';
import { isOn } from '/js/modules.js';
import { Button, Icon, IconButton, MenuList, TickBox, notify, type MenuItem } from '../ui';
import { t } from '../xo/text';
import { pickTask, saveTask, setStatus, toggleTask, type Task } from './actions';
import { PrioDot } from './fields';
import { editHash, metaParts, names, type Ctx, type MetaPart } from './model';

/** Context the screen provides so a row can ask for a delete confirmation. */
export const TaskScreen = createContext<{ askDelete: (task: Task) => void }>({ askDelete: () => {} });
export const useTaskScreen = () => useContext(TaskScreen);

/** Reports a failed save. */
const fail = (err: unknown) => notify(err instanceof Error ? err.message : String(err), { kind: 'bad' });

/** The menu items for a task: Edit, Mark done, Duplicate, Delete and Copy text. */
export function taskMenu(task: Task, askDelete: (task: Task) => void): MenuItem[] {
  const d = task.data;
  return [
    {
      label: t('common.menu.edit'),
      icon: 'tabler/pencil',
      run: () => {
        location.hash = editHash(task.id);
      },
    },
    {
      label: d.done ? t('common.menu.undone') : t('common.menu.done'),
      icon: 'tabler/check',
      run: () => void setStatus(task, d.done ? 'todo' : 'done').catch(fail),
    },
    {
      label: t('common.menu.duplicate'),
      icon: 'tabler/copy',
      run: () => {
        const { rank: _rank, ...rest } = d;
        void saveTask(uid(), { ...rest, title: d.title + t('common.menu.copy_suffix'), created: '' }).catch(fail);
      },
    },
    { label: t('common.menu.delete'), icon: 'tabler/trash', run: () => askDelete(task) },
    {
      label: t('common.menu.copy'),
      icon: 'tabler/clipboard',
      run: () => {
        void navigator.clipboard
          .writeText(d.title)
          .then(() => notify(t('common.menu.copied')))
          .catch(fail);
      },
    },
  ];
}

/** Right-click and press-and-hold menu handlers, and the menu to render. */
export function useRowMenu(items: () => MenuItem[]) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const openedAt = useRef(0);
  const hold = useRef<{ timer: number; x: number; y: number } | null>(null);
  const cancel = () => {
    if (hold.current) window.clearTimeout(hold.current.timer);
    hold.current = null;
  };
  const handlers = {
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault();
      openedAt.current = Date.now();
      setAt({ x: e.clientX, y: e.clientY });
    },
    onTouchStart: (e: React.TouchEvent) => {
      cancel();
      const touch = e.touches[0];
      const x = touch.clientX;
      const y = touch.clientY;
      hold.current = {
        x,
        y,
        timer: window.setTimeout(() => {
          openedAt.current = Date.now();
          setAt({ x, y });
        }, 550),
      };
    },
    onTouchMove: (e: React.TouchEvent) => {
      const h = hold.current;
      const touch = e.touches[0];
      if (h && Math.hypot(touch.clientX - h.x, touch.clientY - h.y) > 8) cancel();
    },
    onTouchEnd: cancel,
    onTouchCancel: cancel,
  };
  const menu = at
    ? createPortal(
        <MenuList items={items()} label={t('common.more_actions')} x={at.x} y={at.y} onClose={(refocus) => {
            // Opening the menu makes the page fire one scroll event; only a later scroll or click closes it.
            if (!refocus && Date.now() - openedAt.current < 400) return;
            setAt(null);
          }} />,
        document.body,
      )
    : null;
  return { handlers, menu };
}

/** The pick chip: Pick, Today or Tomorrow. */
export function PickChip({ task }: { task: Task }) {
  const d = task.data;
  const day = today();
  const tomorrow = addDays(day, 1);
  const label = d.today === day ? t('lists.tasks.today') : d.today === tomorrow ? t('lists.tasks.tomorrow') : t('lists.tasks.pick');
  const pressed = d.today === day || d.today === tomorrow;
  return (
    <Button
      variant={pressed ? 'primary' : 'ghost'}
      className="small pill"
      aria-pressed={pressed}
      data-fk="task-pick"
      onClick={() => void pickTask(task, d.today === tomorrow ? tomorrow : day).catch(fail)}
    >
      {label}
    </Button>
  );
}

/** The small facts joined with commas. */
export function Meta({ parts }: { parts: MetaPart[] }) {
  return (
    <>
      {parts.map((p, i) => (
        <span key={i}>
          {i > 0 ? ', ' : null}
          {p.icon ? (
            <span className="meta-ico">
              <Icon value={p.icon} />
              {p.text}
            </span>
          ) : (
            p.text
          )}
        </span>
      ))}
    </>
  );
}

interface RowProps {
  task: Task;
  ctx: Ctx;
  showPick?: boolean;
  actions?: ReactNode;
}

/** The normalised task a row shows. */
const dataOf = (task: Task, ctx: Ctx): Task => ({ ...task, data: ctx.byId.get(task.id) || task.data });

/** One list row for a task. */
export function TaskRow({ task: raw, ctx, showPick = true, actions }: RowProps) {
  const task = dataOf(raw, ctx);
  const d = task.data;
  const { askDelete } = useTaskScreen();
  const { handlers, menu } = useRowMenu(() => taskMenu(task, askDelete));
  const late = d.status !== 'done' && d.due && d.due < today();
  const meta = metaParts(d, ctx);
  const edit = () => {
    location.hash = editHash(task.id);
  };
  return (
    <li
      className={[d.done && 'done', late && 'late'].filter(Boolean).join(' ') || undefined}
      data-task-id={task.id}
      tabIndex={-1}
      {...handlers}
    >
      <TickBox
        label={t('lists.shared.done_aria', { title: d.title })}
        checked={!!d.done}
        onChange={() => void toggleTask(task).catch(fail)}
      />
      <Button variant="row" className="row-main" onClick={edit}>
        <span>
          <PrioDot p={d.priority} />
          {d.title}
        </span>
        {!d.done && d.step ? <small>{t('lists.shared.start_with', { step: d.step })}</small> : null}
        {meta.length > 0 ? (
          <small>
            <Meta parts={meta} />
          </small>
        ) : null}
      </Button>
      {showPick && isOn('tasks.three') && !d.done ? <PickChip task={task} /> : null}
      {actions}
      <span className="row-go" aria-hidden="true" onClick={edit}>
        <Icon value="tabler/chevron-right" cls="link-row-go" />
      </span>
      {menu}
    </li>
  );
}

/** One task as a card. */
export function TaskCard({
  task: raw,
  ctx,
  showPick = true,
  actions,
  tagChips = false,
}: RowProps & { tagChips?: boolean }) {
  const task = dataOf(raw, ctx);
  const d = task.data;
  const { askDelete } = useTaskScreen();
  const { handlers, menu } = useRowMenu(() => taskMenu(task, askDelete));
  const day = today();
  const late = d.status !== 'done' && d.due && d.due < day;
  const meta = metaParts(d, ctx);
  const picked = d.today === day || d.today === addDays(day, 1);
  return (
    <article
      className={['task-card', d.done && 'done', late && 'late'].filter(Boolean).join(' ')}
      data-task-id={task.id}
      tabIndex={-1}
      {...handlers}
    >
      <TickBox
        label={t('lists.shared.done_aria', { title: d.title })}
        checked={!!d.done}
        onChange={() => void toggleTask(task).catch(fail)}
      />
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
        {!d.done && d.step ? <small>{t('lists.shared.start_with', { step: d.step })}</small> : null}
        {meta.length > 0 ? (
          <small>
            <Meta parts={meta} />
          </small>
        ) : null}
        {tagChips && d.tags.length > 0 ? (
          <span className="task-tags">
            {names(ctx.all.tags, d.tags).map((n) => (
              <span key={n} className="task-tag">
                {n}
              </span>
            ))}
          </span>
        ) : null}
      </Button>
      {showPick && isOn('tasks.three') && !d.done ? (
        <IconButton
          icon="tabler/star"
          label={t('lists.tasks.pick_aria', { title: d.title })}
          className="task-pick"
          aria-pressed={picked}
          data-fk="task-pick"
          onClick={() => void pickTask(task, d.today === addDays(day, 1) ? d.today : day).catch(fail)}
        />
      ) : null}
      {actions}
      {menu}
    </article>
  );
}
