export interface Row {
  id: string;
  name: string;
  icon?: string;
  colour?: string;
  group?: string;
  active?: boolean;
}

export declare const LKP: any[];
export declare function entry(name: string): any;
export declare function isOwn(name: string): boolean;
export declare function rows(name: string, opts?: { all?: boolean }): Row[];
export declare function options(name: string, current?: string): [string, string][];
export declare function label(name: string, v: string): string;
export declare function iconOf(name: string, v: string): string | null;
export declare function colourOf(name: string, v: string): string | null;
export declare function saveRows(name: string, list: Row[], opts?: { silent?: boolean }): Promise<void>;
export declare function reset(name: string): Promise<void>;
export declare function addRow(name: string, labelText: string): Promise<string>;
