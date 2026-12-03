import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { t } from '../xo/text';
import { Button } from './Button';
import { Icon } from './Icon';

export interface DialogProps {
  open: boolean;
  title: string;
  onClose: () => void;
  wide?: boolean;
  form?: boolean;
  children?: ReactNode;
}

/** Modal dialog sheet matching openDialog() in util.js. */
export function Dialog({ open, title, onClose, wide = false, form = false, children }: DialogProps) {
  const dlgRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dlg = dlgRef.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    else if (!open && dlg.open) dlg.close();
  }, [open]);

  if (!open) return null;

  const cls = ['sheet', wide && 'wide', form && 'form-sheet'].filter(Boolean).join(' ');

  return createPortal(
    <dialog
      ref={dlgRef}
      className={cls}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dlgRef.current) onClose();
      }}
    >
      {form ? (
        <>
          <div className="sheet-head">
            <button type="button" className="sheet-cancel" onClick={onClose}>
              <Icon value="tabler/x" />
              {t('common.cancel')}
            </button>
            <h2>{title}</h2>
            <span className="sheet-gap" aria-hidden="true" />
          </div>
          <div className="sheet-body">{children}</div>
        </>
      ) : (
        <>
          <div className="sheet-head">
            <h2>{title}</h2>
            <Button variant="ghost" onClick={onClose}>
              {t('common.close')}
            </Button>
          </div>
          {children}
        </>
      )}
    </dialog>,
    document.body,
  );
}
