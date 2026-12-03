// The task add and edit form: six tabs over the fields the current app's form has.
import { useState, type RefObject } from 'react';
import { today, uid } from '/js/core.js';
import { isOn } from '/js/modules.js';
import * as store from '/js/store.js';
import { normaliseTask } from '/js/tasks.js';
import { contextIcon, focusIcon, placeIcon, prioIcon, tagIcon } from '/js/taskicons.js';
import { Form, Popover, formOutput, notify, type FormFieldDef, type FormValues } from '../ui';
import { t, text } from '../xo/text';
import { saveMeta, saveTask, taskMeta, taskMetaAll, type MetaRow } from './actions';
import { customValues, readCustom, taskDefs } from './custom';
import { BlockedEditor, ChipSet, ProjectField, RepeatEditor, SubtaskEditor, customFormFields } from './fields';

const TAB_ICONS: Record<string, string> = {
  task: 'tabler/pencil',
  steps: 'tabler/checklist',
  when: 'tabler/calendar',
  effort: 'tabler/bolt',
  links: 'tabler/link',
  notes: 'tabler/notes',
};
const HINTS = ['defer_until', 'step', 'notes', 'est', 'subtasks', 'repeat', 'blocked_by', 'actual'];

/** Props for TaskForm. */
export interface TaskFormProps {
  item?: store.Item | null;
  /** Starting values for a new task (the Inbox fills these from the entry). */
  preset?: Record<string, unknown>;
  /** Called after the task is saved, before the form closes. */
  onSaved?: () => void;
  anchorRef?: RefObject<HTMLElement | null>;
  onClose: () => void;
}

/** The active rows plus any hidden row the task already holds, as chip options. */
function metaOptions(
  active: MetaRow[],
  everything: MetaRow[],
  held: string[],
  icon: (id: string, list?: MetaRow[]) => string,
) {
  const rows = [...active, ...everything.filter((r) => held.includes(r.id) && !active.some((a) => a.id === r.id))];
  return rows.map((r) => ({ value: r.id, label: r.name, icon: icon(r.id, everything) }));
}

/** Add or edit popover for one task. */
export function TaskForm({ item, preset, onSaved, anchorRef, onClose }: TaskFormProps) {
  const base = normaliseTask(item?.data || { est: 30, ...preset });
  const [values, setValues] = useState<FormValues>(() => ({
    ...base,
    ...customValues(base.custom),
    waiting_who: base.waiting?.who || '',
    waiting_since: base.waiting?.since || '',
    waiting_chase: base.waiting?.chase || '',
    addProject: true,
  }));
  const meta = taskMeta();
  const all = taskMetaAll();
  const lab = (name: string) => t(`forms.task.labels.${name}`);
  const hint = (name: string) => (HINTS.includes(name) ? t(`forms.task.hints.${name}`) : undefined);

  const fields: FormFieldDef[] = [
    { name: 'title', label: lab('title'), type: 'text', required: true, tab: 'task' },
    { name: 'step', label: lab('step'), hint: hint('step'), type: 'text', tab: 'task' },
    {
      name: 'priority',
      label: lab('priority'),
      type: 'custom',
      tab: 'task',
      render: ({ value, set }) => (
        <ChipSet
          label={lab('priority')}
          options={Object.entries(text('forms.task.priorities') as Record<string, string>).map(([v, l]) => ({
            value: v,
            label: l,
            icon: prioIcon(v),
          }))}
          value={value}
          kind="prio"
          fk="tf-priority"
          onChange={set}
        />
      ),
    },
    {
      name: 'tags',
      label: lab('tags'),
      type: 'custom',
      tab: 'task',
      render: ({ value, set }) => (
        <ChipSet
          label={lab('tags')}
          options={metaOptions(meta.tags, all.tags, base.tags, tagIcon)}
          value={value}
          multi
          kind="tag"
          fk="tf-tags"
          onChange={set}
        />
      ),
    },
    ...(isOn('tasks.subtasks')
      ? [
          {
            name: 'subtasks',
            label: lab('subtasks'),
            hint: hint('subtasks'),
            type: 'custom',
            tab: 'steps',
            filled: (v: any[]) => v?.length > 0, // eslint-disable-line @typescript-eslint/no-explicit-any
            render: ({ value, set }) => <SubtaskEditor value={value} onChange={set} />,
          } as FormFieldDef,
        ]
      : []),
    { name: 'due', label: lab('due'), type: 'date', half: true, tab: 'when' },
    ...(isOn('tasks.timeblocks')
      ? [{ name: 'at', label: lab('at'), type: 'time', half: true, tab: 'when' } as FormFieldDef]
      : []),
    ...(isOn('tasks.repeats')
      ? [
          {
            name: 'repeat',
            label: lab('repeat'),
            hint: hint('repeat'),
            type: 'custom',
            tab: 'when',
            filled: (v: any) => !!v && v.every !== 'none', // eslint-disable-line @typescript-eslint/no-explicit-any
            render: ({ value, set }) => <RepeatEditor value={value} onChange={set} idPrefix="tf" />,
          } as FormFieldDef,
        ]
      : []),
    {
      name: 'deferUntil',
      label: lab('defer_until'),
      hint: hint('defer_until'),
      type: 'date',
      tab: 'when',
      showIf: { '!': { var: 'someday' } },
    },
    { name: 'someday', label: lab('someday'), type: 'checkbox', tab: 'when' },
    { name: 'waiting_who', label: lab('waiting_who'), type: 'text', tab: 'when' },
    { name: 'waiting_since', label: lab('waiting_since'), type: 'date', half: true, tab: 'when' },
    { name: 'waiting_chase', label: lab('waiting_chase'), type: 'date', half: true, tab: 'when' },
    { name: 'est', label: lab('est'), hint: hint('est'), type: 'number', min: 0, half: true, tab: 'effort' },
    { name: 'actual', label: lab('actual'), hint: hint('actual'), type: 'number', min: 0, half: true, tab: 'effort' },
    {
      name: 'energy',
      label: lab('energy'),
      type: 'custom',
      tab: 'effort',
      render: ({ value, set }) => (
        <ChipSet
          label={lab('energy')}
          options={Object.entries(text('forms.task.energies') as Record<string, string>).map(([v, l]) => ({
            value: v,
            label: l,
            icon: focusIcon(v),
          }))}
          value={value}
          kind="focus"
          fk="tf-energy"
          onChange={set}
        />
      ),
    },
    {
      name: 'contexts',
      label: lab('contexts'),
      type: 'custom',
      tab: 'effort',
      render: ({ value, set }) => (
        <ChipSet
          label={lab('contexts')}
          options={metaOptions(meta.contexts, all.contexts, base.contexts, contextIcon)}
          value={value}
          multi
          kind="place"
          fk="tf-contexts"
          onChange={set}
        />
      ),
    },
    {
      name: 'places',
      label: lab('places'),
      type: 'custom',
      tab: 'effort',
      render: ({ value, set }) => (
        <ChipSet
          label={lab('places')}
          options={metaOptions(meta.places, all.places, base.places, placeIcon)}
          value={value}
          multi
          kind="place"
          fk="tf-places"
          onChange={set}
        />
      ),
    },
    ...(isOn('tasks.dependencies')
      ? [
          {
            name: 'blockedBy',
            label: lab('blocked_by'),
            hint: hint('blocked_by'),
            type: 'custom',
            tab: 'links',
            filled: (v: any[]) => v?.length > 0, // eslint-disable-line @typescript-eslint/no-explicit-any
            render: ({ value, set }) => <BlockedEditor value={value} selfId={item?.id || ''} onChange={set} />,
          } as FormFieldDef,
        ]
      : []),
    {
      name: 'project',
      label: lab('project'),
      type: 'custom',
      tab: 'links',
      render: ({ id, value, set, values: v, patch }) => (
        <ProjectField
          id={id}
          value={value}
          onChange={set}
          add={v.addProject !== false}
          onAdd={(on) => patch({ addProject: on })}
        />
      ),
    },
    ...customFormFields(taskDefs()),
    { name: 'notes', label: lab('notes'), hint: hint('notes'), type: 'textarea', rows: 6, tab: 'notes' },
  ];

  const tabs = Object.entries(text('forms.task.tabs') as Record<string, string>)
    .filter(([key]) => fields.some((f) => f.tab === key))
    .map(([key, label]) => ({ key, label, icon: TAB_ICONS[key] }));

  const submit = async (shown: FormValues) => {
    const out = formOutput(fields, base, shown);
    const custom = { ...(base.custom || {}), ...readCustom(out) };
    const { waiting_who: who, waiting_since: since, waiting_chase: chase, addProject: _skip, ...rest } = out;
    void _skip;
    const name = String(who || '').trim();
    const waiting = name || chase ? { who: name, since: since || today(), chase: chase || '' } : null;
    const data: Record<string, any> = { // eslint-disable-line @typescript-eslint/no-explicit-any
      ...rest,
      waiting,
      custom,
      title: String(rest.title || '').trim(),
      project: String(rest.project || '').trim(),
      est: Number(rest.est) || 0,
      actual: Number(rest.actual) || 0,
      subtasks: (rest.subtasks || [])
        .map((s: any) => ({ ...s, title: String(s.title || '').trim() })) // eslint-disable-line @typescript-eslint/no-explicit-any
        .filter((s: any) => s.title), // eslint-disable-line @typescript-eslint/no-explicit-any
    };
    if (data.repeat && data.repeat.every !== 'none' && !data.due) data.due = today();
    if (data.project && values.addProject !== false && !meta.projects.includes(data.project)) {
      await saveMeta({ ...meta, projects: [...meta.projects, data.project] });
    }
    await saveTask(item?.id || uid(), data);
    notify(t('forms.saved'), { kind: 'done' });
    onSaved?.();
    onClose();
  };

  return (
    <Popover open wide form title={t(item ? 'forms.task.heading_edit' : 'forms.task.heading_add')} anchorRef={anchorRef} onClose={onClose}>
      <Form
        fields={fields}
        values={values}
        onChange={setValues}
        onSubmit={submit}
        onCancel={onClose}
        onDelete={
          item
            ? async () => {
                await store.remove(item.id);
                notify(t('forms.deleted'));
                onClose();
              }
            : undefined
        }
        tabs={tabs}
        fk="task-form"
        idPrefix="tf"
      />
    </Popover>
  );
}
