export declare const TYPING: string;
export interface KeyAction {
  id: string;
  scope: string;
  key: string;
}
export declare function actions(): KeyAction[];
export declare function scopes(): string[];
export declare function comboOf(e: KeyboardEvent): string;
export declare function keyFor(id: string): string;
export declare function matchKey(scope: string, e: KeyboardEvent): string | null;
export declare function setScope(scope: string, on: boolean): void;
export declare function activeScopes(): string[];
export declare function boundInActive(combo: string): boolean;
export declare function keyLabel(combo: string): string;
export declare function ariaKeys(combo: string): string;
export declare function actionLabel(id: string): string;
export declare function clashFor(id: string, combo: string): string | null;
export declare function saveKey(id: string, combo: string): Promise<void>;
export declare function resetKeys(ids: string[]): Promise<void>;
