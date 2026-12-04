import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { t } from '../xo/text';
import { detailColumn, detailFits } from '../shell/detail';
import { IconButton } from './IconButton';

const GAP = 6;
const EDGE = 8;
const PHONE = '(max-width: 39.99rem)';

export interface PopoverProps {
  open: boolean;
  title: string;
  anchorRef?: RefObject<HTMLElement | null>;
  form?: boolean;
  wide?: boolean;
  onClose: () => void;
  children?: ReactNode;
}

// The form open in the detail column now; a new one closes it first, as openDetail() does in detail.js.
let detailCurrent: (() => void) | null = null;

/**
 * Non-modal popover beside an anchor (or modal sheet on a phone) matching openPopover() in popover.js. A form (`form`) opens
 * in the page's detail column instead when the window and the screen are wide enough (detailFits), as openDetail() does.
 */
export function Popover({ open, title, anchorRef, form = true, wide = false, onClose, children }: PopoverProps) {
  const dlgRef = useRef<HTMLDialogElement>(null);
  const phone = typeof window !== 'undefined' && window.matchMedia(PHONE).matches;
  // Decided once when the popover opens, so a form does not jump between the column and a popover while it is open.
  const inColumn = useMemo(() => open && form && !phone && detailFits(), [open, form, phone]);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  const place = useCallback(() => {
    const dlg = dlgRef.current;
    if (!dlg || phone || inColumn) return;
    const anchor = anchorRef?.current;
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const a0 = anchor?.isConnected ? anchor.getBoundingClientRect() : null;
    // An anchor scrolled out of the window (a long grid screen) would put the popover off screen, so it centres instead.
    if (!anchor || !a0 || a0.bottom < 0 || a0.top > vh) {
      if (!dlg.style.height) dlg.style.maxHeight = `${vh - 2 * EDGE}px`;
      const w = dlg.offsetWidth;
      dlg.style.left = `${Math.max((vw - w) / 2, EDGE)}px`;
      dlg.style.top = `${Math.max((vh - dlg.offsetHeight) / 3, EDGE)}px`;
      return;
    }
    const a = a0;
    dlg.style.maxHeight = '';
    const w = dlg.offsetWidth;
    const below = vh - a.bottom - GAP - EDGE;
    const above = a.top - GAP - EDGE;
    const flip = dlg.offsetHeight > below && above > below;
    const room = Math.max(flip ? above : below, 120);
    if (!dlg.style.height) dlg.style.maxHeight = `${room}px`;
    const hgt = Math.min(dlg.offsetHeight, room);
    dlg.style.left = `${Math.min(Math.max(a.left, EDGE), Math.max(vw - w - EDGE, EDGE))}px`;
    dlg.style.top = `${flip ? Math.max(a.top - GAP - hgt, EDGE) : a.bottom + GAP}px`;
  }, [anchorRef, phone, inColumn]);

  useLayoutEffect(() => {
    const dlg = dlgRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      if (phone) dlg.showModal();
      else {
        dlg.show();
        place();
      }
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open, phone, place]);

  // The detail column: one form at a time, the page marked while it is open, focus into the form and back to the opener after.
  useLayoutEffect(() => {
    if (!open || !inColumn) return;
    const dlg = dlgRef.current;
    const opener = document.activeElement && document.activeElement !== document.body ? (document.activeElement as HTMLElement) : null;
    const mine = () => closeRef.current();
    detailCurrent?.();
    detailCurrent = mine;
    document.documentElement.dataset.detail = '';
    dlg?.querySelector<HTMLElement>('input:not([type="hidden"]), select, textarea')?.focus();
    return () => {
      if (detailCurrent === mine) {
        detailCurrent = null;
        document.documentElement.removeAttribute('data-detail');
      }
      const now = document.activeElement;
      if (opener?.isConnected && (!now || now === document.body || dlg?.contains(now))) opener.focus();
    };
  }, [open, inColumn]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // A form in the column closes on Escape even when the focus is outside it, unless another dialog has the focus.
        const host = document.activeElement?.closest?.('dialog');
        if (inColumn && host && host !== dlgRef.current) return;
        e.preventDefault();
        onClose();
      }
    };
    const onOutside = (e: PointerEvent) => {
      if (form) return;
      const dlg = dlgRef.current;
      const target = e.target as Node;
      if (dlg && !dlg.contains(target) && !(anchorRef?.current && anchorRef.current.contains(target))) {
        onClose();
      }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onOutside, true);
    window.addEventListener('resize', place);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onOutside, true);
      window.removeEventListener('resize', place);
    };
  }, [open, form, anchorRef, onClose, place, inColumn]);

  if (!open) return null;

  const column = inColumn ? detailColumn() : null;
  if (column) {
    return createPortal(
      <dialog
        ref={dlgRef}
        className="xo-detail"
        data-form=""
        open
        onCancel={(e) => {
          e.preventDefault();
          onClose();
        }}
      >
        <div className="xo-detail-head">
          <h2>{title}</h2>
          <IconButton icon="x" label={t('common.close')} onClick={onClose} />
        </div>
        {children}
      </dialog>,
      column,
    );
  }

  const cls = ['xo-pop', wide && 'wide', phone && 'sheet'].filter(Boolean).join(' ');

  return createPortal(
    <dialog
      ref={dlgRef}
      className={cls}
      data-form={form ? '' : undefined}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="xo-pop-head">
        <h2>{title}</h2>
        {!phone ? <IconButton icon="arrow-counter-clockwise" label={t('common.reset_position')} onClick={place} /> : null}
        <IconButton icon="x" label={t('common.close')} onClick={onClose} />
      </div>
      {children}
    </dialog>,
    document.body,
  );
}
