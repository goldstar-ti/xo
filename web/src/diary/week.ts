// Pure geometry for the Diary week grid: lanes, visible hours and where a move lands.
import { lengthOf, type Item } from './model';

/** Snap step for a move, in minutes. */
export const SLOT = 15;
/** Minutes from midnight for an HH:MM time. */
export const minsOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const pad = (n: number) => String(n).padStart(2, '0');
/** HH:MM for minutes from midnight. */
export const timeOf = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;

/** One appointment placed on its day. */
export interface Placed {
  item: Item;
  from: number;
  start: number;
  end: number;
  ready: number;
  travel: number;
  lane: number;
  lanes: number;
}

/** One day's appointments placed in lanes: from = get-ready start, end = start + length, in minutes from midnight. */
export function layoutDay(list: Item[]): Placed[] {
  const rows = list
    .filter((a) => /^\d\d:\d\d$/.test(a.data.time || ''))
    .map((a) => {
      const start = minsOf(a.data.time);
      const travel = Math.max(0, Number(a.data.travel) || 0);
      const ready = Math.max(0, Number(a.data.prep) || 0);
      return {
        item: a,
        from: start - travel - ready,
        start,
        end: Math.min(1440, start + lengthOf(a.data)),
        ready,
        travel,
        lane: 0,
        lanes: 1,
      };
    })
    .sort((x, y) => x.from - y.from || x.end - y.end);
  const out: Placed[] = [];
  let cluster: Placed[] = [];
  let clusterEnd = -Infinity;
  const laneEnds: number[] = [];
  const flush = () => {
    const n = Math.max(1, ...cluster.map((c) => c.lane + 1));
    cluster.forEach((c) => {
      c.lanes = n;
    });
    cluster = [];
    laneEnds.length = 0;
  };
  for (const r of rows) {
    if (r.from >= clusterEnd) flush();
    let lane = laneEnds.findIndex((e) => e <= r.from);
    if (lane < 0) {
      lane = laneEnds.length;
      laneEnds.push(r.end);
    } else laneEnds[lane] = r.end;
    r.lane = lane;
    cluster.push(r);
    out.push(r);
    clusterEnd = Math.max(clusterEnd, r.end);
  }
  flush();
  return out;
}

/** The hours the grid shows: 7 to 22, widened to fit every block of the week. */
export function gridHours(days: Placed[][]): { from: number; to: number } {
  let from = 7;
  let to = 22;
  for (const p of days.flat()) {
    from = Math.min(from, Math.floor(Math.max(0, p.from) / 60));
    to = Math.max(to, Math.ceil(p.end / 60));
  }
  return { from, to: Math.min(24, to) };
}

/** Where a move by dayShift days and minShift minutes lands: inside the week, snapped to 15 minutes, starting by 23:45. */
export function movedTo(d: any, dayShift: number, minShift: number, week: string[]): { date: string; time: string } {
  const at = week.indexOf(d.date);
  const idx = Math.min(6, Math.max(0, (at < 0 ? 0 : at) + dayShift));
  const raw = Math.min(1440 - SLOT, Math.max(0, minsOf(d.time) + minShift));
  return { date: week[idx], time: timeOf(Math.round(raw / SLOT) * SLOT) };
}
