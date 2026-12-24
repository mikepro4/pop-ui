// The round button's stylesheet read as text: a true circle; what tells its state inside its box, with its ring as far
// from the edge all round; the same box in every state; a shadow and no line of light; told apart in a contrast theme.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheets, props, selectors, type Block } from '../../scripts/styles/css.ts';
import { contrast } from '../../scripts/styles/colour.ts';
import { arithmetic, blockOf, colourOf, context, PRELUDE, resolve } from '../../scripts/styles/contrast.ts';

const sheets = loadSheets();
const blocks = sheets.find((s) => s.file === 'components/chat-button.css')!.blocks;
const forced = '@media (forced-colors: active)';
const at = (where: string, under?: string): Block[] => blocks.filter((b) => selectors(b.prelude).includes(where) && (under ? b.path.includes(under) : !b.path.some((p) => p.startsWith('@media'))));
const decl = (where: string, prop: string, under?: string): string | undefined => at(where, under).flatMap((b) => b.decls).findLast((d) => d.prop === prop)?.value;
const button = '.pu-chatbutton';
const ring = '.pu-chatbutton > .pu-spinner';
const dot = '.pu-chatbutton__dot';
const root = context(sheets, 'dark', 'compact');
const px = (token: string): number => Number.parseFloat(root.get(token) ?? 'NaN');

test('it is a true circle, 40 px across at a desk, 48 where a scope is roomier, 56 under a finger', () => {
  assert.deepEqual([decl(button, 'width'), decl(button, 'height')], ['var(--pu-chatbutton-size)', 'var(--pu-chatbutton-size)']);
  assert.deepEqual([decl(button, 'border-radius'), decl(button, 'corner-shape'), decl(button, 'box-sizing')], ['var(--pu-radius-round)', 'round', 'border-box']);
  assert.equal(root.get('--pu-radius-round'), '50%');
  for (const [name, size] of [['compact', '40px'], ['comfortable', '48px'], ['touch', '56px']] as const) assert.equal(props(blockOf(sheets, PRELUDE[name])).get('--pu-chatbutton-size'), size, name);
});

test('the ring of work is a whole one of 1.5 px in the accent, as far from the edge all round', () => {
  assert.deepEqual([decl(ring, 'position'), decl(ring, 'inset'), decl(ring, 'width'), decl(ring, 'height')], ['absolute', 'var(--pu-chatbutton-ring-inset)', 'auto', 'auto']);
  assert.deepEqual([px('--pu-chatbutton-ring-inset'), decl(ring, '--pu-spinner-ring'), decl(ring, 'color')], [4, '1.5px', 'var(--pu-accent)']);
});

test('the dot is a true circle of 9 px in the button’s box, parted from its icon by 2 px of its own ground', () => {
  assert.deepEqual([decl(dot, 'width'), decl(dot, 'height'), decl(dot, 'border-radius'), decl(dot, 'corner-shape')], ['var(--pu-chatbutton-dot)', 'var(--pu-chatbutton-dot)', 'var(--pu-radius-round)', 'round']);
  assert.equal(px('--pu-chatbutton-dot'), 9);
  assert.equal(decl(dot, 'box-shadow'), '0 0 0 2px var(--pu-chatbutton-ground)');
  assert.deepEqual([decl(dot, 'inset-block-start'), decl(dot, 'inset-inline-end')], ['var(--pu-chatbutton-dot-in)', 'var(--pu-chatbutton-dot-in)']);
  const near = (size: number): number => arithmetic(resolve(new Map([['--pu-chatbutton-size', `${size}px`]]), decl(dot, '--pu-chatbutton-dot-in')!).replaceAll('px', '').replaceAll('calc', ''));
  assert.deepEqual([40, 48, 56].map(near), [2, 3, 4]);
  // So its middle is on the circle's own line at every size.
  for (const size of [40, 48, 56]) assert.ok(Math.abs(size / 2 - Math.SQRT2 * (size / 2 - near(size) - 4.5)) < 1, String(size));
});

test('nothing that tells its state, or that a pointer does to it, gives it another box', () => {
  assert.deepEqual([decl(ring, 'position'), decl(dot, 'position')], ['absolute', 'absolute']);
  const moves = /^(display|width|height|min-.*|max-.*|margin.*|padding.*|border|border-width|inset.*|top|right|bottom|left|translate|transform)$/;
  for (const b of blocks.filter((one) => /data-state|:hover|:active|:focus/.test(one.prelude))) assert.deepEqual(b.decls.filter((d) => moves.test(d.prop)).map((d) => d.prop), [], b.prelude);
  assert.equal(decl(`${button}:active`, 'scale'), 'var(--pu-press-scale)');
});

test('it is lifted by a shadow alone, soft on a light page: a line of light round a dark circle is a second circle', () => {
  for (const theme of ['dark', 'light'] as const) {
    const layers = context(sheets, theme, 'compact').get('--pu-chatbutton-shadow')!.split(/,\s*(?![^(]*\))/);
    for (const layer of layers) assert.match(layer.trim(), /^0 \d+px [1-9]\d*px rgb/, `${theme}: ${layer} is blurred and spreads nowhere`);
    if (theme === 'light') for (const m of layers.join().matchAll(/\/ ([\d.]+)\)/g)) assert.ok(Number(m[1]) <= 0.12, m[0]);
  }
  assert.equal(decl(`${button}:focus-visible`, 'box-shadow'), 'var(--pu-focus-ring), var(--pu-chatbutton-shadow)', 'and with the keyboard on it the ring is inside');
});

test('its ground is its own: seen on every ground it stands on, and what is on it is seen too, in both themes, at rest and under a pointer', () => {
  for (const [theme, least] of [['dark', 1.5], ['light', 1.1]] as const)
    for (const where of [button, `${button}:hover`]) {
      const map = new Map([...context(sheets, theme, 'compact'), ['--own', decl(where, '--pu-chatbutton-ground')!]]);
      const own = colourOf(map, '--own');
      for (const ground of ['--pu-ground', '--pu-ground-panel', '--pu-ground-sheet']) assert.ok(contrast(own, colourOf(map, ground)) >= least, `${theme} ${where} on ${ground}: ${contrast(own, colourOf(map, ground)).toFixed(2)}`);
      assert.ok(contrast(colourOf(map, '--pu-ink-1'), own) >= 7, `${theme}: the icon`);
      assert.ok(contrast(colourOf(map, '--pu-accent'), own) >= 3, `${theme} ${where}: the ring and the dot, ${contrast(colourOf(map, '--pu-accent'), own).toFixed(2)}`);
    }
});

test('in a contrast theme it has a border, and its dot is there to be seen', () => {
  assert.deepEqual([decl(button, 'border', forced), decl(`${button}:focus-visible`, 'outline', forced), decl(dot, 'background-color', forced)], ['1px solid ButtonText', '2px solid Highlight', 'Highlight']);
});
