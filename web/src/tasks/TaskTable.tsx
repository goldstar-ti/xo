// The table view: TanStack Table with column choice, resize, sort, grouping and saved views.
// Ported from tableView() in static/js/views/tasks.js.
import { useMemo, useRef, useState } from 'react';
import {
  flexRender,
  getCoreRowModel,
  getExpandedRowModel,
  getGroupedRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type ExpandedState,
  type Updater,
} from '@tanstack/react-table';
import { fmtDuration, relDay } from '/js/core.js';
import { isOn } from '/js/modules.js';
import * as store from '/js/store.js';
import { Button, Checkbox, ConfirmDialog, Field, Form, Icon, IconButton, Popover, Select, TickBox, notify, type FormValues } from '../ui';
import { t, text } from '../xo/text';
import { toggleTask, type Task } from './actions';
import { taskDefs, valueText } from './custom';
import { PrioDot } from './fields';
import {
  bySort,
  dueWith,
  editHash,
  names,
  readPrefs,
  recentlyDone,
  type Ctx,
  type TableState,
  type TaskPrefs,
} from './model';
import { listViews, saveView, viewPatch } from './views';

const fail = (err: unknown) => notify(err instanceof Error ? err.message : String(err), { kind: 'bad' });

const PRIORITIES = ['high', 'normal', 'low'];
const STATUSES = ['todo', 'doing', 'done'];
const ENERGIES = ['', 'low', 'medium', 'high'];
const GROUPABLE = ['priority', 'status', 'energy', 'project'];

/** One column as the tools and the header know it. */
interface Col {
  id: string;
  header: string;
  hideable: boolean;
}

const indexIn = (list: string[]) => (v: unknown) => {
  const i = list.indexOf(String(v ?? ''));
  return i < 0 ? list.length : i;
};

/** The sort key for a column's value. Columns not listed sort as they are. */
const KEYS: Record<string, (v: unknown) => string | number> = {
  priority: indexIn(PRIORITIES),
  status: indexIn(STATUSES),
  energy: indexIn(ENERGIES),
  due: (v) => String(v || '') || '9999-99-99',
  est: (v) => Number(v) || 0,
  subtasks: (v) => Number(v) || 0,
};

const resolve = <T,>(u: Updater<T>, old: T): T => (typeof u === 'function' ? (u as (o: T) => T)(old) : u);

/** The table of tasks, with the tools above it. */
export function TaskTable({
  visible,
  ctx,
  day,
  p,
  set,
}: {
  visible: Task[];
  ctx: Ctx;
  day: string;
  p: TaskPrefs;
  set: (patch: Partial<TaskPrefs>) => void;
}) {
  const toolsRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState<ExpandedState>(true);
  const [colsOpen, setColsOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveValues, setSaveValues] = useState<FormValues>({ name: '' });
  const [deleting, setDeleting] = useState(false);
  const views = listViews();
  const chosen = views.find((v) => v.id === p.table.viewId);
  const subtasksOn = isOn('tasks.subtasks');
  const defs = taskDefs().filter((d) => d.show !== false);

  // The live table state is read from storage so quick key presses never act on a stale copy.
  const patchTable = (part: Partial<TableState>) => set({ table: { ...readPrefs().table, ...part } });
  const head = (key: string) => t(`lists.tasks.table.${key}`);

  const cols: Col[] = [
    { id: 'done', header: head('done'), hideable: false },
    { id: 'title', header: head('title'), hideable: false },
    { id: 'priority', header: head('priority'), hideable: true },
    { id: 'status', header: head('status'), hideable: true },
    { id: 'due', header: head('due'), hideable: true },
    { id: 'project', header: t('lists.tasks.r.table.project'), hideable: true },
    { id: 'tags', header: head('tags'), hideable: true },
    { id: 'energy', header: head('energy'), hideable: true },
    { id: 'est', header: head('est'), hideable: true },
    ...(subtasksOn ? [{ id: 'subtasks', header: head('subtasks'), hideable: true }] : []),
    ...defs.map((d) => ({ id: `cf_${d.id}`, header: d.name, hideable: true })),
  ];
  const headerOf = (id: string) => cols.find((c) => c.id === id)?.header || id;

  // TanStack needs a stable data array: a new one on every draw re-runs its row models, which queue a
  // state reset, which draws again, and the page never settles.
  const rows = useMemo(
    () => visible.filter((i) => i.data.status !== 'done' || recentlyDone(i.data, day)).sort(bySort),
    [visible, day],
  );

  const value: Record<string, (d: any) => unknown> = {
    done: (d) => d.status === 'done',
    title: (d) => String(d.title || '').toLowerCase(),
    priority: (d) => d.priority,
    status: (d) => d.status,
    due: (d) => d.due || '',
    project: (d) => d.project || '',
    tags: (d) => names(ctx.all.tags, d.tags).join(', '),
    energy: (d) => d.energy || '',
    est: (d) => Number(d.est) || 0,
    subtasks: (d) => (Array.isArray(d.subtasks) ? d.subtasks.length : 0),
  };
  for (const def of defs) {
    value[`cf_${def.id}`] = (d) => {
      const v = d.custom?.[def.id];
      if (def.type === 'number') return Number(v) || 0;
      if (Array.isArray(v)) return v.join(', ');
      return v ?? '';
    };
  }

  const cell: Record<string, (task: Task) => React.ReactNode> = {
    done: (task) => (
      <TickBox
        label={t('lists.shared.done_aria', { title: task.data.title })}
        checked={task.data.status === 'done'}
        onChange={() => void toggleTask(task).catch(fail)}
      />
    ),
    title: (task) => (
      <Button
        variant="row"
        className="row-main"
        title={task.data.title}
        onClick={() => {
          location.hash = editHash(task.id);
        }}
      >
        <span>
          <PrioDot p={task.data.priority} />
          {task.data.title}
        </span>
      </Button>
    ),
    priority: (task) => text('forms.task.priorities')[task.data.priority] || '',
    status: (task) => t(`lists.tasks.columns.${task.data.status}`),
    due: (task) => (task.data.due ? dueWith(task.data.due, relDay) : ''),
    project: (task) => task.data.project || '',
    tags: (task) => names(ctx.all.tags, task.data.tags).join(', '),
    energy: (task) => (task.data.energy ? text('forms.task.energies')[task.data.energy] : ''),
    est: (task) => (task.data.est > 0 ? fmtDuration(task.data.est) : ''),
    subtasks: (task) => {
      const s: any[] = task.data.subtasks || [];
      return s.length ? `${s.filter((x) => x.done).length}/${s.length}` : '';
    },
  };
  for (const def of defs) cell[`cf_${def.id}`] = (task) => valueText(def, task.data.custom?.[def.id]);

  const sizes: Record<string, number> = {
    done: 56,
    title: 280,
    priority: 110,
    status: 110,
    due: 120,
    project: 140,
    tags: 160,
    energy: 100,
    est: 90,
    subtasks: 90,
  };

  const columns: ColumnDef<Task, any>[] = cols.map((c) => {
    const key = KEYS[c.id];
    return {
      id: c.id,
      header: c.header,
      accessorFn: (row: Task) => value[c.id](row.data),
      cell: (ctxCell) => cell[c.id](ctxCell.row.original),
      size: sizes[c.id] ?? 120,
      minSize: 48,
      enableResizing: c.id !== 'done',
      enableHiding: c.hideable,
      enableGrouping: GROUPABLE.includes(c.id),
      sortDescFirst: false,
      sortingFn: key
        ? (a, b, id) => {
            const x = key(a.getValue(id));
            const y = key(b.getValue(id));
            return x < y ? -1 : x > y ? 1 : 0;
          }
        : 'basic',
      meta: { num: ['est', 'subtasks'].includes(c.id) },
    } as ColumnDef<Task, any>;
  });

  const table = useReactTable({
    data: rows,
    columns,
    getRowId: (r) => r.id,
    state: {
      sorting: p.table.sorting,
      grouping: p.table.grouping,
      columnSizing: p.table.sizing,
      columnVisibility: Object.fromEntries(p.table.hidden.map((id) => [id, false])),
      expanded,
    },
    onSortingChange: (u) => patchTable({ sorting: resolve(u, readPrefs().table.sorting) }),
    onGroupingChange: (u) => patchTable({ grouping: resolve(u, readPrefs().table.grouping).slice(0, 1) }),
    onColumnSizingChange: (u) => patchTable({ sizing: resolve(u, readPrefs().table.sizing) }),
    onColumnVisibilityChange: (u) => {
      const now = Object.fromEntries(readPrefs().table.hidden.map((id) => [id, false]));
      const next = resolve(u, now);
      patchTable({ hidden: Object.keys(next).filter((id) => next[id] === false) });
    },
    onExpandedChange: setExpanded,
    autoResetExpanded: false,
    autoResetPageIndex: false,
    columnResizeMode: 'onChange',
    groupedColumnMode: false,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getGroupedRowModel: getGroupedRowModel(),
    getExpandedRowModel: getExpandedRowModel(),
  });

  const groupName = (col: string, v: unknown): string => {
    const s = String(v ?? '');
    if (col === 'status') return t(`lists.tasks.columns.${s}`);
    if (col === 'priority') return text('forms.task.priorities')[s] || s;
    if (col === 'energy') return text('forms.task.energies')[s] ?? s;
    return s || t('lists.tasks.no_project');
  };

  const grouping = p.table.grouping[0] || '';
  const nameField = [{ name: 'name', label: t('lists.tasks.r.table.view_name'), type: 'text' as const, required: true }];
  const visibleCols = table.getVisibleLeafColumns().length;

  return (
    <div className="task-table-wrap">
      <div className="table-tools" data-fk="table-tools" ref={toolsRef}>
        <Button data-fk="tt-columns" onClick={() => setColsOpen(true)}>
          {t('lists.tasks.r.table.columns')}
        </Button>
        <Field label={t('lists.tasks.r.table.group_by')} htmlFor="tt-group">
          <Select
            id="tt-group"
            value={grouping}
            options={[
              ['', t('lists.tasks.r.table.group_none')],
              ...cols.filter((c) => GROUPABLE.includes(c.id)).map((c) => [c.id, c.header] as [string, string]),
            ]}
            onChange={(e) => patchTable({ grouping: e.target.value ? [e.target.value] : [] })}
          />
        </Field>
        <Field label={t('lists.tasks.r.table.views')} htmlFor="tt-view">
          <Select
            id="tt-view"
            value={chosen ? chosen.id : ''}
            options={[
              ['', t('lists.tasks.r.table.view_none')],
              ...views.map((v) => [v.id, v.data.name] as [string, string]),
            ]}
            onChange={(e) => {
              const v = views.find((x) => x.id === e.target.value);
              if (v) set(viewPatch(v.id, v.data));
              else patchTable({ viewId: '' });
            }}
          />
        </Field>
        <Button
          data-fk="tt-save-view"
          onClick={() => {
            setSaveValues({ name: chosen?.data.name || '' });
            setSaving(true);
          }}
        >
          {t('lists.tasks.r.table.save_view')}
        </Button>
        {chosen ? (
          <IconButton
            icon="tabler/trash"
            label={t('lists.tasks.r.table.delete_view')}
            data-fk="tt-delete-view"
            onClick={() => setDeleting(true)}
          />
        ) : null}
      </div>
      <div className="tw:overflow-x-auto">
        <table className="task-table tw:text-sm" data-r="" style={{ width: table.getTotalSize() }}>
          <colgroup>
            {table.getVisibleLeafColumns().map((c) => (
              <col key={c.id} style={{ width: c.getSize() }} />
            ))}
          </colgroup>
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((h) => {
                  const col = h.column;
                  const sorted = col.getIsSorted();
                  const label = headerOf(col.id);
                  return (
                    <th
                      key={h.id}
                      scope="col"
                      data-col={col.id}
                      className={(col.columnDef.meta as any)?.num ? 'num' : undefined}
                      aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : undefined}
                    >
                      <Button
                        variant="row"
                        aria-label={t('lists.tasks.table.sort', { column: label })}
                        onClick={col.getToggleSortingHandler()}
                      >
                        {label}
                      </Button>
                      {col.getCanResize() ? (
                        <span
                          className="col-resize"
                          role="separator"
                          aria-orientation="vertical"
                          tabIndex={0}
                          aria-label={t('lists.tasks.r.table.resize', { column: label })}
                          onMouseDown={h.getResizeHandler()}
                          onTouchStart={h.getResizeHandler()}
                          onKeyDown={(e) => {
                            const step = e.key === 'ArrowRight' ? 16 : e.key === 'ArrowLeft' ? -16 : 0;
                            if (!step) return;
                            e.preventDefault();
                            const size = readPrefs().table.sizing[col.id] ?? col.getSize();
                            table.setColumnSizing((old) => ({ ...old, [col.id]: Math.max(48, size + step) }));
                          }}
                        />
                      ) : null}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) =>
              row.getIsGrouped() ? (
                <tr key={row.id} className="group-row">
                  <td colSpan={visibleCols}>
                    <Button variant="row" aria-expanded={row.getIsExpanded()} onClick={row.getToggleExpandedHandler()}>
                      <Icon value={row.getIsExpanded() ? 'tabler/chevron-down' : 'tabler/chevron-right'} />{' '}
                      {t('lists.tasks.r.table.group', {
                        name: groupName(row.groupingColumnId || '', row.groupingValue),
                        count: row.subRows.length,
                      })}
                    </Button>
                  </td>
                </tr>
              ) : (
                <tr key={row.id} data-task-id={row.original.id} tabIndex={-1}>
                  {row.getVisibleCells().map((c) => (
                    <td key={c.id} className={(c.column.columnDef.meta as any)?.num ? 'num' : undefined}>
                      {flexRender(c.column.columnDef.cell, c.getContext())}
                    </td>
                  ))}
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>
      <Popover
        open={colsOpen}
        title={t('lists.tasks.r.table.columns_title')}
        anchorRef={toolsRef}
        form={false}
        onClose={() => setColsOpen(false)}
      >
        <div className="tw:grid tw:gap-2">
          {cols
            .filter((c) => c.hideable)
            .map((c) => (
              <Field key={c.id} label={c.header} check>
                <Checkbox
                  data-fk={`tt-col:${c.id}`}
                  checked={!p.table.hidden.includes(c.id)}
                  onChange={(e) =>
                    patchTable({
                      hidden: e.target.checked
                        ? readPrefs().table.hidden.filter((x) => x !== c.id)
                        : [...readPrefs().table.hidden.filter((x) => x !== c.id), c.id],
                    })
                  }
                />
              </Field>
            ))}
        </div>
      </Popover>
      <Popover
        open={saving}
        form
        title={t('lists.tasks.r.table.save_view')}
        anchorRef={toolsRef}
        onClose={() => setSaving(false)}
      >
        <Form
          fields={nameField}
          values={saveValues}
          onChange={setSaveValues}
          fk="view-form"
          idPrefix="tv"
          saveLabel={t('lists.tasks.r.table.save_view')}
          onCancel={() => setSaving(false)}
          onSubmit={async (v) => {
            const name = String(v.name || '').trim();
            const id = await saveView(name, readPrefs());
            patchTable({ viewId: id });
            notify(t('lists.tasks.r.table.view_saved', { name }), { kind: 'done' });
            setSaving(false);
          }}
        />
      </Popover>
      <ConfirmDialog
        open={deleting}
        title={t('lists.tasks.r.table.delete_view')}
        body={t('lists.tasks.r.table.delete_view_body', { name: chosen?.data.name || '' })}
        confirmLabel={t('common.delete')}
        onConfirm={() => {
          if (!chosen) return;
          void store
            .remove(chosen.id)
            .then(() => {
              patchTable({ viewId: '' });
              notify(t('lists.tasks.r.table.view_deleted'));
            })
            .catch(fail);
        }}
        onClose={() => setDeleting(false)}
      />
    </div>
  );
}
