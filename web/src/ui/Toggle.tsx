import type { InputHTMLAttributes } from 'react';

export interface ToggleProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange'> {
  label: string;
  checked?: boolean;
  onChange?: (checked: boolean) => void;
}

/** On/off switch with label matching toggle() in ui.js. */
export function Toggle({ label, checked = false, onChange, className, ...rest }: ToggleProps) {
  const cls = className ? `xo-switch ${className}` : 'xo-switch';
  return (
    <label className="xo-toggle">
      <input
        {...rest}
        type="checkbox"
        role="switch"
        checked={checked}
        aria-checked={checked}
        className={cls}
        onChange={(e) => onChange?.(e.target.checked)}
      />
      <span>{label}</span>
    </label>
  );
}
