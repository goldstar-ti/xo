import { useEffect, useMemo, useState } from 'react';
import { addDays } from '/js/core.js';
import * as store from '/js/store.js';
import { useStore } from '../xo/store';
import { checkinId } from './model';

/** The weeks the charts can show. */
export const RANGES = [4, 12, 26];

/** Days from weeks*7-1 days ago to day, oldest first. */
export const rangeDays = (day: string, weeks: number): string[] =>
  Array.from({ length: weeks * 7 }, (_, i) => addDays(day, i - weeks * 7 + 1));

/** Check-ins from a start day: the server's copy for days the store has not loaded (it loads 35 days), the store's for the rest. */
export function useCheckins(from: string): Map<string, any> {
  const version = useStore((s) => s.version(), []);
  const [server, setServer] = useState<Map<string, any>>(() => new Map());
  useEffect(() => {
    let live = true;
    store
      .api('GET', `/api/items?kinds=checkin&from_day=${from}`)
      .then((rows: { id: string; payload: any }[]) => {
        if (live) setServer(new Map((rows || []).map((r) => [r.id, r.payload])));
      })
      .catch(() => {
        if (live) setServer(new Map());
      });
    return () => {
      live = false;
    };
  }, [from]);
  return useMemo(() => {
    const out = new Map(server);
    for (const i of store.byKind('checkin')) out.set(i.id, i.data);
    return out;
    // The store's version stands for its contents.
  }, [server, version]);
}

/** One answer on one day: its day index, its place in the list and its text. */
export interface CatPoint {
  i: number;
  day: string;
  v: number;
  text: string;
}

/** One point per day that has an answer in cats (its index); answers no longer in cats are added to cats' end. */
export function catPoints(
  rows: Map<string, any>,
  days: string[],
  type: string,
  key: string,
  cats: string[],
): { cats: string[]; points: CatPoint[] } {
  const list = [...cats];
  const points: CatPoint[] = [];
  days.forEach((day, i) => {
    const text = String(rows.get(checkinId(type, day))?.[key] ?? '');
    if (!text) return;
    let v = list.indexOf(text);
    if (v < 0) v = list.push(text) - 1;
    points.push({ i, day, v, text });
  });
  return { cats: list, points };
}

/** How often each word was picked in these days, most first, then by word; twelve at most. */
export function wordCounts(
  rows: Map<string, any>,
  days: string[],
  types: string[],
  key: string,
): { word: string; n: number }[] {
  const n = new Map<string, number>();
  for (const day of days)
    for (const type of types) {
      const v = rows.get(checkinId(type, day))?.[key];
      if (Array.isArray(v)) for (const w of v) n.set(String(w), (n.get(String(w)) || 0) + 1);
    }
  return [...n.entries()]
    .map(([word, count]) => ({ word, n: count }))
    .sort((a, b) => b.n - a.n || a.word.localeCompare(b.word))
    .slice(0, 12);
}

/** A custom number field per day, morning and evening. */
export function numberRows(
  rows: Map<string, any>,
  days: string[],
  defId: string,
): { i: number; day: string; morning: number | null; evening: number | null }[] {
  const num = (type: string, day: string) => {
    const v = rows.get(checkinId(type, day))?.custom?.[defId];
    return v === undefined || v === null || v === '' || Number.isNaN(Number(v)) ? null : Number(v);
  };
  return days.map((day, i) => ({ i, day, morning: num('morning', day), evening: num('evening', day) }));
}
