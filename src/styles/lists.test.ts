// Chips' and ListItem's stylesheet read as text: a chip's equal room either side and its word as heavy chosen or not,
// what hangs off it out of the flow; square items with a real line along their top; the grip and the actions keep their
// room; every scope's measures; a lifted item that never widens the page; a hold with no selection and no callout; an
// indicator for every state in a contrast theme.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheets, props, selectors, type Block } from '../../scripts/styles/css.ts';
import { PRELUDE, blockOf } from '../../scripts/styles/contrast.ts';

const sheets = loadSheets();
const blocks = sheets.find((s) => s.file === 'components/lists.css')!.blocks;
const forced = '@media (forced-colors: active)';
/** The declarations of every block whose chain of selectors, joined, is `where` (nested rules by their own `&…`). */
const at = (where: string, under?: string): Block[] =>
  blocks.filter((b) => {
    const chain = b.path.filter((p) => !p.startsWith('@'));
    return chain.slice(1).reduce((all, p) => all.flatMap((a) => selectors(p).map((s) => s.replaceAll('&', a))), selectors(chain[0] ?? '')).includes(where) && (under ? b.path.includes(under) : !b.path.some((p) => p.startsWith('@media')));
  });
const decl = (where: string, prop: string, under?: string): string | undefined => at(where, under).flatMap((b) => b.decls).findLast((d) => d.prop === prop)?.value;

test('every scope sets the measures: items of 28, 32 and 52 px, grips of 16 and 44, actions of 20 and 44; chips 8, 12 and 16 px either side, 4 and 8 apart', () => {
  const names = ['--pu-listitem-h', '--pu-listitem-grip', '--pu-listitem-act', '--pu-listitem-act-gap', '--pu-listitem-acts', '--pu-chips-pad', '--pu-chips-gap'];
  const want = {
    compact: ['28px', '16px', '20px', '2px', '0', '8px', '4px'],
    comfortable: ['32px', '16px', '20px', '2px', '0', '12px', '4px'],
    touch: ['52px', '44px', '44px', '8px', '1', '16px', '8px'],
  } as const;
  for (const [scope, values] of Object.entries(want)) {
    const map = props(blockOf(sheets, PRELUDE[scope as keyof typeof want]));
    assert.deepEqual(names.map((n) => map.get(n)), [...values], scope);
  }
});

test('a chip: as tall as the small control and never less than a target; the same room on both sides; chosen it changes no weight and no size', () => {
  const chip = '.pu-chips__chip';
  assert.equal(decl(chip, 'block-size'), 'max(var(--pu-control-sm), var(--pu-target))');
  assert.match(decl(chip, 'padding') ?? '', /^0 max\(var\(--pu-chips-pad\), [^,]+\)$/, 'one value for both sides');
  assert.equal(decl(chip, 'justify-content'), 'center');
  assert.equal(decl(chip, 'white-space'), 'nowrap');
  for (const b of blocks.filter((x) => x.path.some((p) => p.includes('[data-on]')) && !x.path.includes(forced)))
    for (const d of b.decls) assert.ok(['background', 'color', 'box-shadow'].includes(d.prop), `${b.path.join(' ')} sets ${d.prop}`);
  for (const hung of ['.pu-chips__count', '.pu-chips__some']) assert.equal(decl(hung, 'position'), 'absolute', hung);
  assert.equal(decl(`${chip}:active:not([data-off])`, 'scale'), 'var(--pu-press-scale)');
});

test('a chosen kind’s chip: its hue as a tint with an even ring, which the focus ring stands over', () => {
  const hued = '.pu-chips__chip[data-on][data-pu-kind-hue]';
  assert.match(decl(hued, 'background') ?? '', /var\(--pu-kind, .*var\(--pu-chips-hue\)/);
  assert.match(decl(hued, 'box-shadow') ?? '', /^inset 0 0 0 var\(--pu-hairline\)/);
  assert.equal(decl(`${hued}:focus-visible`, 'box-shadow'), 'var(--pu-focus-ring)');
});

test('an item is square, its line a real top border at every state, unseen on the first, its height the scope’s with the line in it', () => {
  const row = '.pu-listitem__row';
  assert.equal(decl(row, 'border-width'), 'var(--pu-hairline) 0 0');
  assert.equal(decl(row, 'border-color'), 'var(--pu-line)');
  assert.equal(decl(row, 'block-size'), 'var(--pu-listitem-h)');
  assert.equal(decl(row, 'box-sizing'), 'border-box');
  assert.equal(decl('.pu-listitem:is(:first-child, [data-pu-leaving]) > .pu-listitem__row', 'border-color'), 'transparent');
  for (const b of blocks.filter((x) => x.prelude.includes('pu-listitem__row') || (x.path[1] === row && x.path.length > 2)))
    for (const d of b.decls) if (d.prop === 'border-radius') assert.equal(d.value, '0', b.path.join(' '));
  assert.equal(decl('.pu-listitems__drop', 'border-radius'), '0', 'the drop line’s ends are square');
  assert.match(decl('.pu-listitem__control', '--pu-value-height') ?? '', /var\(--pu-listitem-h\) - max\(var\(--pu-space-1\)/, 'two values under each other never touch');
});

test('the sign of an item that has keys has no edge, so it takes the darker key colour, as a layer’s does', () => {
  assert.equal(decl('.pu-listitem__keyed', 'color'), 'var(--pu-timeline-key-mark)');
});

test('the grip and the actions keep their room: hidden by opacity, shown on hover and focus, an action that is on always', () => {
  assert.equal(decl('.pu-listitem__grip', 'opacity'), 'var(--pu-listitem-acts)');
  assert.equal(decl('.pu-listitem__row .pu-listitem__acts > *', 'opacity'), 'var(--pu-listitem-acts)');
  assert.equal(decl('.pu-listitem__row .pu-listitem__acts > :is([data-pressed], [aria-expanded="true"])', 'opacity'), '1');
  assert.equal(decl('.pu-listitem__row:not([data-disabled]):is(:hover:where(:not([data-settling] > .pu-listitem__row)), :focus-visible, :has(:focus-visible), [data-dragging])', '--pu-listitem-acts'), '1');
  for (const b of blocks) assert.ok(!b.decls.some((d) => (d.prop === 'display' && d.value === 'none' && !b.prelude.includes('[hidden]')) || d.prop === 'visibility'), b.path.join(' '));
});

test('a lifted item is moved by its insets, never by itself: it cannot widen the page; under less motion it does not move', () => {
  assert.equal(decl('.pu-listitem__row[data-dragging]', 'padding-inline'), 'var(--pu-space-1) 0');
  assert.equal(decl('.pu-listitem__row', 'padding-inline'), '0 var(--pu-space-1)');
  assert.equal(decl('.pu-listitem__row[data-dragging]', 'padding-inline', '@media (prefers-reduced-motion: reduce)'), '0 var(--pu-space-1)');
  for (const b of blocks) assert.ok(!b.decls.some((d) => ['translate', 'transform', 'margin-inline-end'].includes(d.prop) && b.path.join(' ').includes('data-dragging')), b.path.join(' '));
});

test('let go, an item is over the others on a ground nothing shows through, its shadow gone with the hand; none on its way is lit by a pointer that stands still', () => {
  const held = '.pu-listitem[data-settling="held"]';
  assert.equal(decl(held, 'z-index'), 'var(--pu-z-raised)');
  assert.deepEqual(['background', 'box-shadow', 'transition'].map((prop) => decl(`${held} > .pu-listitem__row`, prop)), ['var(--pu-ground-raised)', undefined, 'none']);
  assert.equal(decl('.pu-listitem__row[data-dragging]', 'box-shadow'), 'var(--pu-shadow-float)');
  assert.equal(decl('.pu-listitem__row:hover:not([data-disabled]):where(:not([data-settling] > .pu-listitem__row))', 'background'), 'var(--pu-well)');
});

test('a hold selects nothing and shows no callout; a swipe before it scrolls; words typed in an item can be selected', () => {
  for (const s of ['.pu-listitem__row', '.pu-listitem__grip', '.pu-chips__chip']) {
    assert.equal(decl(s, 'user-select'), 'none', s);
    assert.equal(decl(s, '-webkit-touch-callout'), 'none', s);
  }
  for (const s of ['.pu-listitems', '.pu-listitem__row', '.pu-listitem__grip']) assert.equal(decl(s, 'touch-action'), 'pan-y', s);
  assert.equal(decl('.pu-listitem__row input', 'user-select'), 'text');
});

test('a contrast theme: a chosen chip is the system’s pair, one that is off GrayText; an item chosen, carried and the drop line show', () => {
  const on = '.pu-chips__chip[data-on]';
  assert.deepEqual([decl(on, 'background', forced), decl(on, 'color', forced)], ['Highlight', 'HighlightText']);
  assert.equal(decl('.pu-chips__chip[data-off]', 'color', forced), 'GrayText');
  assert.match(decl('.pu-listitem__row[data-chosen]', 'outline', forced) ?? '', /Highlight/);
  assert.match(decl('.pu-listitem__row[data-dragging]', 'outline', forced) ?? '', /dashed Highlight/);
  assert.equal(decl('.pu-listitems__drop', 'background', forced), 'Highlight');
});

test('where there is no room for all, the name and the control give way together, each to its least; the grip’s target is the scope’s, its room no wider than its dots need', () => {
  assert.equal(decl('.pu-listitem__name', 'min-inline-size'), 'var(--pu-listitem-name)');
  assert.equal(decl('.pu-listitem__name', 'flex'), '1 1 calc(var(--pu-listitem-name) * 1.4)', 'never its own length, which would move the control');
  assert.equal(decl('.pu-listitem__control', 'flex'), '0 1 var(--pu-listitem-control)');
  assert.equal(decl('.pu-listitem__control', 'min-inline-size'), 'min(var(--pu-listitem-control), var(--pu-listitem-control-least))');
  assert.equal(decl('.pu-listitem__grip', 'inline-size'), 'min(var(--pu-listitem-grip), 24px)');
  assert.equal(decl('.pu-listitem__grip::before', 'inline-size'), 'var(--pu-listitem-grip)');
});
