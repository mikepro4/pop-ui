import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Tokens, three tiers',
  family: 'foundations',
  release: '0.0',
  entry: '/styles.css',
  exports: [
    'TOKENS',
    'Token',
    'INTERNAL',
    'RANGES',
    'RangeName',
  ],
  purpose: 'Every value of POP UI’s look as a CSS custom property, in three tiers: raw values that no component reads, roles that say what a value is for (a ground, an ink, the accent, the key colour, a kind, a status), and per-component values. A consumer themes by setting roles, in plain CSS.',
  anatomy: [
    { part: 'Prefix', measure: '--pu- on every property; raw values --pu-raw-*; component values --pu-<part>-<what>' },
    { part: 'Tier 1, raw', measure: 'Black, white and one dark ink; the grounds of the dark theme and of the light one; the accent (#8f7dff), the key colour (#ffd24a), four status hues and seven kind hues, each with a deeper form for the light theme; the selection on a picture (#6e5cff)', note: 'Read only inside tokens.css' },
    { part: 'Tier 2, roles', measure: 'Grounds, wells and fills, five inks, the accent, the key colour, kinds, status, over a picture, focus, shadow, scrim; the space scale (2 to 96 px) and the hairline (0.5 px); motion; sizes, type and corners by scope', note: 'Every component reads these; written in Colour roles, Density scopes, Type roles, Motion timings and Superellipse corners' },
    { part: 'Tier 3, components', measure: 'Each part’s own measures (the row’s name 76 px, a panel’s head 36 px, a menu’s line 26 px, the tooltip’s rest 350 ms, the Dial’s step 8 px …)', note: 'A consumer may set one for one part' },
    { part: 'Layers', measure: '@layer pop-ui { @layer reset, tokens, base, components }', note: 'Order it once among your own, in the first stylesheet the page loads: a layer that clears every button and field goes before pop-ui, utilities after it. Where POP UI’s is the first, it names reset, theme and base before pop-ui, and no other' },
    { part: 'Scrollbar rules', measure: 'Nothing of POP UI’s on a Mac, an iPad or ChromeOS; under html[data-os="windows"] or ["linux"] a round thumb of ink at 30% (44% under the pointer, 46% in light; 56% held), no arrows, 12 px on a page, 10 in a panel, 8 in the compact scope', note: 'The Scrollbars component adds the wheel on strips' },
  ],
  api: `@layer pop-ui.tokens {
  :root {
    --pu-raw-black: #000000;
    --pu-raw-white: #ffffff;
    --pu-raw-iris: #8f7dff;
    --pu-raw-yellow: #ffd24a;
    --pu-raw-red: #ff6f61;
    --pu-raw-amber: #ffb938;
    --pu-raw-green: #4fcf85;
    --pu-raw-blue: #6ea8ff;
    --pu-raw-hue-1: #6ea8ff;
    --pu-raw-hue-7: #fb923c;
    --pu-space-0-5: 2px;
    --pu-space-1: 4px;
    --pu-space-1-5: 6px;
    --pu-space-2: 8px;
    --pu-space-3: 12px;
    --pu-space-4: 16px;
    --pu-space-5: 20px;
    --pu-space-6: 24px;
    --pu-space-8: 32px;
    --pu-space-10: 40px;
    --pu-space-12: 48px;
    --pu-space-16: 64px;
    --pu-space-24: 96px;
    --pu-hairline: 0.5px;
    --pu-z-raised: 1;
    --pu-z-sticky: 100;
    --pu-z-modal: 500;
    --pu-z-toast: 700;
    --pu-z-tooltip: 800;
    --pu-safe-top: env(safe-area-inset-top, 0px);
    --pu-safe-right: env(safe-area-inset-right, 0px);
    --pu-safe-bottom: env(safe-area-inset-bottom, 0px);
    --pu-safe-left: env(safe-area-inset-left, 0px);
    --pu-keyboard: 0px;
    --pu-viewport-h: 100dvh;
    --pu-scrollbar-page: 12px;
    --pu-scrollbar-panel: 10px;
    --pu-scrollbar-compact: 8px;
    --pu-row-name: 76px;
    --pu-row-name-wide: 96px;
    --pu-panel-head: 36px;
    --pu-panel-pad: var(--pu-space-2);
    --pu-section-head: 28px;
    --pu-menu-row: 26px;
    --pu-menu-min: 212px;
    --pu-tooltip-delay: 350ms;
    --pu-sheet-peek: 120px;
    --pu-sheet-grab: 16px;
    --pu-dial-step: 8px;
    --pu-dial-ruler: 52px;
  }
  :root, [data-density="compact"] {
    --pu-value-prefix: 22px;
    --pu-value-pad: 7px;
    --pu-row-key: 20px;
    --pu-row-gap: 4px;
    --pu-row-inset: 4px;
  }
  [data-density="comfortable"] {
    --pu-value-prefix: 28px;
    --pu-value-pad: 10px;
    --pu-row-key: 24px;
    --pu-row-gap: 4px;
    --pu-row-inset: 4px;
  }
  [data-density="touch"] {
    --pu-value-prefix: 32px;
    --pu-value-pad: 12px;
    --pu-row-key: 44px;
    --pu-row-gap: 8px;
    --pu-row-inset: 16px;
  }
  @media (pointer: coarse) {
    :root:not([data-density]) {
      --pu-value-prefix: 32px;
      --pu-value-pad: 12px;
      --pu-row-key: 44px;
      --pu-row-gap: 8px;
      --pu-row-inset: 16px;
    }
  }
}

/* And from @mikepro4/pop-ui/styles/tokens: */
/** Every custom property of POP UI's styles that is for you to read or set, in the order they first appear. */
export const TOKENS: readonly ['--pu-raw-black', '--pu-raw-white', '--pu-raw-ink' /* and 902 more */];

export type Token = (typeof TOKENS)[number];

/** The internal inputs (the scope's raw sizes and strengths, a theme's lifts and shares, the gesture's cursor, whether a box
 *  keeps the scroll). They only feed rules of the styles' own, and may change in any release. */
export const INTERNAL: readonly ['--pu-timeline-key-lift', '--pu-timeline-bar-lift', '--pu-ink-3-lift' /* and 27 more */];

/** The six ranges of window width (tokens.css): from \`from\` px, below \`below\` px (null: no end). */
export const RANGES: readonly [{
  readonly name: 'phone';
  readonly from: 0;
  readonly below: 640;
}, {
  readonly name: 'tablet';
  readonly from: 640;
  readonly below: 1220;
}, {
  readonly name: 'small laptop';
  readonly from: 1220;
  readonly below: 1400;
}, {
  readonly name: 'laptop';
  readonly from: 1400;
  readonly below: 1920;
}, {
  readonly name: 'desk';
  readonly from: 1920;
  readonly below: 2400;
}, {
  readonly name: 'large';
  readonly from: 2400;
  readonly below: null;
}];

export type RangeName = (typeof RANGES)[number]['name'];`,
  example: `/* Order once, before any rule: your resets, POP UI, then what should win over it. */
@layer reset, base, pop-ui, components, utilities;
@import "@mikepro4/pop-ui/styles.css";

/* A theme: the accent, the key colour (its words and its diamond), and the comfortable scope's corners. */
:root {
  --pu-accent: #3f8cff;
  --pu-key: #ffb938;
  --pu-key-mark: #ffb938;
  --pu-radius-base: 16px;
}`,
  contract: [
    'A component reads only tier 2 and its own tier 3. No component reads a --pu-raw-* value.',
    'Every property is a custom property on :root (or on a scope’s element), so a consumer overrides it in plain CSS, per page or per element. What is made from a role of yours (the accent’s fills and ring, every radius) is worked out again on :root and on elements with data-theme, the class dark or data-density, and nowhere else.',
    '--pu-hairline is half a pixel, and a whole one where the screen has fewer than 1.4 to a pixel (max-resolution: 1.4dppx): a line of half a pixel is left out there by some browsers.',
    'Everything sits in @layer pop-ui, so any unlayered rule of the consumer wins without !important.',
    'The scrollbar rules apply only where html carries data-os="windows" or "linux"; a Mac, an iPad, ChromeOS and touch systems keep their own bars. The script that sets data-os runs in the head before the first paint, cannot throw, and takes the page’s nonce.',
    'Two themes, dark and light (the role values in Colour roles): data-theme="dark" or "light" on any element, or the class dark; the attribute wins on an element that has both, and color-scheme follows there. Where a page says neither on its root, the styles are light as they come and touch nothing of the page; the parts look at it, by its color-scheme and with none by the words round the first of them that is in no region of a theme of its own, and mark a dark one with data-pu-theme="dark" on its root. They look again as the system changes, as parts come and go, and as anything changes that this one stands in.',
    'Never: a token named after one product’s content; a property without the --pu- prefix.',
  ],
  states: [],
  keys: [
    { keys: '—', does: 'None: tokens are values.' },
  ],
  pointer: [
    'None: tokens are values.',
  ],
  touch: [
    'The same tokens; the touch scope (Density scopes) sets the sizes for a finger.',
  ],
  a11y: {
    role: 'None.',
    name: 'None.',
    says: 'Nothing.',
    notes: [
      'Every ink keeps at least 4.5 : 1 on the grounds and fills it is used on, and every mark 3 : 1 (see Colour roles).',
      'Forced colours: components map their roles to system colours (Canvas, CanvasText, ButtonText, Highlight) in an @media (forced-colors: active) block of their own.',
    ],
  },
  tokens: [
    '--pu-raw-*',
    '--pu-space-*',
    '--pu-hairline',
    '--pu-z-*',
    '--pu-safe-*',
    '--pu-scrollbar-*',
  ],
  doDont: [
    { do: 'Theme by setting roles (--pu-accent, --pu-key, the kind hues, --pu-radius-base, the fonts).', dont: 'Set raw values and hope a component reads them, or override a component’s CSS by its class.' },
    { do: 'Order the pop-ui layer once in your own sheet.', dont: 'Fight specificity with !important.' },
    { do: 'Leave a Mac’s scrollbars to the system.', dont: 'Draw a scrollbar of your own on every system.' },
  ],
  size: 4291,
};
