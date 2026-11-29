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
