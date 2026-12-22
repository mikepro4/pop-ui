// Blocks in columns: as short as lets all of them in, in their order, none parted, and the columns as wide as the room.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { standInColumns, type Block } from './columns.ts';

const GAP = 18;
const block = (height: number, width = 248): Block => ({ width, height });

/** The columns a browser makes of the blocks at a height: each block goes under the last while there is room for it. */
function wrapped(blocks: readonly Block[], tall: number, wide = 0): Block[][] {
  const columns: Block[][] = [[]];
  let filled = 0;
  for (const one of blocks) {
    if (filled + one.height > tall && columns.at(-1)!.length) {
      columns.push([]);
      filled = 0;
    }
    columns.at(-1)!.push({ ...one, width: Math.max(one.width, wide) });
    filled += one.height;
  }
  return columns;
}
const widthOf = (columns: readonly Block[][]): number => columns.reduce((sum, column) => sum + Math.max(...column.map((one) => one.width)) + GAP, -GAP);

/** The same blocks every time: a small random source with a seed. */
function* rolls(seed: number): Generator<number> {
  let at = seed;
  for (;;) {
    at = (at * 48271) % 2147483647;
    yield at / 2147483647;
  }
}

test('the columns are the shortest in which every block fits, and the blocks stay in their order', () => {
  const roll = rolls(7);
  const next = (from: number, to: number): number => Math.round(from + (roll.next().value as number) * (to - from));
  for (let round = 0; round < 300; round += 1) {
    const blocks = Array.from({ length: next(1, 14) }, () => block(next(40, 420), next(248, 520)));
    const room = next(300, 1900);
    const least = next(0, 400);
    const { tall, wide } = standInColumns(blocks, room, GAP, least);
    // The least height that does it, found the slow way.
    let slow = Math.max(least, ...blocks.map((one) => one.height));
    while (wrapped(blocks, slow).length > 1 && widthOf(wrapped(blocks, slow)) > room) slow += 1;
    assert.equal(tall, slow, JSON.stringify({ blocks, room, least }));
    const drawn = wrapped(blocks, tall, wide);
    if (blocks.every(({ width }) => width <= room)) assert.ok(widthOf(drawn) <= room, `${widthOf(drawn)} px in ${room}`);
  }
});

test('the columns fill the room: equal where every row fits, and a wide one keeps its width while the others share the rest', () => {
  const many = Array.from({ length: 9 }, () => block(200));
  assert.deepEqual(standInColumns(many, 926, GAP), { tall: 600, wide: 296 });
  const drawn = wrapped(many, 600, 296);
  assert.deepEqual([drawn.length, widthOf(drawn)], [3, 924], 'to the last whole pixel');
  // The third column holds a row of 340: the other two have 275 each, and all three are 926 with the room between them.
  const one = [...many.slice(0, 6), block(200, 340), ...many.slice(7)];
  assert.deepEqual(standInColumns(one, 926, GAP), { tall: 600, wide: 275 });
  assert.equal(widthOf(wrapped(one, 600, 275)), 926);
});

test('two short lists do not stretch across a wide window: they are as wide as in a full one', () => {
  const full = standInColumns(Array.from({ length: 20 }, () => block(150)), 1406, GAP);
  assert.equal(full.wide, 266);
  assert.equal(standInColumns([block(150), block(150)], 1406, GAP).wide, 266);
  // With room for one column only, it has all of it.
  assert.equal(standInColumns([block(150), block(150)], 510, GAP).wide, 510);
});

test('a block wider than the room stands in one column with the others, as wide as the room', () => {
  assert.deepEqual(standInColumns([block(100), block(100, 900), block(100)], 500, GAP), { tall: 300, wide: 500 });
});

test('blocks that fit where they are start no new column, and nothing at all is no fault', () => {
  assert.equal(wrapped([block(100), block(100)], standInColumns([block(100), block(100)], 2000, GAP, 300).tall).length, 1);
  assert.equal(standInColumns([], 926, GAP, 300).tall, 300);
});
