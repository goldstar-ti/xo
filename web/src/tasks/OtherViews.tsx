// The Projects, Inbox, Waiting for and Someday views, ported from views/tasks.js.
import { relDay } from '/js/core.js';
import * as store from '/js/store.js';
import { Button, PlainLink, Select, Tree, notify, type TreeNode } from '../ui';
import { t } from '../xo/text';
import { saveMeta, saveTask, taskMeta, type Task } from './actions';
import { PrioDot } from './fields';
import { bySort, editHash, metaParts, type Ctx } from './model';
import { Meta, TaskRow } from './TaskRow';

const fail = (err: unknown) => notify(err instanceof Error ? err.message : String(err), { kind: 'bad' });

/** The Area select on a project heading: the saved areas, then No area. Saves into taskmeta.projectAreas. */
export function AreaSelect({ name }: { name: string }) {
  const meta = taskMeta();
  return (
    <Select
      aria-label={`${t('lists.tasks.area')}: ${name}`}
      options={[['', t('lists.tasks.no_area')], ...meta.areas.map((a): [string, string] => [a.id, a.name])]}
      value={meta.projectAreas[name] || ''}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => {
        const next = { ...taskMeta().projectAreas };
        if (e.target.value) next[name] = e.target.value;
        else delete next[name];
        void saveMeta({ ...taskMeta(), projectAreas: next }).catch(fail);
      }}
    />
  );
}

/** The Projects view: one parent per project (the saved list, then any in use, then No project) with its open tasks. */
export function ProjectsView({ visible, ctx }: { visible: Task[]; ctx: Ctx }) {
  const groups = new Map<string, Task[]>();
  for (const name of taskMeta().projects || []) groups.set(name, []);
  for (const i of visible) {
    const name = i.data.project || '';
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name)!.push(i);
  }
  const none = groups.get('') || [];
  groups.delete('');
  const node = (name: string, list: Task[], key: string): TreeNode => ({
    key,
    label: name || t('lists.tasks.no_project'),
    icon: name ? 'tabler/folder' : 'tabler/folder-off',
    open: true,
    extra: (
      <>
        {name ? <AreaSelect name={name} /> : null}
        <span className="note">{list.length}</span>
      </>
    ),
    children: [...list].sort(bySort).map((i) => {
      const meta = metaParts(i.data, ctx);
      return {
        key: i.id,
        label: i.data.title,
        extra: (
          <>
            <PrioDot p={i.data.priority} />
            {meta.length > 0 ? (
              <small>
                <Meta parts={meta} />
              </small>
            ) : null}
          </>
        ),
      };
    }),
  });
  const nodes = [...groups].map(([name, list]) => node(name, list, `project:${name}`));
  if (none.length) nodes.push(node('', none, 'project:'));
  const shown = nodes.filter((n) => n.children && n.children.length);
  const ids = new Set(visible.map((i) => i.id));
  return (
    <Tree
      key={shown.map((n) => n.key).join('|')}
      data-tasks-projects=""
      label={t('lists.tasks.views.projects')}
      nodes={shown}
      onSelect={(key) => {
        if (ids.has(key)) location.hash = editHash(key);
      }}
    />
  );
}

/** The Inbox view: each captured thought with a link to process it. */
export function InboxView() {
  const list = store
    .byKind('inbox')
    .map((i) => ({ at: '', ...i.data, id: i.id }))
    .sort((a, b) => String(b.at).localeCompare(String(a.at)));
  if (!list.length) return <p className="empty">{t('inbox.empty')}</p>;
  return (
    <ul className="list" aria-label={t('inbox.list_aria')}>
      {list.map((e) => (
        <li key={e.id} data-inbox-id={e.id}>
          <span>{e.text}</span>
          <PlainLink href="#/inbox">{t('inbox.process')}</PlainLink>
        </li>
      ))}
    </ul>
  );
}

/** Waiting for: open tasks that name who they wait on, grouped by who. Groups with an overdue chase come first. */
export function WaitingView({ visible, ctx, day }: { visible: Task[]; ctx: Ctx; day: string }) {
  const groups = new Map<string, Task[]>();
  for (const i of visible) {
    const who = i.data.waiting.who;
    if (!groups.has(who)) groups.set(who, []);
    groups.get(who)!.push(i);
  }
  const chaseOf = (i: Task) => i.data.waiting.chase || '9999-12-31';
  const first = (list: Task[]) => list.map(chaseOf).sort()[0];
  const sections: [string, Task[]][] = [...groups.entries()]
    .map(([who, list]): [string, Task[]] => [
      who,
      [...list].sort((a, b) => chaseOf(a).localeCompare(chaseOf(b)) || bySort(a, b)),
    ])
    .sort((a, b) => first(a[1]).localeCompare(first(b[1])) || a[0].localeCompare(b[0]));
  if (!sections.length) return <p className="empty">{t('lists.tasks.waiting_none')}</p>;
  return (
    <div className="flow tasks-list">
      {sections.map(([who, list]) => (
        <section key={who} data-who={who}>
          <h2>{who}</h2>
          <ul className="list">
            {list.map((i) => {
              const chase = i.data.waiting.chase;
              return (
                <TaskRow
                  key={i.id}
                  task={i}
                  ctx={ctx}
                  showPick={false}
                  actions={
                    chase ? (
                      <span className={`note${chase < day ? ' late' : ''}`}>
                        {t(chase < day ? 'lists.tasks.chase_late' : 'lists.tasks.chase_on', { when: relDay(chase) })}
                      </span>
                    ) : null
                  }
                />
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Someday: parked tasks, each with Make active. */
export function SomedayView({ visible, ctx }: { visible: Task[]; ctx: Ctx }) {
  if (!visible.length) return <p className="empty">{t('lists.tasks.someday_none')}</p>;
  return (
    <div className="flow tasks-list">
      <ul className="list">
        {[...visible].sort(bySort).map((i) => (
          <TaskRow
            key={i.id}
            task={i}
            ctx={ctx}
            showPick={false}
            actions={
              <Button
                variant="ghost"
                className="small"
                data-fk="task-make-active"
                onClick={() => void saveTask(i.id, { ...i.data, someday: false }).catch(fail)}
              >
                {t('lists.tasks.make_active')}
              </Button>
            }
          />
        ))}
      </ul>
    </div>
  );
}
