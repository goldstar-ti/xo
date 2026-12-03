import { useState, type FormEvent } from 'react';
import jsonLogic from 'json-logic-js';
import { t } from '../xo/text';
import { Button } from './Button';
import { Checkbox } from './Checkbox';
import { Field } from './Field';
import { Input } from './Input';
import { Select, type SelectOption } from './Select';
import { StackGroup, type StackOption } from './Stack';

/** A JsonLogic rule evaluated over the form's current values. */
export type ShowIf = Record<string, unknown>;
/** The values of a form, keyed by field name. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type FormValues = Record<string, any>;

/** One field of a Form. */
export interface FormFieldDef {
  name: string;
  label: string;
  hint?: string;
  type: 'text' | 'time' | 'number' | 'select' | 'checkbox' | 'stack';
  options?: SelectOption[];
  stack?: StackOption[];
  min?: number;
  max?: number;
  step?: number;
  required?: boolean;
  half?: boolean;
  /** JsonLogic over the form's current values; the field shows when it is truthy. */
  showIf?: ShowIf;
}

/** True when the field shows for these values. */
export const fieldShown = (f: FormFieldDef, values: FormValues) =>
  !f.showIf || !!jsonLogic.apply(f.showIf, values);

/** The item to save: base, then values, with every hidden field's key removed. */
export function formOutput(fields: FormFieldDef[], base: FormValues, values: FormValues): FormValues {
  const out: FormValues = { ...base, ...values };
  for (const f of fields) if (!fieldShown(f, values)) delete out[f.name];
  return out;
}

/** Props for Form. */
export interface FormProps {
  fields: FormFieldDef[];
  values: FormValues;
  onChange: (next: FormValues) => void;
  onSubmit: (values: FormValues) => Promise<string | void> | string | void;
  onCancel?: () => void;
  onDelete?: () => Promise<void> | void;
  saveLabel?: string;
  note?: string;
  fk?: string;
  idPrefix?: string;
}

const isEmpty = (v: unknown) => v === undefined || v === null || v === '' || v === false;

/** Add or edit form with show-if fields, matching openForm() markup in util.js. */
export function Form({ fields, values, onChange, onSubmit, onCancel, onDelete, saveLabel, note, fk, idPrefix }: FormProps) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [armed, setArmed] = useState(false);
  const pre = idPrefix ?? 'f';
  const shown = fields.filter((f) => fieldShown(f, values));
  const set = (name: string, v: unknown) => onChange({ ...values, [name]: v });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const missing = shown.find((f) => f.required && f.type !== 'checkbox' && isEmpty(values[f.name]));
    if (missing) {
      setError(t('forms.required', { name: missing.label }));
      document.getElementById(`${pre}-${missing.name}`)?.focus();
      return;
    }
    setError('');
    setBusy(true);
    try {
      const out: FormValues = {};
      for (const f of shown) out[f.name] = values[f.name];
      const res = await onSubmit(out);
      if (typeof res === 'string' && res) setError(res);
    } catch (err) {
      setError((err as Error)?.message || t('common.not_saved'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!armed) {
      setArmed(true);
      return;
    }
    setBusy(true);
    try {
      await onDelete?.();
    } catch (err) {
      setError((err as Error)?.message || t('common.not_saved'));
      setArmed(false);
    } finally {
      setBusy(false);
    }
  };

  const row = (f: FormFieldDef) => {
    const id = `${pre}-${f.name}`;
    const v = values[f.name];
    if (f.type === 'stack') {
      return (
        <fieldset key={f.name} className="field" data-field={f.name}>
          <legend>{f.label}</legend>
          <StackGroup
            label={f.label}
            options={f.stack ?? []}
            value={v}
            size="sm"
            fk={`${fk}-${f.name}`}
            onChange={(nv) => set(f.name, nv)}
          />
          {f.hint ? <small>{f.hint}</small> : null}
        </fieldset>
      );
    }
    if (f.type === 'checkbox') {
      return (
        <Field key={f.name} label={f.label} hint={f.hint} half={f.half} check data-field={f.name}>
          <Checkbox id={id} checked={!!v} onChange={(e) => set(f.name, e.target.checked)} />
        </Field>
      );
    }
    return (
      <Field key={f.name} label={f.label} htmlFor={id} hint={f.hint} half={f.half} data-field={f.name}>
        {f.type === 'select' ? (
          <Select id={id} options={f.options ?? []} value={v ?? ''} required={f.required} onChange={(e) => set(f.name, e.target.value)} />
        ) : (
          <Input
            id={id}
            type={f.type}
            value={v ?? ''}
            required={f.required}
            min={f.min}
            max={f.max}
            step={f.step}
            inputMode={f.type === 'number' ? 'decimal' : undefined}
            autoComplete="off"
            onChange={(e) => set(f.name, f.type === 'number' && e.target.value !== '' ? Number(e.target.value) : e.target.value)}
          />
        )}
      </Field>
    );
  };

  return (
    <form className="form" data-fk={fk} noValidate onSubmit={submit}>
      {note ? <p className="note">{note}</p> : null}
      <div className="fields">{shown.map(row)}</div>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <div className="form-actions">
        {onDelete ? (
          <Button variant="danger" data-fk="form-delete" disabled={busy} onClick={remove}>
            {armed ? t('common.delete_confirm') : t('common.delete')}
          </Button>
        ) : null}
        {onCancel ? (
          <Button variant="ghost" data-fk="form-cancel" onClick={onCancel}>
            {t('common.cancel')}
          </Button>
        ) : null}
        <Button variant="primary" type="submit" data-fk="form-save" className="tw:ml-auto" disabled={busy}>
          {saveLabel ?? t('common.save')}
        </Button>
      </div>
    </form>
  );
}
