import type { HTMLAttributes, ReactNode } from 'react';
import { Icon } from './Icon';

export interface CalloutProps extends HTMLAttributes<HTMLDivElement> {
  kind?: 'brand' | 'warning' | 'neutral' | 'danger';
  icon?: string | null;
  children?: ReactNode;
}

/** Highlighted callout box matching callout() in ui.js. */
export function Callout({ kind = 'brand', icon, className, children, ...rest }: CalloutProps) {
  const cls = ['callout', kind, className].filter(Boolean).join(' ');
  return (
    <div {...rest} className={cls}>
      {icon ? <Icon value={icon} /> : null}
      <div className="callout-body">{children}</div>
    </div>
  );
}
