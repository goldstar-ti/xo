import { useEffect, useRef } from 'react';
import { screenName } from '/js/names.js';
import * as store from '/js/store.js';
import { Button, notify } from '../ui';
import { t } from '../xo/text';
import { useStore } from '../xo/store';
import { allTasks } from '../tasks/actions';
import { TaskForm } from '../tasks/TaskForm';
import { bySort, editHash, usePrefs, viewsOn } from '../tasks/model';

/** Tasks screen in XOR (/r/#/tasks): the list and the task form. Later steps add the other views. */
export default function Tasks({ params }: { params: string[] }) {
  useStore((s) => s.version(), []);
  const [p, setP] = usePrefs();
  const actionsRef = useRef<HTMLDivElement>(null);
  const views = viewsOn();
  const sub = params[0] || '';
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

  const open = allTasks()
    .filter((i) => i.data.status !== 'done' && !i.data.archived)
    .sort(bySort);

  return (
    <div className="tasks-screen" data-tasks-screen="" data-mode={mode}>
      <header className="page-head" data-tasks="">
        <h1>{screenName('tasks')}</h1>
        <div className="actions" ref={actionsRef}>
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
      <ul className="list">
        {open.map((i) => (
          <li key={i.id} data-task-id={i.id}>
            <a className="row-main" href={editHash(i.id)}>
              <span>{i.data.title}</span>
            </a>
          </li>
        ))}
      </ul>
      {sub === 'new' ? <TaskForm anchorRef={actionsRef} onClose={close} /> : null}
      {editing && editing.kind === 'task' ? <TaskForm key={editing.id} item={editing} anchorRef={actionsRef} onClose={close} /> : null}
    </div>
  );
}
