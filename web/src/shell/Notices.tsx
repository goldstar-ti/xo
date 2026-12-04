// The message history: the list, the mute form, the muted list, the category filter and the header's bell button.
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { fmtDay, fmtTime, today, ymd } from '/js/core.js';
import { t } from '../xo/text';
import {
  CAT_ICON, catIcon, clearAll, clearOne, history, markAllRead, minutesToMidnight, mute, mutes, rulesFor, snooze,
  subscribe, unmute, unreadCount, type MuteRule, type Notice,
} from '../xo/notices';
import { Badge, Button, Field, Icon, IconButton, Input, Menu, Popover, Segmented } from '../ui';
import { openTab, paneOn } from './panestore';

const SNOOZES: [string, number | 'tomorrow' | null][] = [
  ['snooze_15', 15], ['snooze_60', 60], ['snooze_tomorrow', 'tomorrow'], ['snooze_always', null],
];

function when(iso: string): string {
  const d = new Date(iso);
  const time = fmtTime(d);
  return ymd(d) === today() ? t('notices.when_today', { time }) : t('notices.when_day', { day: fmtDay(ymd(d)), time });
}

/** Calls fn on every change to the history (this tab, other tabs and the service worker). */
function useChanges(fn: () => void): void {
  useEffect(() => {
    fn();
    return subscribe(fn);
  }, [fn]);
}

/** The "mute messages like this" form, drawn in place of the list. */
export function MuteForm({ entry, onClose }: { entry: Notice; onClose: () => void }) {
  const [match, setMatch] = useState(entry.text);
  const [span, setSpan] = useState('60');
  const minutes = (): number | null => ({ 60: 60, today: minutesToMidnight(), week: 10080, always: null } as Record<string, number | null>)[span];
  return (
    <div className="notice-mute-form">
      <Field label={t('notices.mute_match')} htmlFor="mute-match">
        <Input id="mute-match" value={match} aria-label={t('notices.mute_match')} onChange={(e) => setMatch(e.target.value)} />
      </Field>
      <Segmented
        label={t('notices.mute_for')}
        options={[['60', t('notices.mute_hour')], ['today', t('notices.mute_today')], ['week', t('notices.mute_week')], ['always', t('notices.mute_always')]]}
        value={span}
        onChange={setSpan}
      />
      <Button variant="primary" className="notice-mute-go" onClick={() => { void mute({ cat: entry.cat, match, minutes: minutes() }).then(onClose); }}>
        {t('notices.mute_similar')}
      </Button>
      <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
    </div>
  );
}

/** The mute rules, each with an Unmute button, drawn in place of the list. */
export function MutedList({ onClose }: { onClose: () => void }) {
  const [list, setList] = useState<MuteRule[]>([]);
  const load = useCallback(() => { void mutes().then(setList); }, []);
  useChanges(load);
  return (
    <div className="notice-muted-pop">
      {list.length ? (
        <ul className="notice-list notice-muted-list">
          {list.map((m) => (
            <li key={m.id} className="notice-row" data-id={m.id}>
              <span className="notice-main">
                <span className="notice-cat">{t(`notices.cats.${m.cat}`)}</span>
                <span className="notice-text">{m.match || t('notices.filter_all')}</span>
                <span className="notice-when">{m.until ? when(m.until) : t('notices.mute_always')}</span>
              </span>
              <Button variant="ghost" className="notice-unmute" onClick={() => { void unmute(m.id); }}>{t('notices.unmute')}</Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="note notice-none">{t('notices.muted_none')}</p>
      )}
      <Button variant="ghost" onClick={onClose}>{t('common.close')}</Button>
    </div>
  );
}

/** A list of the categories to filter by; onPick gets a category or '' for everything. */
export function CatFilter({ anchorRef, current, onPick, onClose }: { anchorRef: RefObject<HTMLElement | null>; current: string; onPick: (cat: string) => void; onClose: () => void }) {
  return (
    <Popover open title={t('notices.filter')} anchorRef={anchorRef} form={false} onClose={onClose}>
      <div className="notice-filter-pop">
        <ul className="notice-list">
          {['', ...Object.keys(CAT_ICON)].map((c) => (
            <li key={c || 'all'} className="notice-row">
              <Button variant={c === current ? 'primary' : 'ghost'} className="notice-filter-opt" data-cat={c} onClick={() => { onPick(c); onClose(); }}>
                {c ? t(`notices.cats.${c}`) : t('notices.filter_all')}
              </Button>
            </li>
          ))}
        </ul>
      </div>
    </Popover>
  );
}

/** The history, kept current. tools adds Clear, Snooze and Mute similar to each row and Unmute to muted rows. */
export function NoticeList({ limit = 0, header = true, tools = false, cat = '' }: { limit?: number; header?: boolean; tools?: boolean; cat?: string }) {
  const [list, setList] = useState<Notice[]>([]);
  const [rules, setRules] = useState<MuteRule[]>([]);
  const [muting, setMuting] = useState<Notice | null>(null);
  const [showMuted, setShowMuted] = useState(false);
  const load = useCallback(() => {
    void history().then(setList);
    void (tools ? mutes() : Promise.resolve([])).then(setRules);
  }, [tools]);
  useChanges(load);
  let rows = cat ? list.filter((e) => e.cat === cat) : list;
  if (limit) rows = rows.slice(0, limit);
  if (muting) return <MuteForm entry={muting} onClose={() => setMuting(null)} />;
  if (showMuted) return <MutedList onClose={() => setShowMuted(false)} />;
  return (
    <>
      {header ? (
        <div className="notice-head">
          {tools ? (
            <Button
              variant="ghost"
              className="notice-muted-btn"
              onClick={() => setShowMuted(true)}
            >
              {`${t('notices.muted_list')}${rules.length ? ` (${rules.length})` : ''}`}
            </Button>
          ) : null}
          {rows.length > 0 ? (
            <Button variant="ghost" className="notice-clear-all" onClick={() => { void clearAll(); }}>{t('notices.clear_all')}</Button>
          ) : null}
        </div>
      ) : null}
      {rows.length ? (
        <ul className="notice-list">
          {rows.map((e) => {
            const held = e.muted ? rulesFor(e, rules) : [];
            return (
              <li key={e.id} className={`notice-row ${e.kind}${e.read ? '' : ' unread'}${e.muted ? ' muted' : ''}`} data-id={e.id}>
                <span className="xo-toast-icon" aria-hidden="true"><Icon value={catIcon(e.cat, e.kind)} /></span>
                <span className="notice-main">
                  <span className="notice-cat">{t(`notices.cats.${e.cat}`)}</span>
                  <span className="notice-text">{e.text}</span>
                  {e.n > 1 ? <span className="notice-n">{`×${e.n}`}</span> : null}
                  {e.muted ? <Badge>{t('notices.muted')}</Badge> : null}
                  <span className="notice-when">{when(e.at)}</span>
                </span>
                {tools ? (
                  <span className="notice-tools">
                    {e.muted && held.length > 0 ? (
                      <Button variant="ghost" className="notice-unmute" onClick={() => held.forEach((m) => { void unmute(m.id); })}>{t('notices.unmute')}</Button>
                    ) : null}
                    {!e.muted ? (
                      <Menu
                        label={t('notices.snooze')}
                        icon="tabler/clock-pause"
                        className="notice-snooze"
                        items={SNOOZES.map(([k, v]) => ({ id: k, label: t(`notices.${k}`), run: () => { void snooze(e, v); } }))}
                      />
                    ) : null}
                    {!e.muted ? (
                      <IconButton
                        icon="tabler/bell-off"
                        label={t('notices.mute_similar')}
                        className="notice-mute"
                        onClick={() => setMuting(e)}
                      />
                    ) : null}
                    <IconButton icon="tabler/x" label={t('notices.clear')} className="notice-clear" onClick={() => { void clearOne(e.id); }} />
                  </span>
                ) : (
                  <Button variant="ghost" className="notice-clear" onClick={() => { void clearOne(e.id); }}>{t('notices.clear')}</Button>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="note notice-none">{t('notices.none')}</p>
      )}
    </>
  );
}

/** The messages as a tab in the side pane; opening them marks all read. */
export function openNoticesTab(): void {
  const node = (
    <div className="notice-pop">
      <NoticeList tools />
    </div>
  );
  openTab({ key: 'notices', title: t('notices.open'), kind: 'page', icon: 'tabler/bell', render: () => node });
  void markAllRead();
}

/** The header's messages button: a dot while some are unread, and the history in a popover. */
export function BellButton() {
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const ref = useRef<HTMLElement | null>(null);
  const load = useCallback(() => { void unreadCount().then(setUnread); }, []);
  useChanges(load);
  const show = useCallback(() => {
    // On a wide window the history opens as a pane tab (the pane's launcher and the bell share it).
    if (paneOn()) {
      openNoticesTab();
      return;
    }
    setOpen(true);
    void markAllRead();
  }, []);
  // The More screen asks for the messages through an event; the first button that is on screen answers.
  useEffect(() => {
    const on = (e: Event) => {
      if (e.defaultPrevented || !ref.current || !ref.current.offsetParent) return;
      e.preventDefault();
      show();
    };
    window.addEventListener('xo:notices', on);
    return () => window.removeEventListener('xo:notices', on);
  }, [show]);
  return (
    <>
      <span ref={(el) => { ref.current = el?.querySelector('button') || null; }} style={{ display: 'contents' }}>
        <IconButton
          icon="tabler/bell"
          label={t('notices.open')}
          className="notices-btn"
          data-unread={unread > 0 ? '' : undefined}
          aria-expanded={open}
          onClick={() => (open ? setOpen(false) : show())}
        />
      </span>
      <Popover open={open} title={t('notices.open')} anchorRef={ref} form={false} onClose={() => setOpen(false)}>
        <div className="notice-pop">
          <NoticeList tools />
        </div>
      </Popover>
    </>
  );
}

/** Opens the messages popover from anywhere (More's Messages card). */
export const openNotices = (): void => { window.dispatchEvent(new Event('xo:notices', { cancelable: true })); };
