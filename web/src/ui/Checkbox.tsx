import type { InputHTMLAttributes } from 'react';

export type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>;

/** Plain checkbox matching checkbox() in ui.js (xo kit). */
export function Checkbox(props: CheckboxProps) {
  return <input {...props} type="checkbox" />;
}
