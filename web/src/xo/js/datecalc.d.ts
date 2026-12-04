export interface Parsed {
  ms: number;
  us: number;
}
export declare function quarter(d: Date): number;
export declare function isoWeek(d: Date): number;
export declare function dayOfYear(d: Date): number;
export declare function daysInYear(y: number): number;
export declare function yearFacts(d: Date): {
  quarter: number;
  week: number;
  daysDone: number;
  weeksDone: number;
  daysLeft: number;
  weeksLeft: number;
};
export declare function addPeriod(d: Date, p?: { days?: number; weeks?: number; months?: number; years?: number }): Date;
export declare function diff(a: Date, b: Date): {
  days: number;
  weeks: number;
  restDays: number;
  months: number;
  monthRestDays: number;
  years: number;
  ymd: { y: number; m: number; d: number };
  weekdays: number;
  sign: number;
};
export declare const GRAINS: string[];
export declare function unitsAt(grain: string): string[];
export declare function parseAt(grain: string, value: string): Parsed | null;
export declare function convertAt(from: string, to: string, value: string): string;
export declare function diffAt(grain: string, a: Parsed, b: Parsed): any;
export declare function addAt(grain: string, a: string, n: number, unit: string): string | null;
