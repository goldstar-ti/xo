export declare const MODULES: any[];
export declare function functionsOf(mod: string): any[];
export declare function isOn(key: string): boolean;
export declare function moduleOfWidget(kind: string): string | null;
export declare function widgetOn(kind: string): boolean;
export declare function reminderOn(kind: string): boolean;
export declare function enabled(): Record<string, boolean>;
export declare function setSwitch(key: string, on: boolean): Promise<void>;
