import { ChipSet } from '../tasks/fields';
import { defsOf } from '../tasks/custom';
import { Checkbox, Field, Input, Select, Textarea } from '../ui';
import { t } from '../xo/text';

/** Inputs for every custom field of a kind; null when the kind has none. */
export function CustomFields({
  kind,
  value,
  onChange,
  idPrefix,
}: {
  kind: string;
  value: Record<string, unknown> | undefined;
  onChange: (next: Record<string, unknown>) => void;
  idPrefix: string;
}) {
  const defs = defsOf(kind);
  if (!defs.length) return null;
  const set = (id: string, v: unknown) => onChange({ ...value, [id]: v });
  return (
    <div className="fields custom-fields">
      {defs.map((def) => {
        const id = `${idPrefix}-cf-${def.id}`;
        const v = value?.[def.id];
        switch (def.type) {
          case 'long':
            return (
              <Field key={def.id} label={def.name} htmlFor={id}>
                <Textarea id={id} rows={3} value={String(v ?? '')} onChange={(e) => set(def.id, e.target.value)} />
              </Field>
            );
          case 'number':
            return (
              <Field key={def.id} label={def.name} htmlFor={id} half>
                <Input id={id} type="number" value={String(v ?? '')} onChange={(e) => set(def.id, e.target.value)} />
              </Field>
            );
          case 'date':
            return (
              <Field key={def.id} label={def.name} htmlFor={id} half>
                <Input id={id} type="date" value={String(v ?? '')} onChange={(e) => set(def.id, e.target.value)} />
              </Field>
            );
          case 'choice':
            return (
              <Field key={def.id} label={def.name} htmlFor={id}>
                <Select
                  id={id}
                  value={String(v ?? '')}
                  options={[['', t('fields.none')], ...(def.options ?? []).map((o): [string, string] => [o, o])]}
                  onChange={(e) => set(def.id, e.target.value)}
                />
              </Field>
            );
          case 'choices':
            return (
              <Field key={def.id} label={def.name} htmlFor={id}>
                <ChipSet
                  label={def.name}
                  options={(def.options ?? []).map((o) => ({ value: o, label: o }))}
                  value={v}
                  multi
                  fk={`${idPrefix}-cf-${def.id}`}
                  onChange={(next) => set(def.id, next)}
                />
              </Field>
            );
          case 'yesno':
            return (
              <Field key={def.id} label={def.name} check>
                <Checkbox id={id} checked={v === true} onChange={(e) => set(def.id, e.target.checked)} />
              </Field>
            );
          default:
            return (
              <Field key={def.id} label={def.name} htmlFor={id}>
                <Input id={id} type="text" value={String(v ?? '')} onChange={(e) => set(def.id, e.target.value)} />
              </Field>
            );
        }
      })}
    </div>
  );
}
