// strftime(pattern, date): the conversions of strftime(3) (man7.org/linux/man-pages/man3/strftime.3.html), in English
// (en-AU). A conversion is %, optional flags, an optional width, then a letter. The glibc flags are `-` (no padding),
// `_` (space padding), `0` (zero padding) and `^` (upper case). XO adds three conversions of its own: %Q (the quarter,
// 1 to 4), %J (days left in the year) and %K (whole weeks left in the year). An unknown conversion prints as written.
import { dayOfYear, yearFacts } from './datecalc.js';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAY_MS = 86400000;
const utcDay = (d) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS);

// The ISO 8601 year the date's week belongs to.
const isoYear = (d) => {
  const day = (d.getDay() + 6) % 7;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - day + 3).getFullYear();
};
const isoWeekNo = (d) => {
  const day = (d.getDay() + 6) % 7;
  const thursday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - day + 3);
  return Math.floor((utcDay(thursday) - utcDay(new Date(thursday.getFullYear(), 0, 1))) / 7) + 1;
};

const zoneName = (d) => {
  try {
    const part = new Intl.DateTimeFormat('en-AU', { timeZoneName: 'short' }).formatToParts(d).find((p) => p.type === 'timeZoneName');
    return part ? part.value : '';
  } catch { return ''; }
};
const offset = (d) => {
  const m = -d.getTimezoneOffset();
  const a = Math.abs(m);
  return `${m < 0 ? '-' : '+'}${String(Math.floor(a / 60)).padStart(2, '0')}${String(a % 60).padStart(2, '0')}`;
};

// Composite conversions, written as patterns of their own.
const COMPOSITE = {
  c: '%a %-d %b %Y %X',
  D: '%m/%d/%y',
  F: '%Y-%m-%d',
  r: '%-I:%M:%S %P',
  R: '%H:%M',
  T: '%H:%M:%S',
  x: '%d/%m/%y',
  X: '%-I:%M:%S %P',
};

// Numeric conversions: [value, default width, default pad character].
function numeric(c, d) {
  const hour12 = d.getHours() % 12 || 12;
  const yday = dayOfYear(d) - 1;
  const wday = d.getDay();
  switch (c) {
    case 'C': return [Math.floor(d.getFullYear() / 100), 2, '0'];
    case 'd': return [d.getDate(), 2, '0'];
    case 'e': return [d.getDate(), 2, ' '];
    case 'g': return [isoYear(d) % 100, 2, '0'];
    case 'G': return [isoYear(d), 1, '0'];
    case 'H': return [d.getHours(), 2, '0'];
    case 'I': return [hour12, 2, '0'];
    case 'j': return [yday + 1, 3, '0'];
    case 'J': return [yearFacts(d).daysLeft, 1, '0'];
    case 'k': return [d.getHours(), 2, ' '];
    case 'K': return [yearFacts(d).weeksLeft, 1, '0'];
    case 'l': return [hour12, 2, ' '];
    case 'm': return [d.getMonth() + 1, 2, '0'];
    case 'M': return [d.getMinutes(), 2, '0'];
    case 'Q': return [yearFacts(d).quarter, 1, '0'];
    case 's': return [Math.floor(d.getTime() / 1000), 1, '0'];
    case 'S': return [d.getSeconds(), 2, '0'];
    case 'u': return [wday || 7, 1, '0'];
    case 'U': return [Math.floor((yday + 7 - wday) / 7), 2, '0'];
    case 'V': return [isoWeekNo(d), 2, '0'];
    case 'w': return [wday, 1, '0'];
    case 'W': return [Math.floor((yday + 7 - ((wday + 6) % 7)) / 7), 2, '0'];
    case 'y': return [d.getFullYear() % 100, 2, '0'];
    case 'Y': return [d.getFullYear(), 1, '0'];
    default: return null;
  }
}

function textual(c, d) {
  switch (c) {
    case 'a': return DAYS[d.getDay()].slice(0, 3);
    case 'A': return DAYS[d.getDay()];
    case 'b': case 'h': return MONTHS[d.getMonth()].slice(0, 3);
    case 'B': return MONTHS[d.getMonth()];
    case 'n': return '\n';
    case 'p': return d.getHours() < 12 ? 'AM' : 'PM';
    case 'P': return d.getHours() < 12 ? 'am' : 'pm';
    case 't': return '\t';
    case 'z': return offset(d);
    case 'Z': return zoneName(d);
    case '%': return '%';
    default: return null;
  }
}

/**
 * Formats a date by a pattern, or by the built-in wording when the pattern is empty.
 * @param {string} pattern
 * @param {Date} date
 * @param {() => string} fallback
 * @returns {string}
 */
export function fmtWith(pattern, date, fallback) {
  return pattern ? strftime(pattern, date) : fallback();
}

/**
 * Formats a date by a strftime(3) pattern.
 * @param {string} pattern
 * @param {Date} date
 * @returns {string}
 */
export function strftime(pattern, date) {
  const re = /%([-_0^#]*)(\d*)[EO]?([a-zA-Z%])/g;
  return String(pattern).replace(re, (whole, flags, width, c) => {
    const w = width ? Number(width) : 0;
    let s;
    let fill = flags.includes('0') ? '0' : ' ';
    const num = numeric(c, date);
    if (num) {
      const [v, dw, dp] = num;
      s = String(Math.abs(v));
      const neg = v < 0 ? '-' : '';
      let pad = dp;
      if (flags.includes('_')) pad = ' ';
      if (flags.includes('0')) pad = '0';
      const target = flags.includes('-') ? 0 : Math.max(w, dw);
      s = neg + s.padStart(Math.max(0, target - neg.length), pad);
    } else if (COMPOSITE[c]) {
      s = strftime(COMPOSITE[c], date);
      if (w) s = s.padStart(w, fill);
    } else {
      s = textual(c, date);
      if (s === null) return whole;
      if (w) s = s.padStart(w, fill);
    }
    return flags.includes('^') ? s.toUpperCase() : s;
  });
}
