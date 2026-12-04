import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import * as M from '/js/tracker/model.js';
import { fmtDay, uid } from '/js/core.js';
import { Button, Checkbox, Dialog, Field, IconButton, Input, Select, notify, useVirtualRows } from '../ui';
import { notifyUndo, tracked } from '../xo/undo';
import { t } from '../xo/text';
import { useItemMenu } from './menu';
import type { Ctx, Sort, TrackerUi } from './state';

const fail = (err: Error) => notify(err.message, { kind: 'bad' });
const COLUMNS = ['ref', 'title', 'status', 'priority', 'kind', 'area', 'owner', 'due', 'updated'];

/** Built-in views, after NOBBIE's. filters as in M.matches(). */
export const BUILT_IN_VIEWS: { id: string; filters: M.TrackerFilters }[] = [
  { id: 'open', filters: { open: true } },
  { id: 'all', filters: {} },
  { id: 'open-high', filters: { open: true, priority: 'high' } },
  { id: 'overdue', filters: { due: 'overdue' } },
  { id: 'due-week', filters: { due: 'week' } },
  { id: 'needs-test', filters: { status: 'needs test' } },
  { id: 'recent-closed', filters: { closedDays: 14 } },
  { id: 'parked', filters: { status: 'parked' } },
  { id: 'handover', filters: { kind: 'handover' } },
  { id: 'knowledge', filters: { kind: 'knowledge' } },
];

const sorted = (o: object | undefined) =>
  Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v !== '' && v != null && v !== false).sort());
const same = (a: object, b: object) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));

/** Items in scope (the chosen project, or every project), filtered and sorted. */
export function visible(ui: Pick<TrackerUi, 'project' | 'filters' | 'sort'>): M.PmItem[] {
  const list = M.items(ui.project === 'all' ? null : ui.project).filter((it) => M.matches(it, ui.filters));
  const { key, dir } = ui.sort;
  const val = (it: M.PmItem): (string | number)[] => {
    if (key === 'ref') return [M.ref(it).replace(/-\d+$/, ''), it.num];
    if (key === 'status' || key === 'priority') return [M.rank(it, key)];
    if (key === 'due') return [it.due || '9999'];
    return [String((it as unknown as Record<string, unknown>)[key] ?? '').toLowerCase()];
  };
  return list.sort((a, b) => {
    const va = val(a);
    const vb = val(b);
    for (let i = 0; i < va.length; i++) if (va[i] !== vb[i]) return (va[i] < vb[i] ? -1 : 1) * dir;
    return 0;
  });
}

/** Every value a filter can take in scope: the project's list, or all projects' lists together. */
function choices(project: string, key: string): string[] {
  const ids = project === 'all' ? M.projects().map((p) => p.id) : [project];
  return [...new Set(ids.flatMap((id) => M.values(id, key)))];
}

/** The text a list cell shows. */
export function cellText(it: M.PmItem, key: string): string {
  if (key === 'ref') return M.ref(it);
  if (key === 'due') return it.due ? fmtDay(it.due) : '';
  if (key === 'updated') return it.updated ? fmtDay(it.updated.slice(0, 10)) : '';
  return String((it as unknown as Record<string, unknown>)[key] || '');
}

function Toolbar({ ctx }: { ctx: Ctx }) {
  const { ui } = ctx;
  const [q, setQ] = useState(ui.filters.q || '');
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const set = (k: keyof M.TrackerFilters, v: string | boolean) => ctx.setFilters((f) => ({ ...f, [k]: v }));
  const typed = useRef(false);
  useEffect(() => {
    if (!typed.current) return;
    const id = setTimeout(() => set('q', q.trim()), 250);
    return () => clearTimeout(id);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!typed.current) setQ(ui.filters.q || ''); }, [ui.filters.q]);

  const user = useMemo(() => M.savedViews(), [ctx.rev]); // eslint-disable-line react-hooks/exhaustive-deps
  const bare = { ...ui.filters, q: '' };
  const current = BUILT_IN_VIEWS.find((v) => same(v.filters, bare))?.id || user.find((v) => same(v.filters, bare))?.id || '';
  const labels = [...new Set((ui.project === 'all' ? M.projects() : [{ id: ui.project }]).flatMap((p) => M.labelsIn(p.id)))].sort();
  const userView = user.find((v) => v.id === current);

  const saveView = async (e: FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) { notify(t('tracker.list.view_name_needed'), { kind: 'bad' }); return; }
    const filters = { ...ui.filters };
    delete filters.q; // A view keeps the filters, not the search words.
    try {
      await M.saveViews([...M.savedViews(), { id: `v-${uid().slice(0, 8)}`, name: n, filters }]);
      setSaving(false);
      setName('');
    } catch (err) { fail(err as Error); }
  };

  return (
    <>
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
        <Input
          type="text"
          role="searchbox"
          className="tw:w-auto tw:min-w-[14rem]"
          placeholder={t('tracker.list.search')}
          aria-label={t('tracker.list.search')}
          data-focus="search"
          value={q}
          onChange={(e) => { typed.current = true; setQ(e.target.value); }}
          onKeyDown={(e) => { if (e.key === 'Escape') e.currentTarget.blur(); }}
        />
        <Select
          className="tw:w-auto tw:max-w-[16rem]"
          aria-label={t('tracker.list.view')}
          value={current}
          options={[
            ['', t('tracker.list.custom_view')],
            ...BUILT_IN_VIEWS.map((v): [string, string] => [v.id, t(`tracker.views.${v.id}`)]),
            ...user.map((v): [string, string] => [v.id, v.name]),
          ]}
          onChange={(e) => {
            const v = [...BUILT_IN_VIEWS, ...user].find((x) => x.id === e.target.value);
            if (v) { typed.current = false; ctx.setFilters((f) => ({ ...v.filters, q: f.q || '' })); }
          }}
        />
        <Button className="small" onClick={() => setSaving(true)}>{t('tracker.list.save_view')}</Button>
        {userView ? (
          <Button className="small" onClick={() => { M.saveViews(user.filter((v) => v.id !== userView.id)).catch(fail); }}>
            {t('tracker.list.delete_view')}
          </Button>
        ) : null}
        <IconButton
          icon="tabler/filter-off"
          label={t('tracker.list.clear')}
          onClick={() => { typed.current = false; setQ(''); ctx.setFilters({}); }}
        />
      </div>
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
        {M.FIELDS.map((key) => (
          <Select
            key={key}
            className="tw:w-auto"
            aria-label={t(`tracker.fields.${key}`)}
            value={String((ui.filters as Record<string, unknown>)[key] || '')}
            options={[['', t(`tracker.list.any.${key}`)], ...choices(ui.project, key).map((v): [string, string] => [v, v])]}
            onChange={(e) => set(key as keyof M.TrackerFilters, e.target.value)}
          />
        ))}
        <Select
          className="tw:w-auto"
          aria-label={t('tracker.fields.labels')}
          value={ui.filters.label || ''}
          options={[['', t('tracker.list.any.label')], ...labels.map((l): [string, string] => [l, l])]}
          onChange={(e) => set('label', e.target.value)}
        />
        <Select
          className="tw:w-auto"
          aria-label={t('tracker.fields.due')}
          value={ui.filters.due || ''}
          options={[['', t('tracker.list.any.due')], ...(['overdue', 'week', 'set'] as const).map((v): [string, string] => [v, t(`tracker.list.due.${v}`)])]}
          onChange={(e) => set('due', e.target.value)}
        />
        <label className="tw:inline-flex tw:items-center tw:gap-2" htmlFor="tr-open-only">
          <Checkbox id="tr-open-only" checked={!!ui.filters.open} onChange={(e) => set('open', e.target.checked)} />
          {t('tracker.list.open_only')}
        </label>
      </div>
      <Dialog open={saving} title={t('tracker.list.save_view')} onClose={() => setSaving(false)} form>
        <form className="form" onSubmit={(e) => { void saveView(e); }}>
          <Field label={t('tracker.list.view_name')} htmlFor="tr-view-name">
            <Input id="tr-view-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <div className="form-actions">
            <Button onClick={() => setSaving(false)}>{t('common.cancel')}</Button>
            <Button variant="primary" type="submit">{t('common.save')}</Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}

function BulkBar({ ctx, rows }: { ctx: Ctx; rows: M.PmItem[] }) {
  const { ui } = ctx;
  const [label, setLabel] = useState('');
  if (!ui.checked.size) return null;
  const ids = [...ui.checked];
  const projectIds = [...new Set(ids.map((id) => M.item(id)?.project).filter((p): p is string => !!p))];
  // A pick-list change is offered only for values every ticked item's project has.
  const common = (key: string) => (projectIds.length ? projectIds.map((p) => M.values(p, key)).reduce((a, b) => a.filter((v) => b.includes(v))) : []);
  const run = async (changes: Record<string, unknown>) => {
    try {
      let n = 0;
      await tracked('tracker', t('tracker.r.changed_many', { n: ids.length }), ids, async () => {
        n = await M.bulkUpdate(ids, changes as Partial<M.PmItem>);
      });
      notifyUndo('tracker', t('tracker.r.changed_many', { n }));
      ctx.setChecked(new Set());
    } catch (err) { fail(err as Error); }
  };
  return (
    <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:rounded-xo tw:bg-leaf-soft tw:p-2" role="region" aria-label={t('tracker.bulk.aria')}>
      <strong>{t('tracker.bulk.count', { n: ids.length })}</strong>
      {M.FIELDS.map((key) => (
        <Select
          key={key}
          className="tw:w-auto"
          data-fk={`tr-bulk-${key}`}
          aria-label={t(`tracker.bulk.set.${key}`)}
          value=""
          options={[['', t(`tracker.bulk.set.${key}`)], ...common(key).map((v): [string, string] => [v, v])]}
          onChange={(e) => { if (e.target.value) void run({ [key]: e.target.value }); }}
        />
      ))}
      <Input
        className="tw:max-w-[12rem]"
        placeholder={t('tracker.bulk.add_label')}
        aria-label={t('tracker.bulk.add_label')}
        value={label}
        onChange={(e) => setLabel(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && label.trim()) { void run({ addLabel: label.trim() }); setLabel(''); } }}
      />
      <Button className="small" data-fk="tr-bulk-close" onClick={() => { void run({ close: true }); }}>{t('tracker.bulk.close')}</Button>
      <Button className="small" onClick={() => ctx.setChecked(new Set(rows.filter((r) => !r.readOnly).map((r) => r.id)))}>{t('tracker.bulk.select_all')}</Button>
      <Button className="small" onClick={() => ctx.setChecked(new Set())}>{t('tracker.bulk.clear')}</Button>
    </div>
  );
}

/** The List view: search, filters, saved views, a sortable table drawn through useVirtualRows with no cap, and bulk changes to ticked rows. */
export function ListView({ ctx }: { ctx: Ctx }) {
  const { ui } = ctx;
  const menu = useItemMenu(ctx);
  const rows = useMemo(() => visible(ui), [ui.project, ui.filters, ui.sort, ctx.rev]); // eslint-disable-line react-hooks/exhaustive-deps
  const box = useRef<HTMLDivElement>(null);
  const v = useVirtualRows(rows.length, box, 44);
  useEffect(() => { ctx.setOrder(rows.map((r) => r.id)); }, [rows]); // eslint-disable-line react-hooks/exhaustive-deps

  const sortBy = (key: string) => {
    const on = ui.sort.key === key;
    ctx.setSort({ key, dir: on ? (-ui.sort.dir as 1 | -1) : 1 } as Sort);
  };
  const tick = (id: string, on: boolean) => {
    const next = new Set(ui.checked);
    if (on) next.add(id); else next.delete(id);
    ctx.setChecked(next);
  };
  const span = COLUMNS.length + 1;

  return (
    <>
      <Toolbar ctx={ctx} />
      <BulkBar ctx={ctx} rows={rows} />
      {rows.length === 0 ? <p className="empty">{t('tracker.list.empty')}</p> : null}
      {rows.length > 0 ? <p className="tw:text-muted tw:text-sm">{t('tracker.list.count', { n: rows.length })}</p> : null}
      {rows.length > 0 ? (
        <div ref={box} className="tr-scroll" style={{ maxHeight: '70vh', overflow: 'auto' }}>
          <table className="tw:w-full tw:border-collapse tw:text-sm" aria-label={t('tracker.list.table_aria')}>
            <thead>
              <tr>
                <th className="tw:p-2"><span className="tw:sr-only">{t('tracker.list.tick_head')}</span></th>
                {COLUMNS.map((key) => {
                  const on = ui.sort.key === key;
                  return (
                    <th key={key} scope="col" aria-sort={on ? (ui.sort.dir > 0 ? 'ascending' : 'descending') : 'none'} className="tw:text-left tw:p-2 tw:whitespace-nowrap">
                      <button type="button" className="tw:border-0 tw:bg-transparent tw:p-0 tw:font-semibold tw:text-muted tw:cursor-pointer" onClick={() => sortBy(key)}>
                        {t(`tracker.fields.${key}`)}{on ? (ui.sort.dir > 0 ? ' ▴' : ' ▾') : ''}
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {v.top > 0 ? <tr aria-hidden="true"><td colSpan={span} style={{ height: v.top, padding: 0, border: 0 }} /></tr> : null}
              {v.items.map((vi) => {
                const it = rows[vi.index];
                if (!it) return null;
                const sel = ui.selected === it.id;
                const closed = M.isClosed(it);
                const done = (it.checklist || []).filter((c) => c.done).length;
                return (
                  <tr
                    key={it.id}
                    data-id={it.id}
                    data-index={vi.index}
                    ref={v.measure}
                    {...menu.on(it.id)}
                    aria-selected={sel}
                    className={`tw:border-t tw:border-line ${sel ? 'tw:bg-leaf-soft' : ''} ${closed ? 'tw:text-muted' : ''}`}
                  >
                    <td className="tw:p-2">
                      {it.readOnly ? null : (
                        <Checkbox checked={ui.checked.has(it.id)} aria-label={t('tracker.list.tick', { ref: M.ref(it) })} onChange={(e) => tick(it.id, e.target.checked)} />
                      )}
                    </td>
                    {COLUMNS.map((key) => {
                      if (key === 'ref') {
                        return (
                          <td key={key} className="tw:p-2 tw:whitespace-nowrap">
                            <a
                              href={`#/tracker/${M.ref(it)}`}
                              onClick={ctx.embedded ? (e) => { e.preventDefault(); ctx.select(it.id); } : undefined}
                            >
                              {M.ref(it)}
                            </a>
                          </td>
                        );
                      }
                      if (key === 'title') {
                        return (
                          <td key={key} className="tw:p-2 tw:w-full">
                            <button type="button" className="tw:border-0 tw:bg-transparent tw:p-0 tw:text-left tw:font-semibold tw:cursor-pointer tw:text-ink" data-open={it.id} onClick={() => ctx.select(it.id)}>
                              {it.title || t('tracker.untitled')}
                            </button>
                            {(it.labels || []).length ? <span className="tw:ml-2 tw:text-muted tw:text-sm">{it.labels.join(', ')}</span> : null}
                            {(it.checklist || []).length ? (
                              <span className="tw:ml-2 tw:text-muted tw:text-sm">{t('tracker.checklist_progress', { done, all: it.checklist.length })}</span>
                            ) : null}
                          </td>
                        );
                      }
                      const overdue = key === 'due' && M.isOverdue(it);
                      return <td key={key} className={`tw:p-2 tw:whitespace-nowrap ${overdue ? 'tw:text-danger tw:font-semibold' : ''}`}>{cellText(it, key)}</td>;
                    })}
                  </tr>
                );
              })}
              {v.bottom > 0 ? <tr aria-hidden="true"><td colSpan={span} style={{ height: v.bottom, padding: 0, border: 0 }} /></tr> : null}
            </tbody>
          </table>
        </div>
      ) : null}
      {menu.node}
    </>
  );
}
