import { useMemo, useState, type ReactNode } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { fmtDay, toDate, today } from '/js/core.js';
import * as lookups from '/js/lookups.js';
import * as store from '/js/store.js';
import { defsOf } from '../tasks/custom';
import { Disclosure, PlainLink, Segmented } from '../ui';
import { t } from '../xo/text';
import { catPoints, numberRows, rangeDays, RANGES, useCheckins, wordCounts, type CatPoint } from './history';
import { FUEL, SIGNS } from './model';

const SHORT = new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short' });
const tickDay = (days: string[]) => (i: number) => (days[i] ? SHORT.format(toDate(days[i])) : '');
const weekTicks = (days: string[]) => days.map((_, i) => i).filter((i) => i % 7 === 0);
const MARGIN = { top: 8, right: 16, bottom: 8, left: 8 };
const LEGEND_FORMAT = (k: unknown) => t(`checkin.r.charts.${String(k)}`);

/** The hover text of a mark: the day and the answer as given, a word and its count, or a day and its numbers. */
function Tip({ active, payload }: { active?: boolean; payload?: any[] }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload || {};
  if (p.word !== undefined) return <div className="ci-tip">{p.word + ', ' + t('checkin.r.charts.tip_times', { n: p.n })}</div>;
  if (p.text !== undefined) return <div className="ci-tip">{fmtDay(p.day) + ': ' + p.text}</div>;
  return (
    <div className="ci-tip">
      {fmtDay(p.day)}
      {payload.map((x) => (x.value == null ? null : <div key={String(x.dataKey)}>{`${t(`checkin.r.charts.${x.dataKey}`)}: ${x.value}`}</div>))}
    </div>
  );
}
const TIP = <Tip />;

/** A chart with its title, a table of the same answers and an empty note. */
function ChartFrame({
  id,
  title,
  empty,
  head,
  rows,
  children,
}: {
  id: string;
  title: string;
  empty: boolean;
  head: string[];
  rows: string[][];
  children: ReactNode;
}) {
  return (
    <figure className="ci-chart" data-chart={id}>
      <figcaption>
        <h3>{title}</h3>
      </figcaption>
      {empty ? (
        <p className="empty">{t('checkin.r.charts.none')}</p>
      ) : (
        <div role="img" aria-label={t('checkin.r.charts.aria', { title })}>
          {children}
        </div>
      )}
      <Disclosure title={t('checkin.r.charts.table')} className="ci-table-fold">
        <table className="ci-table">
          <thead>
            <tr>
              {head.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {r.map((c, k) => (
                  <td key={k}>{c}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Disclosure>
    </figure>
  );
}

/** Answers from a list, one row per answer: a mark where the answer was given on a day. */
function CategoryChart({ id, title, days, cats, points }: { id: string; title: string; days: string[]; cats: string[]; points: CatPoint[] }) {
  const ticks = useMemo(() => weekTicks(days), [days]);
  const fmtX = useMemo(() => tickDay(days), [days]);
  const yTicks = useMemo(() => cats.map((_, k) => k), [cats]);
  const domainX = useMemo(() => [0, days.length - 1], [days]);
  const domainY = useMemo(() => [-0.5, cats.length - 0.5], [cats]);
  const fmtY = useMemo(() => (v: number) => cats[v] ?? '', [cats]);
  const rows = useMemo(() => [...points].reverse().map((p) => [fmtDay(p.day), p.text]), [points]);
  return (
    <ChartFrame id={id} title={title} empty={!points.length} head={[t('checkin.r.charts.day'), t('checkin.r.charts.answer')]} rows={rows}>
      <ResponsiveContainer width="100%" height={Math.max(140, cats.length * 36 + 56)}>
        <ScatterChart margin={MARGIN}>
          <CartesianGrid vertical={false} />
          <XAxis type="number" dataKey="i" domain={domainX} ticks={ticks} tickFormatter={fmtX} />
          <YAxis type="number" dataKey="v" domain={domainY} ticks={yTicks} interval={0} width={120} tickFormatter={fmtY} />
          <Tooltip cursor={false} content={TIP} />
          <Scatter data={points} fill="currentColor" isAnimationActive={false} />
        </ScatterChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}

/** How often each word was picked, as bars. */
function WordBars({ id, title, rows }: { id: string; title: string; rows: { word: string; n: number }[] }) {
  const table = useMemo(() => rows.map((r) => [r.word, String(r.n)]), [rows]);
  return (
    <ChartFrame id={id} title={title} empty={!rows.length} head={[t('checkin.r.charts.word'), t('checkin.r.charts.times')]} rows={table}>
      <ResponsiveContainer width="100%" height={rows.length * 28 + 40}>
        <BarChart layout="vertical" data={rows} margin={MARGIN}>
          <CartesianGrid horizontal={false} />
          <XAxis type="number" allowDecimals={false} />
          <YAxis type="category" dataKey="word" width={160} interval={0} />
          <Tooltip cursor={false} content={TIP} />
          <Bar dataKey="n" fill="currentColor" isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}

/** A number field over time, morning and evening as two lines. */
function NumberChart({ id, title, days, rows }: { id: string; title: string; days: string[]; rows: ReturnType<typeof numberRows> }) {
  const ticks = useMemo(() => weekTicks(days), [days]);
  const fmtX = useMemo(() => tickDay(days), [days]);
  const domainX = useMemo(() => [0, days.length - 1], [days]);
  const empty = rows.every((r) => r.morning === null && r.evening === null);
  const table = useMemo(
    () => [...rows].reverse().filter((r) => r.morning !== null || r.evening !== null).map((r) => [fmtDay(r.day), String(r.morning ?? ''), String(r.evening ?? '')]),
    [rows],
  );
  return (
    <ChartFrame id={id} title={title} empty={empty} head={[t('checkin.r.charts.day'), t('checkin.r.charts.morning'), t('checkin.r.charts.evening')]} rows={table}>
      <ResponsiveContainer width="100%" height={200}>
        <LineChart data={rows} margin={MARGIN}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="i" type="number" domain={domainX} ticks={ticks} tickFormatter={fmtX} />
          <YAxis allowDecimals width={40} />
          <Tooltip content={TIP} />
          <Legend formatter={LEGEND_FORMAT} />
          <Line dataKey="morning" stroke="currentColor" dot connectNulls={false} isAnimationActive={false} />
          <Line dataKey="evening" stroke="currentColor" strokeDasharray="4 3" dot connectNulls={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}

/** The charts page (/r/#/checkin/history): the owner's own answers over time, never scored. */
export function CheckinCharts() {
  const [weeks, setWeeks] = useState(RANGES[0]);
  const day = today();
  const days = useMemo(() => rangeDays(day, weeks), [day, weeks]);
  const rows = useCheckins(days[0]);
  const logSigns = !!store.settings().logSigns;
  const fieldDefs = defsOf('checkin').filter((d) => d.type === 'number');
  const sleep = useMemo(() => catPoints(rows, days, 'morning', 'sleep', lookups.rows('sleep').map((r) => r.text)), [rows, days]);
  const fuel = useMemo(() => catPoints(rows, days, 'morning', 'fuel', FUEL()), [rows, days]);
  const signs = useMemo(() => catPoints(rows, days, 'evening', 'signs', SIGNS()), [rows, days]);
  const body = useMemo(() => wordCounts(rows, days, ['morning', 'evening'], 'body'), [rows, days]);
  const did = useMemo(() => wordCounts(rows, days, ['evening'], 'did'), [rows, days]);
  const defKey = fieldDefs.map((d) => d.id).join(',');
  const numbers = useMemo(
    () => fieldDefs.map((d) => ({ def: d, rows: numberRows(rows, days, d.id) })),
    // The definitions are read from the store; their ids stand for them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, days, defKey],
  );
  const options = useMemo(() => RANGES.map((n): [string, string] => [String(n), t('checkin.r.charts.weeks', { n })]), []);
  return (
    <>
      <header className="page-head" data-checkin-charts="">
        <h1>{t('checkin.r.charts.title')}</h1>
        <div className="actions">
          <Segmented label={t('checkin.r.charts.range_aria')} options={options} value={String(weeks)} onChange={(v) => setWeeks(Number(v))} fk="ci-range" />
          <PlainLink href="#/checkin">{t('checkin.r.charts.back')}</PlainLink>
        </div>
      </header>
      <p className="note">{t('checkin.r.charts.intro')}</p>
      <div className="ci-charts">
        <CategoryChart id="sleep" title={t('checkin.r.charts.sleep')} days={days} {...sleep} />
        <CategoryChart id="fuel" title={t('checkin.r.charts.fuel')} days={days} {...fuel} />
        {logSigns ? <CategoryChart id="signs" title={t('checkin.r.charts.signs')} days={days} {...signs} /> : null}
        <WordBars id="body" title={t('checkin.r.charts.body')} rows={body} />
        <WordBars id="did" title={t('checkin.r.charts.did')} rows={did} />
        {numbers.map((n) => (
          <NumberChart key={n.def.id} id={`field-${n.def.id}`} title={t('checkin.r.charts.field', { name: n.def.name })} days={days} rows={n.rows} />
        ))}
      </div>
    </>
  );
}
