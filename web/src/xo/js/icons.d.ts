export interface ParsedIcon {
  tabler: boolean;
  name: string;
  stroke: number | null;
  fill: boolean;
  weight: string;
  set: string;
}

export declare const DEFAULT_ICONS: Record<string, string>;
export declare const SECTION_ICONS: Record<string, string>;
export declare const KIND_ICONS: Record<string, string>;
export declare function screenIcon(k: string): string;
export declare function iconFor(key: string, def: string): string;
export declare function kindIconValue(key: string): string;
export declare const VALUE_RE: RegExp;
export declare const PHOSPHOR_WEIGHTS: string[];
export declare function parseIcon(value: string): ParsedIcon;
export declare function iconValue(tabler: boolean, name: string, weight?: string | boolean, stroke?: number | null): string;
export declare function loadSet(set: string): Promise<Record<string, string>>;
export declare function loadCatalogue(): Promise<any>;
export declare function iconMarkup(value: string): string;
export declare const CHROME: { collapse: string; expand: string; look: string; plan_card: string };
