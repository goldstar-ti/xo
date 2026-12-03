// The editor for one lookup list (static/js/lkp.js): icon, name, group, In use, order and Delete.
// Every change saves the whole list as the owner's version 400 ms after the last change.
import { useEffect, useRef, useState } from 'react';
import { uid } from '/js/core.js';
import * as lkp from '/js/lkp.js';
import { groupNames } from '/js/lookups.js';
import { t } from '../xo/text';
import { Button, Checkbox, ColourField, Icon, IconButton, Input, Select, notify } from '../ui';
import { IconPicker } from '../appearance/IconPicker';

interface Entry { k: number; row: lkp.Row }

let nextKey = 1;
const wrap = (rows: lkp.Row[]): Entry[] => structuredClone(rows).map((row) => ({ k: nextKey++, row }));

/** The editor for the list `name`; mount it with `key={name}` so a different list starts fresh. */
export function LkpEditor({ name }: { name: string }) {
  const e = lkp.entry(name);
  const [items, setItems] = useState<Entry[]>(() => wrap(lkp.rows(name, { all: true })));
  const [own, setOwn] = useState(() => lkp.isOwn(name));
  const [armed, setArmed] = useState(false);
  const [picking, setPicking] = useState<{ k: number; anchor: HTMLElement } | null>(null);
  const [focusKey, setFocusKey] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(items);
  latest.current = items;
  const groups = Object.entries(groupNames() as Record<string, string>);

  const save = async () => {
    timer.current = null;
    const clean = latest.current
      .map((i) => i.row)
      .filter((r) => r.name.trim())
      .map((r) => ({ ...r, name: r.name.trim(), id: e.value === 'name' ? r.name.trim() : r.id }));
    try {
      await lkp.saveRows(name, clean);
      setOwn(lkp.isOwn(name));
    } catch (err) { notify((err as Error).message, { kind: 'bad' }); }
  };
  const persist = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void save(); }, 400);
  };
  // A change still waiting for its pause is saved as the editor goes away.
  useEffect(() => () => {
    if (timer.current) {
      clearTimeout(timer.current);
      void save();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (focusKey == null) return;
    document.querySelector<HTMLInputElement>(`.lookup-table input[data-k="${focusKey}"]`)?.focus();
    setFocusKey(null);
  }, [focusKey]);

  const change = (k: number, patch: Partial<lkp.Row>, drop: (keyof lkp.Row)[] = []) => {
    setItems((list) => list.map((i) => {
      if (i.k !== k) return i;
      const row = { ...i.row, ...patch };
      drop.forEach((d) => delete row[d]);
      return { k, row };
    }));
    persist();
  };
  const move = (i: number, by: number) => {
    const j = i + by;
    if (j < 0 || j >= items.length) return;
    const next = items.slice();
    [next[i], next[j]] = [next[j], next[i]];
    setItems(next);
    persist();
  };
  const add = () => {
    const row: lkp.Row = { id: e.value === 'name' ? '' : uid(), name: '', active: true };
    if (e.grouped) row.group = items.at(-1)?.row.group || Object.keys(groupNames())[0] || '';
    const entry = { k: nextKey++, row };
    setItems([...items, entry]);
    setFocusKey(entry.k);
  };
  const reset = async () => {
    if (!armed) { setArmed(true); return; }
    setArmed(false);
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    await lkp.reset(name);
    setItems(wrap(lkp.rows(name, { all: true })));
    setOwn(lkp.isOwn(name));
    notify(t('settings.lookups.reset_done'));
  };
  const iconOf = (r: lkp.Row) => r.icon || e.defaultIcons?.[r.id] || 'tabler/list';
  const pickRow = picking ? items.find((i) => i.k === picking.k) : undefined;

  return (
    <div className="lkp-editor">
      <p className="note" role="status">{own ? t('settings.lookups.own') : t('settings.lookups.original')}</p>
      <table className="lookup-table" data-lkp={name}>
        <thead>
          <tr>
            {e.icons ? <th>{t('settings.lookups.col_icon')}</th> : null}
            <th>{t('settings.lookups.col_name')}</th>
            {e.colours ? <th>{t('settings.lookups.col_colour')}</th> : null}
            {e.grouped ? <th>{t('settings.lookups.group')}</th> : null}
            <th>{t('settings.lookups.col_active')}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {items.map(({ k, row }, i) => {
            const used = !!row.id && !!e.used?.(row.id);
            const cname = row.name || t('settings.lookups.col_name');
            return (
              <tr key={k}>
                {e.icons ? (
                  <td className="ic">
                    <button
                      type="button"
                      className="xo-icon-btn lk-icon"
                      aria-label={t('settings.lookups.col_icon')}
                      title={t('settings.lookups.col_icon')}
                      onClick={(ev) => setPicking({ k, anchor: ev.currentTarget })}
                    >
                      <Icon value={iconOf(row)} />
                    </button>
                  </td>
                ) : null}
                <td className="text">
                  <Input
                    data-k={k}
                    value={row.name}
                    placeholder={row.name ? undefined : t('settings.lookups.new_choice')}
                    aria-label={t('settings.lookups.col_name')}
                    onChange={(ev) => change(k, { name: ev.target.value })}
                  />
                </td>
                {e.colours ? (
                  <td className="lk-colour">
                    <span className="colour-cell">
                      <ColourField
                        value={row.colour || '#808080'}
                        label={t('settings.lookups.colour_of', { name: cname })}
                        onChange={(v) => change(k, { colour: v.slice(0, 7) })}
                      />
                      <IconButton
                        icon="arrow-counter-clockwise"
                        label={t('settings.lookups.colour_clear', { name: cname })}
                        className="dial-btn lk-colour-clear"
                        hidden={!row.colour}
                        onClick={() => change(k, {}, ['colour'])}
                      />
                    </span>
                  </td>
                ) : null}
                {e.grouped ? (
                  <td>
                    <Select
                      options={groups}
                      value={row.group || ''}
                      aria-label={t('settings.lookups.group')}
                      onChange={(ev) => change(k, { group: ev.target.value })}
                    />
                  </td>
                ) : null}
                <td className="on">
                  <Checkbox
                    checked={row.active !== false}
                    aria-label={t('settings.lookups.col_active')}
                    onChange={(ev) => change(k, { active: ev.target.checked })}
                  />
                </td>
                <td className="tools">
                  <IconButton icon="tabler/chevron-up" label={t('settings.lookups.move_up')} className="lk-up" disabled={i === 0} onClick={() => move(i, -1)} />
                  <IconButton icon="tabler/chevron-down" label={t('settings.lookups.move_down')} className="lk-down" disabled={i === items.length - 1} onClick={() => move(i, 1)} />
                  <IconButton
                    icon="tabler/cancel"
                    label={t('settings.lookups.remove')}
                    className="lk-remove"
                    disabled={used}
                    tip={used ? t('settings.lookups.delete_used') : undefined}
                    onClick={() => { setItems(items.filter((x) => x.k !== k)); persist(); }}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="row">
        <Button onClick={add}>{t('settings.lookups.add')}</Button>
        <Button variant="danger" onClick={() => { void reset(); }}>
          {armed ? t('settings.lookups.reset_confirm') : t('settings.lookups.reset')}
        </Button>
      </div>
      <IconPicker
        open={!!pickRow}
        anchor={picking?.anchor ?? null}
        value={pickRow?.row.icon || ''}
        def={pickRow ? e.defaultIcons?.[pickRow.row.id] || 'tabler/list' : 'tabler/list'}
        title={pickRow?.row.name || t('settings.lookups.col_icon')}
        onPick={(v) => { if (picking) change(picking.k, { icon: v || '' }); }}
        onClose={() => setPicking(null)}
      />
    </div>
  );
}
