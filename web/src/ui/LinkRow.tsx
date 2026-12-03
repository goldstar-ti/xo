import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { Icon } from './Icon';

export interface LinkRowProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'title'> {
  icon?: string | null;
  title: ReactNode;
  sub?: ReactNode;
  href: string;
  tile?: boolean;
}

/** Whole-row link with icon or tile, title, optional subline and chevron matching linkRow() in ui.js. */
export function LinkRow({ icon, title, sub, href, tile = false, className, ...rest }: LinkRowProps) {
  const cls = className ? `link-row ${className}` : 'link-row';
  return (
    <a {...rest} className={cls} href={href}>
      {icon ? <Icon value={icon} cls={tile ? 'link-row-tile' : 'link-row-ico'} /> : null}
      <span className="link-row-text">
        <span className="link-row-title">{title}</span>
        {sub ? <span className="link-row-sub">{sub}</span> : null}
      </span>
      <Icon value="tabler/chevron-right" cls="link-row-go" />
    </a>
  );
}
