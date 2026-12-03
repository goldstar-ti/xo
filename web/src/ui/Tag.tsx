import type { HTMLAttributes, ReactNode } from 'react';

export interface TagProps extends HTMLAttributes<HTMLSpanElement> {
  kind?: 'accent' | 'neutral' | 'warning' | 'danger' | 'success';
  children?: ReactNode;
}

/** Status pill matching tag() in ui.js. */
export function Tag({ kind = 'accent', className, children, ...rest }: TagProps) {
  const cls = ['tag', kind, className].filter(Boolean).join(' ');
  return (
    <span {...rest} className={cls}>
      {children}
    </span>
  );
}
