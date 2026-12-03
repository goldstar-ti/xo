import { useRef, type HTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';

export interface OptionCardItem {
  value: string;
  title: string;
  hint?: string;
  sample?: ReactNode;
}

export interface OptionCardsProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange'> {
  label: string;
  cards: OptionCardItem[];
  value?: string;
  onChange?: (value: string) => void;
  fk?: string;
}

/** Row of option cards matching optionCards() in ui.js. */
export function OptionCards({ label, cards, value, onChange, fk, className, ...rest }: OptionCardsProps) {
  const groupRef = useRef<HTMLDivElement>(null);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const btns = Array.from(groupRef.current?.querySelectorAll<HTMLButtonElement>('button[role="radio"]') || []);
    const at = btns.indexOf((e.target as HTMLElement).closest('button') as HTMLButtonElement);
    if (at < 0) return;
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = (at + step + cards.length) % cards.length;
    const nextVal = cards[next].value;
    if (nextVal !== value) onChange?.(nextVal);
    btns[next]?.focus();
  };

  const rootCls = className ? `xo-ctl ${className}` : 'xo-ctl';

  return (
    <div {...rest} className={rootCls}>
      {label ? <span className="xo-ctl-label">{label}</span> : null}
      <div ref={groupRef} className="xo-opts" role="radiogroup" aria-label={label} onKeyDown={onKeyDown}>
        {cards.map((c, i) => {
          const on = c.value === value;
          return (
            <button
              key={c.value}
              type="button"
              role="radio"
              data-value={c.value}
              data-fk={fk ? `${fk}:${c.value}` : undefined}
              aria-checked={on}
              tabIndex={on || (value == null && i === 0) ? 0 : -1}
              className={on ? 'xo-opt on' : 'xo-opt'}
              onClick={() => { if (c.value !== value) onChange?.(c.value); }}
            >
              {c.sample ? (
                <span className="xo-opt-sample" aria-hidden="true">
                  {c.sample}
                </span>
              ) : null}
              <span className="xo-opt-title">{c.title}</span>
              {c.hint ? <span className="xo-opt-hint">{c.hint}</span> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
