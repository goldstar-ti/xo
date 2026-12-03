import type { HTMLAttributes, ReactNode } from 'react';
import { Icon } from './Icon';

export interface LeadMetaItem {
  icon?: string;
  text: ReactNode;
}

export interface LeadCardProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  icon?: string | null;
  label: ReactNode;
  pill?: ReactNode;
  title: ReactNode;
  meta?: LeadMetaItem[];
  actions?: ReactNode[];
  solid?: boolean;
  module?: string | null;
}

/** Top lead card matching leadCard() in ui.js. */
export function LeadCard({
  icon,
  label,
  pill,
  title,
  meta = [],
  actions = [],
  solid = false,
  module,
  className,
  ...rest
}: LeadCardProps) {
  const cls = className ? `xo-lead ${className}` : 'xo-lead';
  return (
    <section
      {...rest}
      className={cls}
      data-solid={String(!!solid)}
      data-module={module || undefined}
    >
      <p className="xo-lead-head">
        <span className="xo-lead-label">
          {icon ? <Icon value={icon} /> : null}
          {label}
        </span>
        {pill ? <span className="xo-lead-pill">{pill}</span> : null}
      </p>
      <h2 className="xo-lead-title">{title}</h2>
      {meta.length > 0 ? (
        <p className="xo-lead-meta">
          {meta.map((m, i) => (
            <span key={i}>
              {m.icon ? <Icon value={m.icon} /> : null}
              {m.text}
            </span>
          ))}
        </p>
      ) : null}
      {actions.length > 0 ? <div className="xo-lead-actions">{actions}</div> : null}
    </section>
  );
}
