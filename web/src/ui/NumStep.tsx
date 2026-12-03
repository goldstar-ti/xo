import { useEffect, useState, type HTMLAttributes } from 'react';
import { t } from '../xo/text';
import { Icon } from './Icon';

export interface NumStepProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'onChange'> {
  value: number;
  min: number;
  max: number;
  step?: number;
  format?: (v: number) => string;
  inherited?: boolean;
  label: string;
  onChange?: (v: number) => void;
}

/** Stepper with minus, editable text field and plus matching numStep() in ui.js. */
export function NumStep({
  value,
  min,
  max,
  step = 1,
  format = String,
  inherited = false,
  label,
  onChange,
  className,
  ...rest
}: NumStepProps) {
  const dec = (String(step).split('.')[1] || '').length;
  const snap = (v: number) => Number((Math.round(Math.min(max, Math.max(min, v)) / step) * step).toFixed(dec + 2));

  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(format(value));

  useEffect(() => {
    if (!focused) setDraft(format(value));
  }, [value, focused, format]);

  const commit = (v: number) => {
    const next = snap(v);
    setDraft(format(next));
    if (next !== value) onChange?.(next);
  };

  const cls = ['xo-num', inherited && 'inherited', className].filter(Boolean).join(' ');

  return (
    <span {...rest} className={cls} role="group" aria-label={label}>
      <button
        type="button"
        className="xo-num-btn"
        aria-label={t('common.decrease', { label })}
        disabled={value <= min}
        onClick={() => commit(value - step)}
      >
        <Icon value="tabler/minus" />
      </button>
      <input
        type="text"
        inputMode="decimal"
        className="xo-num-in"
        aria-label={label}
        autoComplete="off"
        value={draft}
        onFocus={(e) => {
          setFocused(true);
          setDraft(String(value));
          e.target.select();
        }}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={(e) => {
          setFocused(false);
          const n = parseFloat(e.target.value.replace(/[^0-9.+-]/g, ''));
          if (Number.isFinite(n)) commit(n);
          else setDraft(format(value));
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') { e.preventDefault(); commit(value + step); }
          else if (e.key === 'ArrowDown') { e.preventDefault(); commit(value - step); }
          else if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        }}
      />
      <button
        type="button"
        className="xo-num-btn"
        aria-label={t('common.increase', { label })}
        disabled={value >= max}
        onClick={() => commit(value + step)}
      >
        <Icon value="tabler/plus" />
      </button>
    </span>
  );
}
