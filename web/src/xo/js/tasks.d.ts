export declare const PRIORITIES: string[];
export declare const STATUSES: string[];
export declare const ENERGIES: string[];
export declare function normaliseTask(d?: any): any;
export declare function isActionable(d: any, today: string): boolean;
export declare function compareTasks(a: any, b: any): number;
export declare function isBlocked(d: any, byId: Map<string, any>): boolean;
export declare function wouldCycle(byId: Map<string, any>, taskId: string, blockerId: string): boolean;
export declare function nextRepeat(repeat: any, due: string, doneDay: string): string | null;
export declare function isStale(d: any, opts: { today: string; staleDays: number }): boolean;
export declare function pace(payloads: any[]): { ratio: number; samples: number };
export interface QuickRow {
  id: string;
  name: string;
}
export interface ParsedQuick {
  title: string;
  due: string;
  priority: string;
  est: number;
  tags: string[];
  places: string[];
  contexts: string[];
  newTags: string[];
  newPlaces: string[];
  newContexts: string[];
}
export declare function parseQuick(
  text: string,
  opts: { today: string; tags?: QuickRow[]; places?: QuickRow[]; contexts?: QuickRow[] },
): ParsedQuick;
export declare function fuzzyScore(query: string, text: string): number;
