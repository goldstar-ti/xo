import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { t } from '../xo/text';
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

/** Non-modal popover beside an anchor (or modal sheet on a phone) matching openPopover() in popover.js. */
export function Popover({ open, title, anchorRef, form = true, wide = false, onClose, children }: PopoverProps) {
  const dlgRef = useRef<HTMLDialogElement>(null);
  const phone = typeof window !== 'undefined' && window.matchMedia(PHONE).matches;

  const place = useCallback(() => {
    const dlg = dlgRef.current;
    if (!dlg || phone) return;
    const anchor = anchorRef?.current;
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    if (!anchor || !anchor.isConnected) {
      const w = dlg.offsetWidth;
      dlg.style.left = `${Math.max((vw - w) / 2, EDGE)}px`;
      dlg.style.top = `${Math.max((vh - dlg.offsetHeight) / 3, EDGE)}px`;
      return;
    }
    const a = anchor.getBoundingClientRect();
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
  }, [anchorRef, phone]);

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

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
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
  }, [open, form, anchorRef, onClose, place]);

  if (!open) return null;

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
