import type { SelectHTMLAttributes } from 'react';

export type SelectOption = [value: string, label: string] | [group: string, options: [value: string, label: string][]];

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  options: SelectOption[];
}

/** Native select with flat or grouped options matching select() in ui.js. */
export function Select({ options, ...rest }: SelectProps) {
  return (
    <select {...rest}>
      {options.map((o) =>
        Array.isArray(o[1]) ? (
          <optgroup key={o[0]} label={o[0]}>
            {o[1].map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </optgroup>
        ) : (
          <option key={o[0]} value={o[0]}>
            {o[1]}
          </option>
        ),
      )}
    </select>
  );
}
