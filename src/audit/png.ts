// The pixels of a picture Chrome took: a PNG of 8 bits a channel, with or without alpha, as Chrome writes them.
import { inflateSync } from 'node:zlib';

export type Picture = {
  width: number;
  height: number;
  /** Red, green and blue of a pixel, one after another, row by row. */
  rgb: Uint8Array;
};

/** The channel a filtered byte is guessed from: of the one before, the one above and the one before that, the nearest to their sum. */
function paeth(before: number, above: number, corner: number): number {
  const sum = before + above - corner;
  const [a, b, c] = [Math.abs(sum - before), Math.abs(sum - above), Math.abs(sum - corner)];
  return a <= b && a <= c ? before : b <= c ? above : corner;
}

export function readPng(file: Buffer): Picture {
  let width = 0;
  let height = 0;
  let channels = 0;
  const packed: Buffer[] = [];
  // Eight bytes that say it is a PNG, then chunks: a length, a name, the bytes, and a sum of them.
  for (let at = 8; at < file.length; ) {
    const length = file.readUInt32BE(at);
    const name = file.toString('latin1', at + 4, at + 8);
    const body = file.subarray(at + 8, at + 8 + length);
    if (name === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      channels = { 2: 3, 6: 4 }[body[9] ?? 0] ?? 0;
      if (body[8] !== 8 || !channels || body[12] !== 0) throw new Error('This is no picture as Chrome writes them.');
    } else if (name === 'IDAT') packed.push(body);
    at += length + 12;
  }
  const raw = inflateSync(Buffer.concat(packed));
  const row = width * channels;
  const rgb = new Uint8Array(width * height * 3);
  let last = new Uint8Array(row);
  for (let y = 0; y < height; y += 1) {
    const from = y * (row + 1);
    const how = raw[from] ?? 0;
    const line = raw.subarray(from + 1, from + 1 + row);
    for (let x = 0; x < row; x += 1) {
      const before = x < channels ? 0 : line[x - channels]!;
      const above = last[x]!;
      const guess = how === 0 ? 0 : how === 1 ? before : how === 2 ? above : how === 3 ? (before + above) >> 1 : paeth(before, above, x < channels ? 0 : last[x - channels]!);
      line[x] = line[x]! + guess;
    }
    for (let x = 0; x < width; x += 1) for (let c = 0; c < 3; c += 1) rgb[(y * width + x) * 3 + c] = line[x * channels + c]!;
    last = line;
  }
  return { width, height, rgb };
}
