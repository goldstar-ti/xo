// The More screen: a card per screen that is not on the bottom bar, in three groups, each with a live status line.
import { fmtMoney, fmtTime, hm, relDay, today } from '/js/core.js';
import { PLAN } from '/js/content.js';
import { CHROME, screenIcon } from '/js/icons.js';
import { isOn } from '/js/modules.js';
import { screenName } from '/js/names.js';
import * as store from '/js/store.js';
import { t, text } from '../xo/text';
import { useLook } from '../xo/look';
import { useStore } from '../xo/store';
import { Icon, IconButton } from '../ui';
import { openCapture } from '../inbox/Capture';
import { openNotices } from '../shell/Notices';
import { openPalette } from '../shell/Palette';
import { tabKeys, visibleNav } from '../shell/start';

const MORE_GROUPS: [string, string[]][] = [
  ['every_day', ['today', 'inbox', 'diary', 'tasks', 'obligations', 'routine', 'checkin', 'bills', 'canvas', 'notes', 'tracker']],
  ['recovery', ['plan']],
  ['this_phone', ['appearance', 'settings']],
];

interface Status { sub: string; warn?: boolean }

/** A card's status line, from data the store already holds. A screen with nothing to say keeps its plain line. */
export function moreStatus(k: string): Status {
  const plain: Status = { sub: (text('app.more_sub') || {})[k] };
  const day = today();
  if (k === 'routine') {
    const list = store.byKind('routine').filter((r) => r.data.active !== false && store.ruleOf(r.data) === 'do');
    if (!list.length) return plain;
    const left = list.filter((r) => !store.isTicked(r.id)).length;
    return { sub: left ? t('app.more_cards.routine_left', { n: left }) : t('app.more_cards.all_done') };
  }
  if (k === 'checkin') {
    const s = store.settings();
    const sittings = [['morning', s.morningAt], ['evening', s.eveningAt]]
      .filter(([type]) => !store.get(`checkin:${type}:${day}`))
      .sort((a, b) => String(a[1]).localeCompare(String(b[1])));
    if (!sittings.length) return { sub: t('app.more_cards.all_done') };
    const now = hm(new Date());
    const [type, at] = sittings.find(([, time]) => time >= now) || sittings[0];
    return { sub: t('app.more_cards.checkin_next', { name: t(`today.entries.${type}_checkin`), time: fmtTime(at) }) };
  }
  if (k === 'bills') {
    const open = store.byKind('bill').filter((b) => !b.data.finished).sort((a, b) => a.data.due.localeCompare(b.data.due));
    const late = open.filter((b) => b.data.due < day);
    if (late.length) {
      return { sub: t('app.more_cards.bills_overdue', { amount: fmtMoney(late.reduce((n, b) => n + (Number(b.data.amount) || 0), 0)) }), warn: true };
    }
    return { sub: open.length ? t('app.more_cards.bills_next', { day: relDay(open[0].data.due) }) : t('app.more_cards.bills_none') };
  }
  if (k === 'plan') {
    const p = store.plan();
    const boxes = p.variant && PLAN[p.variant] ? PLAN[p.variant].flatMap((sec) => sec.boxes) : [];
    if (!boxes.length) return plain;
    return { sub: t('app.more_cards.plan_written', { n: boxes.filter((b) => (p.answers[b.k] || '').trim()).length, total: boxes.length }) };
  }
  if (k === 'canvas') {
    let active: string | null = null;
    try { active = localStorage.getItem('xo-canvas'); } catch { /* storage can be blocked */ }
    const cv = store.byKind('canvas').find((c) => c.id === active) || store.byKind('canvas')[0];
    const n = cv ? Object.keys(cv.data.items || {}).length : 0;
    return n ? { sub: t('app.more_cards.canvas_widgets', { n }) } : plain;
  }
  return plain;
}

function Card({ k, label, sub, warn }: { k: string; label: string; sub: string; warn?: boolean }) {
  return (
    <a className={warn ? 'more-card warn' : 'more-card'} href={`#/${k}`} data-module={k} style={{ '--concept': `var(--concept-${k})` } as React.CSSProperties}>
      <span className="more-tile"><Icon value={screenIcon(k)} /></span>
      <span className="more-text">
        <span className="more-name">{label}</span>
        <span className="more-sub">{sub}</span>
      </span>
    </a>
  );
}

function Action({ id, icon, label, sub, onClick }: { id: string; icon: string; label: string; sub: string; onClick: () => void }) {
  return (
    <button type="button" className="more-card" data-module={id} onClick={onClick}>
      <span className="more-tile"><Icon value={icon} /></span>
      <span className="more-text">
        <span className="more-name">{label}</span>
        <span className="more-sub">{sub}</span>
      </span>
    </button>
  );
}

/** The More screen. */
export default function More() {
  const { prefs } = useLook();
  const tabs = tabKeys(prefs);
  const shown = visibleNav(prefs).filter((k) => !tabs.includes(k));
  const status = useStore(() => Object.fromEntries(shown.map((k) => [k, moreStatus(k)])), [shown.join(',')]);
  return (
    <div className="screen screen-fit more-screen">
      <header className="page-head">
        <h1>{t('app.more')}</h1>
        <div className="actions">
          <IconButton icon="tabler/search" label={t('app.more_cards.search')} onClick={openPalette} />
        </div>
      </header>
      {MORE_GROUPS.map(([group, keys]) => {
        const cards = keys
          .filter((k) => shown.includes(k))
          .map((k) => <Card key={k} k={k} label={screenName(k)} sub={status[k]?.sub} warn={status[k]?.warn} />);
        if (group === 'recovery') {
          if (isOn('plan')) {
            cards.push(<Action key="plan-card" id="plan-card" icon={CHROME.plan_card} label={t('app.more_cards.plan_card')} sub={t('app.more_cards.plan_card_sub')} onClick={() => { location.hash = '#/plan/card'; }} />);
          }
          cards.push(<Card key="workbook" k="workbook" label={t('workbook.title')} sub={t('workbook.more_sub')} />);
        }
        if (group === 'this_phone') {
          if (isOn('tasks.inbox')) {
            cards.push(<Action key="capture" id="capture" icon="tabler/pencil-plus" label={t('app.more_cards.capture')} sub={t('app.more_cards.capture_sub')} onClick={openCapture} />);
          }
          cards.push(<Action key="messages" id="messages" icon="tabler/bell" label={t('app.more_cards.messages')} sub={t('app.more_cards.messages_sub')} onClick={openNotices} />);
        }
        return cards.length ? (
          <section key={group} className="more-group" data-group={group}>
            <h2>{t(`app.more_cards.${group}`)}</h2>
            <div className="more-grid">{cards}</div>
          </section>
        ) : null;
      })}
    </div>
  );
}
