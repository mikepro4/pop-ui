// The stylesheet of a card of steps read as text: its measures in every scope; a true circle round each number, on whole
// pixels beside the first two lines; colour for a step's state and none for something wrong; no hover but the button's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheets, props, selectors, type Block } from '../../scripts/styles/css.ts';
import { PRELUDE, THEMES, blockOf, measure } from '../../scripts/styles/contrast.ts';

const sheets = loadSheets();
const blocks = sheets.find((s) => s.file === 'components/steps-card.css')!.blocks;
const forced = '@media (forced-colors: active)';
const at = (where: string, under?: string): Block[] => blocks.filter((b) => selectors(b.prelude).includes(where) && (under ? b.path.includes(under) : !b.path.some((p) => p.startsWith('@media'))));
const decl = (where: string, prop: string, under?: string): string | undefined => at(where, under).flatMap((b) => b.decls).findLast((d) => d.prop === prop)?.value;
const card = '.pu-stepscard';
const number = '.pu-stepscard__number';

test('its measures: 14 px round it and between its parts, a light of 22%, the next row at 12%, a number’s circle of 22 px and 32 under a finger', () => {
  const root = props(blockOf(sheets, ':root'));
  assert.deepEqual(['--pu-stepscard-pad', '--pu-stepscard-glow', '--pu-stepscard-next'].map((name) => root.get(name)), ['14px', '22%', '12%']);
  assert.deepEqual([decl(card, 'gap'), decl(card, 'padding'), decl(card, 'border-radius')], ['var(--pu-stepscard-pad)', 'var(--pu-stepscard-pad)', 'var(--pu-radius-3xl)']);
  for (const [name, want] of Object.entries({ compact: '22px', comfortable: '22px', touch: '32px' })) assert.equal(props(blockOf(sheets, PRELUDE[name as 'compact'])).get('--pu-stepscard-number'), want, name);
  assert.deepEqual([decl('.pu-stepscard__step', 'min-height'), decl('.pu-stepscard__step', 'padding'), decl('.pu-stepscard__steps', 'gap')], ['40px', '6px 8px', '4px']);
  assert.equal(decl('.pu-stepscard__picture', 'max-height'), '72px');
});

test('a number stands in a true circle, in the middle of the first two lines, on whole pixels at every scope', () => {
  assert.deepEqual([decl(number, 'border-radius'), decl(number, 'corner-shape'), decl(number, 'width'), decl(number, 'height')], ['var(--pu-radius-round)', 'round', 'var(--pu-stepscard-number)', 'var(--pu-stepscard-number)']);
  const px = (map: Map<string, string>, name: string): number => Number.parseFloat(map.get(name)!);
  assert.deepEqual([decl(card, '--pu-stepscard-line'), decl(card, '--pu-stepscard-small')], ['max(18px, var(--pu-type) + 5px)', 'calc(var(--pu-type-sm) + 5px)']);
  for (const name of ['compact', 'comfortable', 'touch'] as const) {
    const map = props(blockOf(sheets, PRELUDE[name]));
    const over = (Math.max(18, px(map, '--pu-type') + 5) + px(map, '--pu-type-sm') + 5 - px(map, '--pu-stepscard-number')) / 2;
    assert.ok(Number.isInteger(over) && over > 0, `${name}: ${over}`);
    const round = (px(map, '--pu-stepscard-number') - (px(map, '--pu-type-sm') + 1)) / 2;
    assert.ok(Number.isInteger(round), `${name}: the figure in its circle, ${round}`);
  }
  assert.match(decl(number, 'font') ?? '', /\/ calc\(var\(--pu-type-sm\) \+ 1px\)/);
});

test('colour says a step’s state and nothing else: what went well, the accent, a grey; never one for something wrong', () => {
  assert.equal(decl(card, '--pu-stepscard-light'), 'var(--pu-accent)');
  assert.equal(decl(`${card}[data-done]`, '--pu-stepscard-light'), 'var(--pu-success)');
  assert.deepEqual([decl(`[data-state="done"] > ${number}`, 'color'), decl(`[data-state="done"] > ${number}`, 'background')], ['var(--pu-success)', 'var(--pu-success-soft)']);
  assert.deepEqual([decl(`[data-state="next"] > ${number}`, 'color'), decl(`[data-state="next"] > ${number}`, 'background')], ['var(--pu-on-accent)', 'var(--pu-accent-fill)']);
  assert.deepEqual([decl(number, 'color'), decl(number, 'background')], ['var(--pu-ink-3)', 'var(--pu-fill-2)']);
  assert.equal(decl('.pu-stepscard__step[data-state="next"]', 'background'), 'color-mix(in srgb, var(--pu-accent) var(--pu-stepscard-next), transparent)');
  for (const block of blocks) for (const { prop, value } of block.decls) assert.ok(!/--pu-(danger|warning)/.test(value), `${block.prelude} ${prop}`);
});

test('a finished step is read on its green in both themes: the pair it is drawn in is in the table of contrasts, on the card’s ground', () => {
  assert.match(decl(card, 'background') ?? '', /var\(--pu-ground-raised\)$/);
  const pairs = measure(sheets).filter((k) => k.ink === '--pu-success' && k.on === '--pu-success-soft over --pu-ground-raised');
  assert.deepEqual([...new Set(pairs.map((k) => k.theme))], [...THEMES]);
  for (const k of pairs) assert.ok(k.need === 4.5 && k.ratio >= 4.5, `${k.theme} ${k.scope}: ${k.ratio.toFixed(2)}`);
});

test('a step takes no hover: only its button does; its words keep the row’s width over the button, and a long word on it is cut', () => {
  assert.deepEqual(blocks.filter((b) => /:(hover|active)/.test(b.prelude)).map((b) => b.prelude), []);
  assert.deepEqual([decl('.pu-stepscard__step', 'grid-template-columns'), decl('.pu-stepscard__action', 'grid-column')], ['var(--pu-stepscard-number) minmax(0, 1fr)', '2']);
  assert.deepEqual([decl('.pu-stepscard__action', 'max-width'), decl('.pu-stepscard__action > .pu-button__word', 'text-overflow')], ['100%', 'ellipsis']);
  assert.equal(decl(card, 'overflow-wrap'), 'anywhere');
  assert.deepEqual(at(`${card} [dir="auto"]`).flatMap((b) => b.decls).map((d) => d.value), ['-webkit-match-parent', 'match-parent']);
});

test('with the keyboard on it the card shows the ring that everything shows', () => {
  assert.equal(decl(`${card}:focus-visible`, 'box-shadow'), 'var(--pu-focus-ring)');
});

test('a step’s place among them is heard, not seen, and never out of reach of a reader', () => {
  const said = '.pu-stepscard__said';
  assert.deepEqual([decl(said, 'position'), decl(said, 'clip-path'), decl(said, 'display'), decl(said, 'visibility')], ['absolute', 'inset(50%)', undefined, undefined]);
});

test('in a contrast theme the card and every circle have an edge, and the next step’s stands out', () => {
  assert.deepEqual([decl(card, 'border', forced), decl(number, 'border', forced)], ['1px solid CanvasText', '1px solid CanvasText']);
  assert.deepEqual([decl(`[data-state="next"] > ${number}`, 'background', forced), decl(`[data-state="next"] > ${number}`, 'color', forced)], ['Highlight', 'HighlightText']);
});
