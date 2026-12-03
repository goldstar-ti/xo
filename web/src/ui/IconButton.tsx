import type { ButtonHTMLAttributes } from 'react';
import { Icon } from './Icon';

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: string;
  label: string;
  tip?: string;
}

/** Labelled icon-only button matching iconButton() in icons.js. */
export function IconButton({ icon, label, tip, type = 'button', className, ...rest }: IconButtonProps) {
  const cls = className ? `xo-icon-btn ${className}` : 'xo-icon-btn';
  return (
    <button
      {...rest}
      type={type}
      className={cls}
      aria-label={label}
      title={label}
      data-tip={tip || undefined}
    >
      <Icon value={icon} />
    </button>
  );
}
