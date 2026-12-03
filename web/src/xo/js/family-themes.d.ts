export interface FamilyTheme {
  id: string;
  name: string;
  swatch: string;
  dark: string;
  c: Record<string, number>;
}
export interface ThemeFamily {
  slug: string;
  name: string;
  hue: string;
  themes: FamilyTheme[];
}
export declare const FAMILY_HUES: string[];
export declare const FAMILIES: ThemeFamily[];
