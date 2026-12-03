import { useRef, useState, type HTMLAttributes, type ReactNode } from 'react';
import { t } from '../xo/text';
import { IconButton } from './IconButton';
import { SearchBox } from './SearchBox';

export interface PagerProps<T> extends HTMLAttributes<HTMLDivElement> {
  items: T[];
  perPage?: number;
  render: (item: T, index: number) => ReactNode;
  filter?: (item: T, query: string) => boolean;
  label?: string;
  filterLabel?: string;
}

/** Paged list with optional search filter matching pager() in ui.js. */
export function Pager<T>({
  items,
  perPage = 6,
  render,
  filter,
  label,
  filterLabel,
  className,
  ...rest
}: PagerProps<T>) {
  const [page, setPage] = useState(0);
  const [query, setQuery] = useState('');
  const prevRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);

  const rows = filter && query.trim() ? items.filter((item) => filter(item, query)) : items;
  const total = Math.max(1, Math.ceil(rows.length / perPage));
  const curPage = Math.min(Math.max(0, page), total - 1);
  const slice = rows.slice(curPage * perPage, (curPage + 1) * perPage);

  const go = (n: number) => {
    const clamped = Math.min(total - 1, Math.max(0, n));
    setPage(clamped);
  };

  const cls = className ? `xo-pager ${className}` : 'xo-pager';

  return (
    <div
      {...rest}
      className={cls}
      role="group"
      aria-label={label || undefined}
      onKeyDown={(e) => {
        if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        if ((e.target as HTMLElement).closest?.('input, textarea, select, [contenteditable]')) return;
        const to = curPage + (e.key === 'ArrowLeft' ? -1 : 1);
        if (to < 0 || to >= total) return;
        e.preventDefault();
        go(to);
      }}
    >
      <div className="xo-pager-bar" hidden={!filter && total < 2}>
        {filter ? (
          <SearchBox
            label={filterLabel}
            placeholder={filterLabel}
            value={query}
            onInput={(v) => {
              setQuery(v);
              setPage(0);
            }}
          />
        ) : null}
        <IconButton
          icon="caret-left"
          label={t('common.pager.prev')}
          hidden={total < 2}
          disabled={curPage === 0}
          onClick={() => {
            go(curPage - 1);
            if (curPage - 1 <= 0) nextRef.current?.focus();
          }}
        />
        <span className="meta" aria-live="polite" hidden={total < 2}>
          {t('common.pager.page_of', { n: curPage + 1, total })}
        </span>
        <IconButton
          icon="caret-right"
          label={t('common.pager.next')}
          hidden={total < 2}
          disabled={curPage === total - 1}
          onClick={() => {
            go(curPage + 1);
            if (curPage + 1 >= total - 1) prevRef.current?.focus();
          }}
        />
      </div>
      <ul className="list xo-pager-list" hidden={!rows.length}>
        {slice.map((item, i) => render(item, curPage * perPage + i))}
      </ul>
      <p className="note" hidden={!!rows.length}>
        {t('common.pager.none')}
      </p>
    </div>
  );
}
