import { useEffect, useRef, useState, type CSSProperties, type HTMLAttributes } from 'react';
import { attachColourPicker, saveColour } from '/js/colourpicker.js';
import { t } from '../xo/text';
import { IconButton } from './IconButton';

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const hexOf = (v: string | undefined): string | null => {
  const m = HEX.exec(String(v || '').trim());
  if (!m) return null;
  const d = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
  return `#${d.toLowerCase()}`;
};

export interface ColourFieldProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange'> {
  value?: string;
  label?: string;
  onChange?: (hex: string) => void;
}

/** Colour chip + hex box + Pickr popup + save-swatch button matching colourField() in ui.js. */
export function ColourField({ value = '#000000', label, onChange, className, ...rest }: ColourFieldProps) {
  const cur = hexOf(value) || '#000000';
  const [chipHex, setChipHex] = useState(cur);
  const inputRef = useRef<HTMLInputElement>(null);
  const chipRef = useRef<HTMLButtonElement>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const curRef = useRef(cur);
  curRef.current = cur;

  useEffect(() => {
    if (inputRef.current && inputRef.current.value !== cur) inputRef.current.value = cur;
    setChipHex(cur);
  }, [cur]);

  useEffect(() => {
    const input = inputRef.current;
    const chip = chipRef.current;
    if (!input || !chip) return;
    attachColourPicker(input, { trigger: chip, alpha: true });
    const commit = () => {
      const v = hexOf(input.value);
      if (!v) {
        input.value = curRef.current;
        setChipHex(curRef.current);
        return;
      }
      input.value = v;
      setChipHex(v);
      onChangeRef.current?.(v);
    };
    const onNativeInput = () => {
      const v = hexOf(input.value);
      if (v) setChipHex(v);
    };
    input.addEventListener('xo:picked', commit);
    input.addEventListener('change', commit);
    input.addEventListener('input', onNativeInput);
    return () => {
      input.removeEventListener('xo:picked', commit);
      input.removeEventListener('change', commit);
      input.removeEventListener('input', onNativeInput);
    };
  }, []);

  return (
    <div {...rest} className={className ? `xo-colour-field ${className}` : 'xo-colour-field'}>
      <button
        ref={chipRef}
        type="button"
        className="xo-colour-chip"
        aria-label={label ? `${t('common.pick_colour')}: ${label}` : t('common.pick_colour')}
        style={{ '--chip': chipHex } as CSSProperties}
      />
      <input
        ref={inputRef}
        type="text"
        className="xo-hex"
        maxLength={9}
        spellCheck={false}
        aria-label={label ? `${label} (hex)` : undefined}
        defaultValue={cur}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            const input = e.currentTarget;
            const v = hexOf(input.value);
            if (!v) {
              input.value = curRef.current;
              setChipHex(curRef.current);
              return;
            }
            input.value = v;
            setChipHex(v);
            onChangeRef.current?.(v);
          }
        }}
      />
      <IconButton
        icon="tabler/bookmark-plus"
        label={t('common.colour_save')}
        className="xo-colour-keep"
        onClick={() => { saveColour(chipHex).catch(() => {}); }}
      />
    </div>
  );
}
