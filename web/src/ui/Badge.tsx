import type { HTMLAttributes, ReactNode } from 'react';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  kind?: '' | 'accent' | 'bad';
  children?: ReactNode;
}

/** Small count or status badge matching badge() in ui.js. */
export function Badge({ kind = '', className, children, ...rest }: BadgeProps) {
  const cls = ['badge', kind, className].filter(Boolean).join(' ');
  return (
    <span {...rest} className={cls}>
      {children}
    </span>
  );
}
