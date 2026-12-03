// The appointment add and edit form, with the length, the reminder switch and a line saying when you will be told.
import { useState, type RefObject } from 'react';
import { today, uid } from '/js/core.js';
import * as store from '/js/store.js';
import { Form, Popover, notify, type FormFieldDef, type FormValues } from '../ui';
import { customFormFields } from '../tasks/fields';
import { customValuesOf, defsOf, readCustom } from '../tasks/custom';
import { t } from '../xo/text';
import { toldText } from './model';

/** Prep and travel minutes for a new court date. */
const COURT_PRESET = 45;

/** Props for AppointmentForm. */
export interface AppointmentFormProps {
  item?: store.Item | null;
  preset?: Record<string, unknown>;
  /** Called after the appointment is saved, before the form closes. */
  onSaved?: () => void;
  anchorRef?: RefObject<HTMLElement | null>;
  onClose: () => void;
}

/** Add or edit popover for one appointment. */
export function AppointmentForm({ item, preset, onSaved, anchorRef, onClose }: AppointmentFormProps) {
  const court = !item && !!preset?.court;
  const base: FormValues = item?.data || {
    date: today(),
    time: '',
    travel: court ? COURT_PRESET : 30,
    prep: court ? COURT_PRESET : 30,
    mins: 60,
    remind: true,
    court: false,
    ...preset,
  };
  const [values, setValues] = useState<FormValues>(() => ({
    ...base,
    mins: typeof base.mins === 'number' ? base.mins : 60,
    remind: base.remind !== false,
    ...customValuesOf('appointment', base.custom),
  }));
  const lab = (name: string) => t(`forms.appointment.labels.${name}`);
  const hint = (name: string) => t(`forms.appointment.hints.${name}`);

  const fields: FormFieldDef[] = [
    { name: 'title', label: lab('title'), type: 'text', required: true },
    { name: 'date', label: lab('date'), type: 'date', half: true, required: true },
    { name: 'time', label: lab('time'), type: 'time', half: true, required: true },
    { name: 'mins', label: t('forms.appointment.r.labels.mins'), type: 'number', half: true, min: 5, max: 720, step: 5 },
    { name: 'where', label: lab('where'), type: 'text', half: true },
    { name: 'travel', label: lab('travel'), type: 'number', half: true, min: 0 },
    { name: 'prep', label: lab('prep'), hint: hint('prep'), type: 'number', half: true, min: 0 },
    {
      name: 'remind',
      label: t('forms.appointment.r.labels.remind'),
      hint: t('forms.appointment.r.hints.remind'),
      type: 'checkbox',
    },
    {
      name: 'told',
      label: t('forms.appointment.r.reminders'),
      type: 'custom',
      render: ({ values: v }) => (
        <p className="note" data-fk="appt-told" aria-live="polite">
          {toldText(v)}
        </p>
      ),
    },
    { name: 'notes', label: lab('notes'), type: 'textarea', rows: 3 },
    { name: 'court', label: lab('court'), hint: hint('court'), type: 'checkbox' },
    ...customFormFields(defsOf('appointment')),
  ];

  const submit = async (shown: FormValues) => {
    const out: FormValues = { ...(item?.data || {}), ...shown };
    delete out.told;
    const custom = { ...(item?.data?.custom || {}), ...readCustom(out) };
    const data: FormValues = {
      ...out,
      custom,
      title: String(out.title || '').trim(),
      where: String(out.where || '').trim(),
      travel: Math.max(0, Number(out.travel) || 0),
      prep: Math.max(0, Number(out.prep) || 0),
      mins: Math.max(5, Math.min(720, Math.round(Number(out.mins) || 60))),
      remind: out.remind !== false,
      court: !!out.court,
    };
    await store.save('appointment', item?.id || uid(), data, { day: data.date });
    notify(t('forms.saved'), { kind: 'done' });
    onSaved?.();
    onClose();
  };

  const heading = item ? 'heading_edit' : court ? 'heading_court' : 'heading_add';
  return (
    <Popover open wide form title={t(`forms.appointment.${heading}`)} anchorRef={anchorRef} onClose={onClose}>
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
        fk="appt-form"
        idPrefix="af"
      />
    </Popover>
  );
}
