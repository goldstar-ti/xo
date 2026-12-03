import type { HTMLAttributes, ReactNode } from 'react';

export interface StatProps extends HTMLAttributes<HTMLDivElement> {
  label: string;
  value: ReactNode;
}

/** Labelled figure matching stat() in ui.js. */
export function Stat({ label, value, className, ...rest }: StatProps) {
  const cls = className ? `figure ${className}` : 'figure';
  return (
    <div {...rest} className={cls}>
      <span className="figure-label">{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
