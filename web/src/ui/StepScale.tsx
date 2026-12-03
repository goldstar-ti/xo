import { useRef, type HTMLAttributes } from 'react';

export interface StepItem<T = number | string> {
  value: T;
  label: string;
}

export interface StepScaleProps<T = number | string> extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange'> {
  label: string;
  steps: number | StepItem<T>[];
  value?: T;
  onChange?: (value: T) => void;
}

/** Filled stepped scale matching stepScale() in ui.js. */
export function StepScale<T = number | string>({
  label,
  steps,
  value,
  onChange,
  className,
  ...rest
}: StepScaleProps<T>) {
  const sliderRef = useRef<HTMLDivElement>(null);
  const list: StepItem<T>[] =
    typeof steps === 'number'
      ? Array.from({ length: steps }, (_, i) => ({ value: (i + 1) as T, label: String(i + 1) }))
      : steps;
  const at = list.findIndex((s) => s.value === value);

  const pick = (i: number) => {
    const next = Math.min(list.length - 1, Math.max(0, i));
    if (next !== at && list[next]) onChange?.(list[next].value);
  };

  return (
    <div className="xo-ctl">
      {label ? <span className="xo-ctl-label">{label}</span> : null}
      <div className="xo-scale-row">
        <div
          {...rest}
          ref={sliderRef}
          role="slider"
          tabIndex={0}
          aria-label={label}
          aria-valuemin={1}
          aria-valuemax={list.length}
          aria-valuenow={at + 1}
          aria-valuetext={at >= 0 ? list[at].label : ''}
          className={className ? `xo-scale ${className}` : 'xo-scale'}
          onKeyDown={(e) => {
            const to = {
              ArrowRight: at + 1,
              ArrowUp: at + 1,
              ArrowLeft: at - 1,
              ArrowDown: at - 1,
              Home: 0,
              End: list.length - 1,
            }[e.key];
            if (to === undefined) return;
            e.preventDefault();
            pick(to);
          }}
        >
          {list.map((s, i) => (
            <span
              key={String(s.value)}
              className={i <= at ? 'xo-step on' : 'xo-step'}
              data-value={String(s.value)}
              title={s.label}
              onClick={() => {
                pick(i);
                sliderRef.current?.focus();
              }}
            >
              <span className="xo-step-bar" />
            </span>
          ))}
        </div>
        <span className="xo-scale-val" aria-hidden="true">
          {at >= 0 ? list[at].label : ''}
        </span>
      </div>
    </div>
  );
}
