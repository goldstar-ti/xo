// Tracker widgets of the Canvas: Tracker due, Tracker summary and Tracker board (ports of static/js/tracker/widgets.js).
// They read the tracker model and NOBBIE's copy, which is fetched with GET only. Choosing an item opens it on the Tracker screen.
import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { fmtDay } from '/js/core.js';
import * as M from '/js/tracker/model.js';
import { loadNobbie, nobbieState, onNobbie } from '/js/tracker/nobbie.js';
import { BoardView } from '../../tracker/BoardView';
import type { Ctx } from '../../tracker/state';
import { t } from '../../xo/text';
import { registerWidget } from '../registry';
import { CwBody, useLive } from './time';

/** Redraws on a store change and on a NOBBIE change, and asks for NOBBIE's items once if nobody has. */
function useTrackerLive(): number {
  const rev = useRef(0);
  const sub = useCallback((fn: () => void) => onNobbie(() => { rev.current += 1; fn(); }), []);
  const nb = useSyncExternalStore(sub, () => rev.current);
  const sv = useLive();
  useEffect(() => {
    if (nobbieState().enabled == null) void loadNobbie();
  }, []);
  return sv * 1000 + nb;
}

const open = (it: M.PmItem) => { location.hash = `#/tracker/${M.ref(it)}`; };

// ---- Due ----
/** Open items with a due date, soonest first; overdue ones first of all. */
function DueBody() {
  useTrackerLive();
  const rows = M.items().filter((it) => it.due && !M.isClosed(it)).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 30);
  if (!rows.length) return <CwBody><p className="empty">{t('tracker.widgets.due_empty')}</p></CwBody>;
  return (
    <CwBody>
      <ul className="tw:flex tw:flex-col tw:gap-1 tw:text-sm">
        {rows.map((it) => (
          <li key={it.id}>
            <a className="tw:flex tw:w-full tw:gap-2 tw:text-left" href={`#/tracker/${M.ref(it)}`}>
              <span className={`tw:w-24 tw:flex-none ${M.isOverdue(it) ? 'tw:text-danger tw:font-semibold' : 'tw:text-muted'}`}>{fmtDay(it.due)}</span>
              <span className="tw:font-figures tw:text-muted tw:flex-none">{M.ref(it)}</span>
              <span className="tw:text-ink">{it.title}</span>
            </a>
          </li>
        ))}
      </ul>
    </CwBody>
  );
}
registerWidget({ id: 'tracker-due', icon: 'tabler/alarm', w: 8, h: 12, opts: [], Body: DueBody });

// ---- Summary ----
const COLS = ['open', 'overdue', 'needs_test', 'closed_week'] as const;

/** Per project: open, overdue, needs test and closed in the last seven days. */
function SummaryBody() {
  useTrackerLive();
  const all = M.projects();
  if (!all.length) return <CwBody><p className="empty">{t('tracker.no_projects')}</p></CwBody>;
  const week = Date.now() - 7 * 86400000;
  return (
    <CwBody>
      <table className="tw:w-full tw:border-collapse tw:text-sm" aria-label={t('tracker.widgets.summary_aria')}>
        <thead>
          <tr>
            <th className="tw:p-1 tw:text-left">{t('tracker.fields.project')}</th>
            {COLS.map((c) => <th key={c} scope="col" className="tw:p-1 tw:text-right">{t(`tracker.widgets.${c}`)}</th>)}
          </tr>
        </thead>
        <tbody>
          {all.map((p) => {
            const its = M.items(p.id);
            const n = {
              open: its.filter((i) => !M.isClosed(i)).length,
              overdue: its.filter(M.isOverdue).length,
              needs_test: its.filter((i) => i.status === 'needs test').length,
              closed_week: its.filter((i) => i.closed_at && Date.parse(i.closed_at) >= week).length,
            };
            return (
              <tr key={p.id} className="tw:border-t tw:border-line">
                <th scope="row" className="tw:p-1 tw:text-left"><a href="#/tracker">{p.name}</a></th>
                {COLS.map((c) => (
                  <td key={c} className={`tw:p-1 tw:text-right tw:font-figures ${c === 'overdue' && n[c] ? 'tw:text-danger tw:font-semibold' : ''}`}>{String(n[c])}</td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </CwBody>
  );
}
registerWidget({ id: 'tracker-summary', icon: 'tabler/chart-bar', w: 8, h: 10, opts: [], Body: SummaryBody });

// ---- Board ----
/** The board of the project last chosen on the Tracker screen (or all projects). */
function BoardBody() {
  const rev = useTrackerLive();
  let saved: { project?: string } = {};
  try { saved = JSON.parse(localStorage.getItem('xo-tracker') || '{}') || {}; } catch { /* default to all projects */ }
  const project = saved.project && M.project(saved.project) ? saved.project : 'all';
  const ctx = useMemo<Ctx>(() => ({
    ui: { project, tab: 'board', filters: {}, sort: { key: 'priority', dir: 1 }, selected: null, checked: new Set<string>(), order: [] },
    rev,
    embedded: true,
    dialog: null,
    ask: () => {},
    select: (id) => { const it = id ? M.item(id) : null; if (it) open(it); },
    newItem: () => {},
    setTab: () => {},
    setProject: () => {},
    setFilters: () => {},
    setSort: () => {},
    setChecked: () => {},
    setOrder: () => {},
    current: () => null,
    redraw: () => {},
  }), [project, rev]);
  if (!M.projects().length) return <CwBody><p className="empty">{t('tracker.no_projects')}</p></CwBody>;
  return <CwBody><BoardView ctx={ctx} /></CwBody>;
}
registerWidget({ id: 'tracker-board', icon: 'tabler/layout-kanban', w: 16, h: 20, opts: [], Body: BoardBody });
