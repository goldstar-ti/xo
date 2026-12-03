import { useRef, type InputHTMLAttributes } from 'react';
import { t } from '../xo/text';
import { IconButton } from './IconButton';

export interface SearchBoxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange' | 'onInput'> {
  label?: string;
  value?: string;
  onInput?: (value: string) => void;
}

/** One-line search field with clear button matching searchBox() in ui.js. */
export function SearchBox({ label, placeholder = '', value = '', onInput, className, ...rest }: SearchBoxProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="xo-search">
      <input
        {...rest}
        ref={inputRef}
        type="search"
        placeholder={placeholder}
        aria-label={label || placeholder}
        value={value}
        className={className}
        onChange={(e) => onInput?.(e.target.value)}
      />
      <IconButton
        icon="tabler/cancel"
        label={t('common.clear')}
        className="xo-search-x"
        hidden={!value}
        onClick={() => {
          onInput?.('');
          inputRef.current?.focus();
        }}
      />
    </div>
  );
}
