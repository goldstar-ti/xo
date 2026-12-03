import type { TextareaHTMLAttributes } from 'react';

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement>;

/** Multi-line textarea matching textarea() in ui.js (xo kit). */
export function Textarea(props: TextareaProps) {
  return <textarea {...props} />;
}
