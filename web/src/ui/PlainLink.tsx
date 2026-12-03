import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react';

export type PlainLinkProps =
  | ({ href: string; children?: ReactNode } & AnchorHTMLAttributes<HTMLAnchorElement>)
  | ({ href?: undefined; children?: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>);

/** Minor text-styled action: an anchor when href is given, else a button. */
export function PlainLink(props: PlainLinkProps) {
  if (props.href) {
    const { className, children, ...rest } = props;
    const cls = className ? `xo-link ${className}` : 'xo-link';
    return (
      <a {...rest} className={cls}>
        {children}
      </a>
    );
  }
  const { className, children, type = 'button', ...rest } = props as ButtonHTMLAttributes<HTMLButtonElement> & {
    children?: ReactNode;
  };
  const cls = className ? `xo-link ${className}` : 'xo-link';
  return (
    <button {...rest} type={type} className={cls}>
      {children}
    </button>
  );
}
