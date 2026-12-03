import { useRef, type LiHTMLAttributes, type ReactNode, type RefObject } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';

export interface VirtualListProps<T> {
  items: T[];
  getKey: (item: T, index: number) => string;
  /** The li's content. */
  render: (item: T, index: number) => ReactNode;
  label: string;
  /** Estimated row height in px, default 44. */
  estimate?: number;
  /** Class on the ul, default 'list'. */
  className?: string;
  /** CSS max height of the scroll box, default '70vh'. */
  maxHeight?: string;
  rowProps?: (item: T, index: number) => LiHTMLAttributes<HTMLLIElement> & Record<string, unknown>;
}

/** A long list that draws only the rows near the view, each measured: ul inside div.vlist. */
export function VirtualList<T>({ items, getKey, render, label, estimate = 44, className = 'list', maxHeight = '70vh', rowProps }: VirtualListProps<T>) {
  const box = useRef<HTMLDivElement>(null);
  const v = useVirtualizer({
    count: items.length,
    getScrollElement: () => box.current,
    estimateSize: () => estimate,
    overscan: 8,
    getItemKey: (i) => getKey(items[i], i),
  });
  return (
    <div ref={box} className="vlist" data-vlist="" style={{ maxHeight, overflowY: 'auto' }}>
      <ul className={className} aria-label={label} style={{ position: 'relative', height: v.getTotalSize() }}>
        {v.getVirtualItems().map((r) => (
          <li
            key={r.key}
            data-index={r.index}
            ref={v.measureElement}
            aria-setsize={items.length}
            aria-posinset={r.index + 1}
            {...rowProps?.(items[r.index], r.index)}
            style={{ position: 'absolute', top: 0, left: 0, right: 0, transform: `translateY(${r.start}px)` }}
          >
            {render(items[r.index], r.index)}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** For a table body: the rows to draw and the spacer heights above and below them. scrollRef is the scrolling box. */
export function useVirtualRows(count: number, scrollRef: RefObject<HTMLElement | null>, estimate = 40) {
  const v = useVirtualizer({ count, getScrollElement: () => scrollRef.current, estimateSize: () => estimate, overscan: 10 });
  const items = v.getVirtualItems();
  const top = items.length ? items[0].start : 0;
  const bottom = items.length ? v.getTotalSize() - items[items.length - 1].end : 0;
  return { items, top, bottom, measure: v.measureElement };
}
