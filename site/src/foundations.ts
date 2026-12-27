// What the pages of the foundations say: every token by what it is for, then every part's own. The page (foundations-page.ts)
// shows what the twin (twin.ts) writes down, and both draw this list. A name that the styles do not have stops the build, and
// parts.test.ts holds the two pages together to every token there is.
import { readFileSync } from 'node:fs';
import { ICON_NAMES, SHAPE_GROUPS, SHAPE_GLYPHS } from '../../src/icons/index.ts';
import { STYLES_DIR } from '../../scripts/styles/css.ts';
import { KEEP_OPTIONS, OWN_RESET, PACKAGE, RESETS, WITH_TAILWIND, type Block, type Part } from './sections.ts';
import { besides, DENSITIES, HEADS, inBothThemes, inEachDensity, inWords, PUBLIC, readsAt, tokenOf, withLessMotion, type Across, type Token } from './tokens.ts';

/** How a table shows what it lists. */
export type How = 'colours' | 'inks' | 'type' | 'words' | 'space' | 'corners' | 'curves' | 'durations' | 'sizes' | 'stack' | 'cursors' | 'palette' | 'plain';
export type TokenRow = Token;
export type TokenBlock = { kind: 'tokens'; how: How; title?: string; heads: readonly string[]; rows: readonly TokenRow[] };
/** What is only seen: the page draws it, and the twin says it in words. */
export type ShownBlock = { kind: 'shown'; what: 'icons' | 'shapes' | 'densities' | 'yours'; names: readonly string[]; text: string; styles?: readonly Readonly<Record<string, string>>[] };
export type FoundationBlock = Block | TokenBlock | ShownBlock;
/** `press` is what a press does there: the page says it where a script runs, and the twin never. `more` is the part whose page
 *  holds the rules of it. */
export type FoundationSection = { id: string; title: string; says: string; press?: string; more?: { slug: string; name: string }; blocks: readonly FoundationBlock[] };
export type Foundation = { address: string; name: string; lead: string; press: string; sections: readonly FoundationSection[] };

const NOTES: Readonly<Record<string, string>> = {
  ground: 'The window', 'ground-sunken': 'A place sunk into it', 'ground-panel': 'A panel, one step up', 'ground-sheet': 'A sheet on a phone', 'ground-raised': 'What floats: a menu, a popover',
  'ink-1': 'Words, and what is chosen', 'ink-2': 'Words that explain', 'ink-3': 'Units, hints, marks at rest', 'ink-off': 'What cannot be used now: exempt from contrast', 'ink-rgb': 'Its channels, for a line of your own: `rgb(var(--pu-ink-rgb) / 0.1)`', 'ink-inverse': 'On a ground of the other theme',
  'fill-1': 'The faintest: a row under the pointer', 'fill-chosen': 'Chosen', 'fill-track': 'The groove of a bar', well: 'A field at rest', 'well-hover': 'A field under the pointer', press: 'Held down',
  line: 'Between things of one kind', 'line-strong': 'Round a panel', scrim: 'Behind a dialog', 'shadow-float': 'Under what floats', 'shadow-sheet': 'Over a sheet’s edge',
  accent: 'Chosen. Never under words', 'on-accent': 'Words on the fill', 'accent-soft': 'A tint', 'accent-line': 'A line', 'accent-fill': 'A filled control, under words', 'accent-fill-hover': 'The same under the pointer',
  key: 'A keyed value, as words', 'key-mark': 'A key’s diamond', 'key-edge': 'The line round the diamond', 'key-soft': 'A tint',
  kind: 'The hue of what stands in an element with `data-pu-kind-hue`', 'kind-group': 'A group', 'kind-tint': 'How much of a hue a tinted fill takes',
  'over-ground': 'Under words on a picture', 'over-ink': 'Words on a picture', 'over-line': 'A line on a picture', 'canvas-select': 'Round what is selected', 'canvas-handle': 'A handle', 'canvas-guide': 'A line pulled out of a ruler', 'canvas-halo': 'Round a selection and its handles, so that they read on any picture',
  'duration-press': 'A press', 'duration-fast': 'Hover, a switch, a colour', 'duration-open': 'A menu opens', 'duration-close': 'It closes, in half the time', 'duration-sheet': 'A sheet comes', 'duration-sheet-close': 'It goes', 'duration-page': 'One page for another', 'duration-pulse': 'A skeleton’s breath, one way', 'duration-spin': 'One turn of a spinner',
  'ease-out': 'Everything that moves', 'ease-colour': 'Fills and colours', 'open-scale': 'What opens grows from this', 'close-scale': 'What closes shrinks to this', 'press-scale': 'What is pressed gives to this', motion: '1, or 0 for less motion: multiply your own by it',
  'control-sm': 'A small button', 'control-md': 'A button', 'control-lg': 'A large one', target: 'The least a pointer or a finger is given', row: 'A row in a panel', gap: 'Between controls', edge: 'Inside a panel’s edge', 'tool-gap': 'Between tools', 'touch-only': 'The display of what stands in for hover', 'desk-only': 'The display of what needs hover',
  'z-raised': 'Over its neighbours', 'z-sticky': 'What stays over the page', 'z-modal': 'Menus, popovers, sheets, dialogs, in the order they open', 'z-toast': 'A toast', 'z-tooltip': 'A tooltip, over everything',
  'focus-width': 'Its line', 'focus-gap': 'Its room, where it stands outside an edge', 'focus-ring': 'Inside an edge', 'focus-ring-on-accent': 'On a filled control',
  keyboard: 'The height of a phone’s keyboard while it is up', 'viewport-h': 'The window’s height, less the keyboard', hairline: 'The thinnest line',
  'corner-shape': 'A superellipse, where the browser draws one', 'radius-base': 'Moves every corner of the comfortable density', 'radius-scale': '0.8 where the shape is not drawn', 'radius-round': 'A true circle',
  'icon-grid': 'The size an icon is drawn at', 'icon-stroke': 'Its line',
  'font-label': 'A name, a button, a tab', 'font-number': 'A value that changes in place', 'font-caption': 'What is said about a thing', 'font-title': 'A panel’s title, a sheet’s', 'font-field': 'What is typed', 'font-big': 'The value in hand', 'font-code': 'Code',
  'radius-control': 'A button, a field', 'radius-asset': 'A card, a well', 'weight-name': 'A name in a list of things',
  danger: 'A failure, and what cannot be taken back', warning: 'It will work, but look', success: 'It is done', info: 'Worth knowing', 'scrollbar-least': 'The shortest thumb',
  'font-sans': 'Everything but code', 'font-mono': 'Code', 'width-text': 'The width of a variable font’s letters',
};

const noted = (one: Token, note?: string): Token => {
  const all = [note, besides(one) ?? one.note].filter(Boolean).join('. ');
  return { ...one, ...(all ? { note: all } : {}) };
};

const used = new Set<string>();
/** The tokens a pattern takes, in the order the styles write them; each is shown once. */
function take(pattern: RegExp, as: (name: string) => Token = tokenOf): TokenRow[] {
  const mine = PUBLIC.filter((one) => pattern.test(one.slice('--pu-'.length)) && !used.has(one));
  if (!mine.length) throw new Error(`no token is named like ${pattern} (site/src/foundations.ts)`);
  return mine.map((name) => {
    used.add(name);
    const note = NOTES[name.slice('--pu-'.length)];
    return noted(as(name), note);
  });
}
const table = (how: How, across: Across, rows: readonly TokenRow[], title?: string): TokenBlock => ({ kind: 'tokens', how, heads: HEADS[across], rows, ...(title ? { title } : {}) });
const colours = (title: string, pattern: RegExp): TokenBlock => table('colours', 'theme', take(pattern, inBothThemes), title);

/** An accent and a font of one's own: the page shows these very lines at work, and a test measures them. */
export const YOURS = {
  dark: { '--pu-accent': '#27a077' },
  light: { '--pu-accent': '#0b7a55' },
  both: { '--pu-font-sans': 'Georgia, serif' },
} as const;
const lines = (all: Readonly<Record<string, string>>): string => Object.entries(all).map(([name, value]) => `  ${name}: ${value};\n`).join('');
export const YOURS_CODE = `@import '${PACKAGE}/styles.css';

:root {
${lines({ ...YOURS.light, ...YOURS.both })}}

[data-theme='dark'], .dark {
${lines(YOURS.dark)}}`;

const sheet = readFileSync(`${STYLES_DIR}index.css`, 'utf8');
/** What it names before its own, for a page whose own order comes too late. */
const before = (/^@layer ([^;]+), pop-ui;/m.exec(sheet)?.[1]?.split(', ') ?? []).map((name) => `\`${name}\``);
/** The layers of the cascade as index.css orders them. */
const cascade = /^@layer (pop-ui\.[^;]+);/m.exec(sheet)?.[1]?.split(', ') ?? [];

const EXPLAINED: Readonly<Record<string, string>> = {
  'pop-ui.reset': 'Boxes sized to their border, on POP UI’s own elements alone.',
  'pop-ui.tokens': 'Every variable on these pages.',
  'pop-ui.base': 'Corners, focus, type roles, kinds, icons.',
  'pop-ui.components': 'One sheet for each family of parts.',
};

/** To a tenth, and never more than it is. */
const least = (ink: string): string => (Math.floor(readsLeast(ink) * 10) / 10).toFixed(1);
const readsLeast = (ink: string): number => Math.min(readsAt(ink, '--pu-ground-panel', 'dark'), readsAt(ink, '--pu-ground-panel', 'light'));

function build(): Foundation {
  const inks = take(/^ink-(?:1|2|3|off|inverse)$/, inBothThemes).sort((a, b) => Number(!/\d$/.test(a.name)) - Number(!/\d$/.test(b.name)) || a.name.localeCompare(b.name));
  const kept = {
    grounds: colours('Grounds', /^ground(?:-\w+)?$/),
    inks: table('inks', 'theme', [...inks, ...take(/^ink-rgb$/)], 'Inks'),
    fills: colours('Fills', /^(?:fill-|well|press$)/),
    lines: table('colours', 'theme', take(/^(?:line|line-strong|scrim|shadow-\w+)$/, inBothThemes), 'Lines and depth'),
    accent: colours('The accent: what is chosen', /^(?:accent|on-accent)/),
    key: colours('The key colour: what is keyed in time', /^key(?:-mark|-edge|-soft)?$/),
    status: colours('Status', /^(?:danger|warning|success|info)/),
    kinds: colours('Kinds of things', /^kind-(?:\d|group)$/),
    tint: table('plain', 'one', take(/^kind(?:-tint)?$/)),
    over: colours('On a picture, the same in both themes', /^(?:over|canvas)-/),
    raw: table('palette', 'one', take(/^raw-/), 'The palette the roles are made from'),
  };
  // The family stands in its own row.
  const roles = take(/^font-(?!sans|mono)/, inEachDensity).map((one) => ({ ...one, cells: one.cells.map((cell) => cell.replace(/(\/ [\d.]+) .*/, '$1')) }));
  const curves = take(/^ease-(?:out|colour)$/);
  return {
    address: '/foundations',
    name: 'Foundations',
    lead: 'Every value of the look is a variable. Set one, and every part follows.',
    press: 'Press a name to copy it.',
    sections: [
      {
        id: 'colour', more: { slug: 'colour', name: 'Colour roles' }, title: 'Colour, dark and light',
        says: '`data-theme="dark"` or `"light"` on any element sets what is inside it, and so does Tailwind’s class `dark`. A page that says neither is looked at: on a dark one the parts are dark.',
        blocks: [
          { kind: 'text', text: `One ink at a few strengths, on grounds that rise towards you. On a panel, in either theme and any density, their contrast is never under ${least('--pu-ink-1')} : 1 for \`--pu-ink-1\`, ${least('--pu-ink-2')} : 1 for \`--pu-ink-2\` and ${least('--pu-ink-3')} : 1 for \`--pu-ink-3\`.` },
          kept.grounds, kept.inks, kept.fills, kept.lines, kept.accent, kept.key, kept.status, kept.kinds, kept.tint, kept.over, kept.raw,
          { kind: 'text', text: 'No part reads the palette, and neither should your own styles: read a role, and it is right in both themes.' },
        ],
      },
      {
        id: 'type', more: { slug: 'type', name: 'Type roles' }, title: 'Type',
        says: 'A role for each job a word has. Its size follows the density.',
        blocks: [
          table('type', 'density', roles, 'Roles'),
          { kind: 'text', text: 'For an element of your own there is a class for each role: `pu-type-label`, `pu-type-number`, `pu-type-caption`, `pu-type-title`, `pu-type-field`, `pu-type-big` and `pu-type-code`. Those for numbers have figures of one width, so that nothing shifts as a value changes.' },
          table('sizes', 'density', take(/^type(?:-\w+)?$/, inEachDensity), 'Sizes'),
          table('words', 'one', take(/^weight-/), 'Weights'),
          table('words', 'one', take(/^(?:font-(?:sans|mono)|width-text)$/), 'Families'),
          { kind: 'text', text: 'POP UI ships no font. Until you set one it is the system’s own.' },
        ],
      },
      {
        id: 'space', title: 'Space', says: 'Steps on a grid of 4 px, with 2 and 6 for small things.',
        blocks: [
          table('space', 'one', take(/^(?:space-|hairline$)/)),
          { kind: 'text', text: 'A part is as wide as what holds it. Where that takes its own width from what is in it, as a flex row does and a column that stands in the middle, a part has one of its own; a timeline, a curve and the scenes of a film fill the place there too. The second is that of a timeline or a picture right in the main of a page.' },
          table('plain', 'one', take(/^own-width/)),
        ],
      },
      {
        id: 'corners', more: { slug: 'corners', name: 'Superellipse corners' }, title: 'Corners',
        says: 'A superellipse, not an arc: the curve begins earlier and turns more softly.',
        blocks: [
          table('corners', 'density', take(/^radius-(?!base|scale|round)/, inEachDensity)),
          table('plain', 'one', take(/^(?:corner-shape|radius-)/)),
          { kind: 'text', text: 'A corner inside another takes the outer radius less the room between them.' },
        ],
      },
      {
        id: 'motion', more: { slug: 'motion', name: 'Motion timings' }, title: 'Motion',
        says: 'One curve for what moves and one for colour. Nothing overshoots, and what closes is quicker than what opens.',
        blocks: [
          table('curves', 'one', curves, 'Curves'),
          table('durations', 'motion', take(/^duration-/, withLessMotion), 'Durations'),
          table('plain', 'motion', take(/^(?:open-scale|close-scale|motion)$/, withLessMotion), 'How far'),
          table('plain', 'density', take(/^press-scale$/, inEachDensity)),
          { kind: 'text', text: 'Where a reader’s system asks for less motion the variables change by themselves: every duration is nothing, nothing grows or gives, and a spinner alone still turns, more slowly. A transition of your own that is timed by them follows. What a script of your own moves has to ask `prefers-reduced-motion` itself.' },
        ],
      },
      {
        id: 'icons', more: { slug: 'icons', name: 'Icons' }, title: 'Icons',
        says: `${ICON_NAMES.length} marks an editor needs, on a grid of ${inWords('--pu-icon-grid')} with a line of ${inWords('--pu-icon-stroke')}.`,
        press: 'Press one to copy its import.',
        blocks: [
          { kind: 'shown', what: 'icons', names: ICON_NAMES, text: `Each is a component named after it, from \`${PACKAGE}/icons\`: \`align-left\` is \`AlignLeftIcon\`.` },
          table('sizes', 'density', take(/^icon-(?:sm|md|lg)$/, inEachDensity), 'Sizes'),
          table('plain', 'one', take(/^icon-/)),
          { kind: 'shown', what: 'shapes', names: SHAPE_GLYPHS.map((one) => one.id), text: `And ${SHAPE_GLYPHS.length} shapes in ${SHAPE_GROUPS.length} groups, for a picker of shapes, from the same entry: \`<ShapeGlyph id="${SHAPE_GLYPHS[0]?.id}" />\`.` },
        ],
      },
      {
        id: 'density', more: { slug: 'density', name: 'Density scopes' }, title: 'Density',
        says: '`data-density="compact"`, `"comfortable"` or `"touch"` on any element. No part takes a size.',
        blocks: [
          { kind: 'shown', what: 'densities', names: DENSITIES, text: `The same parts in the three. Compact is a desk’s, comfortable has more room round everything, and touch is a finger’s: a target is ${inWords('--pu-target', 'touch')} and what is typed under it ${inWords('--pu-type-field', 'touch')}. Set none at the root and the pointer chooses: compact, or touch where the first pointer is a finger. One of your own there stands for a finger too.` },
          table('sizes', 'density', take(/^(?:control-\w+|target|row|gap|edge|tool-gap)$/, inEachDensity)),
          table('plain', 'density', take(/^(?:touch|desk)-only$/, inEachDensity)),
        ],
      },
      {
        id: 'layers', title: 'Layers',
        says: 'What stands over what, and which rule wins.',
        blocks: [
          table('stack', 'one', take(/^z-/), 'On the screen'),
          { kind: 'text', text: 'In the cascade POP UI keeps to layers of its own. From the weakest to the strongest:' },
          { kind: 'rows', heads: ['Layer', 'What it holds'], rows: [...cascade.map((name) => ({ name: `\`${name}\``, text: EXPLAINED[name] ?? '' })), { name: 'Your own', text: 'A rule outside a layer wins over all of them, without `!important`.' }] },
          { kind: 'text', text: `${RESETS} With Tailwind 4 it begins so, and nothing else imports either:` },
          { kind: 'code', language: 'css', code: WITH_TAILWIND },
          { kind: 'text', text: KEEP_OPTIONS },
          { kind: 'text', text: OWN_RESET },
          { kind: 'text', text: `Where POP UI’s stylesheet is the first after all, it names ${before.join(', ').replace(/, (?=[^,]*$)/, ' and ')} before \`pop-ui\`, and no other. A layer of another name has to be named in a stylesheet that loads before it.` },
        ],
      },
      {
        id: 'edges', more: { slug: 'cursors', name: 'Cursors' }, title: 'Focus, cursors and edges',
        says: 'What the keyboard, the pointer and the screen’s own edges ask for.',
        blocks: [
          table('colours', 'theme', take(/^focus-ring/, inBothThemes), 'The focus ring'),
          table('plain', 'one', take(/^focus-/)),
          table('cursors', 'one', take(/^cursor-/), 'Cursors: rest the pointer on one'),
          table('plain', 'one', take(/^(?:safe-|keyboard$|viewport-h$)/), 'The screen’s edges, and a phone’s keyboard'),
          table('colours', 'theme', take(/^scrollbar-(?:thumb|lane-hover)/, inBothThemes), 'Scrollbars, on Windows and Linux'),
          table('plain', 'one', take(/^scrollbar-(?:page|panel|compact|lane)/)),
          table('plain', 'density', take(/^scrollbar/, inEachDensity)),
        ],
      },
      {
        id: 'yours', title: 'Your own accent and font',
        says: 'Set the roles after the styles. What is made from them is worked out again.',
        blocks: [
          { kind: 'code', language: 'css', code: YOURS_CODE },
          { kind: 'shown', what: 'yours', names: ['dark', 'light'], text: 'With these lines, in dark and in light:', styles: [{ ...YOURS.both, ...YOURS.dark }, { ...YOURS.both, ...YOURS.light }] },
          {
            kind: 'list',
            items: [
              'Give the accent once for dark and once for light: a colour that reads on black is too bright for paper.',
              'Words never stand on the accent itself but on `--pu-accent-fill`, which is made from it. Check that `--pu-on-accent` reads on it and on `--pu-accent-fill-hover`, at 4.5 : 1 or more.',
              '`--pu-key`, `--pu-key-mark`, `--pu-kind-1` to `--pu-kind-7`, `--pu-radius-base`, `--pu-corner-shape` and `--pu-font-mono` are yours in the same way.',
              'Set them on `:root`, or on an element with `data-theme`, the class `dark` or `data-density` for that element alone. On any other, the role changes and what is made from it does not.',
            ],
          },
        ],
      },
    ],
  };
}

export const FOUNDATIONS = build();

export const TOKENS_NAME = 'The parts’ tokens';
export const TOKENS_LEAD = 'What each part measures itself by. Set one on `:root` for all of its kind, or on an element round one; where a class stands under the name, on that. What every part shares is under Foundations.';

/** Whose a token is, where its first word is not the part's own name. */
const WHOSE: Readonly<Record<string, string>> = { above: 'composer', answerer: 'answerer-chip', choice: 'choice-turn', command: 'command-palette', curves: 'curve-editor', dock: 'editor-shell', edge: 'editor-shell', empty: 'empty-state', field: 'text-field', focuspoint: 'focus', guide: 'canvas-view', jobs: 'job-rows', key: 'key-hint', looks: 'look-editor', loupe: 'use-loupe', on: 'presence', person: 'presence', rail: 'editor-shell', range: 'value-range', ready: 'readiness', readylist: 'readiness', ring: 'readiness', row: 'value-row', rulers: 'canvas-view', scenes: 'scenes-view', selection: 'selection-box', shell: 'editor-shell', textarea: 'text-field', toasts: 'toast', transition: 'transition-lane', turn: 'turn-handle', view: 'canvas-view', workarea: 'markers' };
const ALONE: Readonly<Record<string, string>> = { beforeafter: 'Before and after', checkbox: 'Checkbox' };

export type PartTokens = { name: string; slug?: string; tables: readonly TokenBlock[] };

/** Every token that the first page does not show, by the part it belongs to. */
export function tokensByPart(parts: readonly Part[]): PartTokens[] {
  const slugs = new Map(parts.map((one) => [one.slug.replaceAll('-', ''), one.slug]));
  const out = new Map<string, { name: string; slug?: string; names: string[] }>();
  for (const name of PUBLIC) {
    if (used.has(name)) continue;
    const first = name.slice('--pu-'.length).split('-')[0] ?? '';
    const slug = WHOSE[first] ?? slugs.get(first);
    const title = parts.find((one) => one.slug === slug)?.spec.name ?? ALONE[first];
    if (!title) throw new Error(`${name}: no part is called that; say whose it is (WHOSE, site/src/foundations.ts)`);
    const mine = out.get(title) ?? { name: title, ...(slug ? { slug } : {}), names: [] };
    mine.names.push(name);
    out.set(title, mine);
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })).map(({ names, ...one }) => {
    const all = names.map((name) => noted(tokenOf(name)));
    return { ...one, tables: (['density', 'theme', 'motion', 'one'] as const).flatMap((across) => { const rows = all.filter((token) => token.across === across); return rows.length ? [table(rows.some((token) => token.colour) ? 'colours' : 'plain', across, rows)] : []; }) };
  });
}
