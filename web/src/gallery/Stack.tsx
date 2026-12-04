import { useState } from 'react';
import { t } from '../xo/text';
import { GalSection, Spec } from './Shell';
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
    <GalSection id="stack" icon="tabler/layout-grid">
      <Spec name="stack_where" wide>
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
      </Spec>
      <Spec name="stack_one">
        <div data-gal-example="stack-one">
          <StackButton label={t('gallery.samples.home')} icon="tabler/home" count={4} />
        </div>
      </Spec>
      <Spec name="stack_focus" full>
        <div data-gal-example="stack-focus">
          <StackGroup
            label={t('gallery.samples.focus')}
            options={focusOpts}
            value={focus}
            onChange={setFocus}
            size="sm"
          />
        </div>
      </Spec>
      <Spec name="stack_multi" wide>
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
      </Spec>
    </GalSection>
  );
}
