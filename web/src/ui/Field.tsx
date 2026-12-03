import type { HTMLAttributes, ReactNode } from 'react';

export interface FieldProps extends HTMLAttributes<HTMLElement> {
  label: string;
  htmlFor?: string;
  hint?: string;
  half?: boolean;
  check?: boolean;
  children?: ReactNode;
}

/** Labelled form field wrapper matching field() in ui.js. */
export function Field({ label, htmlFor, hint, half = false, check = false, className, children, ...rest }: FieldProps) {
  const cls = ['field', half && 'half', check && 'check', className].filter(Boolean).join(' ');
  if (check) {
    return (
      <label {...(rest as HTMLAttributes<HTMLLabelElement>)} className={cls}>
        {children}
        <span>{label}</span>
        {hint ? <small>{hint}</small> : null}
      </label>
    );
  }
  return (
    <div {...(rest as HTMLAttributes<HTMLDivElement>)} className={cls}>
      <label htmlFor={htmlFor}>{label}</label>
      {children}
      {hint ? <small>{hint}</small> : null}
    </div>
  );
}
