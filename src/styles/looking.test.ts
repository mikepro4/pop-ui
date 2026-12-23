// Choosing by looking, its stylesheets read as text: where the library browser draws a ring and where it does not, in a
// contrast theme too, and the one press of a thing that is heard, large.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheets, selectors, type Block } from '../../scripts/styles/css.ts';

const blocks = loadSheets().find((s) => s.file === 'components/library-browser.css')!.blocks;
const forced = '@media (forced-colors: active)';
const at = (where: string, under?: string): Block[] => blocks.filter((b) => b.path.some((p) => selectors(p).includes(where)) && (under ? b.path.includes(under) : !b.path.some((p) => p.startsWith('@media'))));
const decl = (where: string, prop: string, under?: string): string | undefined => at(where, under).flatMap((b) => b.decls).findLast((d) => d.prop === prop)?.value;

test('the ring is a control’s: a tile has it round its picture; what the browser gives the keyboard to itself has none, in a contrast theme either', () => {
  const tile = '.pu-librarybrowser__tile:focus-visible .pu-librarybrowser__well';
  assert.equal(decl(tile, 'outline'), 'var(--pu-focus-width) solid var(--pu-accent)');
  assert.equal(decl(tile, 'outline-offset'), 'var(--pu-focus-gap)');
  assert.match(decl(tile, 'outline', forced) ?? '', /Highlight/);
  for (const part of ['scroll', 'grid', 'details']) {
    const where = `.pu-librarybrowser__${part}:focus-visible`;
    assert.deepEqual([decl(where, 'outline'), decl(where, 'box-shadow')], ['none', 'none'], part);
    assert.equal(at(where, forced).length, 0, `${part}: nothing of it in a contrast theme`);
  }
  // The window keeps its shadow, which the ring would take the place of.
  assert.deepEqual([decl('.pu-librarybrowser__sheet', 'outline'), decl('.pu-librarybrowser__sheet', 'box-shadow')], ['none', 'var(--pu-shadow-float)']);
});

test('the rail’s one stop is the open kind: in a contrast theme the keyboard on it is told from the kind being open', () => {
  const open = '.pu-librarybrowser__kind[aria-current="true"]';
  assert.match(decl(open, 'outline', forced) ?? '', /^2px solid Highlight$/);
  assert.equal(decl(`${open}:focus-visible`, 'outline-width', forced), '4px');
});

test('a kind’s own controls: a field and a number stand as wide whatever is chosen, a row of words as wide as its words', () => {
  const rule = blocks.find((b) => b.decls.some((d) => d.prop === 'width' && d.value === 'var(--pu-librarybrowser-control)'))!;
  const which = rule.path.at(-1)!;
  // The root of a row of words is a field too.
  assert.match(which, /\.pu-field:not\(\.pu-segmented\)/);
  assert.match(which, /\.pu-value\b/);
});

test('a thing that is heard, large: its sign is a finger’s 44 px, a press anywhere on a picture of the browser’s own is its press, and no further', () => {
  const large = '.pu-librarybrowser__large';
  assert.equal(decl(`${large} > .pu-librarybrowser__hear`, '--pu-librarybrowser-hear'), '44px');
  assert.deepEqual([decl(large, 'position'), decl(large, 'overflow')], ['relative', 'hidden']);
  const area = `${large} > .pu-librarybrowser__picture + .pu-librarybrowser__hear::before`;
  assert.deepEqual([decl(area, 'position'), decl(area, 'content')], ['absolute', '""']);
  assert.match(decl(area, 'inset') ?? '', /^-/);
});
