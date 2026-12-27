import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Density scopes',
  family: 'foundations',
  release: '0.0',
  entry: '/styles.css',
  exports: [],
  purpose: 'Three sets of sizes for the same components: compact (24 px controls, 12 px type) for an editor at a desk, comfortable (32 to 40 px) for a site or a form, touch (44 px targets) for a finger. Chosen by an attribute on any element, by default by the pointer, never by a prop.',
  anatomy: [
    { part: 'compact', measure: 'Controls 24 · 28 · 32 px; least target 20; a row 24; type 12, small 11, title 12; corners 7 (control), 12 (panel), 10 (menu); icons 12 · 14 · 16; ink 3 at 54% in dark, 63% in light; the well 4.5% white, 7.5% under the pointer; scrollbar 8 px' },
    { part: 'comfortable', measure: 'Controls 32 · 36 · 40 px; least target 32; a row 40; type 13, small 11, title 15, field 15; corners as a pill (radius base 20 at 40 px or less); icons 14 · 16 · 20; ink 3 at 54% in dark, 63% in light; scrollbar 10 (12 on a page)' },
    { part: 'touch', measure: 'Targets 44, a control inside a 52 px row 36; controls 36 · 44 · 52; 8 px between any two targets; 16 px from the screen’s sides; type 15, small 13, title 17, field 16 (15 where touch is chosen on a machine with no touch screen), the value in hand 28; corners 12 (pressed), 16 (panel), 20 (a sheet’s top); icons 16 · 20 · 24; ink 3 at 57% in dark, 66% in light; the well 6%, pressed 12%; no scrollbar of ours' },
    { part: 'Chosen by', measure: 'data-density="compact | comfortable | touch" on any element; with none set, (pointer: coarse) gives touch and a fine pointer compact', note: 'A touch-screen laptop (fine first pointer, any-pointer coarse) with none set keeps compact but grows a handle’s hit area to 44' },
  ],
  api: `@layer pop-ui.tokens {
  :root, [data-density="compact"] {
    --pu-control-sm: 24px;
    --pu-control-md: 28px;
    --pu-control-lg: 32px;
    --pu-target: 20px;
    --pu-row: 24px;
    --pu-gap: 8px;
    --pu-edge: 8px;
    --pu-handle-hit: 20px;
    --pu-type: 12px;
    --pu-type-sm: 11px;
    --pu-type-title: 12px;
    --pu-type-field: 12px;
    --pu-type-big: 20px;
    --pu-icon-sm: 12px;
    --pu-icon-md: 14px;
    --pu-icon-lg: 16px;
    --pu-scope-radius-from-base: 0;
    --pu-scope-radius-control: 7px;
    --pu-scope-radius-asset: 12px;
    --pu-scope-radius-xs: 3px;
    --pu-scope-radius-sm: 4px;
    --pu-scope-radius-md: 5px;
    --pu-scope-radius-lg: 7px;
    --pu-scope-radius-xl: 10px;
    --pu-scope-radius-2xl: 12px;
    --pu-scope-radius-3xl: 14px;
    --pu-scope-ink-3: 0.52;
    --pu-scope-well: 0.045;
    --pu-scope-well-hover: 0.075;
    --pu-scope-press: 0.12;
    --pu-scope-press-give: 0.03;
    --pu-scrollbar: var(--pu-scrollbar-compact);
  }
  [data-density="comfortable"] {
    --pu-control-sm: 32px;
    --pu-control-md: 36px;
    --pu-control-lg: 40px;
    --pu-target: 32px;
    --pu-row: 40px;
    --pu-gap: 8px;
    --pu-edge: 12px;
    --pu-handle-hit: 32px;
    --pu-type: 13px;
    --pu-type-sm: 11px;
    --pu-type-title: 15px;
    --pu-type-field: 15px;
    --pu-type-big: 28px;
    --pu-icon-sm: 14px;
    --pu-icon-md: 16px;
    --pu-icon-lg: 20px;
    --pu-scope-radius-from-base: 1;
    --pu-scope-radius-control: 0px;
    --pu-scope-radius-asset: 0px;
    --pu-scope-radius-xs: 0px;
    --pu-scope-radius-sm: 0px;
    --pu-scope-radius-md: 0px;
    --pu-scope-radius-lg: 0px;
    --pu-scope-radius-xl: 0px;
    --pu-scope-radius-2xl: 0px;
    --pu-scope-radius-3xl: 0px;
    --pu-scope-ink-3: 0.52;
    --pu-scope-well: 0.04;
    --pu-scope-well-hover: 0.09;
    --pu-scope-press: 0.12;
    --pu-scope-press-give: 0.03;
    --pu-scrollbar: var(--pu-scrollbar-panel);
  }
  [data-density="touch"] {
    --pu-control-sm: 36px;
    --pu-control-md: 44px;
    --pu-control-lg: 52px;
    --pu-target: 44px;
    --pu-row: 52px;
    --pu-gap: 8px;
    --pu-edge: 16px;
    --pu-handle-hit: 44px;
    --pu-type: 15px;
    --pu-type-sm: 13px;
    --pu-type-title: 17px;
    --pu-type-field: 16px;
    --pu-type-big: 28px;
    --pu-icon-sm: 16px;
    --pu-icon-md: 20px;
    --pu-icon-lg: 24px;
    --pu-scope-radius-from-base: 0;
    --pu-scope-radius-control: 12px;
    --pu-scope-radius-asset: 16px;
    --pu-scope-radius-xs: 4px;
    --pu-scope-radius-sm: 6px;
    --pu-scope-radius-md: 8px;
    --pu-scope-radius-lg: 12px;
    --pu-scope-radius-xl: 14px;
    --pu-scope-radius-2xl: 16px;
    --pu-scope-radius-3xl: 20px;
    --pu-scope-ink-3: 0.55;
    --pu-scope-well: 0.06;
    --pu-scope-well-hover: 0.09;
    --pu-scope-press: 0.12;
    --pu-scope-press-give: 0;
    --pu-scrollbar: 0px;
  }
  @media (pointer: coarse) {
    :root:not([data-density]) {
      --pu-control-sm: 36px;
      --pu-control-md: 44px;
      --pu-control-lg: 52px;
      --pu-target: 44px;
      --pu-row: 52px;
      --pu-gap: 8px;
      --pu-edge: 16px;
      --pu-handle-hit: 44px;
      --pu-type: 15px;
      --pu-type-sm: 13px;
      --pu-type-title: 17px;
      --pu-type-field: 16px;
      --pu-type-big: 28px;
      --pu-icon-sm: 16px;
      --pu-icon-md: 20px;
      --pu-icon-lg: 24px;
      --pu-scope-radius-from-base: 0;
      --pu-scope-radius-control: 12px;
      --pu-scope-radius-asset: 16px;
      --pu-scope-radius-xs: 4px;
      --pu-scope-radius-sm: 6px;
      --pu-scope-radius-md: 8px;
      --pu-scope-radius-lg: 12px;
      --pu-scope-radius-xl: 14px;
      --pu-scope-radius-2xl: 16px;
      --pu-scope-radius-3xl: 20px;
      --pu-scope-ink-3: 0.55;
      --pu-scope-well: 0.06;
      --pu-scope-well-hover: 0.09;
      --pu-scope-press: 0.12;
      --pu-scope-press-give: 0;
      --pu-scrollbar: 0px;
    }
  }
  @media (pointer: fine) and (any-pointer: coarse) {
    :root:not([data-density]) {
      --pu-handle-hit: 44px;
    }
  }
  :root, [data-theme], .dark, [data-density] {
    --pu-ink-3: rgb(var(--pu-ink-rgb) / calc(var(--pu-scope-ink-3) + var(--pu-ink-3-lift)));
    --pu-well: rgb(var(--pu-ink-rgb) / calc(var(--pu-scope-well) + var(--pu-well-lift)));
    --pu-well-hover: rgb(var(--pu-ink-rgb) / calc(var(--pu-scope-well-hover) + var(--pu-well-lift)));
    --pu-press: rgb(var(--pu-ink-rgb) / calc(var(--pu-scope-press) + var(--pu-press-lift)));
    --pu-press-scale: calc(1 - var(--pu-scope-press-give) * var(--pu-motion));
    --pu-radius-control: calc((var(--pu-scope-radius-control) * (1 - var(--pu-scope-radius-from-base)) + var(--pu-radius-base) * 1 * var(--pu-scope-radius-from-base)) * var(--pu-radius-scale));
    --pu-radius-asset: calc((var(--pu-scope-radius-asset) * (1 - var(--pu-scope-radius-from-base)) + var(--pu-radius-base) * 1 * var(--pu-scope-radius-from-base)) * var(--pu-radius-scale));
    --pu-radius-xs: calc((var(--pu-scope-radius-xs) * (1 - var(--pu-scope-radius-from-base)) + var(--pu-radius-base) * 0.2 * var(--pu-scope-radius-from-base)) * var(--pu-radius-scale));
    --pu-radius-sm: calc((var(--pu-scope-radius-sm) * (1 - var(--pu-scope-radius-from-base)) + var(--pu-radius-base) * 0.3 * var(--pu-scope-radius-from-base)) * var(--pu-radius-scale));
    --pu-radius-md: calc((var(--pu-scope-radius-md) * (1 - var(--pu-scope-radius-from-base)) + var(--pu-radius-base) * 0.4 * var(--pu-scope-radius-from-base)) * var(--pu-radius-scale));
    --pu-radius-lg: calc((var(--pu-scope-radius-lg) * (1 - var(--pu-scope-radius-from-base)) + var(--pu-radius-base) * 0.6 * var(--pu-scope-radius-from-base)) * var(--pu-radius-scale));
    --pu-radius-xl: calc((var(--pu-scope-radius-xl) * (1 - var(--pu-scope-radius-from-base)) + var(--pu-radius-base) * 0.8 * var(--pu-scope-radius-from-base)) * var(--pu-radius-scale));
    --pu-radius-2xl: calc((var(--pu-scope-radius-2xl) * (1 - var(--pu-scope-radius-from-base)) + var(--pu-radius-base) * 1 * var(--pu-scope-radius-from-base)) * var(--pu-radius-scale));
    --pu-radius-3xl: calc((var(--pu-scope-radius-3xl) * (1 - var(--pu-scope-radius-from-base)) + var(--pu-radius-base) * 1.2 * var(--pu-scope-radius-from-base)) * var(--pu-radius-scale));
  }
}`,
  example: `<body data-density="comfortable">
  <a class="pu-button" href="/pricing">Pricing</a>
  <div data-density="compact">
    <button class="pu-button">Add a key</button>
  </div>
</body>
<!-- On a phone, with nothing set, (pointer: coarse) gives touch everywhere. -->`,
  contract: [
    'Density is a scope, never a prop: a component reads the tokens and the place sets them.',
    'Any element can carry data-density; the nearest one wins for everything inside it, menus and tooltips drawn in a portal included (the portal copies the scope of the element that opened it).',
    'With no attribute, (pointer: coarse) gives touch and a fine pointer gives compact: POP UI is a kit for editors first. A site sets comfortable on its root.',
    'A scope sets sizes and the strengths of wells, ink 3 and the pressed fill only; their colour comes from the theme (--pu-ink-rgb, --pu-ink-3-lift), so a scope inside the light theme stays light, and each scope sets every size token, so a comfortable region inside a touch page does not keep touch’s 16 px edges. Under touch nothing scales on a press (--pu-press-scale 1).',
    'A part’s own measure that changes with density is set in each of the three scopes too.',
    'A tablet with a trackpad may still report a coarse first pointer, and so gets touch: you may offer Compact there while (any-pointer: fine) matches.',
    'In compact and comfortable some buttons wait for a pointer over their row. Where nothing hovers, (any-hover: none), the scope is touch, in which they stand or are lines of the menu that a hold opens.',
    'A part that changes form under touch (a row that opens the Dial, a menu that becomes a sheet) asks which scope it stands in, never the window’s width.',
    'Never: a size prop for density; a width breakpoint to choose density.',
  ],
  states: [],
  keys: [
    { keys: '—', does: 'None: the consumer may bind a key to switch its own data-density.' },
  ],
  pointer: [
    'A fine pointer gives compact by default.',
  ],
  touch: [
    'Nothing stays lit where a finger has tapped: what the styles say of a thing under a pointer holds where a pointer can hover, (any-hover: hover), and nowhere else.',
    '(pointer: coarse) gives touch by default: 44 px targets 8 px apart, 16 px type in fields so a phone never zooms into one, and --pu-edge, the room at the screen’s sides, 16 px.',
  ],
  a11y: {
    role: 'None.',
    name: 'None.',
    says: 'Nothing.',
    notes: [
      'The inks keep at least 4.5 : 1 in all three scopes and both themes, each scope with its own strengths of ink 3 and the wells (see Colour roles).',
      'Sizes are in px: they follow the browser’s zoom, not its text size.',
    ],
  },
  tokens: [
    '--pu-control-sm',
    '--pu-control-md',
    '--pu-control-lg',
    '--pu-target',
    '--pu-row',
    '--pu-gap',
    '--pu-edge',
    '--pu-type',
    '--pu-type-sm',
    '--pu-type-title',
    '--pu-type-field',
    '--pu-type-big',
    '--pu-icon-sm',
    '--pu-icon-md',
    '--pu-icon-lg',
    '--pu-radius-*',
    '--pu-ink-3',
    '--pu-well',
    '--pu-well-hover',
    '--pu-press',
    '--pu-handle-hit',
    '--pu-scrollbar',
  ],
  doDont: [
    { do: 'Set the scope once on a region (the editor, a form) and let every component follow.', dont: 'Pass size="sm" to one control and size="md" to the next.' },
    { do: 'Let the pointer decide when nobody chose.', dont: 'Choose touch by the window’s width: a narrow desk window gets a phone’s bar under a mouse, a wide iPad 24 px controls under a finger.' },
  ],
};
