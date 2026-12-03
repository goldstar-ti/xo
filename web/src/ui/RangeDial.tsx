import { useEffect, useState, type InputHTMLAttributes } from 'react';
import { t } from '../xo/text';
import { IconButton } from './IconButton';

export interface RangeDialProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'onInput' | 'onChange' | 'value'> {
  id?: string;
  label: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  def: number;
  unit?: string;
  factor?: number;
  format?: (v: number) => string;
  onInput?: (v: number) => void;
  onChange?: (v: number) => void;
  fk?: string;
}

/** Numeric slider row with reset, minus, plus and number box matching rangeDial() in ui.js. */
export function RangeDial({
  id,
  label,
  min,
  max,
  step = 1,
  value,
  def,
  unit = '',
  factor = 1,
  format,
  onInput,
  onChange,
  fk,
  className,
  ...rest
}: RangeDialProps) {
  const fkb = fk ?? id ?? (rest as Record<string, unknown>)['data-fk'] as string | undefined ?? undefined;
  const dec = (String(step).split('.')[1] || '').length;
  const snap = (v: number) => Number(Math.min(max, Math.max(min, min + Math.round((v - min) / step) * step)).toFixed(dec + 2));
  const shown = (v: number) => Number((v * factor).toFixed(3));
  const cur = snap(value);
  const say = format || ((v: number) => `${shown(v)}${unit}`);

  const [draft, setDraft] = useState(String(shown(cur)));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setDraft(String(shown(cur)));
  }, [cur, focused, factor]);

  const commit = (v: number) => {
    const next = snap(v);
    setDraft(String(shown(next)));
    onInput?.(next);
    onChange?.(next);
  };

  const atDef = Math.abs(cur - def) < 1e-9;

  return (
    <div className={className ? `xo-ctl ${className}` : 'xo-ctl'}>
      {label ? <span className="xo-ctl-label">{label}</span> : null}
      <div className="xo-range">
        <input
          {...rest}
          type="range"
          id={id}
          data-fk={fkb}
          className="xo-range-in"
          min={String(min)}
          max={String(max)}
          step={String(step)}
          value={String(cur)}
          aria-label={label}
          aria-valuetext={say(cur)}
          onInput={(e) => {
            const next = snap(Number((e.target as HTMLInputElement).value));
            onInput?.(next);
          }}
          onChange={(e) => {
            const next = snap(Number(e.target.value));
            onChange?.(next);
          }}
        />
        <IconButton
          icon="arrow-counter-clockwise"
          label={t('appearance.slider.reset')}
          className="xo-range-reset"
          data-fk={fkb ? `${fkb}-reset` : undefined}
          data-default={atDef ? '' : undefined}
          tabIndex={atDef ? -1 : 0}
          onClick={() => commit(def)}
        />
        <IconButton
          icon="tabler/minus"
          label={t('appearance.slider.decrease', { name: label })}
          className="xo-range-step"
          data-fk={fkb ? `${fkb}-minus` : undefined}
          disabled={cur <= min}
          onClick={() => commit(cur - step)}
        />
        <IconButton
          icon="tabler/plus"
          label={t('appearance.slider.increase', { name: label })}
          className="xo-range-step"
          data-fk={fkb ? `${fkb}-plus` : undefined}
          disabled={cur >= max}
          onClick={() => commit(cur + step)}
        />
        <span className="xo-range-num">
          <input
            type="number"
            inputMode="decimal"
            min={String(shown(min))}
            max={String(shown(max))}
            step={String(shown(step))}
            aria-label={t('appearance.slider.value', { name: label })}
            autoComplete="off"
            data-fk={fkb ? `${fkb}-n` : undefined}
            value={draft}
            onFocus={() => setFocused(true)}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={(e) => {
              setFocused(false);
              const raw = e.target.value.trim();
              const n = raw === '' ? NaN : Number(raw);
              if (Number.isFinite(n)) commit(n / factor);
              else setDraft(String(shown(cur)));
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            }}
          />
          {unit ? (
            <span className="xo-range-unit" aria-hidden="true">
              {unit}
            </span>
          ) : null}
        </span>
      </div>
    </div>
  );
}
