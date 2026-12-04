// Check-in and plan widgets of the Bridge: the week, the history, the body log, the plan card, the nudge and the shortcuts
// (ports of bridgewidgets.js).
import { Fragment, useMemo, useState, type CSSProperties } from 'react';
import { SERVICES, WEEKLY_QUESTIONS } from '/js/content.js';
import { addDays, fmtDay, today } from '/js/core.js';
import { VALUE_RE } from '/js/icons.js';
import { isOn } from '/js/modules.js';
import { screenName } from '/js/names.js';
import * as store from '/js/store.js';
import { IconPicker } from '../../appearance/IconPicker';
import { PhoneText } from '../../editor/Markdown';
import { Button, Disclosure, Icon, IconButton, Input, Popover, PlainLink, Select, type SelectOption } from '../../ui';
import { checkinId, planNudgeData } from '../../today/data';
import { plainText } from '../../xo/markdown';
import { t, text } from '../../xo/text';
import { registerWidget, useTick, type WidgetCtx } from '../registry';
import { CwBody, askEdit, cw, useEditAsk, useLive } from './time';

const CHECKINS = ['morning', 'evening', 'weekly'] as const;

// ---- Check-ins this week ----
function CheckinsWeekBody({ ctx }: { ctx: WidgetCtx }) {
  useLive();
  useTick('minute');
  const day = today();
  const days = [...Array(Number(ctx.opts.days))].map((_, i) => addDays(day, -i));
  return (
    <CwBody>
      <div className="row cw-launch">
        {CHECKINS.map((type) => {
          const done = !!store.get(checkinId(type, day));
          return (
            <a key={type} className={done ? 'ghost' : 'primary'} href={`#/checkin/${type}`}>
              {done ? cw('checkins.done_today', { title: t(`checkin.title.${type}`) }) : t(`checkin.title.${type}`)}
            </a>
          );
        })}
      </div>
      <table className="history cw-history">
        <thead>
          <tr><th>{t('checkin.landing.day')}</th><th>{t('checkin.landing.col_morning')}</th><th>{t('checkin.landing.col_evening')}</th></tr>
        </thead>
        <tbody>
          {days.map((d) => (
            <tr key={d}>
              <td>{fmtDay(d)}</td>
              {(['morning', 'evening'] as const).map((type) => {
                const saved = !!store.get(checkinId(type, d));
                return <td key={type}><a href={`#/checkin/${type}/${d}`} className={saved ? 'yes' : 'no'}>{t(saved ? 'checkin.landing.done' : 'checkin.landing.open')}</a></td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </CwBody>
  );
}
registerWidget({
  id: 'checkins-week', icon: 'tabler/heartbeat', group: 'checkins', w: 8, h: 11, tick: 'minute',
  opts: [{ k: 'days', type: 'choice', def: '7', values: ['3', '7', '14', '28'] }],
  Body: CheckinsWeekBody,
});

// ---- History ----
/** A label for one answer in a saved check-in. */
export function answerLabel(type: string, k: string): string {
  if (type === 'weekly') return WEEKLY_QUESTIONS.find((q: { k: string; q: string }) => q.k === k)?.q || k;
  return ((text('canvas.cw.history.fields') || {}) as Record<string, string>)[k] || k;
}

function HistoryBody({ ctx }: { ctx: WidgetCtx }) {
  const o = ctx.opts;
  useLive();
  const from = addDays(today(), -Number(o.days));
  const list = store.byKind('checkin')
    .map((c) => { const [, type, d] = c.id.split(':'); return { c, type, d }; })
    .filter((x) => (o.type === 'all' || x.type === o.type) && x.d > from)
    .sort((a, b) => b.d.localeCompare(a.d) || (CHECKINS as readonly string[]).indexOf(a.type) - (CHECKINS as readonly string[]).indexOf(b.type));
  if (!list.length) return <CwBody><p className="empty">{cw('history.empty')}</p></CwBody>;
  return (
    <CwBody>
      {list.map(({ c, type, d }) => (
        <article key={c.id} className="cw-answers">
          <h3><a href={`#/checkin/${type}/${d}`}>{`${t(`checkin.title.${type}`)}, ${fmtDay(d)}`}</a></h3>
          <dl>
            {Object.entries(c.data as Record<string, unknown>)
              .filter(([k, v]) => k !== 'type' && k !== 'at' && (Array.isArray(v) ? v.length : String(v ?? '').trim()))
              .map(([k, v]) => (
                <Fragment key={k}>
                  <dt>{answerLabel(type, k)}</dt>
                  <dd className="own">{Array.isArray(v) ? v.join(', ') : String(v)}</dd>
                </Fragment>
              ))}
          </dl>
        </article>
      ))}
    </CwBody>
  );
}
registerWidget({
  id: 'history', icon: 'tabler/history', group: 'checkins', w: 8, h: 18,
  opts: [
    { k: 'type', type: 'choice', def: 'all', values: ['all', 'morning', 'evening', 'weekly'] },
    { k: 'days', type: 'choice', def: '7', values: ['3', '7', '14', '35'] },
  ],
  Body: HistoryBody,
});

// ---- Body ----
function BodyBody({ ctx }: { ctx: WidgetCtx }) {
  useLive();
  // What you picked for "What is your body doing", day by day, as you picked it. No totals.
  const days = [...Array(Number(ctx.opts.days))].map((_, i) => addDays(today(), -i));
  const rows = days
    .flatMap((d) => (['morning', 'evening'] as const).map((type) => ({ d, type, picked: (store.get(checkinId(type, d))?.data.body || []) as string[] })))
    .filter((r) => r.picked.length);
  if (!rows.length) return <CwBody><p className="empty">{cw('body.empty')}</p></CwBody>;
  return (
    <CwBody>
      <ul className="cw-body-log">
        {rows.map((r) => (
          <li key={`${r.d}:${r.type}`}>
            <span className="cw-ev-t">{`${fmtDay(r.d)}, ${t(`checkin.landing.col_${r.type}`)}`}</span>
            <span className="chips">{r.picked.map((p) => <span key={p} className="chip on">{p}</span>)}</span>
          </li>
        ))}
      </ul>
    </CwBody>
  );
}
registerWidget({
  id: 'body', icon: 'tabler/user', group: 'checkins', w: 8, h: 9,
  opts: [{ k: 'days', type: 'choice', def: '7', values: ['3', '7', '14'] }],
  Body: BodyBody,
});

// ---- Plan card and nudge ----
function PlanBlock({ title, body, phones = false }: { title: string; body: string; phones?: boolean }) {
  const own = plainText(body).trim();
  return (
    <section>
      <h3>{title}</h3>
      {own ? <p className="own">{phones ? <PhoneText text={own} /> : own}</p> : <p className="empty">{t('plan.card.empty')}</p>}
    </section>
  );
}

function PlanCardBody() {
  useLive();
  const a = store.plan().answers || {};
  return (
    <CwBody>
      <div className="card-body">
        <PlanBlock title={t('plan.card.signs')} body={a.signs || ''} />
        <PlanBlock title={t('plan.card.instead')} body={a.instead || ''} />
        <PlanBlock title={t('plan.card.team')} body={a.team || ''} phones />
        <PlanBlock title={t('plan.card.slip')} body={a.slip || ''} />
        <PlanBlock title={t('plan.card.matters')} body={a.good_matters || ''} />
        <Disclosure title={t('plan.card.services_title', { n: SERVICES.length })}>
          <ul className="services">
            {SERVICES.map((s: { name: string; number: string; note?: string }) => (
              <li key={s.name + s.number}>
                <a href={`tel:${s.number.replace(/\s+/g, '')}`}>{`${s.name} ${s.number}`}</a>
                {s.note ? <small>{s.note}</small> : null}
              </li>
            ))}
          </ul>
        </Disclosure>
        <p><PlainLink href="#/plan">{t('plan.card.edit')}</PlainLink></p>
      </div>
    </CwBody>
  );
}
registerWidget({
  id: 'plancard', icon: 'tabler/lifebuoy', group: 'plan', w: 8, h: 21, opts: [],
  tools: () => [{ key: 'open', ico: 'arrow-square-out', label: cw('plancard.open'), run: () => { location.hash = '#/plan/card'; } }],
  Body: PlanCardBody,
});

function NudgeBody() {
  useLive();
  const nudge = planNudgeData();
  return (
    <CwBody>
      {nudge ? (
        <section className="col-side" data-ident-mod="plan" style={{ '--ib': 'var(--concept-plan)' } as CSSProperties}>
          <p className="nudge">{nudge.text} <PlainLink href="#/plan">{t('today.nudge.open')}</PlainLink></p>
        </section>
      ) : (
        <p className="note">{cw('nudge.complete')}</p>
      )}
    </CwBody>
  );
}
registerWidget({ id: 'nudge', icon: 'tabler/bell-ringing', group: 'plan', w: 8, h: 6, opts: [], Body: NudgeBody });

// ---- Shortcuts ----
// A shortcut is { icon, label, act }. act is one of: new:<kind>, plan:card, checkin:<type>, go:<screen>, route:#/...
// An empty label means the action's own name.
interface Link { icon: string; label: string; act: string }
const LAUNCH_ACTIONS: Record<string, [wording: string, hash: string]> = {
  appointment: ['launcher.appointment', '#/diary/new'],
  court: ['launcher.court', '#/obligations/new/court'],
  task: ['launcher.task', '#/tasks/new'],
  routine: ['launcher.routine', '#/routine/new'],
  bill: ['launcher.bill', '#/bills/new'],
  duty: ['launcher.condition', '#/obligations/new/condition'],
  report: ['launcher.report', '#/obligations/new/report'],
};
const MAX_LINKS = 40;
const CHECKIN_ICONS: Record<string, string> = { morning: 'tabler/sun', evening: 'tabler/moon', weekly: 'tabler/calendar-week' };
const NAV_KEYS = (): string[] => Object.keys(text('app.nav') || {});
const DEFAULT_LINKS: Link[] = [
  { icon: 'tabler/calendar-plus', label: '', act: 'new:appointment' },
  { icon: 'tabler/gavel', label: '', act: 'new:court' },
  { icon: 'tabler/checkbox', label: '', act: 'new:task' },
  { icon: 'tabler/repeat', label: '', act: 'new:routine' },
  { icon: 'tabler/receipt', label: '', act: 'new:bill' },
  { icon: 'tabler/scale', label: '', act: 'new:duty' },
  { icon: 'tabler/file-text', label: '', act: 'new:report' },
  { icon: 'tabler/map', label: '', act: 'plan:card' },
  ...CHECKINS.map((type) => ({ icon: CHECKIN_ICONS[type], label: '', act: `checkin:${type}` })),
];
function validAct(act: unknown): boolean {
  if (typeof act !== 'string') return false;
  const [kind, ...rest] = act.split(':');
  const arg = rest.join(':');
  if (kind === 'new') return arg in LAUNCH_ACTIONS;
  if (kind === 'plan') return arg === 'card';
  if (kind === 'checkin') return (CHECKINS as readonly string[]).includes(arg);
  if (kind === 'go') return NAV_KEYS().includes(arg);
  if (kind === 'route') return /^#\/\S*$/.test(arg) && arg.length <= 200;
  return false;
}
/** Cleans a stored shortcut list: at most 40 { icon, label, act }, unknown actions and bad icons dropped. */
function cleanLinks(value: unknown): Link[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.filter((l) => l && typeof l === 'object' && validAct(l.act)).slice(0, MAX_LINKS).map((l) => ({
    icon: typeof l.icon === 'string' && VALUE_RE.test(l.icon) ? l.icon : '',
    label: typeof l.label === 'string' ? l.label.trim().slice(0, 40) : '',
    act: l.act as string,
  }));
}
function actLabel(act: string): string {
  const [kind, ...rest] = act.split(':');
  const arg = rest.join(':');
  if (kind === 'new') return cw(LAUNCH_ACTIONS[arg][0]);
  if (kind === 'plan') return cw('launcher.plan_card');
  if (kind === 'checkin') return t(`checkin.title.${arg}`);
  if (kind === 'go') return screenName(arg);
  return arg;
}
function runAct(act: string): void {
  const [kind, ...rest] = act.split(':');
  const arg = rest.join(':');
  if (kind === 'new') location.hash = LAUNCH_ACTIONS[arg][1];
  else if (kind === 'plan') location.hash = '#/plan/card';
  else if (kind === 'checkin') location.hash = `#/checkin/${arg}`;
  else if (kind === 'go') location.hash = `#/${arg}`;
  else if (kind === 'route') location.hash = arg;
}

/** The Edit shortcuts popover: one row per shortcut, saved to the canvas on each change. */
function ShortcutEditor({ ctx, anchor, onClose }: { ctx: WidgetCtx; anchor: HTMLElement | null; onClose: () => void }) {
  const [links, setLinks] = useState<Link[]>(() => cleanLinks(ctx.opts.links) || []);
  const [pick, setPick] = useState<{ i: number; at: HTMLElement } | null>(null);
  const anchorRef = useMemo(() => ({ current: anchor }), [anchor]);
  const save = (next: Link[]) => { setLinks(next); ctx.setOpts({ links: next }, 'shortcuts'); };
  const set = (i: number, patch: Partial<Link>) => save(links.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= links.length) return;
    const next = [...links];
    [next[i], next[j]] = [next[j], next[i]];
    save(next);
  };
  const groups: SelectOption[] = [
    [cw('launcher.g_new'), [...Object.keys(LAUNCH_ACTIONS).map((k): [string, string] => [`new:${k}`, cw(LAUNCH_ACTIONS[k][0])]), ['plan:card', cw('launcher.plan_card')]]],
    [cw('launcher.g_checkins'), CHECKINS.map((c): [string, string] => [`checkin:${c}`, t(`checkin.title.${c}`)])],
    [cw('launcher.g_screens'), NAV_KEYS().filter(isOn).map((k): [string, string] => [`go:${k}`, screenName(k)])],
    [cw('launcher.g_other'), [['route:#/', cw('launcher.route_option')]]],
  ];
  return (
    <Popover open wide form={false} title={cw('launcher.edit')} anchorRef={anchorRef} onClose={onClose}>
      <div className="cw-sc-edit">
        <ul className="cw-sc-list">
          {links.map((l, i) => {
            const isRoute = l.act.startsWith('route:');
            return (
              <li key={`${i}:${l.act}:${l.label}`} className="cw-sc-row">
                <IconButton icon={l.icon || 'tabler/photo'} label={cw('launcher.change_icon')} className="cw-sc-ico" onClick={(e) => setPick({ i, at: e.currentTarget })} />
                <Input
                  type="text" maxLength={40} className="cw-sc-label" aria-label={cw('launcher.label')} placeholder={actLabel(l.act)}
                  defaultValue={l.label} onBlur={(e) => { if (e.target.value !== l.label) set(i, { label: e.target.value }); }}
                />
                <Select className="cw-sc-act" aria-label={cw('launcher.action')} value={isRoute ? 'route:#/' : l.act} options={groups} onChange={(e) => set(i, { act: e.target.value })} />
                {isRoute ? (
                  <Input
                    type="text" maxLength={200} className="cw-sc-route" aria-label={cw('launcher.route')} placeholder={cw('launcher.route')}
                    defaultValue={l.act.slice(6)} onBlur={(e) => set(i, { act: `route:${e.target.value.trim() || '#/'}` })}
                  />
                ) : null}
                <IconButton icon="tabler/chevron-up" label={cw('launcher.up')} disabled={i === 0} onClick={() => move(i, -1)} />
                <IconButton icon="tabler/chevron-down" label={cw('launcher.down')} disabled={i === links.length - 1} onClick={() => move(i, 1)} />
                <IconButton icon="tabler/trash" label={cw('launcher.remove')} onClick={() => save(links.filter((_, j) => j !== i))} />
              </li>
            );
          })}
        </ul>
        <div className="row">
          <Button disabled={links.length >= MAX_LINKS} onClick={() => save([...links, { icon: 'tabler/checkbox', label: '', act: 'new:task' }])}>{cw('launcher.add')}</Button>
          <Button variant="row" className="link" onClick={() => save(cleanLinks(DEFAULT_LINKS) || [])}>{cw('launcher.reset')}</Button>
        </div>
      </div>
      {pick ? (
        <IconPicker
          open value={links[pick.i]?.icon || ''} def="" title={actLabel(links[pick.i]?.act || '')} anchor={pick.at}
          onPick={(v) => { set(pick.i, { icon: v || '' }); setPick(null); }} onClose={() => setPick(null)}
        />
      ) : null}
    </Popover>
  );
}

function LauncherBody({ ctx }: { ctx: WidgetCtx }) {
  const o = ctx.opts;
  const [anchor, editing, setEditing] = useEditAsk(ctx.id, 'launcher');
  const links = cleanLinks(o.links) || DEFAULT_LINKS;
  return (
    <CwBody>
      <div className="cw-launch">
        {links.map((l, i) => {
          const name = l.label || actLabel(l.act);
          const showIcon = o.show !== 'labels' && l.icon;
          const showLabel = o.show !== 'icons' || !l.icon;
          return (
            <Button key={`${i}:${l.act}`} className="cw-sc" title={name} aria-label={name} onClick={() => runAct(l.act)}>
              {showIcon ? <Icon value={l.icon} /> : null}
              {showLabel ? <span>{name}</span> : null}
            </Button>
          );
        })}
      </div>
      {editing ? <ShortcutEditor ctx={ctx} anchor={anchor} onClose={() => setEditing(false)} /> : null}
    </CwBody>
  );
}
registerWidget({
  id: 'launcher', icon: 'tabler/rocket', group: 'plan', w: 8, h: 9,
  opts: [
    { k: 'show', type: 'choice', def: 'both', values: ['both', 'icons', 'labels'] },
    { k: 'links', type: 'list', def: DEFAULT_LINKS, clean: cleanLinks, hidden: true },
  ],
  tools: (ctx) => (ctx.canvasId ? [{ key: 'edit', ico: 'tabler/pencil', label: cw('launcher.edit'), run: (a?: HTMLElement) => askEdit(ctx.id, 'launcher', a) }] : []),
  Body: LauncherBody,
});
