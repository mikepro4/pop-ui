// The stylesheet of who answers read as text: one box for the sign of every state, so that the name never moves; all the
// room there is for its words, of which the name has its own first; no narrower than its sign and its chevron; true
// circles; still under less motion; every state told apart in a contrast theme.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheets, props, selectors, type Block } from '../../scripts/styles/css.ts';
import { PRELUDE, blockOf } from '../../scripts/styles/contrast.ts';

const sheets = loadSheets();
const blocks = sheets.find((s) => s.file === 'components/answerer-chip.css')!.blocks;
const forced = '@media (forced-colors: active)';
const less = '@media (prefers-reduced-motion: reduce)';
const at = (where: string, under?: string): Block[] => blocks.filter((b) => selectors(b.prelude).includes(where) && (under ? b.path.includes(under) : !b.path.some((p) => p.startsWith('@media'))));
const decl = (where: string, prop: string, under?: string): string | undefined => at(where, under).flatMap((b) => b.decls).findLast((d) => d.prop === prop)?.value;
const chip = '.pu-answerer';
const sign = '.pu-answerer__sign';
const dot = '.pu-answerer__sign:empty::before';
const columns = (): string[] => decl(chip, 'grid-template-columns')!.match(/(?:[^\s(]|\((?:[^()]|\([^()]*\))*\))+/g)!;

test('its measures: a dot of 6 in a box of 9, and the scope’s room round them', () => {
  const root = props(blockOf(sheets, ':root'));
  assert.deepEqual(['--pu-answerer-ring', '--pu-answerer-dot'].map((name) => root.get(name)), ['9px', '6px']);
  const want = { compact: ['7px 8px', '24px', '20px'], comfortable: ['10px 11px', '32px', '32px'], touch: ['13px 14px', '36px', '44px'] } as const;
  for (const [name, values] of Object.entries(want)) {
    const map = props(blockOf(sheets, PRELUDE[name as keyof typeof want]));
    assert.deepEqual(['--pu-answerer-pad', '--pu-control-sm', '--pu-target'].map((n) => map.get(n)), [...values], name);
  }
  assert.deepEqual([decl(chip, 'height'), decl(chip, 'padding-inline')], ['max(var(--pu-control-sm), var(--pu-target))', 'var(--pu-answerer-pad)']);
  assert.deepEqual([decl(chip, 'border-radius'), decl(chip, 'corner-shape')], ['calc(max(var(--pu-control-sm), var(--pu-target)) / 2)', 'round'], 'a full pill');
});

test('the sign of every state stands in one box, which no state changes: the name after it begins at one place', () => {
  assert.equal(columns()[0], 'calc(var(--pu-answerer-ring) + 6px)');
  assert.deepEqual([decl(sign, 'width'), decl(sign, 'height')], ['var(--pu-answerer-ring)', 'var(--pu-answerer-ring)']);
  const moves = /^(display|grid.*|gap|column-gap|justify.*|width|min-width|height|margin.*|padding.*|border|border-width|font.*|letter-spacing|position|inset.*|left|right|translate|transform)$/;
  for (const block of blocks.filter((b) => b.prelude.includes('data-state') || b.prelude.includes(':hover') || b.prelude.includes('aria-expanded'))) {
    const found = block.decls.filter((d) => moves.test(d.prop)).map((d) => d.prop);
    assert.deepEqual(found, [], block.prelude);
  }
  assert.deepEqual([decl(`${sign} > .pu-spinner`, 'width'), decl(`${sign} > .pu-spinner`, 'height')], ['100%', '100%'], 'the ring is the box, not round it');
});

test('a name read the other way than the page is as far from its sign: nothing on it is laid by its own direction', () => {
  assert.deepEqual(at('.pu-answerer__name').flatMap((b) => b.decls).filter((d) => /inline|left|right|text-align/.test(d.prop)).map((d) => d.prop), []);
});

test('a dot is a true circle in the middle of its box; hollow where nothing answers, in ink 3', () => {
  assert.deepEqual([decl(dot, 'width'), decl(dot, 'height'), decl(dot, 'border-radius'), decl(dot, 'corner-shape')], ['var(--pu-answerer-dot)', 'var(--pu-answerer-dot)', 'var(--pu-radius-round)', 'round']);
  assert.equal(decl(sign, 'place-items'), 'center');
  assert.equal(decl(dot, 'background'), 'var(--pu-success)');
  assert.equal(decl(`${chip}:is([data-state="connecting"], [data-state="update"]) > ${sign}::before`, 'background'), 'var(--pu-warning)');
  const hollow = `${chip}:is([data-state="not-connected"], [data-state="offline"]) > ${sign}::before`;
  assert.deepEqual([decl(hollow, 'background'), decl(hollow, 'box-shadow')], ['none', 'inset 0 0 0 var(--pu-icon-stroke) var(--pu-ink-3)']);
});

test('it is as wide as its words in every state, where there is room; the name has its own before what follows it has any, and both can be cut to nothing', () => {
  assert.deepEqual(columns().slice(1), ['minmax(0, auto)', 'minmax(0, 1fr)', 'auto']);
  for (const words of ['.pu-answerer__name', '.pu-answerer__after']) assert.deepEqual(['min-width', 'overflow', 'text-overflow', 'max-width'].map((prop) => decl(words, prop)), ['0', 'hidden', 'ellipsis', undefined], words);
  const wide = blocks.flatMap((b) => b.decls.filter((d) => /^(min-|max-)?(width|inline-size)$/.test(d.prop)).map((d) => [b.prelude, d.prop, d.value].join(' '))).filter((one) => /^\.pu-answerer(?!__)/.test(one) && !one.includes('__'));
  assert.deepEqual(wide, [`${chip} min-width min-content`, `${chip} max-width 100%`]);
  assert.equal(decl('.pu-answerer__opens', 'grid-column'), '4', 'with nothing after the name, its chevron is still the last');
});

test('only one that opens something answers the pointer; open, it keeps the hover’s fill', () => {
  const hover = `${chip}:is([aria-haspopup]:hover, [aria-expanded="true"])`;
  assert.deepEqual([decl(hover, 'background'), decl(hover, 'color')], ['var(--pu-well-hover)', 'var(--pu-ink-1)']);
  assert.equal(decl(`${chip}[aria-haspopup]:active`, 'scale'), 'var(--pu-press-scale)');
  assert.equal(blocks.filter((b) => /:(hover|active)/.test(b.prelude) && !b.prelude.includes('[aria-haspopup]')).length, 0);
});

test('under less motion the ring stands still, and the breathing dot by the token’s own length', () => {
  assert.equal(decl(`${sign} > .pu-spinner::before`, 'animation', less), 'none');
  assert.match(decl(`${chip}[data-state="connecting"] > ${sign}::before`, 'animation') ?? '', /^pu-breathe var\(--pu-duration-pulse\)/);
});

test('in a contrast theme the chip has an edge, a dot the theme’s ink, and a hollow one is still hollow', () => {
  assert.equal(decl(chip, 'border', forced), '1px solid ButtonText');
  const any = `${chip} > ${dot}`;
  assert.deepEqual([decl(any, 'background', forced), decl(any, 'forced-color-adjust', forced)], ['ButtonText', 'none']);
  assert.equal(decl('.pu-answerer__opens', 'color', forced), 'ButtonText', 'an icon with a colour of its own would keep it');
  const hollow = `${chip}:is([data-state="not-connected"], [data-state="offline"]) > ${sign}::before`;
  assert.deepEqual([decl(hollow, 'background', forced), decl(hollow, 'box-shadow', forced)], ['none', 'inset 0 0 0 var(--pu-icon-stroke) ButtonText']);
});
