import type { ProgressHTMLAttributes } from 'react';

export interface ProgressProps extends Omit<ProgressHTMLAttributes<HTMLProgressElement>, 'value' | 'max'> {
  value: number;
  label: string;
}

/** Progress bar (value 0..1) matching progress() in ui.js. */
export function Progress({ value, label, className, ...rest }: ProgressProps) {
  const pct = Math.round(Math.min(1, Math.max(0, Number(value) || 0)) * 100);
  const cls = className ? `xo-progress ${className}` : 'xo-progress';
  return <progress {...rest} max={100} value={pct} aria-label={label} className={cls} />;
}
