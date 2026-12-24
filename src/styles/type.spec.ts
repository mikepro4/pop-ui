import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Type roles',
  family: 'foundations',
  release: '0.1',
  entry: '/styles.css',
  exports: [],
  purpose: 'One name per job of type (a label, a number, a caption, a title, a field, the value in hand, code), each with its size, weight and leading, and tabular figures wherever a value changes in place. The sizes follow the density scope.',
  anatomy: [
    { part: 'label', measure: 'Weight 500, size var(--pu-type) (12 compact, 13 comfortable, 15 touch), leading 1', note: 'Names, buttons, tabs, menu lines' },
    { part: 'number', measure: 'As label, with tabular figures', note: 'Every value that changes in place' },
    { part: 'caption', measure: 'Weight 400, var(--pu-type-sm) (11, 11, 13), leading 1.35', note: 'What is said about a thing: units, counts, hints' },
    { part: 'title', measure: 'Weight 600, var(--pu-type-title) (12, 15, 17), leading 1.2', note: 'A panel’s and a section’s title, a sheet’s title' },
    { part: 'field', measure: 'Weight 500, var(--pu-type-field) (12, 15, 16), leading 1, tabular', note: '16 under touch, so a phone never zooms into a field; 15 where touch is chosen on a machine with no touch screen' },
    { part: 'big', measure: 'Weight 600, var(--pu-type-big) (20, 28, 28), leading 1, tabular, tracking −0.02em', note: 'The value in hand (the Dial’s figure)' },
    { part: 'code', measure: 'Weight 400, var(--pu-type), leading 1.6, the mono family' },
    { part: 'wraps', measure: 'Leading 1.3 for a label that may run to a second line' },
  ],
  api: `@layer pop-ui.tokens {
  :root {
    --pu-font-sans: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    --pu-font-mono: ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace;
    --pu-weight-body: 400;
    --pu-weight-label: 500;
    --pu-weight-title: 600;
    --pu-width-text: 100%;
  }
}
@layer pop-ui.base {
  .pu-type-label {
    font: var(--pu-font-label);
    font-stretch: var(--pu-width-text);
  }
  .pu-type-number {
    font: var(--pu-font-number);
    font-stretch: var(--pu-width-text);
    font-variant-numeric: tabular-nums;
  }
  .pu-type-caption {
    font: var(--pu-font-caption);
    font-stretch: var(--pu-width-text);
  }
  .pu-type-title {
    font: var(--pu-font-title);
    font-stretch: var(--pu-width-text);
  }
  .pu-type-field {
    font: var(--pu-font-field);
    font-stretch: var(--pu-width-text);
    font-variant-numeric: tabular-nums;
  }
  .pu-type-big {
    font: var(--pu-font-big);
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.02em;
  }
  .pu-type-code {
    font: var(--pu-font-code);
  }
  .pu-type-wraps {
    line-height: 1.3;
  }
}`,
  example: `<span class="pu-type-caption">px</span>

/* In your own component's CSS: read the role's parts. */
.my-badge { font: var(--pu-weight-label) var(--pu-type-sm) / 1 var(--pu-font-sans); }`,
  contract: [
    'Each role is a class (.pu-type-caption) and a font token (--pu-font-caption); the sizes come from the scope. Tabular figures and tracking are the classes’ alone: a font token does not carry them.',
    'Every number that changes in place uses tabular figures, so it never shakes as it changes.',
    'Under touch no role is under 13 px, and fields are 16 px. A few small marks in the chrome (a count, a key’s tile) are smaller than any role.',
    'POP UI ships no font: --pu-font-sans is the system’s stack until a consumer sets its own.',
    'Never: letter-spacing that changes with the state.',
  ],
  states: [],
  keys: [
    { keys: '—', does: 'None.' },
  ],
  pointer: [
    'None.',
  ],
  touch: [
    'The touch sizes: 15, 13, 17, 16 and 28 px.',
  ],
  a11y: {
    role: 'None.',
    name: 'None.',
    says: 'Nothing.',
    notes: [
      'The roles are in px: they follow the browser’s zoom, not its text size.',
      'The inks keep 4.5 : 1 at every size, small text too (see Colour roles).',
    ],
  },
  tokens: [
    '--pu-font-sans',
    '--pu-font-mono',
    '--pu-weight-body',
    '--pu-weight-label',
    '--pu-weight-title',
    '--pu-width-text',
    '--pu-type',
    '--pu-type-sm',
    '--pu-type-title',
    '--pu-type-field',
    '--pu-type-big',
  ],
  doDont: [
    { do: 'Use tabular figures for every value.', dont: 'Let a number’s width change as its digits do: the unit beside it would move under the pointer.' },
    { do: 'Keep two sizes doing nearly everything in an editor (12 and 11 in compact).', dont: 'Add a size for one part.' },
  ],
};
