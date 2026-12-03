import { useRef, type HTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';

export interface SegmentedProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange'> {
  label: string;
  options: [value: string, label: ReactNode][];
  value?: string;
  onChange?: (value: string) => void;
  bare?: boolean;
  size?: '' | 'sm';
  fk?: string;
}

/** Joined radio button row matching segmented() in ui.js. */
export function Segmented({
  label,
  options,
  value,
  onChange,
  bare = false,
  size = '',
  fk,
  className,
  ...rest
}: SegmentedProps) {
  const groupRef = useRef<HTMLDivElement>(null);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const btns = Array.from(groupRef.current?.querySelectorAll<HTMLButtonElement>('button[role="radio"]') || []);
    const at = btns.indexOf((e.target as HTMLElement).closest('button') as HTMLButtonElement);
    if (at < 0) return;
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = (at + step + options.length) % options.length;
    const nextVal = options[next][0];
    if (nextVal !== value) onChange?.(nextVal);
    btns[next]?.focus();
  };

  const groupCls = ['xo-seg', size === 'sm' && 'sm'].filter(Boolean).join(' ');
  const rootCls = className ? `xo-ctl ${className}` : 'xo-ctl';

  return (
    <div {...rest} className={rootCls}>
      {!bare && label ? <span className="xo-ctl-label">{label}</span> : null}
      <div ref={groupRef} className={groupCls} role="radiogroup" aria-label={label} onKeyDown={onKeyDown}>
        {options.map(([v, l], i) => {
          const on = v === value;
          return (
            <button
              key={v}
              type="button"
              role="radio"
              data-value={v}
              data-fk={fk ? `${fk}:${v}` : undefined}
              aria-checked={on}
              tabIndex={on || (value == null && i === 0) ? 0 : -1}
              className={on ? 'on' : undefined}
              onClick={() => { if (v !== value) onChange?.(v); }}
            >
              {l}
            </button>
          );
        })}
      </div>
    </div>
  );
}
