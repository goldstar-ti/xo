import { useRef, type HTMLAttributes, type ReactNode } from 'react';
import { t } from '../xo/text';
import { IconButton } from './IconButton';

export interface SortListProps<T> extends HTMLAttributes<HTMLUListElement> {
  items: T[];
  onMove?: (from: number, to: number, next: T[]) => void;
  render?: (item: T, index: number) => ReactNode;
  label?: string;
  fk?: string;
  itemKey?: (item: T, index: number) => string;
}

/** Reorderable list with drag handle and Up/Down buttons matching sortList() in ui.js. */
export function SortList<T>({
  items,
  onMove,
  render,
  label,
  fk,
  itemKey,
  className,
  ...rest
}: SortListProps<T>) {
  const ulRef = useRef<HTMLUListElement>(null);

  const move = (from: number, to: number, focusCls?: string) => {
    if (to < 0 || to >= items.length || from === to) return;
    const next = items.slice();
    next.splice(to, 0, next.splice(from, 1)[0]);
    onMove?.(from, to, next);
    if (focusCls) {
      requestAnimationFrame(() => {
        ulRef.current?.children[to]?.querySelector<HTMLElement>(`.${focusCls}:not(:disabled)`)?.focus();
      });
    }
  };

  const keyOf = (item: T, i: number) =>
    itemKey ? itemKey(item, i) : String((item as Record<string, unknown>)?.key ?? item ?? i);

  const cls = className ? `xo-sort ${className}` : 'xo-sort';

  return (
    <ul {...rest} ref={ulRef} className={cls} aria-label={label || undefined}>
      {items.map((item, i) => {
        const key = keyOf(item, i);
        return (
          <li key={key} className="xo-sort-row">
            <IconButton
              icon="tabler/grip-vertical"
              label={t('common.drag')}
              className="xo-sort-btn xo-sort-grip"
              data-fk={fk ? `${fk}-grip-${key}` : undefined}
              onPointerDown={(e) => {
                e.preventDefault();
                const ul = ulRef.current;
                const li = (e.currentTarget as HTMLElement).closest('li');
                if (!ul || !li) return;
                li.classList.add('dragging');
                const from = i;
                const over = (ev: PointerEvent) => {
                  ev.preventDefault();
                  const rows = Array.from(ul.children).filter((r) => r !== li);
                  const next = rows.find((r) => {
                    const b = r.getBoundingClientRect();
                    return ev.clientY < b.top + b.height / 2;
                  });
                  if (next) next.before(li);
                  else ul.append(li);
                };
                const done = () => {
                  window.removeEventListener('pointermove', over);
                  window.removeEventListener('pointerup', done);
                  window.removeEventListener('pointercancel', done);
                  li.classList.remove('dragging');
                  const to = Array.from(ul.children).indexOf(li);
                  if (to !== from && to >= 0) move(from, to, 'xo-sort-grip');
                };
                window.addEventListener('pointermove', over);
                window.addEventListener('pointerup', done);
                window.addEventListener('pointercancel', done);
              }}
            />
            <div className="xo-sort-body">{render ? render(item, i) : String(item)}</div>
            <IconButton
              icon="tabler/chevron-up"
              label={t('common.up')}
              className="xo-sort-btn xo-sort-up"
              disabled={i === 0}
              data-fk={fk ? `${fk}-up-${key}` : undefined}
              onClick={() => move(i, i - 1, 'xo-sort-up')}
            />
            <IconButton
              icon="tabler/chevron-down"
              label={t('common.down')}
              className="xo-sort-btn xo-sort-down"
              disabled={i === items.length - 1}
              data-fk={fk ? `${fk}-down-${key}` : undefined}
              onClick={() => move(i, i + 1, 'xo-sort-down')}
            />
          </li>
        );
      })}
    </ul>
  );
}
