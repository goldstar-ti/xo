import { useState } from 'react';
import { t } from '../xo/text';
import { ColourField, ColourOrTheme, NumStep, RangeDial, StepScale } from '../ui';

/** Gallery section for dials, steppers, scales and colour fields. */
export function DialsSection() {
  const [range, setRange] = useState(100);
  const [num, setNum] = useState(400);
  const [scale, setScale] = useState(2);
  const [hex, setHex] = useState('#336699');
  const [themeCol, setThemeCol] = useState('');

  return (
    <section className="gal-sec" data-gal="dials">
      <h2>{t('gallery.sections.dials')}</h2>
      <div className="gal-row">
        <div data-gal-example="range-dial">
          <RangeDial
            id="gal-range"
            label={t('appearance.preview.samples.scale')}
            min={50}
            max={150}
            step={5}
            value={range}
            def={100}
            unit="%"
            onInput={setRange}
            onChange={setRange}
          />
        </div>
        <div data-gal-example="num-step">
          <NumStep
            label={t('appearance.preview.samples.stepper')}
            value={num}
            min={100}
            max={900}
            step={100}
            inherited
            onChange={setNum}
          />
        </div>
        <div data-gal-example="step-scale">
          <StepScale
            label={t('appearance.preview.samples.scale')}
            steps={4}
            value={scale}
            onChange={setScale}
          />
        </div>
        <div data-gal-example="colour-field">
          <ColourField
            value={hex}
            label={t('appearance.preview.samples.name')}
            onChange={setHex}
          />
        </div>
        <span className="meta" data-gal-hex="">
          {hex}
        </span>
        <div data-gal-example="colour-or-theme">
          <ColourOrTheme
            label={t('appearance.preview.samples.name')}
            value={themeCol}
            fallback="#336699"
            fk="gal-cot"
            onChange={setThemeCol}
            onClear={() => setThemeCol('')}
            clearLabel={t('common.clear')}
            note={t('appearance.preview.samples.day')}
          />
        </div>
      </div>
    </section>
  );
}
