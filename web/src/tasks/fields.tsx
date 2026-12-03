// Controls for the task form, ported from static/js/taskfields.js and customfields.js.
import { useEffect, useRef, useState } from 'react';
import { uid } from '/js/core.js';
import { wouldCycle } from '/js/tasks.js';
import { Button, Checkbox, Chip, Field, IconButton, Input, Select, TickBox, type FormFieldDef } from '../ui';
import { t, text } from '../xo/text';
import { allTasks, taskMeta } from './actions';
import type { FieldDef } from './custom';

/** The coloured dot for a priority, with its words for a screen reader. */
export function PrioDot({ p }: { p?: string }) {
  const key = p === 'high' || p === 'low' ? p : 'normal';
  return (
    <span className="prio-dot" data-prio={key}>
      <span className="xo-sr">{t(`lists.tasks.priority_sr.${key}`)}</span>
    </span>
  );
}

/** One choice a ChipSet offers. */
export interface ChipOption {
  value: string;
  label: string;
  icon?: string;
}

/** A row of choice chips. A single set gives one value, a multi set gives an array. */
export function ChipSet({
  label,
  options,
  value,
  multi = false,
  kind = 'other',
  fk,
  onChange,
}: {
  label: string;
  options: ChipOption[];
  value: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  multi?: boolean;
  kind?: string;
  fk: string;
  onChange: (v: any) => void; // eslint-disable-line @typescript-eslint/no-explicit-any
}) {
  const chosen: string[] = multi ? (Array.isArray(value) ? value : []) : [];
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map((o) => {
        const on = multi ? chosen.includes(o.value) : value === o.value;
        return (
          <Chip
            key={o.value}
            kind={kind}
            icon={o.icon}
            pressed={on}
            data-fk={`${fk}:${o.value}`}
            onClick={() =>
              onChange(multi ? (on ? chosen.filter((x) => x !== o.value) : [...chosen, o.value]) : o.value)
            }
          >
            {o.label}
          </Chip>
        );
      })}
    </div>
  );
}

interface Sub {
  id: string;
  title: string;
  done: boolean;
}

/** The subtask rows: a tick, a title and a remove button, with an add button below. */
export function SubtaskEditor({ value, onChange }: { value: Sub[]; onChange: (v: Sub[]) => void }) {
  const rows = Array.isArray(value) ? value : [];
  const box = useRef<HTMLDivElement>(null);
  const [focusLast, setFocusLast] = useState(false);
  useEffect(() => {
    if (!focusLast) return;
    const inputs = box.current?.querySelectorAll<HTMLInputElement>('[data-fk="tf-subtask-title"]');
    inputs?.[inputs.length - 1]?.focus();
    setFocusLast(false);
  }, [focusLast]);
  const change = (id: string, patch: Partial<Sub>) => onChange(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  return (
    <div ref={box}>
      {rows.map((r) => (
        <div key={r.id} className="tw:flex tw:items-center tw:gap-2 tw:mt-2">
          <TickBox label={t('forms.task.labels.subtasks')} checked={!!r.done} onChange={(done) => change(r.id, { done })} />
          <Input
            type="text"
            value={r.title}
            placeholder={t('forms.task.subtask_placeholder')}
            aria-label={t('forms.task.subtask_placeholder')}
            data-fk="tf-subtask-title"
            autoComplete="off"
            onChange={(e) => change(r.id, { title: e.target.value })}
          />
          <IconButton
            icon="tabler/cancel"
            label={t('forms.task.subtask_remove', { title: r.title })}
            onClick={() => onChange(rows.filter((x) => x.id !== r.id))}
          />
        </div>
      ))}
      <Button
        className="small tw:mt-2"
        data-fk="tf-subtask-add"
        onClick={() => {
          onChange([...rows, { id: uid(), title: '', done: false }]);
          setFocusLast(true);
        }}
      >
        {t('forms.task.subtask_add')}
      </Button>
    </div>
  );
}

/** The tasks this one waits on: the chosen ones with a remove button, and a picker to add another. */
export function BlockedEditor({
  value,
  selfId,
  onChange,
}: {
  value: string[];
  selfId: string;
  onChange: (v: string[]) => void;
}) {
  const [pick, setPick] = useState('');
  const chosen = Array.isArray(value) ? value : [];
  const all = allTasks();
  const byId = new Map(all.map((i) => [i.id, i.data]));
  const known = chosen.filter((id) => byId.has(id));
  const options = all.filter(
    (i) =>
      i.data.status !== 'done' &&
      !i.data.archived &&
      i.id !== selfId &&
      !chosen.includes(i.id) &&
      !wouldCycle(byId, selfId, i.id),
  );
  return (
    <div className="blocked">
      {known.length ? (
        <ul className="tw:m-0 tw:p-0 tw:list-none">
          {known.map((id) => (
            <li key={id} className="tw:flex tw:items-center tw:gap-2 tw:mt-1">
              <span>{byId.get(id).title}</span>
              <IconButton
                icon="tabler/cancel"
                label={t('forms.task.blocked_remove', { title: byId.get(id).title })}
                className="small"
                onClick={() => onChange(known.filter((x) => x !== id))}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="note">{t('forms.task.blocked_none')}</p>
      )}
      <div className="tw:flex tw:items-center tw:gap-2 tw:mt-2">
        <Select
          aria-label={t('forms.task.labels.blocked_by')}
          options={[['', t('forms.task.blocked_choose')], ...options.map((i): [string, string] => [i.id, i.data.title])]}
          value={pick}
          onChange={(e) => setPick(e.target.value)}
        />
        <Button
          className="small"
          onClick={() => {
            if (!pick) return;
            onChange([...known, pick]);
            setPick('');
          }}
        >
          {t('forms.task.blocked_add')}
        </Button>
      </div>
    </div>
  );
}

/** How a task repeats: { every, n, weekday, nth }. */
export interface Repeat {
  every: string;
  n: number;
  weekday: number;
  nth: number;
}

/** The repeat controls; the extra fields show for the kinds that need them. */
export function RepeatEditor({
  value,
  onChange,
  idPrefix,
}: {
  value: Partial<Repeat>;
  onChange: (v: Repeat) => void;
  idPrefix: string;
}) {
  const r = { every: 'none', n: 1, weekday: 1, nth: 1, ...(value || {}) };
  const emit = (patch: Record<string, unknown>) => {
    const m = { ...r, ...patch };
    onChange({
      every: String(m.every),
      n: Math.max(1, Math.round(Number(m.n) || 1)),
      weekday: Number(m.weekday),
      nth: Number(m.nth),
    });
  };
  const opts = (key: string): [string, string][] => Object.entries(text(key) as Record<string, string>);
  return (
    <div className="repeat">
      <Select
        id={`${idPrefix}-repeat-every`}
        aria-label={t('forms.task.labels.repeat')}
        options={opts('forms.task.repeats')}
        value={r.every}
        onChange={(e) => emit({ every: e.target.value })}
      />
      {r.every === 'after' || r.every === 'week' ? (
        <Field label={t('forms.task.labels.repeat_n')} htmlFor={`${idPrefix}-repeat-n`}>
          <Input
            id={`${idPrefix}-repeat-n`}
            type="number"
            min={1}
            inputMode="numeric"
            value={r.n}
            onChange={(e) => emit({ n: e.target.value })}
          />
        </Field>
      ) : null}
      {r.every === 'month_nth' || r.every === 'quarter_nth' ? (
        <>
          <Field label={t('forms.task.labels.repeat_nth')} htmlFor={`${idPrefix}-repeat-nth`} half>
            <Select
              id={`${idPrefix}-repeat-nth`}
              options={opts('forms.task.nths')}
              value={String(r.nth)}
              onChange={(e) => emit({ nth: e.target.value })}
            />
          </Field>
          <Field label={t('forms.task.labels.repeat_weekday')} htmlFor={`${idPrefix}-repeat-weekday`} half>
            <Select
              id={`${idPrefix}-repeat-weekday`}
              options={opts('forms.weekdays')}
              value={String(r.weekday)}
              onChange={(e) => emit({ weekday: e.target.value })}
            />
          </Field>
        </>
      ) : null}
    </div>
  );
}

/** The project box with the saved names as suggestions, and a tick to add a new name to the list. */
export function ProjectField({
  id,
  value,
  onChange,
  add,
  onAdd,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  add: boolean;
  onAdd: (on: boolean) => void;
}) {
  const names = [...new Set([...taskMeta().projects, ...allTasks().map((i) => String(i.data.project || ''))].filter(Boolean))].sort(
    (a, b) => a.localeCompare(b),
  );
  const name = String(value || '').trim();
  return (
    <>
      <Input
        id={id}
        list={`${id}-list`}
        placeholder={t('forms.task.placeholders.project')}
        autoComplete="off"
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
      />
      <datalist id={`${id}-list`}>
        {names.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      {name && !taskMeta().projects.includes(name) ? (
        <Field check label={t('forms.task.r.add_project', { name })}>
          <Checkbox data-fk="tf-add-project" checked={add} onChange={(e) => onAdd(e.target.checked)} />
        </Field>
      ) : null}
    </>
  );
}

/** The form fields for the owner's custom task fields, named cf_<id>. */
export function customFormFields(defs: FieldDef[]): FormFieldDef[] {
  return defs.map((def): FormFieldDef => {
    const base = { name: `cf_${def.id}`, label: def.name, tab: 'links' };
    switch (def.type) {
      case 'long':
        return { ...base, type: 'textarea', rows: 3 };
      case 'number':
        return { ...base, type: 'number', half: true };
      case 'date':
        return { ...base, type: 'date', half: true };
      case 'yesno':
        return { ...base, type: 'checkbox' };
      case 'choice':
        return {
          ...base,
          type: 'select',
          options: [['', t('fields.none')], ...(def.options ?? []).map((o): [string, string] => [o, o])],
        };
      case 'choices':
        return {
          ...base,
          type: 'custom',
          render: ({ value, set }) => (
            <ChipSet
              label={def.name}
              options={(def.options ?? []).map((o) => ({ value: o, label: o }))}
              value={value}
              multi
              fk={`tf-cf-${def.id}`}
              onChange={set}
            />
          ),
        };
      default:
        return { ...base, type: 'text' };
    }
  });
}
