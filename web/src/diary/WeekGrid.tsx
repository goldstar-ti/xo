// The Diary week by the hour: blocks with get-ready and travel bands, moved by mouse, touch or keyboard with dnd-kit.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type MutableRefObject } from 'react';
import {
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragMoveEvent,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
  type Modifier,
} from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { addDays, fmtDay, fmtLong, fmtTime, today } from '/js/core.js';
import * as store from '/js/store.js';
import { Button, IconButton, notify } from '../ui';
import { useStore } from '../xo/store';
import { t } from '../xo/text';
import { allAppts, diaryEdit, moveAppt, weekDays, weekOf } from './model';
import { SLOT, gridHours, layoutDay, movedTo, timeOf, type Placed } from './week';

const fail = (err: Error) => notify(err.message, { kind: 'bad' });
const titleOf = (id: string | number) => store.get(String(id))?.data.title || '';

/** One block on the grid: get-ready band, travel band, then the appointment. */
function Block({
  p,
  from,
  busy,
  justDragged,
}: {
  p: Placed;
  from: number;
  busy: boolean;
  justDragged: MutableRefObject<number>;
}) {
  const id = p.item.id;
  const d = p.item.data;
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id });
  const cut = Math.max(0, -p.from);
  const readyShown = Math.max(0, p.ready - cut);
  const travelShown = Math.max(0, p.travel - Math.max(0, cut - p.ready));
  const top = (Math.max(0, p.from) - from * 60) / 60;
  const len = (p.end - Math.max(0, p.from)) / 60;
  const tm = store.apptTimes(d);
  return (
    <div
      ref={setNodeRef}
      className="wk-block"
      data-appt-id={id}
      data-court={d.court ? '' : undefined}
      data-dragging={isDragging ? '' : undefined}
      style={
        {
          '--top': top,
          '--len': len,
          '--lane': p.lane,
          '--lanes': p.lanes,
          transform: CSS.Translate.toString(transform),
        } as CSSProperties
      }
      {...attributes}
      {...listeners}
      aria-label={t('lists.diary.r.block', { title: d.title, day: fmtLong(d.date), time: fmtTime(d.time) })}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !busy) {
          location.hash = diaryEdit(id);
          return;
        }
        listeners?.onKeyDown?.(e);
      }}
      onClick={() => {
        if (Date.now() - justDragged.current > 300) location.hash = diaryEdit(id);
      }}
    >
      {readyShown > 0 ? (
        <span
          className="wk-ready"
          style={{ '--h': readyShown / 60 } as CSSProperties}
          title={t('lists.diary.r.ready_band', { time: fmtTime(tm.ready) })}
        />
      ) : null}
      {travelShown > 0 ? (
        <span
          className="wk-travel"
          style={{ '--h': travelShown / 60 } as CSSProperties}
          title={t('lists.diary.r.travel_band', { time: fmtTime(tm.leave) })}
        />
      ) : null}
      <span className="wk-appt">
        <strong>{d.title}</strong>
        <small>
          {fmtTime(d.time)}
          {d.where ? `, ${d.where}` : ''}
        </small>
      </span>
    </div>
  );
}

/** The week grid for the Monday in `week`; `onWeek` changes the week shown. */
export function WeekGrid({ week, onWeek }: { week: string; onWeek: (monday: string) => void }) {
  const version = useStore((s) => s.version(), []);
  const days = useMemo(() => weekDays(week), [week]);
  const placed = useMemo(
    () => {
      const all = allAppts();
      return days.map((d) => layoutDay(all.filter((a) => a.data.date === d)));
    },
    // The store version changes whenever any item does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [days, version],
  );
  const { from, to } = useMemo(() => gridHours(placed), [placed]);
  const hours = useMemo(() => Array.from({ length: to - from }, (_, i) => from + i), [from, to]);
  const [now, setNow] = useState(() => new Date());
  const [dragId, setDragId] = useState<string | null>(null);
  const [live, setLive] = useState('');
  const gridRef = useRef<HTMLElement>(null);
  const measure = useRef<{ col: number; hour: number } | null>(null);
  const justDragged = useRef(0);
  const todayStr = today();

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  const measureNow = () => {
    const g = gridRef.current;
    const col = g?.querySelector('.wk-col')?.getBoundingClientRect().width;
    const hour = g?.querySelector('.wk-gutter .wk-hour')?.getBoundingClientRect().height;
    measure.current = col && hour ? { col, hour } : null;
    return measure.current;
  };

  const coordinateGetter: KeyboardCoordinateGetter = (event, { currentCoordinates }) => {
    const m = measure.current ?? measureNow();
    if (!m) return undefined;
    const step = m.hour / 4;
    switch (event.code) {
      case 'ArrowUp':
        event.preventDefault();
        return { ...currentCoordinates, y: currentCoordinates.y - step };
      case 'ArrowDown':
        event.preventDefault();
        return { ...currentCoordinates, y: currentCoordinates.y + step };
      case 'ArrowLeft':
        event.preventDefault();
        return { ...currentCoordinates, x: currentCoordinates.x - m.col };
      case 'ArrowRight':
        event.preventDefault();
        return { ...currentCoordinates, x: currentCoordinates.x + m.col };
      default:
        return undefined;
    }
  };
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] },
    }),
  );
  /** Snaps the moving block to whole days across and 15 minutes down. */
  const snap: Modifier = ({ transform }) => {
    const m = measure.current;
    if (!m) return transform;
    const step = m.hour / 4;
    return { ...transform, x: Math.round(transform.x / m.col) * m.col, y: Math.round(transform.y / step) * step };
  };
  const shift = (delta: { x: number; y: number }) => {
    const m = measure.current;
    return m
      ? { days: Math.round(delta.x / m.col), mins: Math.round(delta.y / (m.hour / 4)) * SLOT }
      : { days: 0, mins: 0 };
  };

  const onDragStart = ({ active }: DragStartEvent) => {
    measureNow();
    setDragId(String(active.id));
  };
  const onDragMove = ({ active, delta }: DragMoveEvent) => {
    const a = store.get(String(active.id));
    if (!a) return;
    const s = shift(delta);
    const dest = movedTo(a.data, s.days, s.mins, days);
    const text = t('lists.diary.r.drag_at', { title: a.data.title, day: fmtDay(dest.date), time: fmtTime(dest.time) });
    if (text !== live) setLive(text);
  };
  const onDragEnd = ({ active, delta }: DragEndEvent) => {
    setDragId(null);
    setLive('');
    justDragged.current = Date.now();
    const a = store.get(String(active.id));
    if (!a) return;
    const s = shift(delta);
    if (!s.days && !s.mins) return;
    const dest = movedTo(a.data, s.days, s.mins, days);
    if (dest.date === a.data.date && dest.time === a.data.time) return;
    const before = a.data;
    moveAppt(a, dest)
      .then(() =>
        notify(
          t('lists.diary.r.moved', { title: before.title, day: fmtDay(dest.date), time: fmtTime(dest.time) }),
          {
            kind: 'done',
            action: {
              label: t('lists.diary.r.undo'),
              onClick: () => {
                store.save('appointment', a.id, before, { day: before.date }).catch(fail);
              },
            },
          },
        ),
      )
      .catch(fail);
  };
  const onDragCancel = () => {
    setDragId(null);
    setLive('');
  };

  const addAt = (e: MouseEvent<HTMLDivElement>, day: string) => {
    if (e.target !== e.currentTarget) return;
    const m = measureNow();
    if (!m) return;
    const mins = Math.floor((from * 60 + (e.nativeEvent.offsetY / m.hour) * 60) / SLOT) * SLOT;
    location.hash = `#/diary/new?date=${day}&time=${timeOf(Math.min(1440 - SLOT, mins))}`;
  };

  const nowMins = now.getHours() * 60 + now.getMinutes();
  const showNow = nowMins >= from * 60 && nowMins < to * 60;

  return (
    <section className="wk" ref={gridRef} data-week={week} data-from={from} aria-label={t('lists.diary.r.grid_aria')}>
      <div className="wk-nav">
        <IconButton
          icon="tabler/chevron-left"
          label={t('lists.diary.r.prev_week')}
          data-fk="wk-prev"
          onClick={() => onWeek(addDays(week, -7))}
        />
        <Button variant="ghost" className="small" data-fk="wk-today" onClick={() => onWeek(weekOf(todayStr))}>
          {t('lists.diary.r.this_week')}
        </Button>
        <IconButton
          icon="tabler/chevron-right"
          label={t('lists.diary.r.next_week')}
          data-fk="wk-next"
          onClick={() => onWeek(addDays(week, 7))}
        />
        <h2 className="wk-range">{t('lists.diary.r.week_range', { from: fmtDay(days[0]), to: fmtDay(days[6]) })}</h2>
      </div>
      <div className="wk-scroll">
        <div className="wk-head" aria-hidden="true">
          <span />
          {days.map((d) => (
            <span key={d} className="wk-day" data-today={d === todayStr ? '' : undefined}>
              {fmtDay(d)}
            </span>
          ))}
        </div>
        <DndContext
          sensors={sensors}
          modifiers={[snap]}
          onDragStart={onDragStart}
          onDragMove={onDragMove}
          onDragEnd={onDragEnd}
          onDragCancel={onDragCancel}
          accessibility={{
            screenReaderInstructions: { draggable: t('lists.diary.r.drag_help') },
            announcements: {
              onDragStart: ({ active }) => t('lists.diary.r.drag_start', { title: titleOf(active.id) }),
              onDragMove: () => undefined,
              onDragOver: () => undefined,
              onDragEnd: () => undefined,
              onDragCancel: ({ active }) => t('lists.diary.r.drag_cancel', { title: titleOf(active.id) }),
            },
          }}
        >
          <div className="wk-body" style={{ '--hours': to - from } as CSSProperties}>
            <div className="wk-gutter" aria-hidden="true">
              {hours.map((h) => (
                <div key={h} className="wk-hour">
                  {fmtTime(timeOf(h * 60))}
                </div>
              ))}
            </div>
            {days.map((d, i) => (
              <div
                key={d}
                className="wk-col"
                data-day={d}
                data-today={d === todayStr ? '' : undefined}
                onClick={(e) => addAt(e, d)}
              >
                {placed[i].map((p) => (
                  <Block key={p.item.id} p={p} from={from} busy={dragId !== null} justDragged={justDragged} />
                ))}
                {d === todayStr && showNow ? (
                  <div
                    className="wk-now"
                    aria-hidden="true"
                    style={{ '--top': (nowMins - from * 60) / 60 } as CSSProperties}
                  />
                ) : null}
              </div>
            ))}
          </div>
        </DndContext>
      </div>
      <span className="xo-sr" aria-live="polite">
        {live}
      </span>
    </section>
  );
}
