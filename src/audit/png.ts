// The pixels of a picture Chrome took: a PNG of 8 bits a channel, with or without alpha, as Chrome writes them.
import { inflateSync } from 'node:zlib';

export type Picture = {
  width: number;
  height: number;
  /** Red, green, blue (and alpha, where there is one) of a pixel after the other, row by row; ahead of each row a byte that is none. */
  bytes: Uint8Array;
  /** From a pixel to the next, and to the one under it. */
  step: number;
  row: number;
};

/** Where a pixel's red is; its green and its blue follow. */
export const at = ({ row, step }: Picture, x: number, y: number): number => y * row + 1 + x * step;

/** The channel a filtered byte is guessed from: of the one before, the one above and the one before that, the nearest to their sum. */
function paeth(before: number, above: number, corner: number): number {
  const sum = before + above - corner;
  const [a, b, c] = [Math.abs(sum - before), Math.abs(sum - above), Math.abs(sum - corner)];
  return a <= b && a <= c ? before : b <= c ? above : corner;
}

export function readPng(file: Buffer): Picture {
  let width = 0;
  let height = 0;
  let step = 0;
  const packed: Buffer[] = [];
  // Eight bytes that say it is a PNG, then chunks: a length, a name, the bytes, and a sum of them.
  for (let from = 8; from < file.length; ) {
    const length = file.readUInt32BE(from);
    const name = file.toString('latin1', from + 4, from + 8);
    const body = file.subarray(from + 8, from + 8 + length);
    if (name === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      step = { 2: 3, 6: 4 }[body[9] ?? 0] ?? 0;
      if (body[8] !== 8 || !step || body[12] !== 0) throw new Error('This is no picture as Chrome writes them.');
    } else if (name === 'IDAT') packed.push(body);
    from += length + 12;
  }
  const row = width * step + 1;
  // Unpacked into one piece, and read where it lies: a window of a phone's pixels is ten megabytes.
  const bytes = inflateSync(packed.length === 1 ? packed[0]! : Buffer.concat(packed), { chunkSize: Math.max(64, row * height) });
  for (let y = 0; y < height; y += 1) {
    const from = y * row + 1;
    const how = bytes[from - 1] ?? 0;
    if (how === 0) continue;
    for (let i = from; i < from + row - 1; i += 1) {
      const before = i - from < step ? 0 : bytes[i - step]!;
      const above = y === 0 ? 0 : bytes[i - row]!;
      const guess = how === 1 ? before : how === 2 ? above : how === 3 ? (before + above) >> 1 : paeth(before, above, i - from < step || y === 0 ? 0 : bytes[i - row - step]!);
      bytes[i] = bytes[i]! + guess;
    }
  }
  return { width, height, bytes, step, row };
}
