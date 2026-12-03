import { useEffect, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import jsonLogic from 'json-logic-js';
import { t } from '../xo/text';
import { Button } from './Button';
import { Checkbox } from './Checkbox';
import { Field } from './Field';
import { Icon } from './Icon';
import { Input } from './Input';
import { Select, type SelectOption } from './Select';
import { StackGroup, type StackOption } from './Stack';
import { Textarea } from './Textarea';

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
  type: 'text' | 'time' | 'number' | 'date' | 'textarea' | 'select' | 'checkbox' | 'stack' | 'custom';
  options?: SelectOption[];
  stack?: StackOption[];
  min?: number;
  max?: number;
  step?: number;
  required?: boolean;
  half?: boolean;
  /** JsonLogic over the form's current values; the field shows when it is truthy. */
  showIf?: ShowIf;
  /** The key of the tab that holds this field; the first tab when missing or unknown. */
  tab?: string;
  /** Rows of a textarea field (default 4). */
  rows?: number;
  /** True when the value counts as filled, for the dot on the tab. */
  filled?: (v: any) => boolean; // eslint-disable-line @typescript-eslint/no-explicit-any
  /** Draws a custom field; `set` writes this field, `patch` writes several. */
  render?: (c: {
    id: string;
    value: any; // eslint-disable-line @typescript-eslint/no-explicit-any
    set: (v: any) => void; // eslint-disable-line @typescript-eslint/no-explicit-any
    values: FormValues;
    patch: (p: FormValues) => void;
  }) => ReactNode;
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
  /** Tabs, drawn with the current app's tab markup; fields name theirs with `tab`. */
  tabs?: { key: string; label: string; icon?: string }[];
}

const isEmpty = (v: unknown) => v === undefined || v === null || v === '' || v === false || (Array.isArray(v) && v.length === 0);

/** Add or edit form with show-if fields, matching openForm() markup in util.js. */
export function Form({ fields, values, onChange, onSubmit, onCancel, onDelete, saveLabel, note, fk, idPrefix, tabs }: FormProps) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [armed, setArmed] = useState(false);
  const [tab, setTab] = useState(tabs?.[0]?.key ?? '');
  const [focusId, setFocusId] = useState('');
  const pre = idPrefix ?? 'f';
  const tabKeys = (tabs ?? []).map((x) => x.key);
  const tabOf = (f: FormFieldDef) => (f.tab && tabKeys.includes(f.tab) ? f.tab : tabKeys[0]);

  useEffect(() => {
    if (!focusId) return;
    document.getElementById(focusId)?.focus();
    setFocusId('');
  }, [focusId]);
  const shown = fields.filter((f) => fieldShown(f, values));
  const set = (name: string, v: unknown) => onChange({ ...values, [name]: v });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const missing = shown.find((f) => f.required && f.type !== 'checkbox' && isEmpty(values[f.name]));
    if (missing) {
      setError(t('forms.required', { name: missing.label }));
      if (tabs) setTab(tabOf(missing));
      setFocusId(`${pre}-${missing.name}`);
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
    if (f.type === 'custom') {
      return (
        <fieldset key={f.name} className={f.half ? 'field half' : 'field'} data-field={f.name}>
          <legend>{f.label}</legend>
          {f.render?.({ id, value: v, set: (nv) => set(f.name, nv), values, patch: (p) => onChange({ ...values, ...p }) })}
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
        {f.type === 'textarea' ? (
          <Textarea id={id} rows={f.rows ?? 4} value={v ?? ''} onChange={(e) => set(f.name, e.target.value)} />
        ) : f.type === 'select' ? (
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

  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = tabKeys.indexOf(tab);
    let to = -1;
    if (e.key === 'ArrowRight') to = (at + 1) % tabKeys.length;
    else if (e.key === 'ArrowLeft') to = (at - 1 + tabKeys.length) % tabKeys.length;
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = tabKeys.length - 1;
    if (to < 0) return;
    e.preventDefault();
    setTab(tabKeys[to]);
    setFocusId(`${pre}-tab-${tabKeys[to]}`);
  };

  const body = tabs ? (
    <>
      <div className="form-tabs" role="tablist" onKeyDown={onTabKey}>
        {tabs.map((x) => {
          const on = x.key === tab;
          const dot = shown.some((f) => {
            if (tabOf(f) !== x.key) return false;
            const val = values[f.name];
            return f.filled ? f.filled(val) : Array.isArray(val) ? val.length > 0 : !!val;
          });
          return (
            <button
              key={x.key}
              type="button"
              role="tab"
              id={`${pre}-tab-${x.key}`}
              className="form-tab"
              data-tab={x.key}
              aria-selected={on}
              aria-controls={`${pre}-panel-${x.key}`}
              tabIndex={on ? 0 : -1}
              onClick={() => setTab(x.key)}
            >
              {x.icon ? <Icon value={x.icon} /> : null}
              <span className="form-tab-word">{x.label}</span>
              {dot ? <span className="tab-dot" aria-hidden="true" /> : null}
              {dot ? <span className="form-tab-vh">{t('forms.tab_filled')}</span> : null}
            </button>
          );
        })}
      </div>
      <div className="form-panels">
        {tabs.map((x) => (
          <div
            key={x.key}
            className="fields form-panel"
            role="tabpanel"
            id={`${pre}-panel-${x.key}`}
            aria-labelledby={`${pre}-tab-${x.key}`}
            hidden={x.key !== tab}
          >
            {shown.filter((f) => tabOf(f) === x.key).map(row)}
          </div>
        ))}
      </div>
    </>
  ) : (
    <div className="fields">{shown.map(row)}</div>
  );

  return (
    <form className="form" data-fk={fk} noValidate onSubmit={submit}>
      {note ? <p className="note">{note}</p> : null}
      {body}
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
