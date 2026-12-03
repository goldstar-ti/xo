// Delete entries: list every saved entry, narrow by kind or search, tick the unneeded ones and delete them together.
// Port of static/js/cleanup.js. The list is virtual, so every matching entry is reachable: there is no row cap.
import { useEffect, useMemo, useRef, useState } from 'react';
import * as store from '/js/store.js';
import { t, text } from '../xo/text';
import { Button, Checkbox, Dialog, Field, Input, Select, notify, useVirtualRows } from '../ui';

const TITLE_FIELDS = ['title', 'name', 'what', 'text', 'label', 'note', 'body'];

interface Row { id: string; kind: string; day?: string | null; payload: unknown; updated_at?: string; title: string }

/** The words that best name an entry: its first non-empty title-like field, else its id. */
export function entryTitle(row: { id: string; payload: unknown }): string {
  const p = row.payload;
  if (typeof p === 'string' && p.trim()) return p;
  if (p && typeof p === 'object' && !Array.isArray(p)) {
    const o = p as Record<string, unknown>;
    for (const k of TITLE_FIELDS) {
      const v = o[k];
      if (typeof v === 'string' && v.trim()) return v;
    }
  }
  return row.id;
}

const clip = (s: string, n = 90) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** The delete-entries dialog. `download` saves a copy of everything first. */
export function Cleanup({ onClose, download }: { onClose: () => void; download: () => Promise<void> }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState('');
  const [kind, setKind] = useState('');
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const names = (text('settings.cleanup.kinds') || {}) as Record<string, string>;
  const kindName = (k: string) => names[k] || k;

  useEffect(() => {
    let alive = true;
    store.api('GET', '/api/items')
      .then((list: Omit<Row, 'title'>[]) => { if (alive) setRows(list.map((r) => ({ ...r, title: entryTitle(r) }))); })
      .catch((err: Error) => { if (alive) setError(err.message); });
    return () => { alive = false; };
  }, []);

  const kindOptions = useMemo((): [string, string][] => {
    const all = rows || [];
    const counts = new Map<string, number>();
    all.forEach((r) => counts.set(r.kind, (counts.get(r.kind) || 0) + 1));
    const kinds = [...counts.keys()].sort((a, b) => kindName(a).localeCompare(kindName(b)));
    return [['', t('settings.cleanup.all_kinds', { n: all.length })], ...kinds.map((k): [string, string] => [k, t('settings.cleanup.kind_count', { name: kindName(k), n: counts.get(k) || 0 })])];
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (rows || []).filter((r) => (!kind || r.kind === kind) && (!q || `${r.title} ${r.id}`.toLowerCase().includes(q)));
  }, [rows, kind, query]);
  const v = useVirtualRows(list.length, box, 52);
  const allOn = list.length > 0 && list.every((r) => picked.has(r.id));

  const tick = (id: string, on: boolean) => {
    setArmed(false);
    setPicked((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });
  };
  const tickAll = (on: boolean) => {
    setArmed(false);
    setPicked((s) => { const n = new Set(s); list.forEach((r) => (on ? n.add(r.id) : n.delete(r.id))); return n; });
  };
  const del = async () => {
    if (!picked.size) return;
    if (!armed) { setArmed(true); return; }
    setBusy(true);
    const ids = [...picked];
    try {
      const n = await store.removeMany(ids);
      const gone = new Set(ids);
      setRows((all) => (all || []).filter((r) => !gone.has(r.id)));
      setPicked(new Set());
      if (kind && !(rows || []).some((r) => r.kind === kind && !gone.has(r.id))) setKind('');
      notify(n === 1 ? t('settings.cleanup.deleted_one') : t('settings.cleanup.deleted_many', { n }));
    } catch (err) { notify((err as Error).message, { kind: 'bad' }); }
    setArmed(false);
    setBusy(false);
  };

  return (
    <Dialog open title={t('settings.cleanup.heading')} onClose={onClose} wide>
      <div className="cleanup">
        {error ? <p className="note late">{error}</p> : null}
        {!rows && !error ? <p className="note">{t('settings.cleanup.loading')}</p> : null}
        {rows ? (
          <>
            <p className="note">{t('settings.cleanup.note')}</p>
            <p className="hint">{t('settings.cleanup.singletons')}</p>
            <div className="row">
              <Button onClick={() => { download().catch((err: Error) => notify(err.message, { kind: 'bad' })); }}>{t('settings.data.download')}</Button>
            </div>
            <div className="fields">
              <Field label={t('settings.cleanup.kind')} htmlFor="cleanup-kind" half>
                <Select id="cleanup-kind" options={kindOptions} value={kind} onChange={(e) => setKind(e.target.value)} />
              </Field>
              <Field label={t('settings.cleanup.search')} htmlFor="cleanup-search" hint={t('settings.cleanup.search_hint')} half>
                <Input id="cleanup-search" type="search" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} />
              </Field>
            </div>
            <Field label={t('settings.cleanup.select_all')} htmlFor="cleanup-all">
              <Checkbox id="cleanup-all" checked={allOn} onChange={(e) => tickAll(e.target.checked)} />
            </Field>
            <div ref={box} className="cleanup-scroll" style={{ maxHeight: '50vh', overflowY: 'auto' }}>
              <table className="lookup-table cleanup-table">
                <thead>
                  <tr>
                    <th />
                    <th>{t('settings.cleanup.entry')}</th>
                    <th>{t('settings.cleanup.day')}</th>
                    <th>{t('settings.cleanup.changed')}</th>
                  </tr>
                </thead>
                <tbody>
                  {v.top > 0 ? <tr aria-hidden="true"><td colSpan={4} style={{ height: v.top, padding: 0, border: 0 }} /></tr> : null}
                  {v.items.map((it) => {
                    const r = list[it.index];
                    if (!r) return null;
                    return (
                      <tr key={r.id} data-id={r.id} data-index={it.index} ref={v.measure}>
                        <td className="tools">
                          <Checkbox checked={picked.has(r.id)} aria-label={r.title} onChange={(e) => tick(r.id, e.target.checked)} />
                        </td>
                        <td className="text"><strong>{clip(r.title)}</strong><br /><small className="hint">{kindName(r.kind)}</small></td>
                        <td className="tw:whitespace-nowrap">{r.day || ''}</td>
                        <td className="tw:whitespace-nowrap">{r.updated_at ? r.updated_at.slice(0, 10) : ''}</td>
                      </tr>
                    );
                  })}
                  {v.bottom > 0 ? <tr aria-hidden="true"><td colSpan={4} style={{ height: v.bottom, padding: 0, border: 0 }} /></tr> : null}
                  {list.length === 0 ? <tr><td colSpan={4}>{t('settings.cleanup.empty')}</td></tr> : null}
                </tbody>
              </table>
            </div>
            {list.length > 0 ? <p className="hint">{t('settings.r.cleanup_count', { n: list.length })}</p> : null}
            <div className="row">
              <Button id="cleanup-delete" variant="danger" disabled={picked.size === 0 || busy} onClick={() => { void del(); }}>
                {armed ? t('settings.cleanup.delete_confirm', { n: picked.size }) : t('settings.cleanup.delete', { n: picked.size })}
              </Button>
            </div>
          </>
        ) : null}
      </div>
    </Dialog>
  );
}
