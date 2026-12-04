// The list view: sections of rows, or of cards. Ported from listView() and phoneSections() in views/tasks.js.
import { useState } from 'react';
import { Badge, Menu, PlainLink, notify } from '../ui';
import { t } from '../xo/text';
import { saveTask, type Task } from './actions';
import type { Ctx, Part } from './model';
import { TaskCard, TaskRow } from './TaskRow';

const fail = (err: unknown) => notify(err instanceof Error ? err.message : String(err), { kind: 'bad' });

/** What a section adds to each of its rows: no pick chip for review and archived, and their own actions. */
export function RowFor({
  part,
  task,
  ctx,
  card,
  tagChips = false,
}: {
  part: Part;
  task: Task;
  ctx: Ctx;
  card: boolean;
  tagChips?: boolean;
}) {
  const d = task.data;
  const Item = card ? TaskCard : TaskRow;
  const extra = card ? { tagChips } : {};
  if (part.id === 'stale') {
    return (
      <Item
        task={task}
        ctx={ctx}
        showPick={false}
        {...extra}
        actions={
          <Menu
            label={t('lists.tasks.row_menu', { title: d.title })}
            data-fk="task-review"
            items={[
              { label: t('lists.tasks.keep'), run: () => void saveTask(task.id, d).catch(fail) },
              {
                label: t('lists.tasks.archive'),
                run: () =>
                  void saveTask(task.id, { ...d, archived: new Date().toISOString(), today: '' }).catch(fail),
              },
            ]}
          />
        }
      />
    );
  }
  if (part.id === 'archived') {
    return (
      <Item
        task={task}
        ctx={ctx}
        showPick={false}
        {...extra}
        actions={
          <PlainLink data-fk="task-restore" onClick={() => void saveTask(task.id, { ...d, archived: '' }).catch(fail)}>
            {t('lists.tasks.restore')}
          </PlainLink>
        }
      />
    );
  }
  return <Item task={task} ctx={ctx} {...extra} />;
}

/** The sections as cards. Done and Archived sit behind one link at the end. */
export function CardSections({ parts, ctx, gridClass = 'task-card-grid' }: { parts: Part[]; ctx: Ctx; gridClass?: string }) {
  const [showDone, setShowDone] = useState(false);
  const section = (s: Part) => (
    <section key={s.id} className="task-section" data-part={s.id}>
      <h2>
        {s.title} <Badge>{String(s.list.length)}</Badge>
      </h2>
      {s.note ? <p className="note">{s.note}</p> : null}
      {s.list.length ? (
        <div className={gridClass}>
          {s.list.map((i) => (
            <RowFor key={i.id} part={s} task={i} ctx={ctx} card />
          ))}
        </div>
      ) : s.empty ? (
        <p className="empty">{s.empty}</p>
      ) : null}
    </section>
  );
  const live = parts.filter((s) => s.id !== 'done' && s.id !== 'archived' && (s.list.length || s.empty));
  const done = parts.find((s) => s.id === 'done');
  const archived = parts.find((s) => s.id === 'archived');
  return (
    <>
      {live.map(section)}
      {done ? (
        <p className="task-done-link">
          <PlainLink aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
            {t('lists.tasks.done_link', { n: done.list.length })}
          </PlainLink>
        </p>
      ) : null}
      {showDone ? [done, archived].filter((s): s is Part => !!s).map(section) : null}
    </>
  );
}

/** True when a rows-style part draws anything worth a card of its own. */
export function partShows(s: Part): boolean {
  return !!(s.fold || s.list.length || s.empty);
}

/** One rows-style section: a fold or a heading with its rows. */
export function PartSection({ part: s, ctx }: { part: Part; ctx: Ctx }) {
  const rows = s.list.map((i) => <RowFor key={i.id} part={s} task={i} ctx={ctx} card={false} />);
  if (s.fold) {
    return (
      <details data-part={s.id}>
        <summary>{s.title}</summary>
        {s.note ? <p className="note">{s.note}</p> : null}
        <ul className="list">{rows}</ul>
      </details>
    );
  }
  return (
    <section data-part={s.id}>
      <h2>{s.title}</h2>
      {s.list.length ? <ul className="list">{rows}</ul> : s.empty ? <p className="empty">{s.empty}</p> : null}
    </section>
  );
}

/** The list as rows (default) or cards. */
export function ListView({ parts, ctx, style }: { parts: Part[]; ctx: Ctx; style: 'rows' | 'cards' }) {
  if (style === 'cards') {
    return (
      <div className="tasks-cards">
        <CardSections parts={parts} ctx={ctx} />
      </div>
    );
  }
  return (
    <div className="flow tasks-list">
      {parts.map((s) => (
        <PartSection key={s.id} part={s} ctx={ctx} />
      ))}
    </div>
  );
}
