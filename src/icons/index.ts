// POP UI's icons: the marks an editor's interface needs, drawn on a 16 px grid with a 1.5 px line, one React
// component each, and the thirty shape glyphs. Icons hold no state and render on the server.
//
// The React components need React 19 or later. A page without React reads the drawings from paths.ts and writes
// them with markup.ts; neither imports React.

export * from './icons.ts';
export { createIcon, type IconComponent, type IconProps, type IconSize } from './icon.ts';
export { ICON_NAMES, ICON_PATHS, type IconName, type IconPaths } from './paths.ts';
export { iconMarkup, type IconMarkupOptions } from './markup.ts';
export { ShapeGlyph, type ShapeGlyphProps } from './shape-glyph.ts';
export { SHAPE_GLYPHS, SHAPE_GROUPS, shapePath, type ShapeForm, type ShapeGlyphId, type ShapeGlyphInfo, type ShapeGroup } from './shapes.ts';
