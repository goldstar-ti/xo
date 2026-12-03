// The condition and record add and edit forms.
import { useState, type RefObject } from 'react';
import { today, uid } from '/js/core.js';
import * as store from '/js/store.js';
import { Form, Popover, notify, type FormFieldDef, type FormValues } from '../ui';
import { customValuesOf, defsOf, readCustom } from '../tasks/custom';
import { customFormFields } from '../tasks/fields';
import { t, text } from '../xo/text';

/** Props for ConditionForm and ReportForm. */
export interface DutyFormProps {
  item?: store.Item | null;
  anchorRef?: RefObject<HTMLElement | null>;
  onClose: () => void;
}

/** Add or edit popover for one condition. */
export function ConditionForm({ item, anchorRef, onClose }: DutyFormProps) {
  const base: FormValues = item?.data || { schedule: 'none', weekday: '1', time: '09:00' };
  const [values, setValues] = useState<FormValues>(() => ({ ...base, ...customValuesOf('obligation', base.custom) }));
  const lab = (name: string) => t(`forms.obligation.labels.${name}`);

  const fields: FormFieldDef[] = [
    { name: 'title', label: lab('title'), type: 'text', required: true },
    { name: 'detail', label: lab('detail'), type: 'textarea', rows: 3 },
    { name: 'contact', label: lab('contact'), type: 'text' },
    {
      name: 'schedule',
      label: lab('schedule'),
      type: 'select',
      options: Object.entries(text('forms.obligation.schedules') as Record<string, string>),
    },
    {
      name: 'weekday',
      label: lab('weekday'),
      type: 'select',
      half: true,
      options: Object.entries(text('forms.weekdays') as Record<string, string>),
      showIf: { '==': [{ var: 'schedule' }, 'weekly'] },
    },
    {
      name: 'time',
      label: lab('time'),
      type: 'time',
      half: true,
      showIf: { '!=': [{ var: 'schedule' }, 'none'] },
    },
    ...customFormFields(defsOf('obligation')),
  ];

  const submit = async (shown: FormValues) => {
    const out: FormValues = { ...(item?.data || {}), ...shown };
    const custom = { ...(item?.data?.custom || {}), ...readCustom(out) };
    await store.save('obligation', item?.id || uid(), { ...out, custom, title: String(out.title || '').trim() });
    notify(t('forms.saved'), { kind: 'done' });
    onClose();
  };

  return (
    <Popover
      open
      wide
      form
      title={t(item ? 'forms.obligation.heading_edit' : 'forms.obligation.heading_add')}
      anchorRef={anchorRef}
      onClose={onClose}
    >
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
        note={t('forms.obligation.note')}
        fk="condition-form"
        idPrefix="of"
      />
    </Popover>
  );
}

/** Add or edit popover for one line of the reporting record. */
export function ReportForm({ item, anchorRef, onClose }: DutyFormProps) {
  const base: FormValues = item?.data || { date: today() };
  const [values, setValues] = useState<FormValues>(() => ({ ...base, ...customValuesOf('report', base.custom) }));
  const lab = (name: string) => t(`forms.report.labels.${name}`);

  const fields: FormFieldDef[] = [
    { name: 'date', label: lab('date'), type: 'date', required: true },
    { name: 'what', label: lab('what'), type: 'textarea', required: true, rows: 3 },
    { name: 'who', label: lab('who'), type: 'text' },
    ...customFormFields(defsOf('report')),
  ];

  const submit = async (shown: FormValues) => {
    const out: FormValues = { ...(item?.data || {}), ...shown };
    const custom = { ...(item?.data?.custom || {}), ...readCustom(out) };
    await store.save('report', item?.id || uid(), { ...out, custom });
    notify(t('forms.saved'), { kind: 'done' });
    onClose();
  };

  return (
    <Popover
      open
      wide
      form
      title={t(item ? 'forms.report.heading_edit' : 'forms.report.heading_add')}
      anchorRef={anchorRef}
      onClose={onClose}
    >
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
        note={t('forms.report.note')}
        fk="report-form"
        idPrefix="rp"
      />
    </Popover>
  );
}
