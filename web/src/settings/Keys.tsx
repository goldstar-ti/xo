// The keyboard shortcuts table: pick where, then change, clear or reset each key. Port of keysEditor() in views/settings.js.
import { useEffect, useRef, useState } from 'react';
import { actionLabel, actions, clashFor, comboOf, keyFor, keyLabel, resetKeys, saveKey, scopes } from '/js/keymap.js';
import * as store from '/js/store.js';
import { t } from '../xo/text';
import { useStore } from '../xo/store';
import { Button, Field, Icon, IconButton, KeyCaps, Select, notify } from '../ui';

/** The shortcuts editor. Every change saves to settings.keys. */
export function Keys() {
  const [scope, setScope] = useState('global');
  const [recording, setRecording] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [armed, setArmed] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(null);
  const body = useRef<HTMLTableSectionElement>(null);
  // Redraw when the keys change, from here or from the other app.
  useStore((s) => s.settings().keys);
  const own = (id: string) => Object.prototype.hasOwnProperty.call(store.settings().keys || {}, id);

  const done = async (fn: () => Promise<void>, id: string | null) => {
    try {
      await fn();
      setNote('');
      notify(t('forms.saved'));
    } catch (err) { notify((err as Error).message, { kind: 'bad' }); }
    setFocusId(id);
  };

  useEffect(() => {
    if (!focusId) return;
    body.current?.querySelector<HTMLElement>(`[data-action="${focusId}"]`)?.focus();
    setFocusId(null);
  }, [focusId]);

  // While a key is being recorded, the next key press is the new key; nothing else sees it.
  useEffect(() => {
    if (!recording) return;
    const id = recording;
    const onDown = (e: KeyboardEvent) => {
      if (e.key === 'Tab') return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') { setRecording(null); setNote(''); setFocusId(id); return; }
      const combo = comboOf(e);
      if (!combo) return;
      const other = clashFor(id, combo);
      if (other) { setNote(t('settings.keys.clash', { key: keyLabel(combo), action: actionLabel(other) })); return; }
      setRecording(null);
      void done(() => saveKey(id, combo), id);
    };
    window.addEventListener('keydown', onDown, true);
    return () => window.removeEventListener('keydown', onDown, true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recording]);

  const list = actions().filter((a: { scope: string }) => a.scope === scope);
  const resetAll = () => {
    if (!armed) { setArmed(true); return; }
    setArmed(false);
    void done(() => resetKeys(list.map((a: { id: string }) => a.id)), null);
  };

  return (
    <section>
      <h2>{t('settings.keys.heading')}</h2>
      <p className="hint">{t('settings.keys.hint')}</p>
      <Field label={t('settings.keys.scope')} htmlFor="s-key-scope" half>
        <Select
          id="s-key-scope"
          options={scopes().map((sc: string): [string, string] => [sc, t(`settings.keys.scopes.${sc}`)])}
          value={scope}
          onChange={(e) => { setScope(e.target.value); setRecording(null); setNote(''); setArmed(false); }}
        />
      </Field>
      <p className="note late" role="status">{note}</p>
      <table className="keys-table">
        <tbody ref={body}>
          {list.map((a: { id: string }) => {
            const name = actionLabel(a.id);
            const on = recording === a.id;
            return (
              <tr key={a.id}>
                <td className="text">{name}</td>
                <td>{keyFor(a.id) ? <KeyCaps label={keyLabel(keyFor(a.id))} /> : <span className="muted">{keyLabel('')}</span>}</td>
                <td className="tools">
                  <IconButton
                    icon="tabler/pencil"
                    label={t('settings.keys.change_aria', { name })}
                    className="kb-change"
                    data-action={a.id}
                    tip={on ? t('settings.keys.press') : t('settings.keys.change')}
                    aria-pressed={on}
                    onClick={() => { setRecording(a.id); setNote(''); }}
                  />
                  <IconButton
                    icon="tabler/eraser"
                    label={t('settings.keys.clear_aria', { name })}
                    className="kb-clear"
                    tip={t('settings.keys.clear')}
                    disabled={!keyFor(a.id)}
                    onClick={() => { void done(() => saveKey(a.id, ''), a.id); }}
                  />
                  <IconButton
                    icon="tabler/restore"
                    label={t('settings.keys.reset_aria', { name })}
                    className="kb-reset"
                    tip={t('settings.keys.reset')}
                    disabled={!own(a.id)}
                    onClick={() => { void done(() => resetKeys([a.id]), a.id); }}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="row">
        <Button variant="danger" onClick={resetAll}>
          <Icon value="tabler/restore" />
          {armed ? t('settings.keys.reset_all_confirm') : t('settings.keys.reset_all')}
        </Button>
      </div>
    </section>
  );
}
