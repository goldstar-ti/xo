import { Fragment, type CSSProperties } from 'react';
import { fmtTime, hm } from '/js/core.js';
import { isOn } from '/js/modules.js';
import * as store from '/js/store.js';
import { t } from '../xo/text';
import { Disclosure, PlainLink, PlayRing, Tag, TickBox, notify } from '../ui';
import { Sx } from '../sx/Sx';
import { toggleTaskItem, type DayEntry } from './data';

export interface DayFoldsProps {
  /** All timed entries for today, sorted by time. */
  entries: DayEntry[];
  /** Current Date (for Now marker and past/missed classes). */
  now: Date;
}

/** The day's entries rendered as cards in two folds ("The day, N left" and "Earlier today, N done") with Sx glyphs and tiles. */
export function DayFolds({ entries, now }: DayFoldsProps) {
  const nowHm = hm(now);
  const left = entries.filter((e) => !e.done);
  const done = entries.filter((e) => e.done);

  const renderEntry = (e: DayEntry) => {
    const past = e.time <= nowHm;
    const missed = past && !e.done && e.kind !== 'appt';

    const onTick = (checked: boolean) => {
      if (e.kind === 'tick' && e.ref) {
        store.setTick(e.ref, checked).catch((err: Error) => notify(err.message, { kind: 'bad' }));
      } else if (e.kind === 'task' && e.item) {
        toggleTaskItem(e.item).catch((err: Error) => notify(err.message, { kind: 'bad' }));
      }
    };

    let action = null;
    if (e.kind === 'tick' || e.kind === 'task') {
      action = <TickBox checked={e.done} label={e.label} onChange={onTick} />;
    } else if (e.kind === 'checkin') {
      action = e.done ? (
        <a className="tick on" href={`#/checkin/${e.checkinType}`}>
          <Tag kind="accent">{t('today.done')}</Tag>
        </a>
      ) : (
        <PlayRing
          label={t(`today.tick.start_${e.checkinType}`)}
          onClick={() => { location.hash = `#/checkin/${e.checkinType}`; }}
        />
      );
    } else {
      action = (
        <PlainLink
          href="#/diary"
          aria-label={t('today.tick.edit_aria', { label: e.label })}
        >
          {t('today.tick.edit')}
        </PlainLink>
      );
    }

    const cls = [
      'entry',
      'day-card',
      `k-${e.kind}`,
      'has-tile',
      e.done && 'done',
      past && 'past',
      missed && 'missed',
    ]
      .filter(Boolean)
      .join(' ');

    const tintStyle = e.colour ? ({ '--m-src': e.colour } as CSSProperties) : undefined;
    const tintCls = e.colour ? 'xo-tint' : undefined;
    const sxState = e.done ? 'done' : missed ? 'missed' : undefined;

    return (
      <li key={e.id} className={cls} data-module={e.mod} data-entry={e.id}>
        <span className="day-card-gutter">
          <span className="t">{fmtTime(e.time)}</span>
          <Sx target={`line:${e.sxKind}`} icon={e.ico} state={sxState} className={tintCls} style={tintStyle} />
        </span>
        <span className="what">
          <span className="day-card-tile">
            <Sx target={`tile:${e.sxKind}`} icon={e.ico} state={sxState} className={tintCls} style={tintStyle} />
          </span>
          <span className="entry-text">
            {e.href ? <a href={e.href}>{e.label}</a> : <span>{e.label}</span>}
            {e.sub ? <small>{e.sub}</small> : null}
          </span>
        </span>
        <span className="day-card-act">{action}</span>
      </li>
    );
  };

  let nowPlaced = false;
  const nowRow = (
    <li key="now-marker" className="now">
      <span className="day-card-gutter">
        <span className="t">{fmtTime(nowHm)}</span>
        <Sx target="line:now" />
      </span>
      <span className="now-rule">{t('today.day.now')}</span>
    </li>
  );

  const leftTitle =
    left.length > 0 ? t('today.day.left', { n: left.length }) : t('today.day.heading');

  return (
    <section className="col-day" id="today-day" data-ident-mod="diary">
      <div className="sec-head">
        <h2>{t('today.day.heading')}</h2>
        {isOn('routine') ? <PlainLink href="#/routine">{t('today.day.edit_routine')}</PlainLink> : null}
      </div>

      <div className="day-folds">
        <Disclosure id="fold-day-left" title={leftTitle} open>
          <ol className="dayline dayline-cards" data-fk="day-left">
            {left.map((e) => {
              const beforeNow = !nowPlaced && e.time > nowHm;
              if (beforeNow) nowPlaced = true;
              return (
                <Fragment key={e.id}>
                  {beforeNow ? nowRow : null}
                  {renderEntry(e)}
                </Fragment>
              );
            })}
            {!nowPlaced ? nowRow : null}
          </ol>
        </Disclosure>

        {done.length > 0 ? (
          <Disclosure
            id="fold-day-done"
            title={t('today.day.earlier_done', { n: done.length })}
            open={false}
          >
            <ol className="dayline dayline-cards" data-fk="day-done">
              {done.map(renderEntry)}
            </ol>
          </Disclosure>
        ) : null}
      </div>
    </section>
  );
}
