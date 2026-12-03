import type { HTMLAttributes } from 'react';
import { ColourField } from './ColourField';
import { IconButton } from './IconButton';

export interface ColourOrThemeProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange'> {
  label: string;
  value: string;
  fallback?: string;
  fk?: string;
  onChange: (hex: string) => void;
  onClear: () => void;
  clearLabel: string;
  note?: string;
}

/** Colour override row that falls back to the theme when value is empty. */
export function ColourOrTheme({
  label,
  value,
  fallback = '#808080',
  fk,
  onChange,
  onClear,
  clearLabel,
  note,
  className,
  ...rest
}: ColourOrThemeProps) {
  const followsTheme = !value;
  return (
    <div {...rest} className={className ? `colour-row ${className}` : 'colour-row'}>
      <span className="colour-name">{label}</span>
      <span className="colour-cell">
        <ColourField value={value || fallback} label={label} data-fk={fk} onChange={onChange} />
        <IconButton
          icon="arrow-counter-clockwise"
          label={clearLabel}
          className="dial-btn"
          data-fk={fk ? `${fk}-clear` : undefined}
          hidden={followsTheme}
          onClick={onClear}
        />
      </span>
      {followsTheme && note ? <small className="colour-mode">{note}</small> : null}
    </div>
  );
}
