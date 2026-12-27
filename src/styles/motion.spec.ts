import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Motion timings',
  family: 'foundations',
  release: '0.1',
  entry: '/styles.css',
  exports: [],
  purpose: 'How the chrome moves: a hover is one step of fill in 140 ms, a press gives to 0.97 in 90 ms, opening takes 200 to 240 ms on one strong out curve and closing less, nothing in the chrome is longer than 400 ms, and those who ask for less motion get none that is not needed.',
  anatomy: [
    { part: 'Press', measure: '90 ms to scale 0.97' },
    { part: 'Hover and colour', measure: '140 ms, on plain ease' },
    { part: 'Open', measure: '200 ms (menus, popovers: from scale 0.97 and transparent); a sheet 240 ms; a tooltip rises 4 px in 140 ms' },
    { part: 'Close', measure: '100 ms to scale 0.99; a sheet 160 ms' },
    { part: 'A page in a stack', measure: '220 ms: a new page comes from its whole width at the end side; the one gone back to from 30% of it, fading in' },
    { part: 'Curves', measure: 'Movement: cubic-bezier(0.22, 1, 0.36, 1). Colour and fills: ease. Nothing overshoots in the chrome' },
    { part: 'Loops', measure: 'A skeleton breathes in 1,600 ms; a spinner turns in 700 ms (1,600 under reduced motion: the one sign that work goes on)' },
  ],
  api: `@layer pop-ui.tokens {
  :root {
    --pu-duration-press: 90ms;
    --pu-duration-fast: 140ms;
    --pu-duration-open: 200ms;
    --pu-duration-close: 100ms;
    --pu-duration-sheet: 240ms;
    --pu-duration-sheet-close: 160ms;
    --pu-duration-page: 220ms;
    --pu-duration-pulse: 1600ms;
    --pu-duration-spin: 700ms;
    --pu-ease-out: cubic-bezier(0.22, 1, 0.36, 1);
    --pu-ease-colour: cubic-bezier(0.25, 0.1, 0.25, 1);
    --pu-open-scale: 0.97;
    --pu-close-scale: 0.99;
  }
  @media (prefers-reduced-motion: reduce) {
    :root {
      --pu-duration-press: 0ms;
      --pu-duration-fast: 0ms;
      --pu-duration-open: 0ms;
      --pu-duration-close: 0ms;
      --pu-duration-sheet: 0ms;
      --pu-duration-sheet-close: 0ms;
      --pu-duration-page: 0ms;
      --pu-duration-pulse: 0ms;
      --pu-duration-spin: 1600ms;
      --pu-open-scale: 1;
      --pu-close-scale: 1;
    }
  }
  :root, [data-density="compact"] {
    --pu-scope-press-give: 0.03;
  }
  [data-density="comfortable"] {
    --pu-scope-press-give: 0.03;
  }
  [data-density="touch"] {
    --pu-scope-press-give: 0;
  }
  @media (pointer: coarse) {
    :root:not([data-density]) {
      --pu-scope-press-give: 0;
    }
  }
  :root, [data-theme], .dark, [data-density] {
    --pu-press-scale: calc(1 - var(--pu-scope-press-give) * var(--pu-motion));
  }
}`,
  example: `.my-button {
  transition: background var(--pu-duration-fast) var(--pu-ease-colour),
              transform var(--pu-duration-press) var(--pu-ease-out);
}
.my-button:active { transform: scale(var(--pu-press-scale)); }`,
  contract: [
    'Movement uses --pu-ease-out; fills and colours use plain ease; nothing in the chrome overshoots or bounces.',
    'Closing is shorter than opening; nothing in the chrome is longer than 400 ms but the two loops.',
    'A value never eases while it is dragged, scrubbed or turned by a Dial: it follows the hand exactly.',
    'Under reduced motion every duration of the chrome is 0, a press does not scale, and only the spinner keeps turning (slower).',
    'Never: animate a panel’s width while its edge is dragged; move a control’s position as a hover effect.',
  ],
  states: [],
  keys: [
    { keys: '—', does: 'None.' },
  ],
  pointer: [
    'A hover changes the fill and the ink; a press scales the pressed thing only.',
  ],
  touch: [
    'A press under a finger shows the pressed fill; nothing scales under a thumb (--pu-press-scale is 1).',
  ],
  a11y: {
    role: 'None.',
    name: 'None.',
    says: 'Nothing.',
    notes: [
      'prefers-reduced-motion honoured by the tokens themselves, so every component follows without code of its own.',
    ],
  },
  tokens: [
    '--pu-duration-press',
    '--pu-duration-fast',
    '--pu-duration-open',
    '--pu-duration-close',
    '--pu-duration-sheet',
    '--pu-duration-sheet-close',
    '--pu-duration-page',
    '--pu-duration-pulse',
    '--pu-duration-spin',
    '--pu-ease-out',
    '--pu-ease-colour',
    '--pu-press-scale',
    '--pu-open-scale',
    '--pu-close-scale',
  ],
  doDont: [
    { do: 'Open in 200 ms from 0.97 and close in 100 ms to 0.99.', dont: 'Bounce a menu or a sheet open.' },
    { do: 'Let a dragged value follow the hand exactly.', dont: 'Smooth a value while it is dragged.' },
  ],
};
