import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { t } from '../xo/text';
import { Icon } from './Icon';
import { IconButton, type IconButtonProps } from './IconButton';

export interface MenuItem {
  label: string;
  icon?: string;
  run?: () => void;
  id?: string;
  disabled?: boolean;
}

export interface MenuListProps {
  items: MenuItem[];
  label?: string;
  rect?: DOMRect | null;
  x?: number;
  y?: number;
  ignore?: HTMLElement | null;
  onClose: (refocus: boolean) => void;
}

/** Positioned ARIA menu list matching openMenuAt() in ui.js. */
export function MenuList({
  items,
  label = t('common.more_actions'),
  rect = null,
  x = 0,
  y = 0,
  ignore = null,
  onClose,
}: MenuListProps) {
  const listRef = useRef<HTMLUListElement>(null);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const w = list.offsetWidth;
    const hgt = list.offsetHeight;
    if (rect) {
      const flip = rect.bottom + 6 + hgt > vh - 8 && rect.top - 6 - hgt > 8;
      list.style.left = `${Math.min(Math.max(rect.right - w, 8), Math.max(vw - w - 8, 8))}px`;
      list.style.top = `${flip ? rect.top - 6 - hgt : rect.bottom + 6}px`;
    } else {
      list.style.left = `${Math.min(Math.max(x, 8), Math.max(vw - w - 8, 8))}px`;
      list.style.top = `${Math.min(Math.max(y, 8), Math.max(vh - hgt - 8, 8))}px`;
    }
    list.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')?.focus({ preventScroll: true });
  }, [rect, x, y]);

  useEffect(() => {
    const outside = (e: PointerEvent) => {
      const list = listRef.current;
      const target = e.target as Node;
      if (list && !list.contains(target) && !(ignore && ignore.contains(target))) onClose(false);
    };
    const shut = () => onClose(false);
    // A scroll right after opening (the page settling) must not close the menu, so only real movement over 8 px does.
    const home = { x: window.scrollX, y: window.scrollY };
    const seen = new WeakMap<Element, { x: number; y: number }>();
    const onScroll = (e: Event) => {
      const el = e.target;
      if (el instanceof Node && listRef.current?.contains(el)) return;
      if (el instanceof Element) {
        const was = seen.get(el);
        if (!was) {
          seen.set(el, { x: el.scrollLeft, y: el.scrollTop });
          return;
        }
        if (Math.hypot(el.scrollLeft - was.x, el.scrollTop - was.y) > 8) shut();
        return;
      }
      if (Math.hypot(window.scrollX - home.x, window.scrollY - home.y) > 8) shut();
    };
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('resize', shut);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('resize', shut);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [ignore, onClose]);

  const onKeyDown = (e: KeyboardEvent<HTMLUListElement>) => {
    const list = listRef.current;
    if (!list) return;
    const all = Array.from(list.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')).filter((r) => !r.disabled);
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose(true);
      return;
    }
    if (e.key === 'Tab') {
      onClose(false);
      return;
    }
    const to = {
      ArrowDown: (at + 1) % all.length,
      ArrowUp: (at - 1 + all.length) % all.length,
      Home: 0,
      End: all.length - 1,
    }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    all[to]?.focus();
  };

  return (
    <ul ref={listRef} className="xo-menu" role="menu" aria-label={label} onKeyDown={onKeyDown}>
      {items.map((it, idx) => (
        <li key={it.id || idx} role="none">
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            data-menu-id={it.id || undefined}
            disabled={it.disabled || undefined}
            onClick={() => {
              onClose(true);
              it.run?.();
            }}
          >
            {it.icon ? <Icon value={it.icon} /> : null}
            <span>{it.label}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export interface MenuProps extends Omit<IconButtonProps, 'icon' | 'label'> {
  label?: string;
  items: MenuItem[];
  icon?: string;
}

/** Three-dot action menu trigger and popup matching menu() in ui.js. */
export function Menu({ label = t('common.more_actions'), items, icon = 'dots-three', ...rest }: MenuProps) {
  const [open, setOpen] = useState(false);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const wrapRef = useRef<HTMLSpanElement>(null);

  const triggerBtn = () => wrapRef.current?.querySelector<HTMLButtonElement>('button') || null;

  const openMenu = () => {
    const btn = triggerBtn();
    if (!btn) return;
    setRect(btn.getBoundingClientRect());
    setOpen(true);
  };

  const closeMenu = (refocus: boolean) => {
    setOpen(false);
    if (refocus) triggerBtn()?.focus({ preventScroll: true });
  };

  const host = triggerBtn()?.closest<HTMLElement>('dialog[open]') || document.body;

  return (
    <span ref={wrapRef} style={{ display: 'inline-contents' }}>
      <IconButton
        {...rest}
        icon={icon}
        label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => (open ? closeMenu(true) : openMenu())}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            openMenu();
          }
        }}
      />
      {open
        ? createPortal(
            <MenuList items={items} label={label} rect={rect} ignore={triggerBtn()} onClose={closeMenu} />,
            host,
          )
        : null}
    </span>
  );
}
