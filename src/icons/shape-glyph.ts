// A shape glyph in React: the outline of one of the thirty shapes (shapes.ts) on its 24 box, drawn with a line that
// stays 1.5 px on screen at any size (non-scaling), the same weight as every icon. Shown at 16 px by default, or at
// the scope's icon sizes; hidden from assistive technology unless it is given a name.

import { createElement, type ReactElement } from 'react';
import { svgAttributes, type IconSize } from './icon.ts';
import { SHAPE_GLYPHS, shapePath, type ShapeGlyphId } from './shapes.ts';

export type ShapeGlyphProps = {
  id: ShapeGlyphId;
  size?: IconSize;
  /** Given: role img with this name (the shape's own name, as SHAPE_GLYPHS gives it, is the usual one). */
  label?: string;
  className?: string;
};

export function ShapeGlyph({ id, size, label, className }: ShapeGlyphProps): ReactElement {
  const glyph = SHAPE_GLYPHS.find((g) => g.id === id);
  if (!glyph) throw new Error(`ShapeGlyph: no shape "${String(id)}"`);
  const attrs = svgAttributes(`shape-${id}`, { ...(size ? { size } : {}), ...(label ? { label } : {}), className: className ? `pu-shape ${className}` : 'pu-shape' }, '0 0 24 24');
  return createElement('svg', attrs, createElement('path', { d: shapePath(glyph.shape), vectorEffect: 'non-scaling-stroke' }));
}
