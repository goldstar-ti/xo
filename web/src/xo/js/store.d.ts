export interface Item {
  id: string;
  kind: string;
  day: string | null;
  data: any;
}

export declare function api(method: string, path: string, body?: unknown): Promise<any>;
export declare function onChange(fn: () => void): () => void;
export declare function watch(fn: () => void): () => void;
export declare function version(): number;
export declare function load(): Promise<void>;
export declare function get(id: string): Item | undefined;
export declare function byKind(kind: string): Item[];
export declare function all(): Item[];
export declare function setReminderGate(fn: (kind: string) => boolean): void;
export declare function save(kind: string, id: string, data: any, opts?: { day?: string | null; silent?: boolean }): Promise<void>;
export declare function resyncReminders(kinds: string[]): Promise<void>;
export declare function remove(id: string): Promise<void>;
export declare function removeMany(ids: string[]): Promise<number>;
export declare function tickId(ref: string, day: string): string;
export declare function isTicked(ref: string, day?: string): boolean;
export declare function setTick(ref: string, on: boolean, day?: string): Promise<void>;
export declare function ruleOf(d: any): 'do' | 'cue' | 'limit' | 'cutoff';
export declare function countOf(ref: string, day?: string): number;
export declare function addCount(ref: string, day?: string): Promise<void>;
export declare function dropCount(ref: string, day?: string): Promise<void>;
export declare function settings(): Record<string, any>;
export declare function plan(): { variant: string; answers: Record<string, string> };
export declare function apptTimes(d: any): { start: Date; leave: Date; ready: Date };
