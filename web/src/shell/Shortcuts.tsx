// The keyboard shortcut list (port of openShortcuts() in palette.js): the global keys, then the keys of the screen showing.
import { useEffect, useState } from 'react';
import { actionLabel, actions, activeScopes, keyFor, keyLabel, type KeyAction } from '/js/keymap.js';
import { Dialog, KeyCaps, PlainLink } from '../ui';
import { t } from '../xo/text';

/** Opens the shortcut list from anywhere. */
export const openShortcuts = (): void => {
  window.dispatchEvent(new Event('xo:shortcuts'));
};

/** The shortcut dialog. Mounted once in the shell; opens on the `xo:shortcuts` event. */
export function Shortcuts() {
  const [rows, setRows] = useState<KeyAction[] | null>(null);
  useEffect(() => {
    const on = () => {
      if (document.querySelector('dialog[open]:modal')) return;
      const shown = new Set(['global', ...activeScopes()]);
      setRows(actions().filter((a) => shown.has(a.scope) && keyFor(a.id)));
    };
    window.addEventListener('xo:shortcuts', on);
    return () => window.removeEventListener('xo:shortcuts', on);
  }, []);
  const close = () => setRows(null);
  return (
    <Dialog open={!!rows} title={t('palette.shortcuts_heading')} onClose={close}>
      <table className="tw:text-sm">
        <thead>
          <tr>
            <th className="tw:p-1 tw:pr-4 tw:text-left">{t('keys.table.action')}</th>
            <th className="tw:p-1 tw:text-left">{t('keys.table.key')}</th>
          </tr>
        </thead>
        <tbody>
          {(rows || []).map((a) => (
            <tr key={a.id}>
              <td className="tw:p-1 tw:pr-4">{actionLabel(a.id)}</td>
              <td className="tw:p-1">
                <KeyCaps label={keyLabel(keyFor(a.id))} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="hint">
        <PlainLink href="#/settings" onClick={close}>
          {t('keys.change_link')}
        </PlainLink>
      </p>
    </Dialog>
  );
}
