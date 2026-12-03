import type { InputHTMLAttributes } from 'react';

export type InputProps = InputHTMLAttributes<HTMLInputElement>;

/** One-line input matching input() in ui.js (xo kit). */
export function Input(props: InputProps) {
  return <input {...props} />;
}
