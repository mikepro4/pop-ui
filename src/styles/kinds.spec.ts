import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Kind hues',
  family: 'foundations',
  release: '0.1',
  entry: '/styles.css',
  exports: [],
  purpose: 'Seven hues that tell kinds of things apart (a text, a shape, a picture …) in a list of layers and on a timeline alike, plus a neutral for a group. Shown as a tinted fill or a small round dot, never as a line along an edge.',
  anatomy: [
    { part: 'Hues', measure: '1 #6ea8ff, 2 #a78bfa, 3 #f47ac0, 4 #62d58a, 5 #4fd1c5, 6 #f5f5f7, 7 #fb923c; group: white at 55%' },
    { part: 'Hues in light', measure: '1 #3d72d3, 2 #7357e8, 3 #c83d87, 4 #1c854f, 5 #0e8279, 6 #6a6c73, 7 #ba5810; group: ink at 50%' },
    { part: 'Dot', measure: '6 px, a true circle (corner-shape round), before the word', note: '.pu-kind-dot has no margin: its place sets the gap' },
    { part: 'Tint', measure: 'The whole fill at 20% of the hue (--pu-kind-tint), or your own share from 10 to 30%', note: 'The word on it stays in ink 1, or in ink 2 up to 20%' },
    { part: 'Icon', measure: 'The kind’s icon may take its hue', note: 'The hue never replaces the icon' },
  ],
  api: `@layer pop-ui.tokens {
  :root {
    --pu-raw-hue-1: #6ea8ff;
    --pu-raw-hue-2: #a78bfa;
    --pu-raw-hue-3: #f47ac0;
    --pu-raw-hue-4: #62d58a;
    --pu-raw-hue-5: #4fd1c5;
    --pu-raw-hue-6: #f5f5f7;
    --pu-raw-hue-7: #fb923c;
    --pu-raw-hue-1-deep: #3d72d3;
    --pu-raw-hue-2-deep: #7357e8;
    --pu-raw-hue-3-deep: #c83d87;
    --pu-raw-hue-4-deep: #1c854f;
    --pu-raw-hue-5-deep: #0e8279;
    --pu-raw-hue-6-deep: #6a6c73;
    --pu-raw-hue-7-deep: #ba5810;
  }
  [data-theme="dark"], .dark {
    --pu-kind-1: var(--pu-raw-hue-1);
    --pu-kind-2: var(--pu-raw-hue-2);
    --pu-kind-3: var(--pu-raw-hue-3);
    --pu-kind-4: var(--pu-raw-hue-4);
    --pu-kind-5: var(--pu-raw-hue-5);
    --pu-kind-6: var(--pu-raw-hue-6);
    --pu-kind-7: var(--pu-raw-hue-7);
    --pu-kind-group: rgb(var(--pu-ink-rgb) / 0.55);
    --pu-kind-tint: 20%;
  }
  :root, [data-theme="light"] {
    --pu-kind-1: var(--pu-raw-hue-1-deep);
    --pu-kind-2: var(--pu-raw-hue-2-deep);
    --pu-kind-3: var(--pu-raw-hue-3-deep);
    --pu-kind-4: var(--pu-raw-hue-4-deep);
    --pu-kind-5: var(--pu-raw-hue-5-deep);
    --pu-kind-6: var(--pu-raw-hue-6-deep);
    --pu-kind-7: var(--pu-raw-hue-7-deep);
    --pu-kind-group: rgb(var(--pu-ink-rgb) / 0.5);
    --pu-kind-tint: 20%;
  }
}
@layer pop-ui.base {
  [data-pu-kind-hue="1"] {
    --pu-kind: var(--pu-kind-1);
  }
  [data-pu-kind-hue="2"] {
    --pu-kind: var(--pu-kind-2);
  }
  [data-pu-kind-hue="3"] {
    --pu-kind: var(--pu-kind-3);
  }
  [data-pu-kind-hue="4"] {
    --pu-kind: var(--pu-kind-4);
  }
  [data-pu-kind-hue="5"] {
    --pu-kind: var(--pu-kind-5);
  }
  [data-pu-kind-hue="6"] {
    --pu-kind: var(--pu-kind-6);
  }
  [data-pu-kind-hue="7"] {
    --pu-kind: var(--pu-kind-7);
  }
  [data-pu-kind-hue="group"] {
    --pu-kind: var(--pu-kind-group);
  }
  .pu-kind-dot {
    display: inline-block;
    flex: none;
    width: 6px;
    height: 6px;
    border-radius: var(--pu-radius-round);
    corner-shape: round;
    background: var(--pu-kind, var(--pu-kind-group));
  }
  .pu-kind-tint {
    background: color-mix(in srgb, var(--pu-kind, var(--pu-kind-group)) var(--pu-kind-tint), transparent);
  }
}`,
  example: `<!-- Your kinds, mapped once: text → 1, picture → 4, shape → 5, sound → 7. -->
<li data-pu-kind-hue="4"><span class="pu-kind-dot"></span> Photograph</li>
<div class="pu-kind-tint" data-pu-kind-hue="1">Title</div>`,
  contract: [
    'data-pu-kind-hue, 1 to 7 or group, sets --pu-kind for everything inside it; .pu-kind-dot and .pu-kind-tint read it.',
    'The consumer maps each of its kinds to one of the seven slots once, and uses the same slot in every view (a list of layers, a timeline’s bars).',
    'A hue is always beside the kind’s icon or name: never the only sign of the kind.',
    'Never: a hue as a line along one edge of a rounded shape; a hue for a state (chosen, keyed, error); more than seven hues.',
  ],
  states: [],
  keys: [
    { keys: '—', does: 'None.' },
  ],
  pointer: [
    'None.',
  ],
  touch: [
    'The same; the dot stays 6 px (it is a sign, not a target).',
  ],
  a11y: {
    role: 'None.',
    name: 'None.',
    says: 'Nothing: the kind is said by its name (“text layer”), never by its colour.',
    notes: [
      'As marks the hues and the group keep at least 3 : 1 on the window and the panel in both themes, and so does a kind’s icon on the tint of its hue in a list’s row: at rest, under the pointer and chosen.',
      'Words on a tint keep at least 4.5 : 1: ink 1 up to 30% of any hue, ink 2 up to 20%.',
    ],
  },
  tokens: [
    '--pu-kind-1',
    '--pu-kind-2',
    '--pu-kind-3',
    '--pu-kind-4',
    '--pu-kind-5',
    '--pu-kind-6',
    '--pu-kind-7',
    '--pu-kind-group',
    '--pu-kind',
    '--pu-kind-tint',
  ],
  doDont: [
    { do: 'Show a kind by a small round dot before the word, or by tinting the whole fill.', dont: 'Draw a coloured stripe down the left side of a row or a bar.' },
    { do: 'Make the dot a true circle (corner-shape: round).', dont: 'Leave border-radius: 50% alone, which POP UI’s superellipse corners draw as a squircle.' },
  ],
};
