// The helpers with no dependencies besides the wording: the element builder, dates, formatters and ids.
// util.js re-exports all of it; XOR (the React app at /r) and the logic modules import it directly.
import { t } from './text.js';

/** True when animation is off: the Motion setting says Reduce, or Follow device on a device that asks for less motion. */
/** The query part of the address hash, such as `#/inbox?share=hi`. */
export const hashQuery = () => new URLSearchParams(location.hash.split('?')[1] || '');
export const motionStill = () => document.documentElement.dataset.xoMotion === 'still';

export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  let value;
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'value') value = v;
    else if (k === 'checked') el.checked = true;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false || kid === '') continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  if (value !== undefined) el.value = value; // after children, so <select> works
  return el;
}

// Like element.append, but takes nested arrays and skips null/false/''.
export function put(parent, ...kids) {
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false || kid === '') continue;
    parent.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return parent;
}

// ---- dates (all local time) ----
const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const hm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const today = () => ymd(new Date());
export function toDate(day, time = '00:00') {
  const [y, m, d] = day.split('-').map(Number);
  const [hh, mm] = (time || '00:00').split(':').map(Number);
  return new Date(y, m - 1, d, hh || 0, mm || 0);
}
export function addDays(day, n) {
  const d = toDate(day);
  d.setDate(d.getDate() + n);
  return ymd(d);
}
export const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 86400000);
export const addMinutes = (date, n) => new Date(date.getTime() + n * 60000);

const DAY = new Intl.DateTimeFormat('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });
const LONG = new Intl.DateTimeFormat('en-AU', { weekday: 'long', day: 'numeric', month: 'long' });
export const fmtDay = (day) => DAY.format(toDate(day)).replace(',', '');
export const fmtLong = (day) => LONG.format(toDate(day)).replace(',', '');
export function fmtTime(time) {
  if (!time) return '';
  const d = typeof time === 'string' ? toDate('2000-01-01', time) : time;
  if (window.XOLook?.prefs.clock24) return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const hr = d.getHours() % 12 || 12;
  return `${hr}:${pad(d.getMinutes())} ${d.getHours() < 12 ? 'am' : 'pm'}`;
}
export function relDay(day) {
  const n = daysBetween(today(), day);
  if (n === 0) return t('common.rel.today');
  if (n === 1) return t('common.rel.tomorrow');
  if (n === -1) return t('common.rel.yesterday');
  if (n > 1 && n < 7) return t('common.rel.in_days', { n });
  if (n < 0) return t('common.rel.days_ago', { n: -n });
  return fmtDay(day);
}
export function fmtDuration(mins) {
  mins = Math.max(0, Math.round(mins));
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60), rest = mins % 60;
  if (hrs >= 24) return `${Math.floor(hrs / 24)} d ${hrs % 24} h`;
  return rest ? `${hrs} h ${rest} min` : `${hrs} h`;
}
export const fmtMoney = (n) =>
  new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD' }).format(Number(n) || 0);

export const uid = () => crypto.randomUUID();
