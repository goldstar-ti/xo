// The bill add and edit form.
import { useState, type RefObject } from 'react';
import { today, uid } from '/js/core.js';
import * as store from '/js/store.js';
import { Form, Popover, notify, type FormFieldDef, type FormValues } from '../ui';
import { customFormFields } from '../tasks/fields';
import { customValuesOf, defsOf, readCustom } from '../tasks/custom';
import { t, text } from '../xo/text';

/** Props for BillForm. */
export interface BillFormProps {
  item?: store.Item | null;
  anchorRef?: RefObject<HTMLElement | null>;
  onClose: () => void;
}

/** Add or edit popover for one bill. */
export function BillForm({ item, anchorRef, onClose }: BillFormProps) {
  const base: FormValues = item?.data || { due: today(), repeat: 'monthly' };
  const [values, setValues] = useState<FormValues>(() => ({ ...base, ...customValuesOf('bill', base.custom) }));
  const lab = (name: string) => t(`forms.bill.labels.${name}`);

  const fields: FormFieldDef[] = [
    { name: 'name', label: lab('name'), type: 'text', required: true },
    { name: 'amount', label: lab('amount'), type: 'number', half: true, min: 0, step: 0.01 },
    { name: 'due', label: lab('due'), type: 'date', half: true, required: true },
    {
      name: 'repeat',
      label: lab('repeat'),
      type: 'select',
      options: Object.entries(text('forms.bill.repeats') as Record<string, string>),
    },
    { name: 'autopay', label: lab('autopay'), hint: t('forms.bill.hints.autopay'), type: 'checkbox' },
    { name: 'notes', label: lab('notes'), type: 'textarea', rows: 2 },
    ...customFormFields(defsOf('bill')),
  ];

  const submit = async (shown: FormValues) => {
    const out: FormValues = { ...(item?.data || {}), ...shown };
    const custom = { ...(item?.data?.custom || {}), ...readCustom(out) };
    await store.save('bill', item?.id || uid(), {
      ...out,
      custom,
      name: String(out.name || '').trim(),
      amount: Number(out.amount) || 0,
      autopay: !!out.autopay,
      finished: false,
    });
    notify(t('forms.saved'), { kind: 'done' });
    onClose();
  };

  return (
    <Popover
      open
      wide
      form
      title={t(item ? 'forms.bill.heading_edit' : 'forms.bill.heading_add')}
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
        fk="bill-form"
        idPrefix="bf"
      />
    </Popover>
  );
}
