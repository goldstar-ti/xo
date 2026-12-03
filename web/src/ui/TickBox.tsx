import type { InputHTMLAttributes } from 'react';

export interface TickBoxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange'> {
  label: string;
  checked?: boolean;
  showLabel?: boolean;
  onChange?: (checked: boolean) => void;
}

/** Round tick box matching tickBox() in ui.js. */
export function TickBox({ label, checked = false, showLabel = false, onChange, className, ...rest }: TickBoxProps) {
  const cls = className ? `xo-tickbox ${className}` : 'xo-tickbox';
  return (
    <label className="xo-tick">
      <input
        {...rest}
        type="checkbox"
        checked={checked}
        aria-label={showLabel ? undefined : label}
        className={cls}
        onChange={(e) => onChange?.(e.target.checked)}
      />
      {showLabel ? <span className="xo-tick-label">{label}</span> : null}
    </label>
  );
}
