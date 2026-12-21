// The thirty shape glyphs as data, with no React: each drawn on a 24 × 24 box, in five groups. A glyph is the shape's
// outline alone; ShapeGlyph (shape-glyph.ts) draws it with a line of 1.5 px on screen at any size. The straight sides
// are placed so that at 16 px, the default, the edges of that line fall on half pixels.

export type ShapeGlyphId =
  | 'box' | 'rounded' | 'squircle' | 'pill' | 'oval' | 'ring' | 'half' | 'quarter' | 'arc'
  | 'triangle' | 'diamond' | 'pentagon' | 'hexagon' | 'octagon'
  | 'star' | 'sparkle' | 'star6' | 'star8' | 'burst' | 'seal' | 'flower' | 'daisy'
  | 'arrow' | 'chevron' | 'cross' | 'heart' | 'drop' | 'bubble'
  | 'line' | 'arrow-line';

export type ShapeGroup = 'basic' | 'polygons' | 'stars' | 'signs' | 'lines';

/** A glyph: its id, its plain name (said and shown), its group, and its outline on the 24 box. */
export type ShapeGlyphInfo = { readonly id: ShapeGlyphId; readonly name: string; readonly group: ShapeGroup; readonly d: string };

/** The five groups, in the order a picker lays them out. */
export const SHAPE_GROUPS: readonly { readonly id: ShapeGroup; readonly name: string }[] = [
  { id: 'basic', name: 'Basic' },
  { id: 'polygons', name: 'Polygons' },
  { id: 'stars', name: 'Stars and flowers' },
  { id: 'signs', name: 'Signs' },
  { id: 'lines', name: 'Lines' },
];

/** The thirty, in their groups' order. */
export const SHAPE_GLYPHS: readonly ShapeGlyphInfo[] = [
  { id: 'box', name: 'Box', group: 'basic', d: 'M2.625 2.625H21.375V21.375H2.625Z' },
  { id: 'rounded', name: 'Rounded box', group: 'basic', d: 'M7.313 2.625H16.688A4.75 4.75 0 0 1 21.375 7.313V16.688A4.75 4.75 0 0 1 16.688 21.375H7.313A4.75 4.75 0 0 1 2.625 16.688V7.313A4.75 4.75 0 0 1 7.313 2.625Z' },
  { id: 'squircle', name: 'Squircle', group: 'basic', d: 'M21.5 12L21.46 15.43L21.34 16.83L21.13 17.88L20.84 18.72L20.46 19.41L19.99 19.99L19.41 20.46L18.72 20.84L17.88 21.13L16.83 21.34L15.43 21.46L12 21.5L8.57 21.46L7.17 21.34L6.12 21.13L5.28 20.84L4.59 20.46L4.01 19.99L3.54 19.41L3.16 18.72L2.87 17.88L2.66 16.83L2.54 15.43L2.5 12L2.54 8.57L2.66 7.17L2.87 6.12L3.16 5.28L3.54 4.59L4.01 4.01L4.59 3.54L5.28 3.16L6.12 2.87L7.17 2.66L8.57 2.54L12 2.5L15.43 2.54L16.83 2.66L17.88 2.87L18.72 3.16L19.41 3.54L19.99 4.01L20.46 4.59L20.84 5.28L21.13 6.12L21.34 7.17L21.46 8.57Z' },
  { id: 'pill', name: 'Pill', group: 'basic', d: 'M8 6.375H16A5.5 5.5 0 0 1 16 17.625H8A5.5 5.5 0 0 1 8 6.375Z' },
  { id: 'oval', name: 'Oval', group: 'basic', d: 'M12 2.5A9.5 9.5 0 1 1 12 21.5A9.5 9.5 0 1 1 12 2.5Z' },
  { id: 'ring', name: 'Ring', group: 'basic', d: 'M12 2.5A9.5 9.5 0 1 1 12 21.5A9.5 9.5 0 1 1 12 2.5ZM12 7.5A4.5 4.5 0 1 0 12 16.5A4.5 4.5 0 1 0 12 7.5Z' },
  { id: 'half', name: 'Half', group: 'basic', d: 'M2.5 16.125A9.5 9.5 0 0 1 21.5 16.125Z' },
  { id: 'quarter', name: 'Quarter', group: 'basic', d: 'M4.125 19.125V4.125A15 15 0 0 1 19.125 19.125Z' },
  { id: 'arc', name: 'Arc', group: 'basic', d: 'M4.125 4.125A15 15 0 0 1 19.125 19.125H13.125A9 9 0 0 0 4.125 10.125Z' },
  { id: 'triangle', name: 'Triangle', group: 'polygons', d: 'M12 2.625L21.5 19.125H2.5Z' },
  { id: 'diamond', name: 'Diamond', group: 'polygons', d: 'M12 2.5L21.5 12L12 21.5L2.5 12Z' },
  { id: 'pentagon', name: 'Pentagon', group: 'polygons', d: 'M12 2.685L21.04 9.245L17.58 19.875L6.42 19.875L2.96 9.245Z' },
  { id: 'hexagon', name: 'Hexagon', group: 'polygons', d: 'M11.625 2.5L19.875 7.25L19.875 16.75L11.625 21.5L3.375 16.75L3.375 7.25Z' },
  { id: 'octagon', name: 'Octagon', group: 'polygons', d: 'M15.576 3.375L20.625 8.424L20.625 15.576L15.576 20.625L8.424 20.625L3.375 15.576L3.375 8.424L8.424 3.375Z' },
  { id: 'star', name: 'Star', group: 'stars', d: 'M12 2.5L14.23 8.93L21.04 9.06L15.61 13.17L17.58 19.69L12 15.8L6.42 19.69L8.39 13.17L2.96 9.06L9.77 8.93Z' },
  { id: 'sparkle', name: 'Sparkle', group: 'stars', d: 'M12 2.5L13.88 10.12L21.5 12L13.88 13.88L12 21.5L10.12 13.88L2.5 12L10.12 10.12Z' },
  { id: 'star6', name: 'Six points', group: 'stars', d: 'M12 2.5L14.76 7.23L20.23 7.25L17.51 12L20.23 16.75L14.76 16.77L12 21.5L9.25 16.77L3.77 16.75L6.49 12L3.77 7.25L9.24 7.23Z' },
  { id: 'star8', name: 'Eight points', group: 'stars', d: 'M12 2.5L13.82 7.61L18.72 5.28L16.39 10.18L21.5 12L16.39 13.82L18.72 18.72L13.82 16.39L12 21.5L10.18 16.39L5.28 18.72L7.61 13.82L2.5 12L7.61 10.18L5.28 5.28L10.18 7.61Z' },
  { id: 'burst', name: 'Burst', group: 'stars', d: 'M12 2.5L13.62 5.94L16.75 3.77L16.43 7.57L20.23 7.25L18.06 10.38L21.5 12L18.06 13.62L20.23 16.75L16.43 16.43L16.75 20.23L13.62 18.06L12 21.5L10.38 18.06L7.25 20.23L7.57 16.43L3.77 16.75L5.94 13.62L2.5 12L5.94 10.38L3.77 7.25L7.57 7.57L7.25 3.77L10.38 5.94Z' },
  { id: 'seal', name: 'Seal', group: 'stars', d: 'M12 2.5L13.28 3.93L14.94 2.96L15.71 4.72L17.58 4.31L17.78 6.22L19.69 6.42L19.28 8.29L21.04 9.06L20.07 10.72L21.5 12L20.07 13.28L21.04 14.94L19.28 15.71L19.69 17.58L17.78 17.78L17.58 19.69L15.71 19.28L14.94 21.04L13.28 20.07L12 21.5L10.72 20.07L9.06 21.04L8.29 19.28L6.42 19.69L6.22 17.78L4.31 17.58L4.72 15.71L2.96 14.94L3.93 13.28L2.5 12L3.93 10.72L2.96 9.06L4.72 8.29L4.31 6.42L6.22 6.22L6.42 4.31L8.29 4.72L9.06 2.96L10.72 3.93Z' },
  { id: 'flower', name: 'Flower', group: 'stars', d: 'M9.65 8.77Q12-2.25 14.35 8.77Q25.55 7.6 15.79 13.23Q20.38 23.53 12 15.99Q3.62 23.53 8.21 13.23Q-1.55 7.6 9.65 8.77Z' },
  { id: 'daisy', name: 'Daisy', group: 'stars', d: 'M10.47 8.31Q12-2.25 13.53 8.31Q22.08 1.92 15.69 10.47Q26.25 12 15.69 13.53Q22.08 22.08 13.53 15.69Q12 26.25 10.47 15.69Q1.92 22.08 8.31 13.53Q-2.25 12 8.31 10.47Q1.92 1.92 10.47 8.31Z' },
  { id: 'arrow', name: 'Arrow', group: 'signs', d: 'M2.625 9.375H13.125V4.875L21.625 12L13.125 19.125V14.625H2.625Z' },
  { id: 'chevron', name: 'Chevron', group: 'signs', d: 'M4 4.125H11.5L19 11.625L11.5 19.125H4L11.5 11.625Z' },
  { id: 'cross', name: 'Cross', group: 'signs', d: 'M8.625 1.875H14.625V8.625H21.375V14.625H14.625V21.375H8.625V14.625H1.875V8.625H8.625Z' },
  { id: 'heart', name: 'Heart', group: 'signs', d: 'M12 20.5C5 15.5 2.5 11.5 2.5 8.2A4.7 4.7 0 0 1 12 6.6A4.7 4.7 0 0 1 21.5 8.2C21.5 11.5 19 15.5 12 20.5Z' },
  { id: 'drop', name: 'Drop', group: 'signs', d: 'M12 2.5C12 2.5 5 10.2 5 14.6A7 7 0 0 0 19 14.6C19 10.2 12 2.5 12 2.5Z' },
  { id: 'bubble', name: 'Bubble', group: 'signs', d: 'M4.969 3.375H18.875A2.5 2.5 0 0 1 21.375 5.827V13.673A2.5 2.5 0 0 1 18.875 16.125H10.875L6.375 20.625V16.125H4.969A2.5 2.5 0 0 1 2.625 13.673V5.827A2.5 2.5 0 0 1 4.969 3.375Z' },
  { id: 'line', name: 'Line', group: 'lines', d: 'M4 20L20 4' },
  { id: 'arrow-line', name: 'Arrow line', group: 'lines', d: 'M3.875 20.125L19.875 4.125M11.375 4.125H19.875V12.625' },
];
