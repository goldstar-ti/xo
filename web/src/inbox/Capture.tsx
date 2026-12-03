// The capture button and its popover: one line, Enter saves it to the inbox.
import { useCallback, useEffect, useRef, useState } from 'react';
import { isOn } from '/js/modules.js';
import { t } from '../xo/text';
import { Button, IconButton, Input, Popover } from '../ui';
import { captureText } from './model';

/** Opens the capture box from anywhere (a key, More's Capture card); the first visible capture button answers. */
export const openCapture = (): void => {
  window.dispatchEvent(new Event('xo:capture', { cancelable: true }));
};

/** The header's capture button. Shown only while the inbox is on. */
export function CaptureButton() {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const ref = useRef<HTMLElement | null>(null);
  const show = useCallback(() => {
    setValue('');
    setOpen(true);
  }, []);
  useEffect(() => {
    const on = (e: Event) => {
      if (e.defaultPrevented || !ref.current || !ref.current.offsetParent) return;
      e.preventDefault();
      show();
    };
    window.addEventListener('xo:capture', on);
    return () => window.removeEventListener('xo:capture', on);
  }, [show]);
  useEffect(() => {
    if (open) requestAnimationFrame(() => document.querySelector<HTMLInputElement>('[data-capture-box]')?.focus());
  }, [open]);
  if (!isOn('tasks.inbox')) return null;
  const save = () => {
    const v = value.trim();
    if (!v) return;
    setOpen(false);
    void captureText(v, 'capture');
  };
  return (
    <>
      <span ref={(el) => { ref.current = el?.querySelector('button') || null; }} style={{ display: 'contents' }}>
        <IconButton
          icon="tabler/pencil-plus"
          label={t('inbox.capture_button')}
          className="capture-btn"
          aria-expanded={open}
          onClick={() => (open ? setOpen(false) : show())}
        />
      </span>
      <Popover open={open} title={t('inbox.capture_label')} anchorRef={ref} form={false} onClose={() => setOpen(false)}>
        <div className="tw:flex tw:gap-2 tw:items-center" data-capture="">
          <Input
            type="text"
            data-capture-box=""
            className="tw:flex-1 tw:min-w-0"
            placeholder={t('inbox.capture_placeholder')}
            aria-label={t('inbox.capture_label')}
            autoComplete="off"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                save();
              }
            }}
          />
          <Button variant="primary" onClick={save}>{t('inbox.capture_button')}</Button>
        </div>
      </Popover>
    </>
  );
}
