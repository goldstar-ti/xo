import { useId, useRef, type HTMLAttributes, type KeyboardEvent } from 'react';
import { t } from '../xo/text';
import { Badge } from './Badge';
import { Icon } from './Icon';
import { IconButton } from './IconButton';

export interface TabItem {
  key: string;
  label: string;
  icon?: string;
  closable?: boolean;
  controls?: string;
  badge?: string | number | null;
}

export interface TabStripProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onSelect'> {
  items: TabItem[];
  active: string | null;
  label: string;
  onSelect?: (key: string) => void;
  onClose?: (key: string) => void;
  onRename?: (key: string) => void;
  panelId?: string;
  vertical?: boolean;
}

/** ARIA tablist matching tabStrip() in tabs.js. */
export function TabStrip({
  items,
  active,
  label,
  onSelect,
  onClose,
  onRename,
  panelId,
  vertical = false,
  className,
  ...rest
}: TabStripProps) {
  const base = useId().replace(/[^A-Za-z0-9_-]/g, '_');
  const listRef = useRef<HTMLDivElement>(null);
  const tabId = (key: string) => `${base}-${key}`.replace(/[^A-Za-z0-9_-]/g, '_');

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const tab = (e.target as HTMLElement).closest<HTMLElement>('[role="tab"]');
    if (!tab) return;
    const keys = items.map((i) => i.key);
    const at = keys.indexOf(tab.dataset.key || '');
    if (at < 0) return;
    const [fwd, back] = vertical ? ['ArrowDown', 'ArrowUp'] : ['ArrowRight', 'ArrowLeft'];
    let next: string | null = null;
    if (e.key === fwd) next = keys[(at + 1) % keys.length];
    else if (e.key === back) next = keys[(at - 1 + keys.length) % keys.length];
    else if (e.key === 'Home') next = keys[0];
    else if (e.key === 'End') next = keys[keys.length - 1];
    else if (e.key === 'Delete') {
      const item = items[at];
      if (item?.closable && onClose) {
        e.preventDefault();
        onClose(item.key);
      }
      return;
    } else return;
    e.preventDefault();
    onSelect?.(next);
    listRef.current?.querySelector<HTMLElement>(`#${CSS.escape(tabId(next))}`)?.focus();
  };

  const cls = ['xo-tabs', vertical && 'xo-tabs-v', className].filter(Boolean).join(' ');

  return (
    <div {...rest} className={cls}>
      <div
        ref={listRef}
        className="xo-tablist"
        role="tablist"
        aria-label={label}
        aria-orientation={vertical ? 'vertical' : undefined}
        onKeyDown={onKeyDown}
      >
        {items.map((item) => {
          const on = item.key === active;
          return (
            <span key={item.key} className={on ? 'xo-tab on' : 'xo-tab'}>
              <button
                type="button"
                role="tab"
                className="xo-tab-btn"
                id={tabId(item.key)}
                data-key={item.key}
                data-tid={item.key}
                aria-selected={on}
                aria-controls={item.controls ?? panelId}
                tabIndex={on ? 0 : -1}
                onClick={() => onSelect?.(item.key)}
                onDoubleClick={onRename ? () => onRename(item.key) : undefined}
              >
                {item.icon ? <Icon value={item.icon} /> : null}
                {item.label}
                {item.badge != null && item.badge !== '' ? <Badge kind="accent">{String(item.badge)}</Badge> : null}
              </button>
              {item.closable && onClose ? (
                <IconButton
                  icon="tabler/cancel"
                  label={t('canvas.tab_close', { name: item.label })}
                  className="xo-tab-x"
                  tabIndex={-1}
                  onClick={() => onClose(item.key)}
                />
              ) : null}
            </span>
          );
        })}
      </div>
    </div>
  );
}
