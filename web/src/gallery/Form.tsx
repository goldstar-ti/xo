import { useState } from 'react';
import { t } from '../xo/text';
import { Form, formOutput, type FormFieldDef, type FormValues } from '../ui';

/** Gallery section for Form with a show-if field. */
export function FormSection() {
  const [values, setValues] = useState<FormValues>({ name: '', kind: 'plain', time: '' });
  const [saved, setSaved] = useState('');

  const fields: FormFieldDef[] = [
    { name: 'name', label: t('gallery.samples.form_name'), type: 'text' },
    {
      name: 'kind',
      label: t('gallery.samples.form_kind'),
      type: 'stack',
      stack: [
        { value: 'plain', label: t('gallery.samples.form_plain'), icon: 'tabler/minus' },
        { value: 'timed', label: t('gallery.samples.form_timed'), icon: 'tabler/clock' },
      ],
    },
    {
      name: 'time',
      label: t('gallery.samples.form_time'),
      type: 'time',
      showIf: { '==': [{ var: 'kind' }, 'timed'] },
    },
  ];

  return (
    <section className="gal-sec" data-gal="form">
      <h2>{t('gallery.sections.form')}</h2>
      <div className="gal-row">
        <div data-gal-example="form-showif">
          <Form
            fields={fields}
            values={values}
            onChange={setValues}
            fk="gal-form"
            idPrefix="gf"
            onSubmit={(v) => setSaved(t('gallery.samples.form_saved', { value: JSON.stringify(formOutput(fields, {}, v)) }))}
          />
          {saved ? <p className="note" data-fk="gal-form-out">{saved}</p> : null}
        </div>
      </div>
    </section>
  );
}
