import { useState } from 'react';
import { t } from '../xo/text';
import { Checkbox, Field, Input, OptionCards, SearchBox, Segmented, Select, Textarea, TickBox, Toggle } from '../ui';

/** Gallery section for fields, selects, switches, tick boxes, segmented and option cards. */
export function FieldsSection() {
  const [toggleOn, setToggleOn] = useState(false);
  const [tickOn, setTickOn] = useState(true);
  const [seg, setSeg] = useState('day');
  const [opt, setOpt] = useState('day');
  const [query, setQuery] = useState('abc');

  return (
    <section className="gal-sec" data-gal="fields">
      <h2>{t('gallery.sections.fields')}</h2>
      <div className="gal-row">
        <div data-gal-example="input">
          <Input id="gal-in" defaultValue="" placeholder={t('appearance.preview.samples.name')} />
        </div>
        <div data-gal-example="textarea">
          <Textarea id="gal-ta" rows={2} placeholder={t('appearance.preview.samples.notes')} />
        </div>
        <div data-gal-example="select">
          <Select
            aria-label={t('appearance.preview.samples.select_label')}
            defaultValue="morning"
            options={[
              ['morning', t('appearance.preview.samples.morning')],
              ['afternoon', t('appearance.preview.samples.afternoon')],
              ['evening', t('appearance.preview.samples.evening')],
            ]}
          />
        </div>
        <div data-gal-example="checkbox">
          <Checkbox aria-label={t('appearance.preview.samples.check')} />
        </div>
        <div data-gal-example="field">
          <Field label={t('appearance.preview.samples.name')} htmlFor="gal-field-in">
            <Input id="gal-field-in" />
          </Field>
        </div>
        <div data-gal-example="toggle">
          <Toggle label={t('appearance.preview.samples.toggle')} checked={toggleOn} onChange={setToggleOn} />
        </div>
        <div data-gal-example="tickbox">
          <TickBox label={t('appearance.preview.samples.tick')} checked={tickOn} onChange={setTickOn} />
        </div>
        <div data-gal-example="segmented">
          <Segmented
            label={t('appearance.preview.samples.seg_label')}
            value={seg}
            onChange={setSeg}
            options={[
              ['day', t('appearance.preview.samples.day')],
              ['week', t('appearance.preview.samples.week')],
              ['month', t('appearance.preview.samples.month')],
            ]}
          />
        </div>
        <div data-gal-example="option-cards">
          <OptionCards
            label={t('appearance.preview.samples.seg_label')}
            value={opt}
            onChange={setOpt}
            cards={[
              { value: 'day', title: t('appearance.preview.samples.day') },
              { value: 'week', title: t('appearance.preview.samples.week') },
            ]}
          />
        </div>
        <div data-gal-example="search-box">
          <SearchBox
            label={t('appearance.preview.samples.search')}
            placeholder={t('appearance.preview.samples.search')}
            value={query}
            onInput={setQuery}
          />
        </div>
      </div>
    </section>
  );
}
