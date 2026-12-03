/** The part of marked's renderer XOR uses. */
export declare class Renderer { link(token: any): string; [key: string]: any }
/** The part of marked's parser XOR uses. */
export declare class Marked {
  constructor(...options: any[]);
  parse(src: string, options?: { async?: false }): string;
}
