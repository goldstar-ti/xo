// Time widgets of the Bridge: clock, date calculator, week strip, month calendar and countdown (ports of bridgewidgets.js).
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { buildClockFace, runClock } from '/js/clockface.js';
import { daysInYear, GRAINS, addAt, addPeriod, convertAt, diff, diffAt, parseAt, unitsAt, yearFacts } from '/js/datecalc.js';
import { addDays, daysBetween, fmtDay, fmtLong, fmtMoney, fmtTime, relDay, toDate, today } from '/js/core.js';
import { FAMILIES } from '/js/family-themes.js';
import { strftime } from '/js/strftime.js';
import * as store from '/js/store.js';
import { FormatBuilder } from '../../appearance/FormatBuilder';
import { Button, ColourField, IconButton, Input, Popover, Segmented, Select, Toggle, notify } from '../../ui';
import { useLook } from '../../xo/look';
import { useStore } from '../../xo/store';
import { t, text } from '../../xo/text';
import { registerWidget, useTick, type WidgetCtx, type WidgetTool } from '../registry';

/** A widget string from canvas.cw.<key>. */
export const cw = (key: string, vars?: Record<string, string | number>): string => t(`canvas.cw.${key}`, vars);
const pad = (n: number) => String(n).padStart(2, '0');
const tool = (key: string, ico: string, label: string, run: WidgetTool['run']): WidgetTool => ({ key, ico, label, run });

/** Redraws the caller whenever the shared store changes. */
export const useLive = (): number => useStore((s) => s.version(), []);

/** The body every Bridge widget draws inside: the `cw-body` class carries their styles and the container query. */
export function CwBody({ children, ...rest }: { children?: ReactNode; [k: string]: unknown }) {
  return <div className="cw-body" {...rest}>{children}</div>;
}

/** Asks a mounted widget body to open its own editor beside the button that was pressed (clock lines, shortcuts). */
export const WIDGET_EDIT = 'xo:widget-edit';
export function askEdit(id: string, what: string, anchor?: HTMLElement): void {
  window.dispatchEvent(new CustomEvent(WIDGET_EDIT, { detail: { id, what, anchor } }));
}
/** Listens for askEdit for one widget and what; returns the anchor to open beside, or null while closed. */
export function useEditAsk(id: string, what: string): [HTMLElement | null, boolean, (open: boolean) => void] {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent).detail;
      if (d?.id !== id || d?.what !== what) return;
      setAnchor(d.anchor && d.anchor.isConnected ? d.anchor : null);
      setOpen(true);
    };
    window.addEventListener(WIDGET_EDIT, on);
    return () => window.removeEventListener(WIDGET_EDIT, on);
  }, [id, what]);
  return [anchor, open, setOpen];
}

// ---- Clock ----
const CLOCK_FACTS = ['quarter', 'week', 'days_done', 'weeks_done', 'days_left', 'weeks_left'];
const CLOCK_PARTS = ['face', 'rim', 'tick', 'quarter', 'num', 'hand', 'sec', 'hub', 'text'];
const THEME_VARS = ['nh', 'nc', 'ah', 'ac', 'wh', 'al', 'ad', 'pl'];
const HEX_RE = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;
export const DEFAULT_ROWS = ['%-I:%M %p', '%A %-d %B'];
const cleanRows = (v: unknown) => (Array.isArray(v) ? v.filter((r) => typeof r === 'string').slice(0, 20).map((r) => r.slice(0, 120)) : undefined);

interface ClockColours { from: 'app' | 'family' | 'own'; theme: string; [part: string]: string }
/** A clock's colours: from the app, a theme family or its own parts; undefined when not set or not valid. */
function cleanClockColours(v: any): ClockColours | undefined {
  if (!v || typeof v !== 'object' || !['app', 'family', 'own'].includes(v.from)) return undefined;
  const out: ClockColours = { from: v.from, theme: typeof v.theme === 'string' ? v.theme.slice(0, 60) : '' };
  for (const k of CLOCK_PARTS) out[k] = typeof v[k] === 'string' && HEX_RE.test(v[k]) ? v[k].toLowerCase() : '';
  return out;
}

/** Puts the clock's colours on its root: a family through the theme numbers, its own as one variable per part. */
function paintClockColours(root: HTMLElement, colours: unknown): void {
  const c = cleanClockColours(colours);
  const th = c?.from === 'family' ? FAMILIES.flatMap((f) => f.themes).find((x) => x.id === c.theme) : null;
  root.classList.toggle('themed', !!th);
  for (const k of THEME_VARS) { if (th) root.style.setProperty(`--${k}`, String(th.c[k])); else root.style.removeProperty(`--${k}`); }
  for (const k of CLOCK_PARTS) {
    if (c?.from === 'own' && c[k]) root.style.setProperty(`--clk-${k}`, c[k]); else root.style.removeProperty(`--clk-${k}`);
  }
  root.classList.toggle('has-text', c?.from === 'own' && !!c.text);
}

/** The colour section of the clock editor: From the app, a family or its own parts. */
function ClockColourEditor({ ctx }: { ctx: WidgetCtx }) {
  const cur: ClockColours = cleanClockColours(ctx.opts.colours) || { from: 'app', theme: '', ...Object.fromEntries(CLOCK_PARTS.map((k) => [k, ''])) };
  const save = (patch: Record<string, string>) => ctx.setOpts({ colours: { ...cur, ...patch } }, 'clock_colours');
  const themes: [string, [string, string][]][] = FAMILIES.map((f) => [f.name, f.themes.map((th): [string, string] => [th.id, th.name])]);
  return (
    <div className="cw-clk">
      <h3>{t('canvas.clockc.heading')}</h3>
      <Segmented
        label={t('canvas.clockc.from')}
        options={[['app', t('canvas.clockc.from_app')], ['family', t('canvas.clockc.from_family')], ['own', t('canvas.clockc.from_own')]]}
        value={cur.from}
        onChange={(v) => save({ from: v })}
      />
      {cur.from === 'family' ? (
        <Select
          aria-label={t('canvas.clockc.theme')}
          data-fk="clock-theme"
          value={cur.theme}
          options={[['', t('canvas.clockc.theme')], ...themes]}
          onChange={(e) => save({ theme: e.target.value })}
        />
      ) : null}
      {cur.from === 'own' ? (
        <div className="cw-clk-own">
          {CLOCK_PARTS.map((k) => (
            <div key={k} className="cw-clk-row">
              <span>{t(`canvas.clockc.${k}`)}</span>
              <ColourField value={cur[k] || '#808080'} label={t(`canvas.clockc.${k}`)} data-fk={`clock-col-${k}`} onChange={(v) => save({ [k]: v })} />
              <button type="button" className="xo-link" data-fk={`clock-col-${k}-reset`} onClick={() => save({ [k]: '' })}>{t('canvas.clockc.clear')}</button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** The clock editor: the strftime line builder and the colours, in a popover beside the Format button. */
function ClockEditor({ ctx, anchor, onClose }: { ctx: WidgetCtx; anchor: HTMLElement | null; onClose: () => void }) {
  const anchorRef = useMemo(() => ({ current: anchor }), [anchor]);
  const rows = cleanRows(ctx.opts.rows) || DEFAULT_ROWS;
  return (
    <Popover open wide form={false} title={t('canvas.fmt.title')} anchorRef={anchorRef} onClose={onClose}>
      <div className="cw-fmt-edit">
        <FormatBuilder rows={rows} onChange={(r) => ctx.setOpts({ rows: r }, 'clock_rows')} />
        <div className="row">
          <Button variant="row" className="link" onClick={() => ctx.setOpts({ rows: null, colours: null }, 'clock_rows')}>{t('canvas.fmt.reset')}</Button>
        </div>
        <ClockColourEditor ctx={ctx} />
      </div>
    </Popover>
  );
}

/** The analogue face: the svg is kept between draws so the hands keep moving; options rebuild or retune it. */
function ClockFace({ o }: { o: Record<string, any> }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    buildClockFace(svg, { dial: o.dial, hands: o.hands, label: cw('clock.label') });
    el.replaceChildren(svg);
    runClock(svg, { sweep: o.sweep, animate: o.animate });
    return () => { el.replaceChildren(); };
  }, [o.dial, o.hands, o.sweep, o.animate]);
  return <div className="cw-face" ref={host} />;
}

function ClockBody({ ctx }: { ctx: WidgetCtx }) {
  const o = ctx.opts;
  const { prefs } = useLook();
  const needsSeconds = !!o.seconds || (Array.isArray(o.rows) && o.rows.some((r: string) => /%[Ss]/.test(r)));
  useTick(needsSeconds ? 'second' : 'minute');
  const [anchor, editing, setEditing] = useEditAsk(ctx.id, 'clock');
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { if (root.current) paintClockColours(root.current, o.colours); });
  const now = new Date();
  const hour = now.getHours();
  const greet = o.greet && prefs.callMe && t(`today.greeting.${hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'}`, { name: prefs.callMe });
  const hhmm = `${pad(hour)}:${pad(now.getMinutes())}`;
  const facts = yearFacts(now);
  const factN: Record<string, number> = { quarter: facts.quarter, week: facts.week, days_done: facts.daysDone, weeks_done: facts.weeksDone, days_left: facts.daysLeft, weeks_left: facts.weeksLeft };
  const factLines = CLOCK_FACTS.filter((f) => o[`f_${f}`]);
  const digital = o.face !== 'analogue';
  return (
    <CwBody>
      <div ref={root} className={`cw-clock s-${o.scale} f-${o.face}`}>
        {o.face !== 'digital' ? <ClockFace o={o} /> : null}
        {digital ? (
          <div className="cw-digital">
            {Array.isArray(o.rows) ? (
              o.rows.map((pattern: string, i: number) => <p key={i} className={i === 0 ? 'cw-time cw-row' : 'cw-date cw-row'}>{strftime(pattern, now)}</p>)
            ) : (
              <>
                <p className="cw-time">{o.hour24 ? hhmm : fmtTime(hhmm)}{o.seconds ? <span className="cw-sec">{pad(now.getSeconds())}</span> : null}</p>
                {o.date ? <p className="cw-date">{fmtLong(today())}</p> : null}
              </>
            )}
            {greet ? <p className="cw-greet">{greet}</p> : null}
          </div>
        ) : null}
        {factLines.length > 0 ? (
          <div className="cw-facts">
            {factLines.map((f) => <p key={f} className="cw-fact">{cw(`clock.${f}`, { n: factN[f], total: daysInYear(now.getFullYear()) })}</p>)}
          </div>
        ) : null}
      </div>
      {editing ? <ClockEditor ctx={ctx} anchor={anchor} onClose={() => setEditing(false)} /> : null}
    </CwBody>
  );
}

registerWidget({
  id: 'clock', icon: 'tabler/clock', group: 'time', w: 6, h: 13, tick: 'second',
  opts: [
    { k: 'face', type: 'choice', def: 'both', values: ['digital', 'analogue', 'both'] },
    { k: 'dial', type: 'choice', def: 'ticks', values: ['ticks', 'minutes', 'numerals', 'roman', 'plain'] },
    { k: 'hands', type: 'choice', def: 'classic', values: ['classic', 'slim', 'block'] },
    { k: 'sweep', type: 'bool', def: true },
    { k: 'animate', type: 'bool', def: true },
    { k: 'hour24', type: 'bool', def: false },
    { k: 'seconds', type: 'bool', def: false },
    { k: 'date', type: 'bool', def: true },
    { k: 'greet', type: 'bool', def: true },
    { k: 'scale', type: 'choice', def: 'm', values: ['s', 'm', 'l', 'xl'] },
    ...CLOCK_FACTS.map((f) => ({ k: `f_${f}`, type: 'bool' as const, def: true })),
    { k: 'rows', type: 'list', def: null, clean: cleanRows, hidden: true },
    { k: 'colours', type: 'list', def: null, clean: cleanClockColours, hidden: true },
  ],
  tools: (ctx) => (ctx.canvasId ? [tool('format', 'tabler/clock-edit', cw('clock.format'), (a) => askEdit(ctx.id, 'clock', a))] : []),
  Body: ClockBody,
});

// ---- Date calculator ----
const DC_OUT = ['days', 'weeks', 'months', 'years', 'ymd', 'weekdays'];
const DC_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DC_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DC_WEEKDAY = new Intl.DateTimeFormat('en-AU', { weekday: 'long' });
const dcLong = (d: Date) => `${DC_DAYS[d.getDay()]} ${d.getDate()} ${DC_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
const dcUnit = (n: number | string, unit: string) => `${n} ${cw(`datecalc.unit_${unit}${String(n) === '1' ? '' : 's'}`)}`;
/** A value at a grain as words: the date as dcLong draws it, then the time down to the grain. */
function dcShow(grain: string, v: string): string {
  if (grain === 'year') return v;
  if (grain === 'month') return `${DC_MONTHS[Number(v.slice(5, 7)) - 1]} ${v.slice(0, 4)}`;
  const day = dcLong(toDate(v.slice(0, 10)));
  if (grain === 'day') return day;
  return `${day} ${grain === 'hour' ? `${v.slice(11, 13)}:00` : v.slice(11)}`;
}
const dcCopy = (value: string) => {
  const done = () => notify(cw('datecalc.copied'), { kind: 'done' });
  const fail = () => notify(cw('datecalc.copy_failed'), { kind: 'bad' });
  try { navigator.clipboard.writeText(value).then(done, fail); } catch { fail(); }
};

interface Dc {
  from: string; to: string; start: string; at: string; grain: string; mode: string; end: boolean; take: boolean;
  [unit: string]: string | number | boolean;
}
const dcStart = (o: Record<string, any>): Dc => {
  const now = today();
  const s: Dc = { from: now, to: now, start: now, at: 'day', grain: 'day', mode: o.mode, end: false, take: false, years: 0, months: 0, weeks: 0, days: 0, hours: 0, minutes: 0, seconds: 0, micros: 0 };
  return o.grain === 'day' ? s : withGrain(s, o.grain);
};
/** Switching Precision converts From, To and Start together, so they always match. */
function withGrain(s: Dc, g: string): Dc {
  const conv = (k: 'from' | 'to' | 'start') => convertAt(s.at, g, s[k]);
  return { ...s, from: conv('from'), to: conv('to'), start: conv('start'), at: g, grain: g };
}

/** One result line with its copy button. */
function DcRow({ label, value, dot }: { label: string; value: string; dot?: string }) {
  return (
    <li className="cw-dc-row">
      <span className="cw-dc-label">{label}</span>
      <strong>{dot ? <i className="cw-mdot" style={{ '--mc': dot } as CSSProperties} /> : null}{value}</strong>
      <IconButton icon="tabler/copy" label={`${cw('datecalc.copy')}: ${label}`} onClick={() => dcCopy(value)} />
    </li>
  );
}

/** One date field at the current Precision: a single input, or a date with the hour or microseconds beside it. */
function DcDate({ id, label, g, value, write }: { id: string; label: string; g: string; value: string; write: (v: string) => void }) {
  const v = String(value ?? '');
  const split = g === 'hour' || g === 'micro' || g === 'minute' || g === 'second';
  const [main, setMain] = useState(g === 'hour' ? v.slice(0, 10) : g === 'micro' ? v.slice(0, 19) : v);
  const [extra, setExtra] = useState(g === 'hour' ? String(Number(v.slice(11, 13)) || 0) : g === 'micro' ? String(Number(v.slice(20)) || 0) : '');
  if (!split) {
    const type = { year: 'number', month: 'month', day: 'date' }[g] || 'date';
    const attrs = g === 'year' ? { min: '1', max: '9999', step: '1', inputMode: 'numeric' as const } : {};
    return (
      <div className="cw-dc-field">
        <label htmlFor={id}>{label}</label>
        <Input id={id} type={type} {...attrs} value={v} onChange={(e) => write(e.target.value)} />
      </div>
    );
  }
  const withSecs = (x: string) => (g !== 'minute' && x.length === 16 ? `${x}:00` : x);
  const sync = (m: string, x: string) => {
    if (g === 'minute' || g === 'second') return write(m ? withSecs(m) : '');
    if (!m || x === '' || !/^\d+$/.test(x)) return write('');
    write(g === 'hour' ? `${m}T${pad(Number(x))}` : `${withSecs(m)}.${x.padStart(6, '0')}`);
  };
  return (
    <div className="cw-dc-field">
      <label htmlFor={id}>{label}</label>
      <Input
        id={id} className="cw-dc-main" value={main}
        type={g === 'hour' ? 'date' : 'datetime-local'} step={g === 'minute' ? '60' : '1'}
        onChange={(e) => { setMain(e.target.value); sync(e.target.value, extra); }}
      />
      {g === 'hour' ? (
        <Input className="cw-dc-extra" type="number" min="0" max="23" step="1" inputMode="numeric" aria-label={cw('datecalc.hour')} placeholder={cw('datecalc.hour')} value={extra} onChange={(e) => { setExtra(e.target.value); sync(main, e.target.value); }} />
      ) : null}
      {g === 'micro' ? (
        <Input className="cw-dc-extra" type="number" min="0" max="999999" step="1" inputMode="numeric" aria-label={cw('datecalc.micros')} placeholder={cw('datecalc.micros')} value={extra} onChange={(e) => { setExtra(e.target.value); sync(main, e.target.value); }} />
      ) : null}
    </div>
  );
}

/** The result lines for the current inputs, or null when a value is missing (the page says to pick one). */
function dcRows(st: Dc, o: Record<string, any>): ReactNode[] | null {
  const g = st.grain;
  const now = today();
  const ok = (d: unknown) => d instanceof Date && !Number.isNaN(d.getTime());
  const row = (label: string, value: string, dot?: string) => <DcRow key={label} label={label} value={value} dot={dot} />;
  if (st.mode === 'between') {
    if (g !== 'day') {
      const a = parseAt(g, st.from);
      const b = parseAt(g, st.to);
      if (!a || !b) return null;
      const d = diffAt(g, a, b);
      if (g === 'year') return [row(cw('datecalc.r_years'), dcUnit(d.years, 'year'))];
      if (g === 'month') return [row(cw('datecalc.r_ym'), `${dcUnit(d.years, 'year')} ${dcUnit(d.months, 'month')}`), row(cw('datecalc.r_months'), dcUnit(d.totalMonths, 'month'))];
      const mix = [dcUnit(d.days, 'day'), dcUnit(d.hours, 'hour')];
      const totals = [row(cw('datecalc.r_hours'), dcUnit(d.totalHours, 'hour'))];
      if (d.minutes !== undefined) { mix.push(dcUnit(d.minutes, 'minute')); totals.push(row(cw('datecalc.r_minutes'), dcUnit(d.totalMinutes, 'minute'))); }
      if (d.seconds !== undefined) { mix.push(dcUnit(d.seconds, 'second')); totals.push(row(cw('datecalc.r_seconds'), dcUnit(d.totalSeconds, 'second'))); }
      if (d.micros !== undefined) { mix.push(dcUnit(d.micros, 'micro')); totals.push(row(cw('datecalc.r_micros'), dcUnit(d.totalMicros, 'micro'))); }
      return [row(cw('datecalc.r_dhms'), mix.join(' ')), ...totals];
    }
    const a = toDate(st.from || now);
    let b = toDate(st.to || now);
    if (!st.from || !st.to || !ok(a) || !ok(b)) return null;
    if (st.end) b = addPeriod(b, { days: st.to < st.from ? -1 : 1 });
    const d = diff(a, b);
    const rows: ReactNode[] = [];
    if (o.o_days) rows.push(row(cw('datecalc.days'), dcUnit(d.days, 'day')));
    if (o.o_weeks) rows.push(row(cw('datecalc.weeks'), cw('datecalc.weeks_value', { w: dcUnit(d.weeks, 'week'), d: dcUnit(d.restDays, 'day') })));
    if (o.o_months) rows.push(row(cw('datecalc.months'), cw('datecalc.months_value', { m: dcUnit(d.months, 'month'), d: dcUnit(d.monthRestDays, 'day') })));
    if (o.o_years) rows.push(row(cw('datecalc.years'), cw('datecalc.years_value', { n: d.years.toFixed(2) })));
    if (o.o_ymd) rows.push(row(cw('datecalc.ymd'), cw('datecalc.ymd_value', { y: d.ymd.y, m: d.ymd.m, d: d.ymd.d })));
    if (o.o_weekdays) rows.push(row(cw('datecalc.weekdays'), dcUnit(d.weekdays, 'weekday')));
    return rows;
  }
  if (!parseAt(g, st.start)) return null;
  const k = st.take ? -1 : 1;
  const n = (v: unknown) => k * Math.max(0, Math.floor(Number(v) || 0));
  let r: string | null = st.start;
  for (const u of unitsAt(g)) r = r === null ? null : addAt(g, r, n(st[u]), u);
  if (r === null) return null;
  const rows = [row(cw('datecalc.result'), dcShow(g, r), g === 'month' ? `var(--month-${Number(r.slice(5, 7))})` : undefined)];
  if (g !== 'year' && g !== 'month') rows.push(row(cw('datecalc.weekday'), DC_WEEKDAY.format(toDate(r.slice(0, 10)))));
  return rows;
}

function DateCalcBody({ ctx }: { ctx: WidgetCtx }) {
  const o = ctx.opts;
  const [st, setSt] = useState<Dc>(() => dcStart(o));
  const patch = (p: Record<string, string | number | boolean>) => setSt((s) => ({ ...s, ...p }));
  // A change in Options sets the mode and precision again, as the old widget did.
  useEffect(() => { patch({ mode: o.mode }); }, [o.mode]);
  useEffect(() => { setSt((s) => (s.grain === o.grain ? s : withGrain(s, o.grain))); }, [o.grain]);
  const rows = dcRows(st, o);
  const id = (k: string) => `dc-${k}-${ctx.id}`;
  const num = (key: string, label: string) => (
    <div key={key} className="cw-dc-field">
      <label htmlFor={id(key)}>{label}</label>
      <Input id={id(key)} type="number" min="0" step="1" inputMode="numeric" value={String(st[key])} onChange={(e) => patch({ [key]: e.target.value })} />
    </div>
  );
  return (
    <CwBody>
      <div className="cw-dc">
        <Segmented label={cw('datecalc.mode')} bare value={st.mode} options={[['between', cw('datecalc.between')], ['add', cw('datecalc.addmode')]]} onChange={(v) => patch({ mode: v })} />
        <div className="cw-dc-field">
          <label htmlFor={id('grain')}>{cw('datecalc.grain')}</label>
          <Select id={id('grain')} value={st.grain} options={GRAINS.map((g): [string, string] => [g, cw(`datecalc.grains.${g}`)])} onChange={(e) => setSt((s) => withGrain(s, e.target.value))} />
        </div>
        {st.mode === 'between' ? (
          <>
            <DcDate key={`from-${st.grain}`} id={id('from')} label={cw('datecalc.from')} g={st.grain} value={st.from} write={(v) => patch({ from: v })} />
            <DcDate key={`to-${st.grain}`} id={id('to')} label={cw('datecalc.to')} g={st.grain} value={st.to} write={(v) => patch({ to: v })} />
            {st.grain === 'day' ? <Toggle label={cw('datecalc.end_day')} checked={st.end} onChange={(v) => patch({ end: v })} /> : null}
          </>
        ) : (
          <>
            <DcDate key={`start-${st.grain}`} id={id('start')} label={cw('datecalc.start')} g={st.grain} value={st.start} write={(v) => patch({ start: v })} />
            <Segmented label={cw('datecalc.direction')} bare value={st.take ? 'take' : 'add'} options={[['add', cw('datecalc.add')], ['take', cw('datecalc.take')]]} onChange={(v) => patch({ take: v === 'take' })} />
            <div className="cw-dc-nums">{unitsAt(st.grain).map((u) => num(u, cw(`datecalc.n_${u}`)))}</div>
          </>
        )}
        <div className="cw-dc-out" aria-live="polite">
          {rows ? <ul className="cw-dc-list">{rows}</ul> : <p className="note">{cw('datecalc.pick')}</p>}
        </div>
      </div>
    </CwBody>
  );
}

registerWidget({
  id: 'datecalc', icon: 'tabler/calendar-stats', group: 'time', w: 6, h: 10,
  opts: [
    { k: 'mode', type: 'choice', def: 'between', values: ['between', 'add'] },
    { k: 'grain', type: 'choice', def: 'day', values: GRAINS },
    ...DC_OUT.map((k) => ({ k: `o_${k}`, type: 'bool' as const, def: true })),
  ],
  Body: DateCalcBody,
});

// ---- Week and month ----
interface DayItem { id: string; kind: string; time: string; text: string; href: string }
/** Appointments, bills and tasks that fall on one day, for the week strip and the month calendar. */
export function dayItems(day: string): DayItem[] {
  const out: DayItem[] = [];
  for (const a of store.byKind('appointment'))
    if (a.data.date === day) out.push({ id: a.id, kind: a.data.court ? 'court' : 'appt', time: a.data.time, text: a.data.title, href: `#/diary/edit/${a.id}` });
  for (const b of store.byKind('bill'))
    if (!b.data.finished && b.data.due === day) out.push({ id: b.id, kind: 'bill', time: '', text: `${b.data.name}${b.data.amount ? `, ${fmtMoney(b.data.amount)}` : ''}`, href: `#/bills/edit/${b.id}` });
  for (const task of store.byKind('task'))
    if (!task.data.done && task.data.due === day) out.push({ id: task.id, kind: 'task', time: '', text: task.data.title, href: `#/tasks/edit/${task.id}` });
  return out.sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
}

/** One entry of a day: a link that opens the item in its own screen. */
export function ItemRow({ it }: { it: DayItem }) {
  return (
    <li className={`cw-ev k-${it.kind}`}>
      <a className="row-main" href={it.href}>
        {it.time ? <span className="cw-ev-t">{fmtTime(it.time)}</span> : null}
        <span>{it.text}</span>
      </a>
    </li>
  );
}

function WeekBody({ ctx }: { ctx: WidgetCtx }) {
  const o = ctx.opts;
  useLive();
  useTick('minute');
  const now = today();
  const first = o.from === 'monday' ? addDays(now, -((toDate(now).getDay() + 6) % 7)) : now;
  const days = [...Array(Number(o.days))].map((_, i) => addDays(first, i));
  return (
    <CwBody>
      <ol className="cw-week" style={{ '--n': Math.min(days.length, 7) } as CSSProperties}>
        {days.map((d) => {
          const items = dayItems(d);
          return (
            <li key={d} className={`cw-day${d === now ? ' is-today' : ''}${d < now ? ' is-past' : ''}`}>
              <p className="cw-day-head"><strong>{fmtDay(d)}</strong><small>{relDay(d)}</small></p>
              {items.length ? <ul>{items.map((it) => <ItemRow key={it.id} it={it} />)}</ul> : <p className="cw-quiet">{cw('week.free')}</p>}
            </li>
          );
        })}
      </ol>
    </CwBody>
  );
}

registerWidget({
  id: 'week', icon: 'tabler/calendar-week', group: 'time', w: 16, h: 12, tick: 'minute',
  opts: [
    { k: 'from', type: 'choice', def: 'today', values: ['today', 'monday'] },
    { k: 'days', type: 'choice', def: '7', values: ['5', '7', '14'] },
  ],
  Body: WeekBody,
});

// The month each month widget shows, as a shift from this month. The title-bar buttons write it, the body reads it.
const shifts = new Map<string, number>();
const shiftWatchers = new Set<() => void>();
const shiftOf = (id: string) => shifts.get(id) || 0;
function shiftMonth(id: string, by: number | 'this'): void {
  shifts.set(id, by === 'this' ? 0 : shiftOf(id) + by);
  for (const fn of shiftWatchers) fn();
}
const watchShift = (fn: () => void) => { shiftWatchers.add(fn); return () => { shiftWatchers.delete(fn); }; };

function MonthBody({ ctx }: { ctx: WidgetCtx }) {
  const o = ctx.opts;
  useLive();
  useTick('minute');
  const offset = useSyncExternalStore(watchShift, () => shiftOf(ctx.id));
  const now = today();
  const base = toDate(now);
  const shown = new Date(base.getFullYear(), base.getMonth() + offset, 1);
  const firstDay = `${shown.getFullYear()}-${pad(shown.getMonth() + 1)}-01`;
  const lead = o.weekStart === 'monday' ? (shown.getDay() + 6) % 7 : shown.getDay();
  const start = addDays(firstDay, -lead);
  const names: string[] = text('canvas.cw.month.weekdays') || [];
  const order = o.weekStart === 'monday' ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6];
  const title = new Intl.DateTimeFormat('en-AU', { month: 'long', year: 'numeric' }).format(shown);
  const mc = { '--mc': `var(--month-${shown.getMonth() + 1})` } as CSSProperties;
  return (
    <CwBody>
      <p className="cw-month-title" style={mc}>{title}</p>
      <ol className="cw-month" style={mc}>
        {order.map((n) => <li key={n} className="cw-wd" aria-hidden="true">{names[n] || ''}</li>)}
        {[...Array(42)].map((_, i) => {
          const d = addDays(start, i);
          const items = dayItems(d);
          const inMonth = toDate(d).getMonth() === shown.getMonth();
          return (
            <li key={d} className={`cw-cell${inMonth ? '' : ' out'}${d === now ? ' is-today' : ''}${d < now ? ' is-past' : ''}`}>
              <span className="cw-cell-n">{toDate(d).getDate()}</span>
              {items.length > 0 ? (o.detail === 'dots' ? (
                <span className="cw-dots" aria-label={cw('month.count', { n: items.length })}>
                  {items.slice(0, 6).map((it) => <i key={it.id} className={`k-${it.kind}`} />)}
                </span>
              ) : (
                <ul>
                  {items.slice(0, 4).map((it) => <ItemRow key={it.id} it={it} />)}
                  {items.length > 4 ? <li className="cw-more">{cw('month.more', { n: items.length - 4 })}</li> : null}
                </ul>
              )) : null}
            </li>
          );
        })}
      </ol>
    </CwBody>
  );
}

registerWidget({
  id: 'month', icon: 'tabler/calendar-month', group: 'time', w: 16, h: 22, tick: 'minute',
  opts: [
    { k: 'weekStart', type: 'choice', def: 'monday', values: ['monday', 'sunday'] },
    { k: 'detail', type: 'choice', def: 'titles', values: ['dots', 'titles'] },
  ],
  tools: (ctx) => [
    tool('prev', 'caret-left', cw('month.previous'), () => shiftMonth(ctx.id, -1)),
    tool('this', 'calendar-blank', cw('month.this_month'), () => shiftMonth(ctx.id, 'this')),
    tool('next', 'caret-right', cw('month.next'), () => shiftMonth(ctx.id, 1)),
  ],
  Body: MonthBody,
});

// ---- Countdown ----
function CountdownBody({ ctx }: { ctx: WidgetCtx }) {
  const o = ctx.opts;
  useLive();
  useTick('minute');
  const day = today();
  const list: { d: string; text: string; href: string; id: string }[] = [];
  for (const a of store.byKind('appointment'))
    if (a.data.date >= day && (o.what === 'all' || o.what === 'appointments' || (o.what === 'court' && a.data.court)))
      list.push({ id: a.id, d: a.data.date, text: a.data.title, href: `#/diary/edit/${a.id}` });
  if (o.what === 'bills' || o.what === 'all')
    for (const b of store.byKind('bill')) if (!b.data.finished && b.data.due >= day) list.push({ id: b.id, d: b.data.due, text: b.data.name, href: `#/bills/edit/${b.id}` });
  list.sort((a, b) => a.d.localeCompare(b.d));
  if (!list.length) return <CwBody><p className="empty">{cw('countdown.empty')}</p></CwBody>;
  return (
    <CwBody>
      <ul className="cw-count">
        {list.slice(0, 12).map((x) => {
          const n = daysBetween(day, x.d);
          return (
            <li key={x.id}>
              <strong className="num">{n}</strong>
              <span>{cw(n === 1 ? 'countdown.day' : 'countdown.days')}</span>
              <a className="row-main" href={x.href}><span>{`${x.text}, ${fmtDay(x.d)}`}</span></a>
            </li>
          );
        })}
      </ul>
    </CwBody>
  );
}

registerWidget({
  id: 'countdown', icon: 'tabler/hourglass', group: 'time', w: 8, h: 9, tick: 'minute',
  opts: [{ k: 'what', type: 'choice', def: 'court', values: ['court', 'appointments', 'bills', 'all'] }],
  Body: CountdownBody,
});
