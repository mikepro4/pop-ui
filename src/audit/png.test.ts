// A picture as Chrome writes it is read pixel by pixel, by each of the five ways PNG has of writing a row.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crc32, deflateSync } from 'node:zlib';
import { at, readPng } from './png.ts';

/** A PNG of these pixels, each row written the way `ways` says for it. The bytes that say it is one are not read. */
function write(pixels: readonly (readonly number[])[][], ways: readonly number[]): Buffer {
  const step = pixels[0]![0]!.length;
  const flat = pixels.map((row) => row.flat());
  const rows = flat.map((row, y) => {
    const way = ways[y] ?? 0;
    const guess = (i: number): number => {
      const [before, above, corner] = [i < step ? 0 : row[i - step]!, flat[y - 1]?.[i] ?? 0, i < step ? 0 : (flat[y - 1]?.[i - step] ?? 0)];
      if (way === 1) return before;
      if (way === 2) return above;
      if (way === 3) return (before + above) >> 1;
      if (way !== 4) return 0;
      const far = [before, above, corner].map((one) => Math.abs(before + above - corner - one));
      return far[0]! <= far[1]! && far[0]! <= far[2]! ? before : far[1]! <= far[2]! ? above : corner;
    };
    return Buffer.from([way, ...row.map((one, i) => (one - guess(i) + 256) % 256)]);
  });
  const chunk = (name: string, body: Buffer): Buffer => {
    const named = Buffer.concat([Buffer.from(name, 'latin1'), body]);
    const [length, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
    length.writeUInt32BE(body.length);
    sum.writeUInt32BE(crc32(named));
    return Buffer.concat([length, named, sum]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(pixels[0]!.length, 0);
  head.writeUInt32BE(pixels.length, 4);
  head.set([8, step === 4 ? 6 : 2, 0, 0, 0], 8);
  const packed = deflateSync(Buffer.concat(rows));
  // In two pieces, as a large one comes.
  return Buffer.concat([Buffer.alloc(8), chunk('IHDR', head), chunk('IDAT', packed.subarray(0, 5)), chunk('IDAT', packed.subarray(5)), chunk('IEND', Buffer.alloc(0))]);
}

for (const step of [3, 4])
  test(`every way of writing a row, with ${step} channels`, () => {
    const pixels = Array.from({ length: 6 }, (_, y) => Array.from({ length: 7 }, (_, x) => [x * 36, (y * 50 + x) % 256, (x * y * 13) % 256, 255 - x].slice(0, step)));
    const picture = readPng(write(pixels, [0, 1, 2, 3, 4, 1]));
    assert.deepEqual([picture.width, picture.height], [7, 6]);
    for (const [y, row] of pixels.entries())
      for (const [x, pixel] of row.entries()) {
        const from = at(picture, x, y);
        assert.deepEqual([...picture.bytes.subarray(from, from + 3)], pixel.slice(0, 3), `${x}, ${y}`);
      }
  });

test('the first row may be written by the one above it, which is none', () => {
  const pixels = [[[9, 8, 7], [200, 100, 50]]];
  for (const way of [2, 3, 4]) {
    const picture = readPng(write(pixels, [way]));
    assert.deepEqual([...picture.bytes.subarray(at(picture, 1, 0), at(picture, 1, 0) + 3)], [200, 100, 50]);
  }
});
