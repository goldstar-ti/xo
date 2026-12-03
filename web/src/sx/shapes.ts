const rounded = (r: number) => {
  r = Math.min(12, Math.max(0, r));
  return r === 0
    ? 'M0 0H24V24H0Z'
    : `M${r} 0H${24 - r}A${r} ${r} 0 0 1 24 ${r}V${24 - r}A${r} ${r} 0 0 1 ${24 - r} 24H${r}A${r} ${r} 0 0 1 0 ${24 - r}V${r}A${r} ${r} 0 0 1 ${r} 0Z`;
};

/** The outline of each shape on a 24 by 24 drawing; the outline fills the box and a stroke may spill past it. */
export const SHAPES: Record<string, (corner: number) => string> = {
  circle: () => 'M12 0a12 12 0 1 0 0 24a12 12 0 1 0 0-24Z',
  ring: () => 'M12 0a12 12 0 1 0 0 24a12 12 0 1 0 0-24ZM12 6a6 6 0 1 1 0 12a6 6 0 1 1 0-12Z',
  square: () => rounded(0),
  rounded,
  diamond: () => 'M12 0L24 12L12 24L0 12Z',
  triangle: () => 'M12 1L24 22H0Z',
  hexagon: () => 'M6 1.6H18L24 12L18 22.4H6L0 12Z',
  pill: () => 'M6 6H18A6 6 0 0 1 18 18H6A6 6 0 0 1 6 6Z',
  star: () => 'M12 0.5L15.5 8.2L24 9.2L17.7 15L19.4 23.4L12 19.2L4.6 23.4L6.3 15L0 9.2L8.5 8.2Z',
  shield: () => 'M12 0L23 4V11C23 17.2 18.6 22.2 12 24C5.4 22.2 1 17.2 1 11V4Z',
  none: () => '',
};
