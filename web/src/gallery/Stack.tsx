import { useState } from 'react';
import { t } from '../xo/text';
import { StackButton, StackGroup } from '../ui';

/** Gallery section for icon-over-label stack buttons and stack choice groups. */
export function StackSection() {
  const [where, setWhere] = useState('home');
  const [focus, setFocus] = useState('any');
  const [multi, setMulti] = useState<string[]>(['home']);

  const whereOpts = [
    { value: 'home', label: t('gallery.samples.home'), icon: 'tabler/home' },
    { value: 'out', label: t('gallery.samples.out'), icon: 'tabler/walk' },
    { value: 'phone', label: t('gallery.samples.phone'), icon: 'tabler/phone' },
    { value: 'pc', label: t('gallery.samples.pc'), icon: 'tabler/device-desktop' },
  ];

  const focusOpts = [
    { value: 'any', label: t('gallery.samples.any') },
    { value: 'low', label: t('gallery.samples.low') },
    { value: 'some', label: t('gallery.samples.some') },
    { value: 'full', label: t('gallery.samples.full') },
  ];

  return (
    <section className="gal-sec" data-gal="stack">
      <h2>{t('gallery.sections.stack')}</h2>
      <div className="gal-row">
        <div data-gal-example="stack-where">
          <StackGroup
            label={t('gallery.samples.where')}
            options={whereOpts}
            value={where}
            onChange={setWhere}
            columns={2}
            fk="g-where"
          />
        </div>
        <div data-gal-example="stack-focus">
          <StackGroup
            label={t('gallery.samples.focus')}
            options={focusOpts}
            value={focus}
            onChange={setFocus}
            size="sm"
          />
        </div>
        <div data-gal-example="stack-multi">
          <StackGroup
            label={t('gallery.samples.where')}
            options={whereOpts}
            value={multi}
            onChange={setMulti}
            columns={2}
            multi
          />
        </div>
        <div data-gal-example="stack-one">
          <StackButton label={t('gallery.samples.home')} icon="tabler/home" count={4} />
        </div>
      </div>
    </section>
  );
}
