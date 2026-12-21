'use client';
// The few small marks the parts draw themselves (a chevron, a tick, a cross, minus and plus), on the 16 px grid with
// the stroke token, in the current colour. Shown at the size of the place they stand in; hidden from assistive
// technology, since the part names itself.
import { createElement, type JSX } from 'react';

export type GlyphName = 'chevron-right' | 'chevron-left' | 'chevron-down' | 'check' | 'cross' | 'minus' | 'plus' | 'reset' | 'delete-back';

const PATHS: Readonly<Record<GlyphName, string>> = {
  'chevron-right': 'M6 4l4 4-4 4',
  'chevron-left': 'M10 4L6 8l4 4',
  'chevron-down': 'M4 6l4 4 4-4',
  check: 'M3.5 8.5l3 3 6-7',
  cross: 'M4.5 4.5l7 7M11.5 4.5l-7 7',
  minus: 'M3.5 8h9',
  plus: 'M8 3.5v9M3.5 8h9',
  reset: 'M4 5.5A5 5 0 1 1 3 8.5M4 2.5v3h3',
  'delete-back': 'M6 4h7v8H6L2.5 8zM8.5 6.5l3 3M11.5 6.5l-3 3',
};

/** One of the parts' own marks, as an inline SVG of the current colour. */
export function Glyph(props: { name: GlyphName; className?: string }): JSX.Element {
  return createElement(
    'svg',
    {
      className: props.className ? `pu-glyph ${props.className}` : 'pu-glyph',
      viewBox: '0 0 16 16',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.5,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': true,
      focusable: 'false',
    },
    createElement('path', { d: PATHS[props.name] }),
  );
}
