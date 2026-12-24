import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Superellipse corners',
  family: 'foundations',
  release: '0.0',
  entry: '/styles.css',
  exports: [],
  purpose: 'Every rounded part of POP UI drawn as a superellipse (corner-shape: superellipse(1.6)), with a smaller circular radius (× 0.8) where the browser cannot draw it, and true circles for round things. One base radius moves every corner of the comfortable scope.',
  anatomy: [
    { part: 'Shape', measure: 'superellipse(1.6)' },
    { part: 'Fallback', measure: 'Every radius × 0.8, as a circular corner, where the browser does not draw corner-shape' },
    { part: 'Compact radii', measure: 'Control 7, panel 12, menu 10, a menu’s line 6 (10 less its 4 px inset), the key slot 5' },
    { part: 'Touch radii', measure: 'Pressed things 12, panels 16, a sheet’s top 20' },
    { part: 'Comfortable', measure: 'The base radius, 20, for a control: a full pill at 40 px or less; the others are parts of it, from 0.2 to 1.2' },
    { part: 'Round', measure: 'border-radius: 50% and corner-shape: round, together' },
  ],
  api: `@layer pop-ui.tokens {
  :root {
    --pu-corner-shape: superellipse(1.6);
    --pu-radius-base: 20px;
    --pu-radius-scale: 1;
    --pu-radius-round: 50%;
  }
  @supports not (corner-shape: superellipse(2)) {
    :root {
      --pu-radius-scale: 0.8;
    }
  }
}
@layer pop-ui.base {
  :where(.pu-round, [data-pu-round]) {
    border-radius: var(--pu-radius-round);
    corner-shape: round;
  }
}`,
  example: `/* A squarer brand: circular corners everywhere, and a smaller base in the comfortable scope. */
:root { --pu-corner-shape: round; }
[data-density="comfortable"] { --pu-radius-base: 8px; }`,
  contract: [
    'Every part takes corner-shape from --pu-corner-shape, so setting that changes the shape everywhere. The --pu-radius-* tokens already carry --pu-radius-scale. --pu-radius-base moves the corners of the comfortable scope alone: compact and touch keep their own.',
    'Round things (a dot, a progress ring, a turn dial) set corner-shape: round with border-radius: 50%.',
    'A shape inside another is concentric: its radius is the outer radius less the inset.',
    'POP UI never sets corner-shape on elements that are not its own.',
    'Where the browser does not draw corner-shape every --pu-radius-* token is 0.8 of itself: nothing is asked of you.',
    'Never: a line along one edge of a rounded shape (no border-left, no inset 2px 0 0).',
  ],
  states: [],
  keys: [
    { keys: '—', does: 'None.' },
  ],
  pointer: [
    'None.',
  ],
  touch: [
    'The touch radii: 12, 16 and 20 px.',
  ],
  a11y: {
    role: 'None.',
    name: 'None.',
    says: 'Nothing.',
    notes: [
      'Forced colours: corners stay; outlines are even all round.',
    ],
  },
  tokens: [
    '--pu-corner-shape',
    '--pu-radius-base',
    '--pu-radius-scale',
    '--pu-radius-round',
    '--pu-radius-control',
    '--pu-radius-asset',
    '--pu-radius-xs',
    '--pu-radius-sm',
    '--pu-radius-md',
    '--pu-radius-lg',
    '--pu-radius-xl',
    '--pu-radius-2xl',
    '--pu-radius-3xl',
  ],
  doDont: [
    { do: 'Make a circle a true circle: corner-shape: round with border-radius: 50%.', dont: 'Leave border-radius: 50% alone under a superellipse shape: it draws a squircle.' },
    { do: 'Show chosen or an error by a fill or an even ring all round.', dont: 'Draw a line along one edge of a rounded shape: it bends round the corner.' },
  ],
};
