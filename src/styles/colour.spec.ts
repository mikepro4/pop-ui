import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Colour roles',
  family: 'foundations',
  release: '0.1',
  entry: '/styles.css',
  exports: [],
  purpose: 'What each colour is for: grounds, wells and fills, three inks and a disabled one, the accent (this is chosen), the key colour (this is keyed in time), the kind hues, and the status colours. Nothing else in the chrome has a hue; the colour on screen comes from the work.',
  anatomy: [
    { part: 'Grounds', measure: 'Window #050506; panel #111113; sheet #141416; raised (menus, popovers, tooltips) #1a1a1d; sunken #070809' },
    { part: 'Wells and fills', measure: 'Well 4.5% white (hover 7.5%); fill 1 · 2 · 3 at 4 · 7 · 10%; chosen 14%; pressed 12%', note: 'Under touch the well is 6% (hover 9%); in the comfortable scope 4% (hover 9%)' },
    { part: 'Inks', measure: 'Ink 1 white; ink 2 62%; ink 3 52% (55% touch); disabled 30%; inverse #0e0f11' },
    { part: 'Accent', measure: '#8f7dff; soft 18%; line 62%; fill (a filled, chosen control) the accent mixed 76% with black in OKLab, #6155b1, its hover 86%, #7465d1; on-accent white', note: 'Words never stand on the plain accent: a filled control takes the fill, where white keeps 4.5 : 1, under the pointer too' },
    { part: 'Key', measure: '#ffd24a; soft 16%' },
    { part: 'Status', measure: 'Danger #ff6f61, warning #ffb938, success #4fcf85, info #6ea8ff, each with a soft ground at 14%' },
    { part: 'Over a picture', measure: 'Ground rgb(0 0 0 / 0.6); ink white; line rgb(255 255 255 / 0.7)' },
    { part: 'Lines', measure: 'Divider 7% white; scrim rgb(0 0 0 / 0.5)' },
    { part: 'Light grounds', measure: 'Ground (the window, the canvas’s surround) #f0f0f2; panel #fbfbfc; sheet and raised #ffffff; sunken #f5f5f7', note: 'Deepest first, as in dark: the brightest white is what floats, never what stands round the work' },
    { part: 'Light wells, fills and inks', measure: 'Well ink 5% (hover 8%); fill 1 · 2 · 3 at 4 · 6.5 · 9%; chosen 11%; pressed 13%; ink 1 #0e0f11, ink 2 72%, ink 3 63%, disabled 40%' },
    { part: 'Lines and depth in the light theme', measure: 'Line ink 10% and a strong line ink 16%, at the hairline; float: a ring of ink 12%, 0 2px 6px ink 5%, 0 8px 28px ink 8%; scrim ink 24%' },
    { part: 'Light accent, key and status', measure: 'Accent #5b45e0 (soft 12%, the fill is the accent itself); key words #865700, the diamond #e0a400 with an edge of ink 50%; danger #b42d24, warning #8c5a00, success #18703c, info #2a5cc0' },
    { part: 'Canvas selection', measure: '#6e5cff, white handles, a 0.5 px halo of black at 35%: the same in both themes', note: 'It stands on the work, not on the chrome, so it does not follow the theme' },
    { part: 'Canvas guides', measure: '#4fd1c5 with the same halo, in both themes', note: 'A line of the person’s own across the work: not the selection’s colour, so that the two are told apart' },
  ],
  api: `@layer pop-ui.tokens {
  :root {
    --pu-raw-white: #ffffff;
    --pu-raw-ink: #0e0f11;
    --pu-raw-night-window: #050506;
    --pu-raw-night-sunken: #070809;
    --pu-raw-night-panel: #111113;
    --pu-raw-night-sheet: #141416;
    --pu-raw-night-raised: #1a1a1d;
    --pu-raw-day-window: #f0f0f2;
    --pu-raw-day-sunken: #f5f5f7;
    --pu-raw-day-panel: #fbfbfc;
    --pu-raw-iris: #8f7dff;
    --pu-raw-iris-deep: #5b45e0;
    --pu-raw-yellow: #ffd24a;
    --pu-raw-yellow-deep: #e0a400;
    --pu-raw-ochre: #865700;
    --pu-raw-red: #ff6f61;
    --pu-raw-red-deep: #b42d24;
    --pu-raw-amber: #ffb938;
    --pu-raw-amber-deep: #8c5a00;
    --pu-raw-green: #4fcf85;
    --pu-raw-green-deep: #18703c;
    --pu-raw-blue: #6ea8ff;
    --pu-raw-blue-deep: #2a5cc0;
    --pu-raw-select: #6e5cff;
  }
  :root, [data-theme="dark"] {
    --pu-ink-rgb: 255 255 255;
    --pu-ink-3-lift: 0;
    --pu-ground: var(--pu-raw-night-window);
    --pu-ground-sunken: var(--pu-raw-night-sunken);
    --pu-ground-panel: var(--pu-raw-night-panel);
    --pu-ground-sheet: var(--pu-raw-night-sheet);
    --pu-ground-raised: var(--pu-raw-night-raised);
    --pu-fill-1: rgb(var(--pu-ink-rgb) / 0.04);
    --pu-fill-2: rgb(var(--pu-ink-rgb) / 0.07);
    --pu-fill-3: rgb(var(--pu-ink-rgb) / 0.1);
    --pu-fill-chosen: rgb(var(--pu-ink-rgb) / 0.14);
    --pu-fill-track: rgb(var(--pu-ink-rgb) / 0.1);
    --pu-line: rgb(var(--pu-ink-rgb) / 0.07);
    --pu-line-strong: rgb(var(--pu-ink-rgb) / 0.07);
    --pu-scrim: rgb(0 0 0 / 0.5);
    --pu-shadow-float: 0 0 0 1px var(--pu-line), 0 12px 32px rgb(0 0 0 / 0.5);
    --pu-ink-1: var(--pu-raw-white);
    --pu-ink-2: rgb(var(--pu-ink-rgb) / 0.62);
    --pu-ink-off: rgb(var(--pu-ink-rgb) / 0.3);
    --pu-ink-inverse: var(--pu-raw-ink);
    --pu-accent: var(--pu-raw-iris);
    --pu-on-accent: var(--pu-raw-white);
    --pu-key: var(--pu-raw-yellow);
    --pu-key-mark: var(--pu-raw-yellow);
    --pu-key-edge: transparent;
    --pu-danger: var(--pu-raw-red);
    --pu-danger-soft: color-mix(in srgb, var(--pu-danger) 14%, transparent);
    --pu-warning: var(--pu-raw-amber);
    --pu-warning-soft: color-mix(in srgb, var(--pu-warning) 14%, transparent);
    --pu-success: var(--pu-raw-green);
    --pu-success-soft: color-mix(in srgb, var(--pu-success) 14%, transparent);
    --pu-info: var(--pu-raw-blue);
    --pu-info-soft: color-mix(in srgb, var(--pu-info) 14%, transparent);
    --pu-over-ground: rgb(0 0 0 / 0.6);
    --pu-over-ink: var(--pu-raw-white);
    --pu-over-line: rgb(255 255 255 / 0.7);
    --pu-scrollbar-thumb: rgb(var(--pu-ink-rgb) / 0.3);
    --pu-scrollbar-thumb-hover: rgb(var(--pu-ink-rgb) / 0.44);
    --pu-scrollbar-thumb-held: rgb(var(--pu-ink-rgb) / 0.56);
    --pu-scrollbar-lane-hover: rgb(var(--pu-ink-rgb) / 0.04);
    --pu-canvas-select: var(--pu-raw-select);
    --pu-canvas-handle: var(--pu-raw-white);
    --pu-canvas-halo: rgb(0 0 0 / 0.35);
    --pu-canvas-guide: var(--pu-raw-hue-5);
  }
  [data-theme="light"] {
    --pu-ink-rgb: 14 15 17;
    --pu-ink-3-lift: 0.11;
    --pu-ground: var(--pu-raw-day-window);
    --pu-ground-sunken: var(--pu-raw-day-sunken);
    --pu-ground-panel: var(--pu-raw-day-panel);
    --pu-ground-sheet: var(--pu-raw-white);
    --pu-ground-raised: var(--pu-raw-white);
    --pu-fill-1: rgb(var(--pu-ink-rgb) / 0.04);
    --pu-fill-2: rgb(var(--pu-ink-rgb) / 0.065);
    --pu-fill-3: rgb(var(--pu-ink-rgb) / 0.09);
    --pu-fill-chosen: rgb(var(--pu-ink-rgb) / 0.11);
    --pu-fill-track: rgb(var(--pu-ink-rgb) / 0.1);
    --pu-line: rgb(var(--pu-ink-rgb) / 0.1);
    --pu-line-strong: rgb(var(--pu-ink-rgb) / 0.16);
    --pu-scrim: rgb(var(--pu-ink-rgb) / 0.24);
    --pu-shadow-float: 0 0 0 0.5px rgb(var(--pu-ink-rgb) / 0.12), 0 2px 6px rgb(var(--pu-ink-rgb) / 0.05), 0 8px 28px rgb(var(--pu-ink-rgb) / 0.08);
    --pu-ink-1: var(--pu-raw-ink);
    --pu-ink-2: rgb(var(--pu-ink-rgb) / 0.72);
    --pu-ink-off: rgb(var(--pu-ink-rgb) / 0.4);
    --pu-ink-inverse: var(--pu-raw-white);
    --pu-accent: var(--pu-raw-iris-deep);
    --pu-on-accent: var(--pu-raw-white);
    --pu-key: var(--pu-raw-ochre);
    --pu-key-mark: var(--pu-raw-yellow-deep);
    --pu-key-edge: rgb(var(--pu-ink-rgb) / 0.5);
    --pu-danger: var(--pu-raw-red-deep);
    --pu-danger-soft: color-mix(in srgb, var(--pu-danger) 10%, transparent);
    --pu-warning: var(--pu-raw-amber-deep);
    --pu-warning-soft: color-mix(in srgb, var(--pu-raw-yellow-deep) 14%, transparent);
    --pu-success: var(--pu-raw-green-deep);
    --pu-success-soft: color-mix(in srgb, var(--pu-success) 10%, transparent);
    --pu-info: var(--pu-raw-blue-deep);
    --pu-info-soft: color-mix(in srgb, var(--pu-info) 10%, transparent);
    --pu-over-ground: rgb(0 0 0 / 0.6);
    --pu-over-ink: var(--pu-raw-white);
    --pu-over-line: rgb(255 255 255 / 0.7);
    --pu-scrollbar-thumb: rgb(var(--pu-ink-rgb) / 0.3);
    --pu-scrollbar-thumb-hover: rgb(var(--pu-ink-rgb) / 0.46);
    --pu-scrollbar-thumb-held: rgb(var(--pu-ink-rgb) / 0.56);
    --pu-scrollbar-lane-hover: rgb(var(--pu-ink-rgb) / 0.04);
    --pu-canvas-select: var(--pu-raw-select);
    --pu-canvas-handle: var(--pu-raw-white);
    --pu-canvas-halo: rgb(0 0 0 / 0.35);
    --pu-canvas-guide: var(--pu-raw-hue-5);
  }
  :root, [data-density="compact"] {
    --pu-scope-ink-3: 0.52;
    --pu-scope-press: 0.12;
  }
  [data-density="comfortable"] {
    --pu-scope-ink-3: 0.52;
    --pu-scope-press: 0.12;
  }
  [data-density="touch"] {
    --pu-scope-ink-3: 0.55;
    --pu-scope-press: 0.12;
  }
  @media (pointer: coarse) {
    :root:not([data-density]) {
      --pu-scope-ink-3: 0.55;
      --pu-scope-press: 0.12;
    }
  }
  :root, [data-theme], [data-density] {
    --pu-ink-3: rgb(var(--pu-ink-rgb) / calc(var(--pu-scope-ink-3) + var(--pu-ink-3-lift)));
    --pu-press: rgb(var(--pu-ink-rgb) / calc(var(--pu-scope-press) + var(--pu-press-lift)));
    --pu-accent-soft: color-mix(in srgb, var(--pu-accent) var(--pu-accent-soft-share), transparent);
    --pu-accent-line: color-mix(in srgb, var(--pu-accent) 62%, transparent);
    --pu-accent-fill: color-mix(in oklab, var(--pu-accent) var(--pu-accent-fill-share), #000);
    --pu-accent-fill-hover: color-mix(in oklab, var(--pu-accent) var(--pu-accent-fill-hover-share), #000);
    --pu-key-soft: color-mix(in srgb, var(--pu-key-mark) 16%, transparent);
    --pu-focus-ring: inset 0 0 0 var(--pu-focus-width) var(--pu-accent);
    --pu-focus-ring-on-accent: inset 0 0 0 var(--pu-focus-width) var(--pu-on-accent);
  }
}`,
  example: `/* Chosen is one step of fill; "of this kind" is a tint of its hue; keyed is the key colour. */
.my-row[data-chosen] { background: var(--pu-fill-chosen); }
.my-row[data-keyed] .name { color: var(--pu-key); }`,
  contract: [
    'The accent says “chosen” (the tool in hand, an on switch, a focus ring). The key colour says “keyed in time”. The kind hues tell kinds apart. Status colours say a status. Nothing else in the chrome has a hue.',
    'Chosen or open is one step of fill; “of this kind” is the whole fill tinted in its hue (10 to 30%) or a small round dot before the word; an outline, where one is wanted, is an even hairline all round.',
    'One rule for every filled, chosen control (a chosen Button, an IconButton’s tool in hand, an on Switch, a checked Checkbox): --pu-accent-fill under --pu-on-accent, white, at least 4.5 : 1, and as much on --pu-accent-fill-hover. Words never stand on the plain accent; it is for lines, rings, ticks and soft fills. With an accent of your own, check the two fills: they are mixed from it, and a pale one falls short.',
    'The focus ring is the full accent, at least 3 : 1 on every ground it stands on. The accent line at 62% is not held to that, so it is for decoration only.',
    'When the focus ring shows, for every part: on :focus-visible (focus that came from the keyboard) and on a field being typed in, however it was reached; never after a pointer press on a button, a row or a tile. It is --pu-focus-ring, an even 1.5 px ring of the full accent inside the control’s edge; on a control filled with the accent (a chosen Button, an on Switch, a checked Checkbox) it is --pu-focus-ring-on-accent (white); on a colour or a picture (a Swatch, a Card’s well, a library tile) it stands 2 px outside the colour, still inside the part’s own box, so it never meets a neighbour.',
    'Never: a coloured line along one edge of a rounded shape; a status colour used for decoration; a second accent.',
  ],
  states: [],
  keys: [
    { keys: '—', does: 'None.' },
  ],
  pointer: [
    'None.',
  ],
  touch: [
    'The same roles; the touch scope raises ink 3 to 55% and the well to 6% (in the dark theme).',
  ],
  a11y: {
    role: 'None.',
    name: 'None.',
    says: 'Nothing.',
    notes: [
      'In both themes and all three scopes inks 1, 2 and 3 keep at least 4.5 : 1 on every ground and fill, but for ink 3 on the chosen and the keyed fill of what floats (a menu’s line): use ink 2 there. The key colour and the four statuses keep 4.5 : 1 as words on every ground, and on their own soft fill over each of them and over a well on the panel (a Badge’s words); the ink over a picture keeps it on a white and on a black one.',
      'Marks keep at least 3 : 1 on the panel: the accent, its fill as a shape and the kinds. The light theme’s diamond does not by itself: it is held by its edge, and drawn darker where it has none (--pu-timeline-key-mark). Disabled words are exempt.',
      'Never colour alone: keyed is also the diamond’s shape, error also the reason in words, a kind also its icon.',
      'Forced colours: the roles stay as they are; each part gives its own system colours, and the focus ring is Highlight.',
    ],
  },
  tokens: [
    '--pu-ground*',
    '--pu-fill-*',
    '--pu-well*',
    '--pu-press',
    '--pu-line',
    '--pu-scrim',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-ink-3',
    '--pu-ink-off',
    '--pu-ink-inverse',
    '--pu-accent*',
    '--pu-on-accent',
    '--pu-key',
    '--pu-key-soft',
    '--pu-danger*',
    '--pu-warning*',
    '--pu-success*',
    '--pu-info*',
    '--pu-over-*',
    '--pu-focus-ring',
    '--pu-shadow-float',
    '--pu-line-strong',
    '--pu-key-mark',
    '--pu-key-edge',
    '--pu-fill-track',
    '--pu-scrollbar-thumb*',
    '--pu-scrollbar-lane-hover',
    '--pu-canvas-select',
    '--pu-canvas-handle',
    '--pu-canvas-halo',
    '--pu-canvas-guide',
  ],
  doDont: [
    { do: 'Show chosen as one step of fill.', dont: 'Draw a coloured bar down one side of a chosen tab or row.' },
    { do: 'Fill a chosen control with --pu-accent-fill and put white words on it.', dont: 'Put words on the plain accent, white or dark.' },
    { do: 'Keep the key colour for what moves in time.', dont: 'Use the key colour as a second accent.' },
  ],
};
