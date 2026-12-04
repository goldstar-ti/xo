export declare function buildClockFace(svg: SVGElement, opts?: { dial?: string; hands?: string; label?: string }): void;
export declare function setClockHands(svg: SVGElement, date: Date, opts?: { smooth?: boolean; from?: number }): void;
export declare function runClock(svg: SVGElement, opts?: { sweep?: boolean; animate?: boolean }): void;
