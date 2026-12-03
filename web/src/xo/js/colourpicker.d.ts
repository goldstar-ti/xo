export declare function savedColours(): string[];
export declare function saveColour(hex: string): Promise<void>;
export declare function removeSavedColour(hex: string): Promise<void>;
export declare function attachColourPicker(input: HTMLInputElement, opts?: { trigger?: HTMLElement; alpha?: boolean }): void;
