// ShadowList's stylesheet read as text: in 264 px, a panel's width or what is left inside one, every word and figure of it has
// its room, in all three scopes. What was measured in a browser is the widths themselves; here is what gives them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheets, props } from '../../scripts/styles/css.ts';
import { PRELUDE, blockOf } from '../../scripts/styles/contrast.ts';

const sheets = loadSheets();
const blocks = sheets.find((s) => s.file === 'components/looks.css')!.blocks;
const decl = (where: string, prop: string, under: string): string | undefined =>
  blocks.filter((b) => b.path.includes(where) && b.path.some((p) => p.startsWith('@container') && p.includes(under))).flatMap((b) => b.decls).findLast((d) => d.prop === prop)?.value;

test('up to 264 px the three kinds of a shadow give the room beside their words to the words', () => {
  assert.equal(decl('.pu-shadowlist .pu-shadowlist__rows .pu-segmented[data-fill]', '--pu-segmented-pad', '(max-width: 264px)'), '1px');
});

test('under a finger a shadow’s line fits in 264 px: its grip, circle, name, strength, eye and ⋯, none of them under its target', () => {
  assert.equal(decl('.pu-shadowlist .pu-listitems', '--pu-listitem-control-least', '19em'), 'max(var(--pu-target), calc(var(--pu-type-field) * 2.75))');
  const touch = props(blockOf(sheets, PRELUDE.touch));
  const px = (name: string): number => parseFloat(touch.get(name)!);
  const name = parseFloat(decl('.pu-shadowlist .pu-listitems', '--pu-listitem-name', '19em')!);
  // The grip draws 24 px and has 4 after it, the circle 14 and 8; 8 stand before the strength, 4 at the line's end.
  const control = Math.max(px('--pu-target'), px('--pu-type-field') * 2.75);
  const all = 24 + 4 + 14 + 8 + name + 8 + control + px('--pu-listitem-act-gap') * 2 + px('--pu-listitem-act') * 2 + 4;
  assert.ok(all <= 264, `${all} px`);
});

test('the mark of a key stands in the name’s own room, and under the circle where a finger’s targets leave the name none', () => {
  const plain = (where: string, prop: string): string | undefined =>
    blocks.filter((b) => b.path.includes(where) && !b.path.some((p) => p.startsWith('@container') || p.startsWith('@media'))).flatMap((b) => b.decls).findLast((d) => d.prop === prop)?.value;
  assert.equal(plain('.pu-shadowlist .pu-listitem__name:has(+ .pu-listitem__keyed)', 'padding-inline-end'), 'calc(var(--pu-icon-sm) + var(--pu-space-1-5))');
  assert.equal(plain('.pu-shadowlist .pu-listitem__keyed', 'margin-inline-start'), 'calc(-1 * var(--pu-icon-sm))');
  // Once for the scope that is named, once for a coarse pointer with none.
  const under = blocks.filter((b) => b.path.includes('& .pu-listitem__keyed') && b.path.some((p) => p.includes('(max-width: 324px)')));
  assert.deepEqual(under.map((b) => b.path.some((p) => p.includes('pointer: coarse'))), [false, true]);
  for (const b of under) assert.equal(b.decls.find((d) => d.prop === 'position')?.value, 'absolute');
});

test('the four states of a look have their words whole in 264 px under a finger', () => {
  const pad = blocks.filter((b) => b.path.includes('.pu-lookeditor__states > .pu-segmented[data-fill]')).flatMap((b) => b.decls).find((d) => d.prop === '--pu-segmented-pad')?.value;
  assert.equal(pad, '1px');
  // The track has 2 px at each end and 2 between two; the longest word, "Pressed", was measured at 56.7 in the touch scope's type.
  const room = (264 - 2 * 2 - 3 * 2) / 4 - 2 * parseFloat(pad);
  assert.ok(room >= 57, `${room} px`);
});
