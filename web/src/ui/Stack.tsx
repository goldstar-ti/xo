import { useRef, type ButtonHTMLAttributes, type CSSProperties, type HTMLAttributes, type KeyboardEvent } from 'react';
import { Icon } from './Icon';

export interface StackButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  icon?: string | null;
  pressed?: boolean | null;
  count?: number | string | null;
}

/** Icon-over-label button for the Ribbon 2 stack pattern. */
export function StackButton({
  label,
  icon,
  pressed = null,
  count,
  className,
  type = 'button',
  ...rest
}: StackButtonProps) {
  const on = pressed === true;
  const cls = ['xo-stack', on && 'on', className].filter(Boolean).join(' ');
  return (
    <button
      {...rest}
      type={type}
      className={cls}
      aria-pressed={pressed === null ? undefined : on}
    >
      {icon ? <Icon value={icon} cls="xo-stack-ico" /> : null}
      <span className="xo-stack-label">{label}</span>
      {count != null ? <span className="xo-stack-count">{String(count)}</span> : null}
    </button>
  );
}

export interface StackOption {
  value: string;
  label: string;
  icon?: string;
  count?: number | string | null;
}

export interface StackGroupSingleProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange'> {
  label: string;
  options: StackOption[];
  value?: string;
  onChange?: (value: string) => void;
  columns?: number;
  multi?: false;
  size?: '' | 'sm';
  fk?: string;
}

export interface StackGroupMultiProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange'> {
  label: string;
  options: StackOption[];
  value: string[];
  onChange?: (value: string[]) => void;
  columns?: number;
  multi: true;
  size?: '' | 'sm';
  fk?: string;
}

export type StackGroupProps = StackGroupSingleProps | StackGroupMultiProps;

/** Single-choice radiogroup or multi-choice group of icon-over-label stack buttons. */
export function StackGroup(props: StackGroupProps) {
  const { label, options, columns, multi, size = '', fk, className, style, ...rest } = props;
  const cols = columns ?? Math.max(1, options.length);
  const groupRef = useRef<HTMLDivElement>(null);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const btns = Array.from(groupRef.current?.querySelectorAll<HTMLButtonElement>('button.xo-stack') || []);
    const at = btns.indexOf((e.target as HTMLElement).closest('button') as HTMLButtonElement);
    if (at < 0 || !btns.length) return;
    let next = -1;
    if (e.key === 'ArrowRight') next = (at + 1) % btns.length;
    else if (e.key === 'ArrowLeft') next = (at - 1 + btns.length) % btns.length;
    else if (e.key === 'ArrowDown') next = at + cols < btns.length ? at + cols : at;
    else if (e.key === 'ArrowUp') next = at - cols >= 0 ? at - cols : at;
    else return;
    e.preventDefault();
    if (!multi) {
      const nextVal = options[next]?.value;
      if (nextVal !== undefined && nextVal !== props.value) props.onChange?.(nextVal);
    }
    btns[next]?.focus();
  };

  const cls = ['xo-stack-group', size === 'sm' && 'sm', className].filter(Boolean).join(' ');
  const groupStyle = { ...style, '--stack-cols': cols } as CSSProperties;

  if (multi) {
    const selected = new Set(props.value);
    const toggle = (v: string) => {
      const next = selected.has(v) ? props.value.filter((x) => x !== v) : [...props.value, v];
      props.onChange?.(next);
    };
    return (
      <div
        {...(rest as HTMLAttributes<HTMLDivElement>)}
        ref={groupRef}
        className={cls}
        role="group"
        aria-label={label}
        style={groupStyle}
        onKeyDown={onKeyDown}
      >
        {options.map((o) => {
          const on = selected.has(o.value);
          return (
            <button
              key={o.value}
              type="button"
              data-value={o.value}
              data-fk={fk ? `${fk}:${o.value}` : undefined}
              aria-pressed={on}
              className={on ? 'xo-stack on' : 'xo-stack'}
              onClick={() => toggle(o.value)}
            >
              {o.icon ? <Icon value={o.icon} cls="xo-stack-ico" /> : null}
              <span className="xo-stack-label">{o.label}</span>
              {o.count != null ? <span className="xo-stack-count">{String(o.count)}</span> : null}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      {...(rest as HTMLAttributes<HTMLDivElement>)}
      ref={groupRef}
      className={cls}
      role="radiogroup"
      aria-label={label}
      style={groupStyle}
      onKeyDown={onKeyDown}
    >
      {options.map((o, i) => {
        const on = o.value === props.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            data-value={o.value}
            data-fk={fk ? `${fk}:${o.value}` : undefined}
            aria-checked={on}
            tabIndex={on || (props.value == null && i === 0) ? 0 : -1}
            className={on ? 'xo-stack on' : 'xo-stack'}
            onClick={() => { if (o.value !== props.value) props.onChange?.(o.value); }}
          >
            {o.icon ? <Icon value={o.icon} cls="xo-stack-ico" /> : null}
            <span className="xo-stack-label">{o.label}</span>
            {o.count != null ? <span className="xo-stack-count">{String(o.count)}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
