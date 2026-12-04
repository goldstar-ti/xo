import { useState } from 'react';
import { t } from '../xo/text';
import { GalSection, Spec } from './Shell';
import { Chip, Form, formOutput, type FormFieldDef, type FormValues } from '../ui';

/** Gallery section for Form with a show-if field. */
export function FormSection() {
  const [values, setValues] = useState<FormValues>({ name: '', kind: 'plain', time: '' });
  const [saved, setSaved] = useState('');
  const [tv, setTv] = useState<FormValues>({ name: '', where: '', date: '', notes: '' });
  const [tabSaved, setTabSaved] = useState('');

  const tabFields: FormFieldDef[] = [
    { name: 'name', label: t('gallery.samples.form_name'), type: 'text', required: true, tab: 'one' },
    {
      name: 'where',
      label: t('gallery.samples.where'),
      type: 'custom',
      tab: 'one',
      render: ({ value, set }) => (
        <>
          {(['home', 'out'] as const).map((k) => (
            <Chip key={k} type="button" pressed={value === k} data-fk={`gt-where:${k}`} onClick={() => set(k)}>
              {t(`gallery.samples.${k}`)}
            </Chip>
          ))}
        </>
      ),
    },
    { name: 'date', label: t('gallery.samples.form_date'), type: 'date', tab: 'two' },
    { name: 'notes', label: t('gallery.samples.form_notes'), type: 'textarea', tab: 'two' },
  ];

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
    <GalSection id="form" icon="tabler/checklist">
      <Spec name="form_showif" wide>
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
      </Spec>
      <Spec name="form_tabs" wide>
        <div data-gal-example="form-tabs">
          <Form
            fields={tabFields}
            values={tv}
            onChange={setTv}
            fk="gal-tabs"
            idPrefix="gt"
            tabs={[
              { key: 'one', label: t('gallery.samples.form_tab_one'), icon: 'tabler/pencil' },
              { key: 'two', label: t('gallery.samples.form_tab_two'), icon: 'tabler/calendar' },
            ]}
            onSubmit={(v) => setTabSaved(t('gallery.samples.form_saved', { value: JSON.stringify(formOutput(tabFields, {}, v)) }))}
          />
          {tabSaved ? <p className="note" data-fk="gal-tabs-out">{tabSaved}</p> : null}
        </div>
      </Spec>
    </GalSection>
  );
}
