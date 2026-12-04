import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { addDays, fmtTime, today } from '/js/core.js';
import * as lkp from '/js/lkp.js';
import { screenName } from '/js/names.js';
import * as store from '/js/store.js';
import { t } from '../xo/text';
import { useStore } from '../xo/store';
import { Button, Disclosure, LinkRow, StackGroup, notify, type StackOption } from '../ui';
import { ArrangeButton, ScreenGrid, type CardDef } from '../screen/ScreenGrid';
import { RoutineForm } from '../routine/RoutineForm';
import { cutoffText, limitText, ruleOf } from '../routine/rules';

type Row = store.Item;

const PARTS: [string, (time: string) => boolean][] = [
  ['anytime', (time) => !time],
  ['morning', (time) => !!time && time < '12:00'],
  ['afternoon', (time) => time >= '12:00' && time < '17:00'],
  ['evening', (time) => time >= '17:00'],
];

const byTime = (a: Row, b: Row) => (a.data.time || '').localeCompare(b.data.time || '');

/** Routine screen in XOR (/r/#/routine): items by part of the day, with the To do, Cue, Limit and Cut-off rules. */
export default function Routine({ params }: { params: string[] }) {
  useStore((s) => s.version(), []);
  const [now, setNow] = useState(() => new Date());
  const [type, setType] = useState('all');
  const addRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(id);
  }, []);

  const day = today();
  const days = [...Array(7)].map((_, i) => addDays(day, i - 6));
  const all = store.byKind('routine').sort(byTime);
  const editing = params[0] && params[0] !== 'new' ? store.get(params[0]) : undefined;
  const missing = !!params[0] && params[0] !== 'new' && (!editing || editing.kind !== 'routine');

  useEffect(() => {
    if (missing && store.all().length) {
      notify(t('lists.routine.r.not_found'));
      location.hash = '#/routine';
    }
  }, [missing]);

  const close = () => {
    location.hash = '#/routine';
  };

  const used = [...new Set(all.map((r) => r.data.type || 'other'))];
  const typeOptions: StackOption[] = [
    { value: 'all', label: t('lists.routine.r.all'), icon: 'tabler/list', count: all.length },
    ...used.map((id) => ({
      value: id,
      label: lkp.label('routine_type', id),
      icon: lkp.iconOf('routine_type', id) || 'tabler/repeat',
      count: all.filter((r) => (r.data.type || 'other') === id).length,
    })),
  ];
  const shownType = type === 'all' || used.includes(type) ? type : 'all';
  const list = shownType === 'all' ? all : all.filter((r) => (r.data.type || 'other') === shownType);

  const row = (r: Row) => {
    const rule = ruleOf(r.data);
    const colour = lkp.colourOf('routine_type', r.data.type);
    const sub = rule !== 'do' ? t(`forms.routine.rules.${rule}`) : r.data.active === false ? t('lists.routine.reminder_off') : '';
    const ticked = days.filter((d) => store.isTicked(r.id, d)).length;
    return (
      <li key={r.id} className={r.data.active === false ? 'off' : undefined} data-routine-id={r.id} data-rule={rule}>
        <span className="t">{r.data.time ? fmtTime(r.data.time) : ''}</span>
        <LinkRow
          tile
          icon={lkp.iconOf('routine_type', r.data.type) || 'tabler/repeat'}
          title={r.data.label}
          sub={sub}
          href={`#/routine/${r.id}`}
          className={colour ? 'xo-tint' : undefined}
          style={colour ? ({ '--m-src': colour } as CSSProperties) : undefined}
        />
        {rule === 'do' ? (
          <span className="dots" aria-label={t('lists.routine.ticked', { count: ticked })}>
            {days.map((d) => (
              <i key={d} className={store.isTicked(r.id, d) ? 'on' : undefined} />
            ))}
          </span>
        ) : rule === 'limit' ? (
          <span className="meta">{limitText(store.countOf(r.id, day), Number(r.data.max) || 3)}</span>
        ) : rule === 'cutoff' ? (
          <span className="meta">{cutoffText(r.data.time, now)}</span>
        ) : null}
      </li>
    );
  };

  const groups = PARTS.map(([k, test]) => [k, list.filter((r) => test(r.data.time || ''))] as const).filter(([, items]) => items.length);

  const cards: CardDef[] = all.length
    ? [
        { id: 'note', label: t('screen.cards.routine_note'), node: <p className="note">{t('lists.routine.r.record')}</p>, geo: { x: 0, y: 0, w: 24 } },
        ...groups.map(([k, items], i) => {
          const todo = items.filter((r) => ruleOf(r.data) === 'do');
          const done = todo.filter((r) => store.isTicked(r.id, day)).length;
          const title = k === 'anytime' ? t('lists.routine.r.any_time') : t(`lists.routine.phone.fold_${k}`);
          return {
            id: `routine-${k}`,
            label: title,
            node: (
              <Disclosure id={`routine-${k}`} title={title} count={t('today.phone.n_of', { n: done, total: todo.length })} open>
                <ul className="list timed">{items.map(row)}</ul>
              </Disclosure>
            ),
            geo: { x: (i % 2) * 12, y: 1 + Math.floor(i / 2), w: 12 },
          };
        }),
      ]
    : [{ id: 'empty', label: t('screen.cards.routine_empty'), node: <p className="empty">{t('lists.routine.empty')}</p>, geo: { x: 0, y: 1, w: 24 } }];

  return (
    <div className="screen screen-fit routine-screen" data-routine-screen="">
      <header className="page-head" data-routine="">
        <h1>{screenName('routine')}</h1>
        <div className="actions" ref={addRef}>
          <ArrangeButton screen="routine" />
          <Button
            variant="primary"
            data-fk="routine-add"
            onClick={() => {
              location.hash = '#/routine/new';
            }}
          >
            {t('lists.routine.add')}
          </Button>
        </div>
      </header>
      {all.length ? (
        <>
          <StackGroup
            label={t('lists.routine.r.types')}
            options={typeOptions}
            value={shownType}
            onChange={setType}
            size="sm"
            fk="routine-types"
            data-fk="routine-types"
          />
        </>
      ) : null}
      <ScreenGrid screen="routine" cards={cards} />
      {params[0] === 'new' ? <RoutineForm anchorRef={addRef} onClose={close} /> : null}
      {editing && editing.kind === 'routine' ? <RoutineForm key={editing.id} item={editing} anchorRef={addRef} onClose={close} /> : null}
    </div>
  );
}
