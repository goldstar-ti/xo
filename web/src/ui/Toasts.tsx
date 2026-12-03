import { useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { t } from '../xo/text';
import { addEntry, isMuted } from '../xo/notices';
import { Icon } from './Icon';
import { IconButton } from './IconButton';

export type ToastKind = 'info' | 'done' | 'warn' | 'bad';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastEntry {
  id: string;
  key: string;
  text: string;
  kind: ToastKind;
  cat: string;
  n: number;
  action?: ToastAction;
}

const KIND_ICON: Record<ToastKind, string> = {
  info: 'tabler/info-circle',
  done: 'tabler/check',
  warn: 'tabler/alert-triangle',
  bad: 'tabler/alert-circle',
};

let seq = 0;
let toasts: ToastEntry[] = [];
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

/** Dismisses a single toast by id. */
export function dismissToast(id: string) {
  const tm = timers.get(id);
  if (tm) {
    clearTimeout(tm);
    timers.delete(id);
  }
  toasts = toasts.filter((x) => x.id !== id);
  emit();
}

/** Shows a toast and adds a history entry; a muted message is only added to the history, shown muted. */
export function notify(
  text: string,
  { kind = 'info', cat = 'general', action, id }: { kind?: ToastKind; cat?: string; action?: ToastAction; id?: string } = {},
) {
  if (isMuted(text, cat)) {
    void addEntry({ text, kind, cat, muted: true });
    return '';
  }
  void addEntry({ text, kind, cat, muted: false });
  const key = `${kind}|${cat}|${text}`;
  const ms = kind === 'bad' ? 6000 : 2600;
  const existing = toasts.find((x) => x.key === key);
  let targetId: string;
  if (existing) {
    targetId = existing.id;
    toasts = toasts.map((x) => (x.id === existing.id ? { ...x, n: x.n + 1 } : x));
  } else {
    targetId = id || `rt-${++seq}`;
    toasts = [...toasts.slice(-3), { id: targetId, key, text, kind, cat, n: 1, action }];
  }
  const prev = timers.get(targetId);
  if (prev) clearTimeout(prev);
  timers.set(targetId, setTimeout(() => dismissToast(targetId), ms));
  emit();
  return targetId;
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

/** Toast stack portal matching notices.js DOM structure. */
export function Toasts() {
  const list = useSyncExternalStore(subscribe, () => toasts);
  return createPortal(
    <div id="toasts" role="region" aria-label={t('notices.region')}>
      {list.map((it) => (
        <div
          key={it.id}
          id={it.id}
          className={`xo-toast ${it.kind}`}
          role={it.kind === 'bad' || it.kind === 'warn' ? 'alert' : 'status'}
          data-key={it.key}
          data-cat={it.cat}
        >
          <span className="xo-toast-icon" aria-hidden="true">
            <Icon value={KIND_ICON[it.kind]} />
          </span>
          <span className="xo-toast-text">{it.text}</span>
          {it.n > 1 ? <span className="xo-toast-n">×{it.n}</span> : null}
          {it.action ? (
            <button
              type="button"
              className="ghost xo-toast-action"
              onClick={() => {
                it.action?.onClick();
                dismissToast(it.id);
              }}
            >
              {it.action.label}
            </button>
          ) : null}
          <IconButton
            icon="tabler/x"
            label={t('common.close')}
            className="xo-toast-close"
            onClick={() => dismissToast(it.id)}
          />
        </div>
      ))}
    </div>,
    document.body,
  );
}
