import { useEffect, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { fmtTime, relDay } from '/js/core.js';
import { isOn } from '/js/modules.js';
import * as store from '/js/store.js';
import { t } from '../xo/text';
import { useLook } from '../xo/look';
import { Button, Icon, Menu, Toggle, notify } from '../ui';
import { Sx } from '../sx/Sx';
import { diaryEdit } from '../diary/model';
import { dayGradientAngle, snoozeLater, toggleApptRemind, toggleTaskItem, type UpNextItem } from './data';

export interface UpNextCardProps {
  /** Ordered upcoming entries for today. */
  queue: UpNextItem[];
  /** Current Date (updated each minute by parent). */
  now: Date;
  /** Called after a local "Later" snooze so the parent recomputes the queue. */
  onSnooze: () => void;
}

const RING_R = 22;
const RING_C = 2 * Math.PI * RING_R;

/** Up next card with countdown ring, actions, next-two preview, swipe/arrow navigation, and day-turning gradient. */
export function UpNextCard({ queue, now, onSnooze }: UpNextCardProps) {
  const { look } = useLook();
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState(1);

  useEffect(() => {
    if (index >= queue.length && queue.length > 0) setIndex(0);
  }, [queue.length, index]);

  const reduced: 'always' | 'never' | 'user' =
    look.motion === 'still' || look.motion === 'reduce'
      ? 'always'
      : look.motion === 'full'
        ? 'never'
        : 'user';

  const angle = dayGradientAngle(now);
  const cardStyle = {
    '--up-angle': `${angle}deg`,
    '--concept': `var(--concept-${queue[index]?.entry.mod || 'today'})`,
  } as CSSProperties;

  const step = (delta: number) => {
    if (queue.length <= 1) return;
    setDir(delta >= 0 ? 1 : -1);
    setIndex((prev) => (prev + delta + queue.length) % queue.length);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      step(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      step(-1);
    }
  };

  // Fallback when nothing timed remains today: show next future appointment or quiet state.
  if (queue.length === 0) {
    const laterAppt = (isOn('diary') ? store.byKind('appointment') : [])
      .filter((a) => a.data.date > now.toISOString().slice(0, 10))
      .sort((a, b) => (a.data.date + a.data.time).localeCompare(b.data.date + b.data.time))[0];
    return (
      <section className="upnext-card upnext-empty" style={cardStyle} aria-label={t('today.next_up')} data-upnext="">
        <p className="upnext-eyebrow">{t('today.phone.next_label')}</p>
        <p className="upnext-title">{t('today.next.nothing_timed')}</p>
        {laterAppt ? (
          <p className="upnext-sub">
            {t('today.next.next_appt', { title: laterAppt.data.title })} ({relDay(laterAppt.data.date)}, {fmtTime(laterAppt.data.time)})
          </p>
        ) : null}
      </section>
    );
  }

  const current = queue[index] || queue[0];
  const e = current.entry;
  const beneath = [1, 2]
    .map((offset) => (index + offset < queue.length ? { item: queue[index + offset], idx: index + offset } : null))
    .filter((x): x is { item: UpNextItem; idx: number } => x !== null);

  const dashOffset = RING_C * (1 - current.progress);

  const doLater = () => {
    snoozeLater(e.id, 15);
    notify(t('today.next.later_done', { title: e.label }));
    onSnooze();
  };

  const doTick = () => {
    if (e.kind === 'tick' && e.ref) {
      store.setTick(e.ref, true).catch((err: Error) => notify(err.message, { kind: 'bad' }));
    } else if (e.kind === 'task' && e.item) {
      toggleTaskItem(e.item).catch((err: Error) => notify(err.message, { kind: 'bad' }));
    }
  };

  const editHref =
    e.href ||
    (e.mod === 'routine'
      ? '#/routine'
      : e.mod === 'diary'
        ? e.item?.id
          ? diaryEdit(e.item.id)
          : '#/diary'
        : e.mod === 'tasks'
          ? e.item?.id
            ? `#/tasks/edit/${e.item.id}`
            : '#/tasks'
          : e.mod === 'checkin' && e.checkinType
            ? `#/checkin/${e.checkinType}`
            : '#/today');

  return (
    <MotionConfig reducedMotion={reduced}>
      <section
        className={`upnext-card${current.urgent ? ' urgent' : ''}`}
        style={cardStyle}
        tabIndex={0}
        aria-label={t('today.next_up')}
        data-upnext=""
        data-upnext-id={e.id}
        onKeyDown={onKeyDown}
      >
        <div className="upnext-top">
          <span className="upnext-eyebrow">
            <Icon value="tabler/clock-play" />
            <span>{t('today.phone.next_label')}</span>
          </span>
          {queue.length > 1 ? (
            <span className="upnext-nav">
              <button
                type="button"
                className="icon-btn small"
                aria-label={t('today.next.prev')}
                data-fk="upnext-prev"
                onClick={() => step(-1)}
              >
                <Icon value="tabler/chevron-left" />
              </button>
              <span className="upnext-pos">{index + 1} / {queue.length}</span>
              <button
                type="button"
                className="icon-btn small"
                aria-label={t('today.next.next')}
                data-fk="upnext-next"
                onClick={() => step(1)}
              >
                <Icon value="tabler/chevron-right" />
              </button>
            </span>
          ) : null}
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={e.id}
            className="upnext-stage"
            initial={{ opacity: 0, x: dir * 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: dir * -24 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            drag={queue.length > 1 ? 'x' : false}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.25}
            onDragEnd={(_ev, info) => {
              if (info.offset.x < -50) step(1);
              else if (info.offset.x > 50) step(-1);
            }}
          >
            <div className="upnext-main">
              <div className="upnext-ring" aria-hidden="true">
                <svg viewBox="0 0 56 56" width="56" height="56">
                  <circle className="upnext-ring-track" cx="28" cy="28" r={RING_R} />
                  <circle
                    className="upnext-ring-fill"
                    cx="28"
                    cy="28"
                    r={RING_R}
                    strokeDasharray={RING_C}
                    strokeDashoffset={dashOffset}
                  />
                </svg>
                <span className="upnext-ring-ico">
                  <Sx
                    target={`tile:${e.sxKind}`}
                    icon={e.ico}
                    className={e.colour ? 'xo-tint' : undefined}
                    style={e.colour ? ({ '--m-src': e.colour } as CSSProperties) : undefined}
                  />
                </span>
              </div>

              <div className="upnext-text">
                <p className="upnext-countdown" data-fk="upnext-countdown">{current.countdown}</p>
                <h2 className="upnext-title" data-fk="upnext-title">{current.title}</h2>
                {current.place || current.leave || current.sub ? (
                  <p className="upnext-sub">
                    {current.place ? (
                      <span className="upnext-meta">
                        <Icon value="tabler/map-pin" /> {current.place}
                      </span>
                    ) : null}
                    {current.leave ? (
                      <span className="upnext-meta">
                        <Icon value="tabler/car" /> {t('today.phone.leave_at', { time: fmtTime(current.leave) })}
                      </span>
                    ) : null}
                    {!current.place && !current.leave && current.sub ? current.sub : null}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="upnext-actions">
              {e.kind === 'tick' || e.kind === 'task' ? (
                <>
                  <Button variant="primary" data-fk="upnext-tick" onClick={doTick}>
                    {t('today.next.tick')}
                  </Button>
                  <Button variant="ghost" data-fk="upnext-later" onClick={doLater}>
                    {t('today.next.later')}
                  </Button>
                  <a className="button ghost" href={editHref} data-fk="upnext-edit">
                    {t('today.tick.edit')}
                  </a>
                </>
              ) : null}

              {e.kind === 'cue' || e.kind === 'cutoff' ? (
                <>
                  <Button variant="ghost" data-fk="upnext-later" onClick={doLater}>
                    {t('today.next.later')}
                  </Button>
                  <a className="button ghost" href={editHref} data-fk="upnext-edit">
                    {t('today.tick.edit')}
                  </a>
                </>
              ) : null}

              {e.kind === 'checkin' ? (
                <>
                  <a className="button primary" href={`#/checkin/${e.checkinType}`} data-fk="upnext-start">
                    {t('today.next.start')}
                  </a>
                  <Button variant="ghost" data-fk="upnext-later" onClick={doLater}>
                    {t('today.next.later')}
                  </Button>
                </>
              ) : null}

              {e.kind === 'appt' && e.item ? (
                <>
                  <Toggle
                    label={t('today.next.remind_me')}
                    checked={e.item.data.remind !== false}
                    data-fk="upnext-remind"
                    onChange={(on) =>
                      toggleApptRemind(e.item, on).catch((err: Error) => notify(err.message, { kind: 'bad' }))
                    }
                  />
                  <Button variant="ghost" data-fk="upnext-later" onClick={doLater}>
                    {t('today.next.later')}
                  </Button>
                  <Menu
                    label={t('common.more_actions')}
                    data-fk="upnext-more"
                    items={[
                      { label: t('today.tick.edit'), run: () => { location.hash = editHref; } },
                      { label: t('today.next.later'), run: doLater },
                    ]}
                  />
                </>
              ) : null}
            </div>
          </motion.div>
        </AnimatePresence>

        {beneath.length > 0 ? (
          <ul className="upnext-beneath" aria-label={t('today.next.following')}>
            {beneath.map(({ item, idx }) => (
              <li key={item.entry.id}>
                <button
                  type="button"
                  className="upnext-next-row"
                  data-fk={`upnext-jump-${idx}`}
                  onClick={() => {
                    setDir(idx > index ? 1 : -1);
                    setIndex(idx);
                  }}
                >
                  <span className="upnext-next-t">{fmtTime(item.entry.time)}</span>
                  <span className="upnext-next-label">{item.entry.label}</span>
                  <span className="upnext-next-in">{item.countdown}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </MotionConfig>
  );
}
