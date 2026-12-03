export interface LookupRow { text: string; group: string }
export declare const LOOKUPS: { key: string; source: string }[];
/** Group key to group name, in screen order (checkin.groups). */
export declare function groupNames(): Record<string, string>;
/** True when the list's original version is split into groups. */
export declare function grouped(key: string): boolean;
/** The original rows for a list, from the YAML. */
export declare function defaults(key: string): LookupRow[];
/** True when the owner has their own version of the list. */
export declare function isOwn(key: string): boolean;
/** The owner's current list for a check-in lookup (did, body, sleep). */
export declare function rows(key: string): LookupRow[];
