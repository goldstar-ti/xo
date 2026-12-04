// The Lists section of Settings: pick a list, then edit its rows in place.
import { useState } from 'react';
import * as lkp from '/js/lkp.js';
import { t } from '../xo/text';
import { Field, Select } from '../ui';
import { LkpEditor } from './LkpEditor';
import { SwitchRow, useSettings } from './useSettings';

/** Lists: the owner's editable lists, and whether the check-ins show group names. */
export function Lists() {
  const { s, save } = useSettings();
  const [name, setName] = useState<string>(lkp.LKP[0].name);
  return (
    <section>
      <h2>{t('settings.lookups.heading')}</h2>
      <p className="hint">{t('settings.lookups.hint')}</p>
      <Field label={t('settings.lookups.list')} htmlFor="s-lookup" half>
        <Select
          id="s-lookup"
          options={lkp.LKP.map((l: { name: string }) => [l.name, t(`settings.lookups.lists.${l.name}`)] as [string, string])}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <LkpEditor key={name} name={name} />
      <SwitchRow
        label={t('settings.lookups.headings')}
        name="groupHeadings"
        checked={!!s.groupHeadings}
        onChange={(on) => { void save({ groupHeadings: on }); }}
        hint={t('settings.lookups.headings_hint')}
      />
    </section>
  );
}
