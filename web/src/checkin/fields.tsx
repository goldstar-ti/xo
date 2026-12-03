import type { ReactNode } from 'react';
import { useController, useFormContext } from 'react-hook-form';
import * as lookups from '/js/lookups.js';
import * as store from '/js/store.js';
import { MdEditor } from '../editor/MdEditor';
import { CustomFields } from '../lists/CustomFields';
import { Chip, TickBox } from '../ui';
import { t } from '../xo/text';
import { TONES } from './model';

/** One question: a heading, an optional hint and its answer. */
export function Question({
  q,
  label,
  hint,
  span = false,
  children,
}: {
  q: string;
  label: string;
  hint?: string;
  span?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={span ? 'question span' : 'question'} data-q={q}>
      <h2>{label}</h2>
      {hint ? <p className="hint">{hint}</p> : null}
      {children}
    </div>
  );
}

const asList = (v: unknown): string[] => (Array.isArray(v) ? (v as string[]) : v ? [String(v)] : []);

/** Chips for a list of choices, one or many, bound to a form field. */
export function ChipsField({
  name,
  options,
  multi = false,
  toneOf,
  label,
}: {
  name: string;
  options: string[];
  multi?: boolean;
  toneOf?: (opt: string) => 'good' | 'mid' | 'bad' | undefined;
  label: string;
}) {
  const { control } = useFormContext();
  const { field } = useController({ name, control });
  const list = asList(field.value);
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map((opt) => {
        const on = multi ? list.includes(opt) : field.value === opt;
        return (
          <Chip
            key={opt}
            pressed={on}
            tone={toneOf?.(opt)}
            data-fk={`ci-${name}:${opt}`}
            onClick={() => {
              if (multi) field.onChange(on ? list.filter((v) => v !== opt) : [...list, opt]);
              else field.onChange(on ? '' : opt);
            }}
          >
            {opt}
          </Chip>
        );
      })}
    </div>
  );
}

/** Tick boxes for choices that can all be true at once. */
export function ChecksField({ name, options, label }: { name: string; options: string[]; label: string }) {
  const { control } = useFormContext();
  const { field } = useController({ name, control });
  const list = asList(field.value);
  return (
    <div className="checks" role="group" aria-label={label}>
      {options.map((opt) => (
        <TickBox
          key={opt}
          showLabel
          label={opt}
          checked={list.includes(opt)}
          onChange={(on) => field.onChange(on ? [...list.filter((v) => v !== opt), opt] : list.filter((v) => v !== opt))}
        />
      ))}
    </div>
  );
}

/** Chips for an editable lookup list, under its group names when the list has groups and the setting is on. */
export function LookupField({
  listKey,
  name,
  multi = false,
  checks = false,
  label,
}: {
  listKey: string;
  name: string;
  multi?: boolean;
  checks?: boolean;
  label: string;
}) {
  const { control } = useFormContext();
  const { field } = useController({ name, control });
  const rows = lookups.rows(listKey);
  const groupOf = new Map(rows.map((r) => [r.text, r.group]));
  const toneOf = (opt: string) => TONES[groupOf.get(opt) || ''];
  const known = new Set(rows.map((r) => r.text));
  const extra = asList(field.value).filter((v) => v && !known.has(v));
  const set = (list: string[], aria: string): ReactNode =>
    checks ? (
      <ChecksField name={name} options={list} label={aria} />
    ) : (
      <ChipsField name={name} options={list} multi={multi} toneOf={toneOf} label={aria} />
    );
  if (!lookups.grouped(listKey)) return <>{set([...known, ...extra], label)}</>;
  const names = lookups.groupNames();
  const sets: [string, string[]][] = Object.entries(names).map(([g, gl]) => [
    gl,
    rows.filter((r) => r.group === g).map((r) => r.text),
  ]);
  const loose = rows.filter((r) => !(r.group in names)).map((r) => r.text);
  if (loose.length && sets.length) sets[sets.length - 1][1].push(...loose);
  if (extra.length) sets.push([t('checkin.earlier'), extra]);
  if (!store.settings().groupHeadings) return <>{set(sets.flatMap(([, list]) => list), label)}</>;
  return (
    <div className="chip-groups">
      {sets
        .filter(([, list]) => list.length)
        .map(([gl, list]) => (
          <div className="chip-group" key={gl}>
            <h3>{gl}</h3>
            {set(list, gl)}
          </div>
        ))}
    </div>
  );
}

/** A written answer in the Markdown editor, read once at mount. */
export function TextField({ name, label, rows = 3 }: { name: string; label: string; rows?: number }) {
  const { control } = useFormContext();
  const { field } = useController({ name, control });
  return (
    <MdEditor
      compact
      id={`ci-${name}`}
      fk={`ci-${name}`}
      label={label}
      rows={rows}
      value={String(field.value || '')}
      onChange={field.onChange}
    />
  );
}

/** The owner's custom fields for check-ins, bound to `custom`. */
export function CustomField() {
  const { control } = useFormContext();
  const { field } = useController({ name: 'custom', control });
  return <CustomFields kind="checkin" idPrefix="ci" value={field.value} onChange={field.onChange} />;
}
