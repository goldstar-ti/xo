import { useEffect, useMemo, useState } from 'react';
import * as M from '/js/tracker/model.js';
import { fmtDay, fmtTime, hm } from '/js/core.js';
import { Button, Select, Textarea, VirtualList, notify } from '../ui';
import { t } from '../xo/text';
import { CARD_CLASS, CardFace } from './BoardView';
import { eventText } from './Detail';
import { visible } from './ListView';
import { useItemMenu } from './menu';
import type { Ctx } from './state';

const fail = (err: Error) => notify(err.message, { kind: 'bad' });
/** The items in scope: the chosen project, or all of them. */
const scope = (project: string) => M.items(project === 'all' ? null : project);
const ymdOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Keeps the list order j and k step through in step with the rows a report shows. */
function useOrder(ctx: Ctx, rows: M.PmItem[]) {
  useEffect(() => { ctx.setOrder(rows.map((r) => r.id)); }, [rows]); // eslint-disable-line react-hooks/exhaustive-deps
}

function TestCard({ it, ctx }: { it: M.PmItem; ctx: Ctx }) {
  const [note, setNote] = useState('');
  const l = M.lists(it.project);
  const passTo = l.status.find((s) => s.v === 'verified') ? 'verified' : l.status.find((s) => s.closed)?.v;
  const failTo = M.values(it.project, 'status').includes('in progress') ? 'in progress' : M.values(it.project, 'status')[0];
  return (
    <article className="tw:flex tw:flex-col tw:gap-2 tw:border-t tw:border-line tw:py-3" data-id={it.id}>
      <button type="button" className="tw:border-0 tw:bg-transparent tw:p-0 tw:text-left tw:font-semibold tw:cursor-pointer" onClick={() => ctx.select(it.id)}>
        {M.ref(it)} {it.title}
      </button>
      {it.test_steps ? <p className="pre tw:text-sm">{it.test_steps}</p> : <p className="tw:text-muted tw:text-sm">{t('tracker.needs_test.no_steps')}</p>}
      {it.readOnly ? null : (
        <>
          <Textarea rows={2} placeholder={t('tracker.needs_test.fail_note')} aria-label={t('tracker.needs_test.fail_note')} value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="tw:flex tw:gap-2">
            <Button variant="primary" className="small" data-fk="tr-pass" onClick={() => { M.updateItem(it.id, { status: passTo }).catch(fail); }}>{t('tracker.needs_test.pass')}</Button>
            <Button
              className="small"
              data-fk="tr-fail"
              onClick={() => {
                M.updateItem(it.id, { status: failTo })
                  .then(() => (note.trim() ? M.addComment(it.id, note.trim()) : undefined))
                  .catch(fail);
              }}
            >
              {t('tracker.needs_test.fail')}
            </Button>
          </div>
        </>
      )}
    </article>
  );
}

/** Needs test: items waiting for a check, with their test steps and Pass or Fail. */
export function NeedsTest({ ctx }: { ctx: Ctx }) {
  const { ui } = ctx;
  const rows = useMemo(
    () => scope(ui.project).filter((it) => it.status === 'needs test' && M.matches(it, { q: ui.filters.q })),
    [ui.project, ui.filters.q, ctx.rev], // eslint-disable-line react-hooks/exhaustive-deps
  );
  useOrder(ctx, rows);
  return (
    <>
      <p className="note">{t('tracker.needs_test.intro')}</p>
      {rows.length ? rows.map((it) => <TestCard key={it.id} it={it} ctx={ctx} />) : <p className="empty">{t('tracker.needs_test.empty')}</p>}
    </>
  );
}

function HandoverCards({ rows, ctx }: { rows: M.PmItem[]; ctx: Ctx }) {
  const menu = useItemMenu(ctx);
  return (
    <>
      <div className="tw:grid tw:gap-2 tw:sm:grid-cols-2">
        {rows.map((it) => (
          <button key={it.id} type="button" className={CARD_CLASS} data-id={it.id} onClick={() => ctx.select(it.id)} {...menu.on(it.id)}>
            <CardFace it={it} />
          </button>
        ))}
      </div>
      {menu.node}
    </>
  );
}

/** Handover: items of kind "handover", done against open. */
export function Handover({ ctx }: { ctx: Ctx }) {
  const { ui } = ctx;
  const rows = useMemo(() => scope(ui.project).filter((it) => it.kind === 'handover'), [ui.project, ctx.rev]); // eslint-disable-line react-hooks/exhaustive-deps
  useOrder(ctx, rows);
  const done = rows.filter(M.isClosed);
  const open = rows.filter((r) => !M.isClosed(r));
  const pct = rows.length ? Math.round((done.length / rows.length) * 100) : 0;
  return (
    <>
      <p className="note">{t('tracker.handover.intro')}</p>
      {!rows.length ? <p className="empty">{t('tracker.handover.empty')}</p> : null}
      {rows.length ? (
        <>
          <p className="tw:font-semibold">{t('tracker.handover.progress', { done: done.length, all: rows.length, pct })}</p>
          <div className="tw:h-3 tw:rounded-pill tw:bg-surface tw:border-rule tw:border-line" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={t('tracker.handover.bar')}>
            <div className="tw:h-full tw:rounded-pill tw:bg-leaf" style={{ width: `${pct}%` }} />
          </div>
          <HandoverCards rows={open} ctx={ctx} />
          {done.length ? (
            <details>
              <summary>{t('tracker.handover.done_n', { n: done.length })}</summary>
              <HandoverCards rows={done} ctx={ctx} />
            </details>
          ) : null}
        </>
      ) : null}
    </>
  );
}

/** The fields a pivot can count by. */
export const PIVOT_FIELDS = ['status', 'kind', 'priority', 'area', 'owner', 'project', 'label', 'due'];

function pivotValues(it: M.PmItem, key: string): string[] {
  if (key === 'project') return [M.project(it.project)?.name || '?'];
  if (key === 'label') return (it.labels || []).length ? it.labels : [t('tracker.pivot.none')];
  if (key === 'due') return [!it.due ? t('tracker.pivot.no_due') : M.isOverdue(it) ? t('tracker.pivot.overdue') : t('tracker.pivot.due_later')];
  return [String((it as unknown as Record<string, unknown>)[key] || t('tracker.pivot.none'))];
}

/** Pivot: counts of items by one field down and another across. A number opens those items in the List. */
export function Pivot({ ctx }: { ctx: Ctx }) {
  const { ui } = ctx;
  const [down, setDown] = useState('status');
  const [across, setAcross] = useState('priority');
  const rows = useMemo(
    () => visible({ project: ui.project, filters: ui.filters, sort: { key: 'ref', dir: 1 } }),
    [ui.project, ui.filters, ctx.rev], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const { counts, rk, ck } = useMemo(() => {
    const counts = new Map<string, number>();
    const rowKeys = new Set<string>();
    const colKeys = new Set<string>();
    for (const it of rows) {
      for (const r of pivotValues(it, down)) {
        for (const c of pivotValues(it, across)) {
          rowKeys.add(r);
          colKeys.add(c);
          counts.set(`${r}\u0000${c}`, (counts.get(`${r}\u0000${c}`) || 0) + 1);
        }
      }
    }
    return { counts, rk: [...rowKeys].sort(), ck: [...colKeys].sort() };
  }, [rows, down, across]);
  const sum = (pred: (k: string[]) => boolean) => [...counts].filter(([k]) => pred(k.split('\u0000'))).reduce((a, [, v]) => a + v, 0);
  // A cell sets the list filters it can express and opens the List.
  const drill = (r: string | null, c: string | null) => {
    const f: Record<string, unknown> = { ...ui.filters, open: false };
    for (const [key, v] of [[down, r], [across, c]] as const) {
      if (M.FIELDS.includes(key) && v != null) f[key] = v;
      if (key === 'label' && v != null && v !== t('tracker.pivot.none')) f.label = v;
    }
    ctx.setFilters(f as M.TrackerFilters);
    ctx.setTab('list');
  };
  const options = PIVOT_FIELDS.map((f): [string, string] => [f, t(`tracker.fields.${f}`)]);
  return (
    <>
      <p className="note">{t('tracker.pivot.intro')}</p>
      <div className="tw:flex tw:flex-wrap tw:gap-2">
        <Select className="tw:w-auto" aria-label={t('tracker.pivot.rows')} value={down} options={options} onChange={(e) => setDown(e.target.value)} />
        <Select className="tw:w-auto" aria-label={t('tracker.pivot.cols')} value={across} options={options} onChange={(e) => setAcross(e.target.value)} />
      </div>
      {rows.length ? (
        <div className="tw:overflow-x-auto">
          <table className="tw:border-collapse tw:text-sm" aria-label={t('tracker.pivot.table_aria')}>
            <thead>
              <tr>
                <th className="tw:p-2" />
                {ck.map((c) => <th key={c} scope="col" className="tw:p-2 tw:text-right">{c}</th>)}
                <th scope="col" className="tw:p-2 tw:text-right">{t('tracker.pivot.total')}</th>
              </tr>
            </thead>
            <tbody>
              {rk.map((r) => (
                <tr key={r} className="tw:border-t tw:border-line">
                  <th scope="row" className="tw:p-2 tw:text-left">{r}</th>
                  {ck.map((c) => <PivotCell key={c} n={counts.get(`${r}\u0000${c}`) || 0} onOpen={() => drill(r, c)} />)}
                  <PivotCell n={sum(([a]) => a === r)} onOpen={() => drill(r, null)} />
                </tr>
              ))}
              <tr className="tw:border-t tw:border-line tw:font-semibold">
                <th scope="row" className="tw:p-2 tw:text-left">{t('tracker.pivot.total')}</th>
                {ck.map((c) => <PivotCell key={c} n={sum(([, b]) => b === c)} onOpen={() => drill(null, c)} />)}
                <td className="tw:p-2 tw:text-right tw:font-figures">{rows.length}</td>
              </tr>
            </tbody>
          </table>
        </div>
      ) : <p className="empty">{t('tracker.list.empty')}</p>}
    </>
  );
}

function PivotCell({ n, onOpen }: { n: number; onOpen: () => void }) {
  return (
    <td className="tw:p-2 tw:text-right tw:font-figures">
      {n ? <button type="button" className="tw:border-0 tw:bg-transparent tw:p-0 tw:cursor-pointer tw:text-leaf" onClick={onOpen}>{n}</button> : ''}
    </td>
  );
}

type HistoryRow = { key: string; head: string } | { key: string; ev: M.PmItem['events'][number]; it: M.PmItem };

/** History: every change across the items in scope, newest first, with no cap. */
export function History({ ctx }: { ctx: Ctx }) {
  const { ui } = ctx;
  const rows = useMemo<HistoryRow[]>(() => {
    const items = scope(ui.project).filter((it) => M.matches(it, { q: ui.filters.q }));
    const all = items
      .flatMap((it) => (it.events || []).map((ev, n) => ({ ev, it, n })))
      .sort((a, b) => b.ev.at.localeCompare(a.ev.at));
    const out: HistoryRow[] = [];
    let day = '';
    for (const { ev, it, n } of all) {
      const d = ev.at.slice(0, 10);
      if (d !== day) {
        day = d;
        out.push({ key: `day:${d}`, head: d });
      }
      out.push({ key: `${it.id}:${n}`, ev, it });
    }
    return out;
  }, [ui.project, ui.filters.q, ctx.rev]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <p className="note">{t('tracker.history.intro')}</p>
      {rows.length ? (
        <VirtualList
          items={rows}
          getKey={(r) => r.key}
          label={t('tracker.tabs.history')}
          estimate={32}
          className="tw:flex tw:flex-col tw:text-sm"
          render={(r) =>
            'head' in r ? (
              <p className="tw:pt-3 tw:font-semibold">{fmtDay(r.head)}</p>
            ) : (
              <p className="tw:flex tw:gap-2 tw:py-0.5">
                <span className="tw:text-muted tw:w-16 tw:flex-none">{fmtTime(hm(new Date(r.ev.at)))}</span>
                <button type="button" className="tw:border-0 tw:bg-transparent tw:p-0 tw:text-left tw:cursor-pointer tw:text-leaf tw:flex-none" onClick={() => ctx.select(r.it.id)}>{M.ref(r.it)}</button>
                <span>{eventText(r.ev)}</span>
              </p>
            )
          }
        />
      ) : <p className="empty">{t('tracker.history.empty')}</p>}
    </>
  );
}

/** Activity: items opened and closed each week, the last twelve weeks. */
export function Activity({ ctx }: { ctx: Ctx }) {
  const { ui } = ctx;
  const rows = useMemo(() => scope(ui.project), [ui.project, ctx.rev]); // eslint-disable-line react-hooks/exhaustive-deps
  const weeks = useMemo(() => {
    const monday = new Date();
    monday.setHours(0, 0, 0, 0);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    const out: { start: string; opened: number; closed: number }[] = [];
    for (let i = 11; i >= 0; i--) {
      const start = new Date(monday);
      start.setDate(start.getDate() - i * 7);
      const end = new Date(start);
      end.setDate(end.getDate() + 7);
      const inWeek = (iso: string) => !!iso && Date.parse(iso) >= start.getTime() && Date.parse(iso) < end.getTime();
      out.push({ start: ymdOf(start), opened: rows.filter((it) => inWeek(it.created)).length, closed: rows.filter((it) => inWeek(it.closed_at)).length });
    }
    return out;
  }, [rows]);
  const max = Math.max(1, ...weeks.flatMap((w) => [w.opened, w.closed]));
  const bar = (n: number, cls: string) => <div className={`tw:h-3 tw:rounded-pill ${cls}`} style={{ width: `${(n / max) * 100}%` }} />;
  const open = rows.filter((it) => !M.isClosed(it)).length;
  return (
    <>
      <p className="note">{t('tracker.activity.intro')}</p>
      <p className="tw:font-semibold">{t('tracker.activity.open_now', { n: open, overdue: rows.filter(M.isOverdue).length })}</p>
      <table className="tw:w-full tw:max-w-2xl tw:border-collapse tw:text-sm" aria-label={t('tracker.activity.table_aria')}>
        <thead>
          <tr>
            <th scope="col" className="tw:p-2 tw:text-left">{t('tracker.activity.week')}</th>
            <th scope="col" className="tw:p-2 tw:text-right">{t('tracker.activity.opened')}</th>
            <th scope="col" className="tw:p-2 tw:text-right">{t('tracker.activity.closed')}</th>
            <th scope="col" className="tw:p-2 tw:w-1/2"><span className="tw:sr-only">{t('tracker.activity.bars')}</span></th>
          </tr>
        </thead>
        <tbody>
          {weeks.map((w) => (
            <tr key={w.start} className="tw:border-t tw:border-line">
              <td className="tw:p-2">{fmtDay(w.start)}</td>
              <td className="tw:p-2 tw:text-right tw:font-figures">{w.opened}</td>
              <td className="tw:p-2 tw:text-right tw:font-figures">{w.closed}</td>
              <td className="tw:p-2"><div className="tw:flex tw:flex-col tw:gap-1">{bar(w.opened, 'tw:bg-ochre')}{bar(w.closed, 'tw:bg-leaf')}</div></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="tw:text-muted tw:text-sm">{t('tracker.activity.key')}</p>
    </>
  );
}
