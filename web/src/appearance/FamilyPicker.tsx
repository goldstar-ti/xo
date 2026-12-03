import { useMemo, useState } from 'react';
import { FAMILIES, FAMILY_HUES, type FamilyTheme } from '/js/family-themes.js';
import { t, text } from '../xo/text';
import { Segmented } from '../ui';

export interface FamilyPickerProps {
  /** Currently selected theme id or swatch value. */
  value: string;
  /** Accessible label for the picker. */
  label: string;
  /** Optional prefix for data-fk hooks. */
  fk?: string;
  /** Called when the user selects a family swatch. */
  onPick: (theme: FamilyTheme) => void;
}

/** Hue-filtered theme family swatch picker shared by Theme families, Pattern swatch, and Widget/tab colours. */
export function FamilyPicker({ value, label, fk = 'fam', onPick }: FamilyPickerProps) {
  const initialHue = useMemo(() => {
    const found = FAMILIES.find((f) => f.themes.some((th) => th.id === value || th.swatch === value));
    return found?.hue || FAMILY_HUES[0];
  }, [value]);
  const [hue, setHue] = useState(initialHue);

  const hueLabels: Record<string, string> = text('appearance.families.hues') || {};
  const visible = useMemo(() => FAMILIES.filter((f) => f.hue === hue), [hue]);

  return (
    <div className="fam-picker" role="group" aria-label={label}>
      <Segmented
        label={t('appearance.families.heading')}
        options={FAMILY_HUES.map((h) => [h, hueLabels[h] || h])}
        value={hue}
        fk={`${fk}-hue`}
        onChange={setHue}
      />
      <div className="fam-groups">
        {visible.map((fam) => (
          <div key={fam.slug} className="fam-group">
            <span className="fam-name">{fam.name}</span>
            <div className="fam-swatches">
              {fam.themes.map((th) => {
                const on = th.id === value || th.swatch === value;
                return (
                  <button
                    key={th.id}
                    type="button"
                    className={`fam-swatch${on ? ' on' : ''}`}
                    aria-pressed={on}
                    aria-label={th.name}
                    title={th.name}
                    data-fk={`${fk}:${th.id}`}
                    style={{ background: th.swatch }}
                    onClick={() => onPick(th)}
                  />
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
