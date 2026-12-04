export declare const NOBBIE_ID: string;
export declare function nobbieState(): { enabled?: boolean; error?: string; fetchedAt?: number; url?: string; [k: string]: unknown };
export declare function onNobbie(fn: () => void): () => void;
export declare function loadNobbie(opts?: { refresh?: boolean }): Promise<void>;
export declare function loadNobbieItem(num: number): Promise<any>;
export declare function nobbieLink(num: number): string;
