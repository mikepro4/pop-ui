// The stylesheet of a row of next steps read as text: it has no room of its own beside its pills; every scope's measures,
// 44 px and 8 apart under a finger; pills cut and never wrapped at a desk, whole in a row that scrolls under a finger and
// fades where there is more of it; an indicator for every state in a contrast theme.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheets, props, selectors, type Block } from '../../scripts/styles/css.ts';
import { PRELUDE, blockOf } from '../../scripts/styles/contrast.ts';

const sheets = loadSheets();
const blocks = sheets.find((s) => s.file === 'components/suggestions.css')!.blocks;
const forced = '@media (forced-colors: active)';
const at = (where: string, under?: string): Block[] => blocks.filter((b) => selectors(b.prelude).includes(where) && (under ? b.path.includes(under) : !b.path.some((p) => p.startsWith('@media') || p.startsWith('@keyframes'))));
const decl = (where: string, prop: string, under?: string): string | undefined => at(where, under).flatMap((b) => b.decls).findLast((d) => d.prop === prop)?.value;
const row = '.pu-suggestions';
const chip = '.pu-suggestions__chip';

test('the row stands in the flow and takes no more than its pills and 2 px over them: it never lies on what is under it', () => {
  assert.equal(decl(row, 'position'), 'relative');
  assert.equal(decl(row, 'padding-block-start'), '2px');
  for (const prop of ['margin', 'margin-block', 'margin-bottom', 'padding', 'padding-block-end', 'min-height', 'height', 'top', 'bottom', 'inset']) assert.equal(decl(row, prop), undefined, prop);
});

test('every scope sets the room between two pills and in one; a pill is the scope’s small control, and never less than a finger’s target', () => {
  const want = { compact: ['4px', '9px', '24px', '20px'], comfortable: ['4px', '12px', '32px', '32px'], touch: ['8px', '16px', '36px', '44px'] } as const;
  for (const [name, values] of Object.entries(want)) {
    const map = props(blockOf(sheets, PRELUDE[name as keyof typeof want]));
    assert.deepEqual(['--pu-suggestions-gap', '--pu-suggestions-pad', '--pu-control-sm', '--pu-target'].map((n) => map.get(n)), [...values], name);
  }
  assert.equal(decl(row, 'gap'), 'var(--pu-suggestions-gap)');
  assert.deepEqual([decl(chip, 'height'), decl(chip, 'padding')], ['max(var(--pu-control-sm), var(--pu-target))', '0 var(--pu-suggestions-pad)']);
  assert.deepEqual([decl(chip, 'border-radius'), decl(chip, 'corner-shape')], ['calc(max(var(--pu-control-sm), var(--pu-target)) / 2)', 'round'], 'a full pill');
});

test('at a desk the pills take the rows they need, and one wider than a row ends in dots; under a finger the row scrolls and no pill is cut', () => {
  assert.deepEqual([decl(row, 'flex-wrap'), decl(chip, 'max-width'), decl(chip, 'white-space'), decl('.pu-suggestions__words', 'text-overflow')], ['wrap', '100%', 'nowrap', 'ellipsis']);
  const scrolls = `${row}[data-scroll]`;
  assert.deepEqual([decl(scrolls, 'flex-wrap'), decl(scrolls, 'overflow'), decl(`${scrolls} > ${chip}`, 'max-width')], ['nowrap', 'auto hidden', 'none']);
  assert.deepEqual([decl('.pu-suggestions-place', 'grid-template-columns'), decl('.pu-suggestions-place', 'min-inline-size')], ['minmax(0, 1fr)', '0'], 'and its pills, however many, make nothing it stands in any wider');
});

test('the row fades where there is more of it: at its end until it is there, at its start once it has left it, whichever way it reads', () => {
  const [before, after] = ['--pu-suggestions-before', '--pu-suggestions-after'];
  const over = `${row}[data-over]`;
  assert.deepEqual([decl(over, before), decl(over, after)], ['0px', 'var(--pu-suggestions-fade)']);
  assert.equal(decl(`${row}[data-begun]`, before), 'var(--pu-suggestions-fade)');
  assert.equal(decl(`${row}[data-end]`, after), '0px');
  assert.match(decl(over, 'mask-image') ?? '', /to right/);
  assert.match(decl(`${over}:dir(rtl)`, 'mask-image') ?? '', /to left/);
});

test('one that has been sent and still stands there takes no hover and does not give; one that was refused takes no press as it goes', () => {
  assert.ok(at(`${chip}:is(:hover, [data-menu-open]):not([data-asked])`).length);
  assert.equal(decl(`${chip}:active:not([data-asked])`, 'scale'), 'var(--pu-press-scale)');
  assert.equal(decl(`${chip}[data-asked]`, 'color'), 'var(--pu-ink-3)');
  assert.deepEqual([decl('.pu-suggestions__gone', 'position'), decl('.pu-suggestions__gone', 'pointer-events')], ['absolute', 'none']);
});

test('in a contrast theme a pill has an edge, and one that has been sent the ink of what is off', () => {
  assert.equal(decl(chip, 'border', forced), '1px solid ButtonText');
  assert.equal(decl(`${chip}[data-asked]`, 'color', forced), 'GrayText');
});
