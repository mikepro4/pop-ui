// Colour's arithmetic, against CSS Color 4's own examples, values worked out by hand, and its own ways back: reading
// text, writing hex, OKLab, OKLCH and HSV there and back, what a screen shows, and contrast.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mixColour } from '../time/colour.ts';
import { CHROMA_MOST, contrast, fromHsv, fromOklab, fromOklch, inGamut, mostChroma, parseColour, toGamut, toHex, toHsv, toOklab, toOklch, type Oklch, type Rgba } from './colour.ts';

const near = (a: number, b: number, by: number, what: string): void => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} is not within ${by} of ${b}`);
const hexOf = (text: string): string | null => {
  const read = parseColour(text);
  return read && toHex(read);
};
const rgb = (n: number): Rgba => ({ r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 });
/** The same colours on every run: a line of numbers from one seed. */
function numbers(seed: number): () => number {
  let at = seed;
  return () => {
    at = (at * 48271) % 2147483647;
    return at / 2147483647;
  };
}
const levelsApart = (a: string, b: string): number => Math.max(...[1, 3, 5].map((i) => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16))));

test('hex of 3, 4, 6 and 8 digits, with the # or without, in either case', () => {
  assert.equal(hexOf('#3cb'), '#33ccbb');
  assert.equal(hexOf('3cb'), '#33ccbb');
  assert.equal(hexOf('#3cb8'), '#33ccbb88');
  assert.equal(hexOf(' #3CB4C8 '), '#3cb4c8');
  assert.equal(hexOf('3CB4C880'), '#3cb4c880');
  assert.equal(hexOf('#3cb4c8ff'), '#3cb4c8', 'whole: seven characters');
  assert.equal(parseColour('#00000080')!.a, 128 / 255);
});

test('rgb() and hsl() in both spellings', () => {
  for (const text of ['rgb(60 180 200)', 'rgb(60, 180, 200)', 'rgba(60, 180, 200, 1)', 'RGB(60 180 200 / 100%)']) assert.equal(hexOf(text), '#3cb4c8', text);
  assert.equal(hexOf('rgb(60 180 200 / 0.5)'), '#3cb4c880');
  assert.equal(hexOf('rgba(60, 180, 200, 50%)'), '#3cb4c880');
  assert.equal(hexOf('rgb(300 -20 0)'), '#ff0000', 'held to what there is');
  // By hand: full saturation at half lightness is a pure hue; a quarter turn is 90 degrees, between yellow and green.
  for (const text of ['hsl(120 100% 50%)', 'hsl(120, 100%, 50%)', 'hsla(120deg 100% 50% / 1)', 'hsl(480 100% 50%)']) assert.equal(hexOf(text), '#00ff00', text);
  assert.equal(hexOf('hsl(0.25turn 100% 50%)'), '#80ff00');
  assert.equal(hexOf('hsl(0 0% 100% / 25%)'), '#ffffff40');
});

test('oklab() and oklch(), by CSS Color 4’s own examples', () => {
  // “These are exactly equivalent”: one colour in hex, rgb() and oklab().
  for (const text of ['#7654CD', 'rgb(46.27451% 32.94118% 80.39216%)', 'oklab(54.43237% 0.0681665 -0.1656703)']) assert.equal(hexOf(text), '#7654cd', text);
  // The examples of oklab() and of oklch() are the same five colours, given once in each.
  const five = [
    ['oklab(40.101% 0.1147 0.0453)', 'oklch(40.101% 0.12332 21.555)'],
    ['oklab(59.686% 0.1009 0.1192)', 'oklch(59.686% 0.15619 49.7694)'],
    ['oklab(0.65125 -0.0320 0.1274)', 'oklch(0.65125 0.13138 104.097)'],
    ['oklab(66.016% -0.1084 0.1114)', 'oklch(0.66016 0.15546 134.231)'],
    ['oklab(72.322% -0.0465 -0.1150)', 'oklch(72.322% 0.12403 247.996)'],
  ] as const;
  for (const [lab, lch] of five) assert.ok(levelsApart(hexOf(lab)!, hexOf(lch)!) <= 1, `${lab} ${hexOf(lab)}, ${lch} ${hexOf(lch)}`);
  assert.equal(hexOf('oklch(50% 0 40)'), hexOf('oklab(0.5 0 0)'), 'a grey, whatever its hue');
  assert.equal(hexOf('oklch(50% 0 none)'), hexOf('oklab(50% 0 0)'));
  // 100% of a chroma or of an axis is 0.4.
  assert.equal(hexOf('oklch(60% 25% 110)'), hexOf('oklch(0.6 0.1 110deg)'));
  assert.equal(hexOf('oklch(0.6 0.1 -250)'), hexOf('oklch(0.6 0.1 110)'));
  assert.equal(toHex(fromHsv([-120, 1, 1])), '#0000ff', 'a hue before the round’s start');
  assert.deepEqual(toHsv(parseColour('#ff0080')!)[0].toFixed(1), '329.9', 'and never one under 0');
  assert.equal(hexOf('oklab(60% 25% -10%)'), hexOf('oklab(0.6 0.1 -0.04)'));
  assert.match(hexOf('oklch(0.783 0.108 326.5 / 0.5)')!, /^#[0-9a-f]{6}80$/);
});

test('what is not a colour is refused', () => {
  for (const text of ['', ' ', 'teal', 'not a colour', '#12', '#12345', '#1234567', '#ggg', 'rgb(1 2)', 'rgb(1, 2 3)', 'rgb(1 2 3', 'oklch(0.5, 0.1, 20)', 'oklch(0.5 0.1 20px)', 'oklab(0.5 1deg 0)', 'oklch(0.5 0.1 20 / 1px)', 'lab(50 0 0)', 'hsl(0 50 50 /)', 'x'.repeat(4000)])
    assert.equal(parseColour(text), null, text.slice(0, 40));
});

test('hex to OKLab, OKLCH and HSV and back is the same hex: every colour of a 16-step cube and 100,000 others', () => {
  const some = numbers(7);
  const colours: number[] = [];
  for (let r = 0; r < 256; r += 17) for (let g = 0; g < 256; g += 17) for (let b = 0; b < 256; b += 17) colours.push((r << 16) | (g << 8) | b);
  assert.equal(colours.length, 4096);
  for (let i = 0; i < 100000; i += 1) colours.push(Math.floor(some() * 0x1000000));
  for (const n of colours) {
    const colour = rgb(n);
    const hex = toHex(colour);
    if (toHex(fromOklab(toOklab(colour))) !== hex) assert.fail(`OKLab: ${hex}`);
    if (toHex(fromOklch(toOklch(colour))) !== hex) assert.fail(`OKLCH: ${hex}`);
    if (toHex(fromHsv(toHsv(colour))) !== hex) assert.fail(`HSV: ${hex}`);
  }
});

test('OKLCH a screen shows goes to a colour and back within a millionth, its hue within a hundredth of a degree', () => {
  const some = numbers(11);
  let tried = 0;
  while (tried < 5000) {
    const lch: Oklch = [some(), some() * 0.33, some() * 360];
    if (!inGamut(lch)) continue;
    tried += 1;
    const [l, c, h] = toOklch(fromOklch(lch));
    near(l, lch[0], 1e-6, `lightness of ${lch}`);
    near(c, lch[1], 1e-6, `chroma of ${lch}`);
    if (lch[1] > 0.01) near(Math.abs(((h - lch[2] + 540) % 360) - 180), 0, 0.01, `hue of ${lch}`);
  }
});

test('asked past what a screen shows, a colour keeps its lightness and hue and has the most chroma there is', () => {
  const asked: Oklch = [0.7, 0.4, 150];
  const [l, c, h] = toGamut(asked);
  assert.deepEqual([l, h], [0.7, 150]);
  assert.ok(inGamut([l, c, h]) && !inGamut([l, c + 0.001, h]), String(c));
  // The specification's own: the most chroma of display-p3's yellow, brought into sRGB by its chroma alone.
  const [, yellow] = toGamut([0.96476, 0.24503, 110.23]);
  near(yellow, 0.21094, 0.001, 'CSS Color 4’s example');
  const mild: Oklch = [0.6, 0.05, 200];
  assert.equal(toGamut(mild), mild, 'one a screen shows is left as it is');
  assert.deepEqual([toGamut([1, 0.2, 40]), toGamut([0, 0.2, 40])], [[1, 0, 40], [0, 0, 40]]);
  const some = numbers(13);
  for (let i = 0; i < 1000; i += 1) {
    const [light, hue] = [some(), some() * 360];
    const most = mostChroma(light, hue);
    assert.equal(most, toGamut([light, CHROMA_MOST, hue])[1]);
    assert.ok(inGamut([light, most, hue]) && !inGamut([light, most + 1e-6, hue]), `${light} ${hue}: ${most}`);
  }
});

test('HSV by hand: the six corners of the round, greys, and a half', () => {
  const corners = { ff0000: 0, ffff00: 60, '00ff00': 120, '00ffff': 180, '0000ff': 240, ff00ff: 300 };
  for (const [hex, hue] of Object.entries(corners)) {
    assert.deepEqual(toHsv(parseColour(hex)!), [hue, 1, 1], hex);
    assert.equal(toHex(fromHsv([hue, 1, 1])), `#${hex}`);
  }
  assert.deepEqual(toHsv(rgb(0)), [0, 0, 0]);
  assert.deepEqual(toHsv(rgb(0xffffff)), [0, 0, 1]);
  assert.equal(toHex(fromHsv([360, 1, 1])), '#ff0000', 'the round closes');
  assert.equal(toHex(fromHsv([30, 1, 1], 0.5)), '#ff800080');
  assert.equal(toHex(fromHsv([200, 0.5, 0.5])), '#406a80', '0.5 less half of it by how far each primary is: 64, 106.25, 127.5');
});

test('the picker’s OKLab and the time model’s mix agree', () => {
  const [a, b] = [toOklab(parseColour('#ff0000')!), toOklab(parseColour('#0000ff')!)];
  for (const p of [0.1, 0.25, 0.5, 0.9]) {
    const half = toHex(fromOklab([a[0] + (b[0] - a[0]) * p, a[1] + (b[1] - a[1]) * p, a[2] + (b[2] - a[2]) * p]));
    assert.ok(levelsApart(half, mixColour('#ff0000', '#0000ff', p)) <= 1, `${p}: ${half}`);
  }
});

test('contrast by WCAG: black on white is 21, a colour on itself 1, either way round', () => {
  const [black, white, grey] = [rgb(0), rgb(0xffffff), rgb(0x767676)];
  near(contrast(black, white), 21, 1e-9, 'black on white');
  assert.equal(contrast(grey, grey), 1);
  assert.equal(contrast(grey, white), contrast(white, grey));
  // By hand: 0x76 is 118, (118/255 + 0.055)/1.055 to the 2.4 is 0.18116, and 1.05 over 0.23116 is 4.542.
  near(contrast(grey, white), 4.542, 0.001, '#767676 on white');
  // The three primaries are not alike: red's light is 0.2126 of white's, green's 0.7152, blue's 0.0722.
  near(contrast(rgb(0xff0000), white), 1.05 / 0.2626, 1e-9, 'red on white');
  near(contrast(rgb(0x00ff00), white), 1.05 / 0.7652, 1e-9, 'green on white');
  near(contrast(rgb(0x0000ff), white), 1.05 / 0.1222, 1e-9, 'blue on white');
});
