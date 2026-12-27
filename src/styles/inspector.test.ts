// The stylesheets of the inspector, the skeleton and the key hint, read as text: the names' column by the inspector's own
// width and never the window's; tabs 2 px apart at a desk and the scope's own room under a finger; what holds a long
// press selects no text; a skeleton as tall as what it stands for; one spelling of a key shown, none under a finger.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheets, props, selectors, type Block } from '../../scripts/styles/css.ts';
import { PRELUDE, blockOf } from '../../scripts/styles/contrast.ts';

const sheets = loadSheets();
const of = (file: string): Block[] => sheets.find((s) => s.file === `components/${file}.css`)!.blocks;
/** What `where` (nested rules joined by their `&`) declares of `prop`, outside every media query or inside `under`. */
const decl = (file: string, where: string, prop: string, under?: string): string | undefined =>
  of(file)
    .filter((b) => {
      const chain = b.path.filter((p) => !p.startsWith('@'));
      const full = chain.slice(1).reduce((all, p) => all.flatMap((a) => selectors(p).map((s) => s.replaceAll('&', a))), selectors(chain[0] ?? ''));
      return full.includes(where) && (under ? b.path.some((p) => p.includes(under)) : !b.path.some((p) => /^@(media|container)/.test(p)));
    })
    .flatMap((b) => b.decls)
    .findLast((d) => d.prop === prop)?.value;

test('the names’ column: 64 px under 252 px of the inspector’s own width, the row’s own up to 319, the wide one from 320', () => {
  assert.equal(decl('inspector', '.pu-inspector', 'container'), 'pu-inspector / inline-size');
  assert.equal(decl('inspector', '.pu-inspector__view', '--pu-row-name', '(width < 252px)'), 'var(--pu-inspector-name-least)');
  assert.equal(decl('inspector', '.pu-inspector__view', '--pu-row-name', '(width >= 320px)'), 'var(--pu-row-name-wide)');
  const raw = props(blockOf(sheets, PRELUDE.raw));
  assert.equal(raw.get('--pu-inspector-name-least'), '64px');
  assert.equal(raw.get('--pu-row-name'), '76px');
  assert.equal(raw.get('--pu-row-name-wide'), '96px');
  // The container's box is what is measured: no padding on it, and in a contrast theme its edge is no border.
  assert.equal(decl('inspector', '.pu-inspector', 'padding'), undefined);
  assert.equal(decl('inspector', '.pu-inspector', 'border', 'forced-colors'), '0');
  // Every query of its layout is of its own container.
  for (const b of of('inspector')) for (const p of b.path) if (p.startsWith('@media')) assert.match(p, /pointer: coarse|forced-colors/);
});

test('docked at a side the names’ column is that of the width it has open, by the same two steps, however far its box has folded', () => {
  const docked = '.pu-dock[data-direction="row"][data-side] > .pu-dock__body > .pu-inspector';
  assert.equal(decl('inspector', `${docked} .pu-inspector__view`, '--pu-row-name'), 'var(--pu-inspector-name)');
  const raw = props(blockOf(sheets, PRELUDE.raw));
  /** What the sum comes to, in px, in a dock that is so wide open. */
  const column = (open: number): number => {
    const sum = decl('inspector', docked, '--pu-inspector-name')!.replace(/var\((--[\w-]+)\)/g, (_, name: string) => (name === '--pu-dock-open' ? String(open) : raw.get(name)!)).replaceAll('px', '');
    return new Function('max', 'min', 'clamp', `return ${sum}`)(Math.max, Math.min, (least: number, n: number, most: number) => Math.max(least, Math.min(n, most))) as number;
  };
  assert.deepEqual([200, 251.9, 252, 264, 319.9, 320, 400].map(column), [64, 64, 76, 76, 76, 96, 96]);
});

test('a found name is not cut: the results’ names share a column as wide as the longest, up to 62% of the row and never under the row’s own', () => {
  const rows = '.pu-inspector__rows:where(:has(> .pu-value-row))';
  assert.match(decl('inspector', rows, 'grid-template-columns') ?? '', /^fit-content\(calc\(62% \+/);
  assert.equal(decl('inspector', '.pu-inspector__rows > .pu-value-row', 'grid-template-columns'), 'subgrid');
  const own = ':where(.pu-inspector__rows .pu-value-row:not([data-dial])) > .pu-value-row__grid';
  assert.equal(decl('inspector', own, 'grid-template-columns'), 'fit-content(62cqi) minmax(0, 1fr) var(--pu-row-key)');
  assert.equal(decl('inspector', ':where(.pu-inspector__rows .pu-value-row:not([data-dial]) > .pu-value-row__grid) > .pu-value-row__head', 'min-width'), 'var(--pu-row-name)');
});

test('what was looked for is marked in a name by ink alone: ink 1 in ink 3, with no fill', () => {
  assert.equal(decl('value-row', '.pu-value-row .pu-value-row__name[data-found]', 'color'), 'var(--pu-ink-3)');
  assert.equal(decl('value-row', '.pu-value-row__found', 'color'), 'var(--pu-ink-1)');
  for (const prop of ['background', 'box-shadow', 'padding', 'border-radius']) assert.equal(decl('value-row', '.pu-value-row__found', prop), undefined);
});

test('its tabs are 2 px apart, and the touch scope’s own room still wins', () => {
  // No heavier than .pu-tabs, whose touch rule is (0,2,0).
  assert.equal(decl('inspector', ':where(.pu-inspector) .pu-tabs', 'gap'), '2px');
  assert.equal(decl('tabs', '[data-density="touch"] .pu-tabs', 'gap'), '8px');
});

test('the subject’s name and what it is have each its role on itself, so that no page’s own look for a heading reaches them', () => {
  assert.equal(decl('inspector', '.pu-inspector__word', 'font'), 'var(--pu-weight-title) var(--pu-type) / 1.35 var(--pu-font-sans)');
  assert.equal(decl('inspector', '.pu-inspector__what', 'font'), 'var(--pu-weight-body) var(--pu-type-sm) / 1.35 var(--pu-font-sans)');
});

test('the subject’s line holds a long press: no selection, no callout; what is under the head keeps to the sheet’s top', () => {
  assert.equal(decl('inspector', '.pu-inspector__subject', 'user-select'), 'none');
  assert.equal(decl('inspector', '.pu-inspector__subject', '-webkit-touch-callout'), 'none');
  assert.equal(decl('panel', '.pu-panel__under[data-in-sheet]', 'position'), 'sticky');
  assert.equal(decl('panel', '.pu-panel__under[data-in-sheet]', 'top'), '-8px', 'over the sheet’s own 8 px, where a row would show');
});

test('the reason of a failure is whole wherever it stands: it wraps, and the buttons go under it when there is no room beside', () => {
  assert.equal(decl('inspector', '.pu-inspector__status[data-failed]', 'flex-wrap'), 'wrap');
  assert.equal(decl('inspector', '.pu-inspector__why > .pu-inspector__words', 'white-space'), 'normal');
  assert.equal(decl('inspector', '.pu-inspector__why > .pu-inspector__words', 'overflow'), 'visible');
});

test('a skeleton is as tall as what it stands for, by the scope’s own measures, and as far apart', () => {
  const row = (kind: string) => `.pu-skeleton-rows[data-row="${kind}"] > .pu-skeleton-row`;
  assert.equal(decl('skeleton', '.pu-skeleton-shape[data-shape="control"]', 'height'), 'var(--pu-value-height)');
  assert.equal(decl('skeleton', row('value'), 'height'), 'var(--pu-row)');
  assert.equal(decl('skeleton', row('value'), 'grid-template-columns'), 'var(--pu-row-name) minmax(0, 1fr) var(--pu-row-key)');
  assert.equal(decl('skeleton', row('layer'), 'height'), 'var(--pu-layerrow-h)');
  assert.equal(decl('skeleton', row('layer'), 'border-width'), 'var(--pu-hairline) 0 0');
  assert.equal(decl('skeleton', row('layer'), 'border-radius'), '0');
  assert.equal(decl('skeleton', row('menu'), 'height'), 'var(--pu-menu-row)');
  // Values stand 4 px apart by themselves, 8 in a section (its own 4 and theirs).
  assert.equal(decl('skeleton', '.pu-skeleton-rows[data-row="value"]', 'gap'), '4px');
  assert.equal(decl('skeleton', '.pu-section__rows > .pu-skeleton-rows[data-row="value"]', 'gap'), '8px');
  assert.equal(props(blockOf(sheets, PRELUDE.raw)).get('--pu-skeleton-dim'), '0.45');
});

test('the spinner’s ring lies inside its box, its light a gradient to the full colour over three quarters', () => {
  assert.equal(decl('parts', '.pu-spinner::before', 'inset'), '0');
  assert.match(decl('parts', '.pu-spinner::before', 'background') ?? '', /^conic-gradient\(transparent, currentColor var\(--pu-spinner-sweep\), transparent 0\)/);
  assert.match(decl('parts', '.pu-spinner::before', 'animation') ?? '', /var\(--pu-duration-spin\) linear infinite/);
  assert.equal(decl('parts', '.pu-spinner[data-size="lg"]', '--pu-spinner-ring'), '2px');
});

test('a key hint: the Mac’s spelling unless <html> names another system; none under a finger unless asked; a tile of the scope’s size', () => {
  const others = ':root[data-os]:not([data-os="mac"], [data-os="ios"])';
  assert.equal(decl('key-hint', '.pu-keyhint .pu-keyhint__keys[data-for="other"]', 'display'), 'none');
  assert.equal(decl('key-hint', `${others} .pu-keyhint .pu-keyhint__keys[data-for="mac"]`, 'display'), 'none');
  assert.equal(decl('key-hint', `${others} .pu-keyhint .pu-keyhint__keys[data-for="other"]`, 'display'), 'var(--pu-desk-only)');
  assert.equal(decl('key-hint', '.pu-keyhint__keys', 'display'), 'var(--pu-desk-only)');
  const linux = ':root:is([data-os="linux"], [data-os="android"], [data-os="chromeos"]) .pu-keyhint[data-linux]';
  assert.equal(decl('key-hint', `${linux} .pu-keyhint__keys[data-for="linux"]`, 'display'), 'var(--pu-desk-only)');
  assert.equal(decl('key-hint', `${linux} .pu-keyhint__keys[data-for="other"]:not([data-for="linux"])`, 'display'), 'none');
  assert.equal(decl('key-hint', '.pu-keyhint .pu-keyhint__keys[data-for="linux"]', 'display'), 'none');
  assert.equal(decl('key-hint', '.pu-keyhint[data-on-touch] .pu-keyhint__keys', 'display'), 'block');
  for (const [scope, tile, type] of [['compact', '15px', '10px'], ['comfortable', '18px', '11px'], ['touch', '18px', '11px']] as const) {
    const map = props(blockOf(sheets, PRELUDE[scope]));
    assert.deepEqual([map.get('--pu-key-tile'), map.get('--pu-key-tile-type')], [tile, type], scope);
  }
});

test('in a contrast theme the chosen tab’s word keeps its colour: no plate of the ground is laid under it', () => {
  assert.equal(decl('tabs', '.pu-tabs__tab[data-chosen]', 'forced-color-adjust', 'forced-colors'), 'none');
});

test('a rail’s flyout is as wide inside as the panel at rest, and is measured as the panel is', () => {
  assert.equal(decl('inspector', '.pu-inspectorrail__fly', 'inline-size'), decl('inspector', '.pu-inspector', 'contain-intrinsic-inline-size'));
  assert.equal(decl('inspector', '.pu-inspectorrail__fly', 'container'), 'pu-inspector / inline-size');
});

test('beside a long name what it is stands whole, and the name gives way in its middle; neither is cut while there is room', () => {
  // Both long, two fifths and three; else each as long as it is, and what one leaves is the other's, also where a page hides one.
  assert.deepEqual(['word', 'what'].map((one) => decl('inspector', `.pu-inspector__${one}`, 'flex')), ['1 1 40%', '1 1 60%']);
  for (const one of ['word', 'what']) assert.deepEqual(['min-width', 'max-width'].map((prop) => decl('inspector', `.pu-inspector__${one}`, prop)), ['0', 'max-content'], one);
  assert.equal(decl('cut-name', '.pu-cut__tail', 'flex'), '0 1 auto');
  assert.equal(decl('cut-name', '.pu-cut__head:has(+ .pu-cut__tail)', 'flex-shrink'), '10000', 'the end gives way only after the start');
  assert.equal(decl('cut-name', '.pu-cut__head', 'text-overflow'), 'ellipsis');
  // A half with nothing round it to give it a line of its own would stand in no line that gives way.
  for (const [file, where] of [['inspector', '.pu-inspector__word'], ['timeline', '.pu-timeline__title']] as const) assert.equal(decl(file, where, 'display'), 'flex');
  // A Hebrew name in the timeline, whose first letter is at its right, stands at the row's start all the same.
  assert.equal(decl('timeline', '.pu-timeline__name:dir(ltr) > .pu-timeline__title:dir(rtl)', 'justify-content'), 'flex-end');
});

test('the title of what floats is in its surface’s ink: what the page gives its headings is not its own', () => {
  for (const [file, title] of [['dialog', 'dialog__title'], ['sheet', 'sheet__title'], ['popover', 'popover__title'], ['keys-sheet', 'keyssheet__title'], ['inspector', 'inspector__name']] as const) assert.equal(decl(file, `.pu-${title}`, 'color'), 'inherit', title);
});

test('a card’s badge is no smaller than 10.5 px, whatever the scope', () => {
  assert.match(decl('card', '.pu-card__badge', 'font') ?? '', /^500 10\.5px /);
});
