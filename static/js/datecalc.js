// Date arithmetic for the clock's year facts and the date calculator. Pure functions on local dates: every
// day count goes through Date.UTC, so daylight saving never moves a result by a day.

const DAY_MS = 86400000;
const utcDay = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
const dayNo = (d) => Math.round(utcDay(d) / DAY_MS);

/** The calendar quarter, 1 to 4. */
export function quarter(d) {
  return Math.floor(d.getMonth() / 3) + 1;
}

/** The ISO 8601 week number, 1 to 53 (weeks start on Monday; week 1 holds the first Thursday). */
export function isoWeek(d) {
  const day = (d.getDay() + 6) % 7;
  const thursday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - day + 3);
  const jan1 = new Date(thursday.getFullYear(), 0, 1);
  return Math.floor((dayNo(thursday) - dayNo(jan1)) / 7) + 1;
}

/** The day of the year, 1 to 366; 1 January is 1. */
export function dayOfYear(d) {
  return dayNo(d) - dayNo(new Date(d.getFullYear(), 0, 1)) + 1;
}

/** The number of days in a year, 365 or 366. */
export function daysInYear(y) {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 366 : 365;
}

/**
 * Where a date sits in its year.
 * @returns {{quarter:number, week:number, daysDone:number, weeksDone:number, daysLeft:number, weeksLeft:number}}
 *   daysDone counts the day itself; daysLeft does not. weeksDone and weeksLeft are whole weeks (days / 7, rounded down).
 */
export function yearFacts(d) {
  const daysDone = dayOfYear(d);
  const daysLeft = daysInYear(d.getFullYear()) - daysDone;
  return { quarter: quarter(d), week: isoWeek(d), daysDone, weeksDone: Math.floor(daysDone / 7), daysLeft, weeksLeft: Math.floor(daysLeft / 7) };
}

/**
 * Add a period to a date. Years and months go first (the day of the month clamps to the end of a shorter month,
 * so 31 January plus one month is 28 or 29 February), then weeks and days. Negative values go back.
 * @param {Date} d
 * @param {{days?:number, weeks?:number, months?:number, years?:number}} p
 * @returns {Date} A new local date at midnight.
 */
export function addPeriod(d, { days = 0, weeks = 0, months = 0, years = 0 } = {}) {
  const total = d.getMonth() + months + years * 12;
  const y = d.getFullYear() + Math.floor(total / 12);
  const m = ((total % 12) + 12) % 12;
  const last = new Date(y, m + 1, 0).getDate();
  return new Date(y, m, Math.min(d.getDate(), last) + days + weeks * 7);
}

/**
 * The difference between two dates, always positive; `sign` says which came first.
 * @param {Date} a
 * @param {Date} b
 * @returns {{days:number, weeks:number, restDays:number, months:number, monthRestDays:number, years:number,
 *   ymd:{y:number, m:number, d:number}, weekdays:number, sign:number}}
 *   days: whole calendar days between them. weeks and restDays: days as weeks plus the rest.
 *   months and monthRestDays: whole months, then the days left over. ymd: whole years, months and days.
 *   years: ymd.y plus the days after the whole years over the length of that year, for two decimals.
 *   weekdays: Monday to Friday days from the earlier date up to, not including, the later.
 *   sign: -1 when b is before a, 0 when equal, 1 otherwise.
 */
export function diff(a, b) {
  const sign = Math.sign(dayNo(b) - dayNo(a));
  const [from, to] = sign < 0 ? [b, a] : [a, b];
  const days = dayNo(to) - dayNo(from);
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const whole = (unit, per) => {
    let n = (to.getFullYear() - start.getFullYear()) * 12 + (to.getMonth() - start.getMonth());
    n = Math.floor(n / per) * per;
    while (n > 0 && dayNo(addPeriod(start, { [unit]: n })) > dayNo(to)) n -= per;
    return n;
  };
  const totalMonths = whole('months', 1);
  const monthRestDays = dayNo(to) - dayNo(addPeriod(start, { months: totalMonths }));
  const y = Math.floor(totalMonths / 12);
  const m = totalMonths % 12;
  const afterYears = addPeriod(start, { years: y });
  const rest = dayNo(to) - dayNo(afterYears);
  const yearLen = dayNo(addPeriod(start, { years: y + 1 })) - dayNo(afterYears);
  let weekdays = 0;
  const fullWeeks = Math.floor(days / 7);
  weekdays = fullWeeks * 5;
  for (let i = fullWeeks * 7; i < days; i++) {
    const dow = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i).getDay();
    if (dow !== 0 && dow !== 6) weekdays++;
  }
  return {
    days, weeks: Math.floor(days / 7), restDays: days % 7,
    months: totalMonths, monthRestDays,
    years: y + rest / yearLen,
    ymd: { y, m, d: monthRestDays }, weekdays, sign,
  };
}

// ---- Precision: the date calculator by year, month, date, hour, minute, second or microsecond. ----
// A value is a string at one grain ('2026', '2026-03', '2026-03-15', '2026-03-15T09', '2026-03-15T09:30',
// '2026-03-15T09:30:05', '2026-03-15T09:30:05.123456'). Wall-clock times are read as UTC: no time zone or
// daylight saving shift.

export const GRAINS = ['year', 'month', 'day', 'hour', 'minute', 'second', 'micro'];

const GRAIN_RE = {
  year: /^(\d{4})$/,
  month: /^(\d{4})-(\d{2})$/,
  day: /^(\d{4})-(\d{2})-(\d{2})$/,
  hour: /^(\d{4})-(\d{2})-(\d{2})T(\d{2})$/,
  minute: /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/,
  second: /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})$/,
  micro: /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})\.(\d{1,6})$/,
};
// What each part holds when a coarser value is made finer: month, day, hour, minute, second, microsecond.
const PART_FILL = ['01', '01', '00', '00', '00', '000000'];
const PART_JOIN = ['', '-', '-', 'T', ':', ':', '.'];

const MICRO_PER = { micros: 1n, seconds: 1000000n, minutes: 60000000n, hours: 3600000000n, days: 86400000000n, weeks: 604800000000n };
// The units each grain can add or take away, coarsest first.
const GRAIN_UNITS = {
  year: ['years'],
  month: ['years', 'months'],
  day: ['years', 'months', 'weeks', 'days'],
  hour: ['years', 'months', 'weeks', 'days', 'hours'],
  minute: ['years', 'months', 'weeks', 'days', 'hours', 'minutes'],
  second: ['years', 'months', 'weeks', 'days', 'hours', 'minutes', 'seconds'],
  micro: ['years', 'months', 'weeks', 'days', 'hours', 'minutes', 'seconds', 'micros'],
};

/** The units addAt allows at a grain, coarsest first. */
export function unitsAt(grain) {
  return GRAIN_UNITS[grain] || [];
}

const utcMs = (y, m, d, hh, mi, ss) => {
  const t = new Date(0);
  t.setUTCFullYear(y, m - 1, d);
  t.setUTCHours(hh, mi, ss, 0);
  return t.getTime();
};

// The parts of a value as strings (year first), or null when the value is not one of that grain.
function partsAt(grain, value) {
  const m = GRAIN_RE[grain]?.exec(String(value ?? ''));
  return m ? m.slice(1) : null;
}

const pad2 = (n) => String(n).padStart(2, '0');

/**
 * Read a value at a grain.
 * @param {string} grain One of GRAINS.
 * @param {string} value The state string for that grain.
 * @returns {{ms:number, us:number}|null} UTC epoch milliseconds plus a 0 to 999 microsecond remainder, or null.
 */
export function parseAt(grain, value) {
  const p = partsAt(grain, value);
  if (!p) return null;
  const [y, mo = 1, d = 1, hh = 0, mi = 0, ss = 0] = p.slice(0, 6).map(Number);
  if (mo < 1 || mo > 12 || d < 1 || hh > 23 || mi > 59 || ss > 59) return null;
  const ms = utcMs(y, mo, d, hh, mi, ss);
  const back = new Date(ms);
  if (back.getUTCMonth() + 1 !== mo || back.getUTCDate() !== d) return null;
  const micros = p[6] === undefined ? 0 : Number(p[6].padEnd(6, '0'));
  return { ms: ms + Math.floor(micros / 1000), us: micros % 1000 };
}

/**
 * Change a value from one grain to another: finer grains are padded with zeros (01 for month and day),
 * coarser ones cut short.
 * @returns {string} The value at the new grain, or '' when the value is not valid at the old one.
 */
export function convertAt(from, to, value) {
  const p = partsAt(from, value);
  if (!p) return '';
  const full = [...p];
  while (full.length < 7) full.push(PART_FILL[full.length - 1]);
  const keep = full.slice(0, GRAINS.indexOf(to) + 1);
  if (to === 'micro') keep[6] = keep[6].padEnd(6, '0');
  return keep.map((s, i) => PART_JOIN[i] + s).join('');
}

const microsOf = (v) => BigInt(v.ms) * 1000n + BigInt(v.us);

/**
 * The difference between two parsed values at a grain, always positive; `sign` says which came first.
 * @param {string} grain One of GRAINS.
 * @param {{ms:number, us:number}} a From parseAt.
 * @param {{ms:number, us:number}} b From parseAt.
 * @returns {object} year: {years}; month: {years, months, totalMonths}; day: the diff() result;
 *   finer: {days, hours, minutes?, seconds?, micros?, totalHours, totalMinutes?, totalSeconds?, totalMicros?}
 *   down to the grain (totalMicros is a string, so it never loses digits). All carry sign.
 */
export function diffAt(grain, a, b) {
  const sign = Math.sign(Number(microsOf(b) - microsOf(a)));
  const [lo, hi] = sign < 0 ? [b, a] : [a, b];
  const ymOf = (v) => new Date(v.ms).getUTCFullYear() * 12 + new Date(v.ms).getUTCMonth();
  if (grain === 'year') return { years: Math.abs(new Date(b.ms).getUTCFullYear() - new Date(a.ms).getUTCFullYear()), sign };
  if (grain === 'month') {
    const totalMonths = ymOf(hi) - ymOf(lo);
    return { years: Math.floor(totalMonths / 12), months: totalMonths % 12, totalMonths, sign };
  }
  if (grain === 'day') {
    const local = (v) => {
      const d = new Date(v.ms);
      return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    };
    return diff(local(a), local(b));
  }
  const total = microsOf(hi) - microsOf(lo);
  const per = (u) => total / MICRO_PER[u];
  const out = { sign, days: Number(per('days')), hours: Number((total % MICRO_PER.days) / MICRO_PER.hours), totalHours: Number(per('hours')) };
  if (grain === 'hour') return out;
  out.minutes = Number((total % MICRO_PER.hours) / MICRO_PER.minutes);
  out.totalMinutes = Number(per('minutes'));
  if (grain === 'minute') return out;
  out.seconds = Number((total % MICRO_PER.minutes) / MICRO_PER.seconds);
  out.totalSeconds = Number(per('seconds'));
  if (grain === 'second') return out;
  out.micros = Number(total % MICRO_PER.seconds);
  out.totalMicros = String(total);
  return out;
}

/**
 * Add or take away an amount of one unit.
 * @param {string} grain One of GRAINS.
 * @param {string} a A value at that grain.
 * @param {number} n Whole units; negative goes back.
 * @param {string} unit One of unitsAt(grain).
 * @returns {string|null} A value at the same grain, or null when the value or unit does not fit.
 */
export function addAt(grain, a, n, unit) {
  const start = parseAt(grain, a);
  if (!start || !GRAIN_UNITS[grain].includes(unit)) return null;
  const amount = Math.trunc(Number(n) || 0);
  let ms = start.ms;
  let us = start.us;
  if (unit === 'years' || unit === 'months') {
    const d = new Date(ms);
    const total = d.getUTCMonth() + (unit === 'years' ? amount * 12 : amount);
    const y = d.getUTCFullYear() + Math.floor(total / 12);
    const m = ((total % 12) + 12) % 12;
    const last = new Date(0);
    last.setUTCFullYear(y, m + 1, 0);
    const day = Math.min(d.getUTCDate(), last.getUTCDate());
    ms = utcMs(y, m + 1, day, d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()) + (ms % 1000 + 1000) % 1000;
  } else {
    const t = microsOf({ ms, us }) + BigInt(amount) * MICRO_PER[unit];
    ms = Number(t / 1000n - (t % 1000n < 0n ? 1n : 0n));
    us = Number(((t % 1000n) + 1000n) % 1000n);
  }
  const d = new Date(ms);
  const sub = ((ms % 1000) + 1000) % 1000;
  const parts = [String(d.getUTCFullYear()).padStart(4, '0'), pad2(d.getUTCMonth() + 1), pad2(d.getUTCDate()), pad2(d.getUTCHours()), pad2(d.getUTCMinutes()), pad2(d.getUTCSeconds()), String(sub * 1000 + us).padStart(6, '0')];
  return parts.slice(0, GRAINS.indexOf(grain) + 1).map((s, i) => PART_JOIN[i] + s).join('');
}
