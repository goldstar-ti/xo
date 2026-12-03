// Shared pieces of the Settings screen: the saving hook, the on/off row and a field that saves when you leave it.
import { useCallback, useEffect, useState, useSyncExternalStore, type InputHTMLAttributes } from 'react';
import { fmtTime } from '/js/core.js';
import * as store from '/js/store.js';
import { t } from '../xo/text';
import { kvSet } from '../xo/kv';
import { useStore } from '../xo/store';
import { Input, Toggle, notify } from '../ui';

let statusText: string | null = null;
const listeners = new Set<() => void>();
const setStatus = (v: string | null) => {
  statusText = v;
  listeners.forEach((f) => f());
};
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
};

/** Puts the status line back to its idle wording (the Settings screen calls this as it opens). */
export const resetStatus = () => setStatus(null);

/** The settings item, a `save(patch)` that merges and stores it, and the status line shared by every section. */
export function useSettings() {
  const s = useStore((st) => st.settings());
  const shown = useSyncExternalStore(subscribe, () => statusText);
  const save = useCallback(async (patch: Record<string, unknown>) => {
    const next = { ...store.settings(), ...patch };
    try {
      await store.save('settings', 'settings', next, { silent: true });
      await kvSet('details', !!next.details);
      setStatus(t('settings.status_saved', { time: fmtTime(new Date()) }));
      notify(t('forms.saved'));
    } catch (err) {
      setStatus(t('settings.status_failed'));
      notify((err as Error).message, { kind: 'bad' });
    }
  }, []);
  return { s: s as Record<string, any>, save, status: shown ?? t('settings.status_idle') };
}

/** One on or off setting: a switch with its own label and a hint under it. */
export function SwitchRow({ label, name, checked, onChange, hint }: {
  label: string;
  name: string;
  checked: boolean;
  onChange: (on: boolean) => void;
  hint?: string;
}) {
  return (
    <div className="opt">
      <Toggle label={label} id={`s-${name}`} checked={checked} onChange={onChange} />
      {hint ? <p className="hint">{hint}</p> : null}
    </div>
  );
}

/** An input that saves when you leave it or press Enter; `format` tidies the text first. */
export function CommitInput({ value, onCommit, format, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  value: string;
  onCommit: (v: string) => void;
  format?: (v: string) => string;
}) {
  const [v, setV] = useState(value);
  useEffect(() => { setV(value); }, [value]);
  const commit = () => {
    const f = format ? format(v) : v;
    setV(f);
    if (f !== value) onCommit(f);
  };
  return (
    <Input
      {...rest}
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
    />
  );
}
