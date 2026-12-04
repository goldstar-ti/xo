import { actionLabel, actions, keyFor, keyLabel, matchKey } from '/js/keymap.js';
import * as M from '/js/tracker/model.js';
import { Dialog, KeyCaps, notify } from '../ui';
import { t } from '../xo/text';
import { useScreenKeys } from '../shell/keys';
import { TABS, type Ctx } from './state';

const fail = (err: Error) => notify(err.message, { kind: 'bad' });
const focusIn = (sel: string): boolean => {
  const el = document.querySelector<HTMLElement>(`.tr ${sel}`);
  el?.focus();
  return !!el;
};

/**
 * The Tracker's keys, after NOBBIE's: j, k, Enter, Escape, e, m, c, x, Shift+S/P/K/A/O, Shift+D, h, l, / and ?.
 * Live while the screen is mounted (not embedded) and no field has the focus or dialog is open; help opens the keys dialog.
 */
export function useTrackerKeys(ctx: Ctx, help: () => void): void {
  useScreenKeys(
    'tracker',
    (e) => {
      const { ui } = ctx;
      const selected = ctx.current();
      const id = matchKey('tracker', e);
      if (!id) return false;
      if ((e.target as HTMLElement).closest?.('[role="tab"]') && id !== 'tracker.back') return false;
      const action = id.slice('tracker.'.length);
      if (action.startsWith('field_')) {
        if (!selected) return false;
        return focusIn(`[data-field="${action.slice(6)}"]`);
      }
      const step = (d: number) => {
        const order = ui.order;
        if (!order.length) return false;
        const at = order.indexOf(selected || '');
        const next = order[Math.max(0, Math.min(order.length - 1, at < 0 ? 0 : at + d))];
        ctx.select(next);
        document.querySelector(`.tr [data-id="${CSS.escape(next)}"]`)?.scrollIntoView({ block: 'nearest' });
        return true;
      };
      const tab = (d: number) => {
        ctx.setTab(TABS[(TABS.indexOf(ui.tab) + d + TABS.length) % TABS.length]);
        return true;
      };
      switch (action) {
        case 'new': ctx.newItem(); return true;
        case 'next': return step(1);
        case 'prev': return step(-1);
        case 'open':
          if (selected || !ui.order.length) return false;
          ctx.select(ui.order[0]);
          return true;
        case 'back': if (!selected) return false; ctx.select(null); return true;
        case 'edit': return focusIn('[data-focus="title"]');
        case 'comment': return focusIn('[data-focus="comment"]');
        case 'check': return focusIn('[data-focus="check"]');
        case 'select': {
          if (!selected) return false;
          const next = new Set(ui.checked);
          if (next.has(selected)) next.delete(selected); else next.add(selected);
          ctx.setChecked(next);
          return true;
        }
        case 'close':
          if (!selected || M.item(selected)?.readOnly) return false;
          M.closeItem(selected).catch(fail);
          return true;
        case 'tab_prev': return tab(-1);
        case 'tab_next': return tab(1);
        case 'search':
          if (ui.tab !== 'list') ctx.setTab('list');
          requestAnimationFrame(() => focusIn('[data-focus="search"]'));
          return true;
        case 'help': help(); return true;
        default: return false;
      }
    },
    !ctx.embedded,
  );
}

/** The Tracker keys dialog (the ? key): each bound key and what it does, read from the keymap. */
export function KeysHelp({ onClose }: { onClose: () => void }) {
  const rows = actions().filter((a) => a.scope === 'tracker' && keyFor(a.id));
  return (
    <Dialog open title={t('tracker.keys.title')} onClose={onClose}>
      <table className="tw:text-sm" data-fk="tr-keys">
        <tbody>
          {rows.map((a) => (
            <tr key={a.id}>
              <td className="tw:p-1 tw:pr-4"><KeyCaps label={keyLabel(keyFor(a.id))} /></td>
              <td className="tw:p-1">{actionLabel(a.id)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Dialog>
  );
}
