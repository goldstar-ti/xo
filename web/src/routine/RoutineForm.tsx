import { useState, type RefObject } from 'react';
import { uid } from '/js/core.js';
import * as store from '/js/store.js';
import { t } from '../xo/text';
import { Form, Popover, formOutput, type FormValues } from '../ui';
import { ROUTINE_DEFAULTS, routineFields } from './rules';

/** Props for RoutineForm. */
export interface RoutineFormProps {
  item?: store.Item | null;
  anchorRef?: RefObject<HTMLElement | null>;
  onClose: () => void;
}

/** Add or edit popover for one routine item, with fields that follow the chosen rule. */
export function RoutineForm({ item, anchorRef, onClose }: RoutineFormProps) {
  const [values, setValues] = useState<FormValues>(() => ({ ...ROUTINE_DEFAULTS, ...(item?.data || {}) }));
  const fields = routineFields(values);

  const submit = async (shownValues: FormValues) => {
    const out = formOutput(fields, item?.data || {}, shownValues);
    if (out.rule === 'limit') out.max = Math.min(99, Math.max(1, Math.round(Number(out.max) || 1)));
    await store.save('routine', item?.id || uid(), out);
    onClose();
  };

  return (
    <Popover open title={t(item ? 'forms.routine.heading_edit' : 'forms.routine.heading_add')} anchorRef={anchorRef} form onClose={onClose}>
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
                onClose();
              }
            : undefined
        }
        fk="routine-form"
        idPrefix="rf"
      />
    </Popover>
  );
}
