import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Icon } from './Icon';

export interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  pressed?: boolean | null;
  tone?: 'good' | 'mid' | 'bad';
  kind?: string;
  tick?: boolean;
  icon?: string | null;
  count?: number | string | null;
  children?: ReactNode;
}

/** Choice chip matching chip() in ui.js. */
export function Chip({
  pressed = false,
  tone,
  kind = 'other',
  tick = true,
  icon,
  count,
  className,
  children,
  ...rest
}: ChipProps) {
  const on = !!pressed;
  const cls = ['chip', on && 'on', className].filter(Boolean).join(' ');
  return (
    <button
      {...rest}
      type="button"
      className={cls}
      aria-pressed={pressed === null ? undefined : on}
      data-tone={tone || undefined}
      data-chip-kind={kind}
    >
      {on && tick ? <Icon value="tabler/check" cls="chip-tick" /> : null}
      {icon ? <Icon value={icon} cls="chip-ico" /> : null}
      {children}
      {count != null ? <span className="chip-count">{String(count)}</span> : null}
    </button>
  );
}
