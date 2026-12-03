import type { ButtonHTMLAttributes, ReactNode } from 'react';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'ghost' | 'danger' | 'row';
  children?: ReactNode;
}

const VARIANT_CLASS: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary: 'primary',
  ghost: 'ghost',
  danger: 'ghost danger',
  row: '',
};

/** Kit-matched button emitting xo DOM classes (primary, ghost, danger or row). */
export function Button({ variant = 'ghost', type = 'button', className, children, ...rest }: ButtonProps) {
  const cls = [VARIANT_CLASS[variant], className].filter(Boolean).join(' ') || undefined;
  return (
    <button {...rest} type={type} className={cls}>
      {children}
    </button>
  );
}
