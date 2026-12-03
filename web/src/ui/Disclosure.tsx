import type { DetailsHTMLAttributes, ReactNode } from 'react';
import { Icon } from './Icon';

export interface DisclosureProps extends Omit<DetailsHTMLAttributes<HTMLDetailsElement>, 'title' | 'onToggle'> {
  title: ReactNode;
  badge?: ReactNode;
  icon?: string | null;
  count?: number | string | null;
  open?: boolean;
  onToggle?: (open: boolean) => void;
  children?: ReactNode;
}

/** Collapsible disclosure section matching disclosure() in ui.js. */
export function Disclosure({
  title,
  badge,
  icon,
  count,
  open,
  onToggle,
  className,
  children,
  ...rest
}: DisclosureProps) {
  const cls = className ? `xo-disc ${className}` : 'xo-disc';
  return (
    <details
      {...rest}
      open={open}
      className={cls}
      onToggle={(e) => onToggle?.((e.currentTarget as HTMLDetailsElement).open)}
    >
      <summary>
        {icon ? <Icon value={icon} cls="xo-disc-ico" /> : null}
        <span className="xo-disc-title">
          {title}
          {badge}
        </span>
        {count != null ? <span className="xo-disc-count">{String(count)}</span> : null}
      </summary>
      <div className="xo-disc-body">{children}</div>
    </details>
  );
}
