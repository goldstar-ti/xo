import { Fragment, type HTMLAttributes } from 'react';

export interface KeyCapsProps extends HTMLAttributes<HTMLSpanElement> {
  label: string;
}

/** Renders a shortcut string such as "Ctrl+K" as keycaps. */
export function KeyCaps({ label, className, ...rest }: KeyCapsProps) {
  const parts = String(label).split(/\+(?=.)/);
  const cls = className ? `xo-keys ${className}` : 'xo-keys';
  return (
    <span {...rest} className={cls}>
      {parts.map((p, i) => (
        <Fragment key={i}>
          {i > 0 && (
            <span className="xo-keys-plus" aria-hidden="true">
              +
            </span>
          )}
          <kbd className="xo-kbd">{p}</kbd>
        </Fragment>
      ))}
    </span>
  );
}
