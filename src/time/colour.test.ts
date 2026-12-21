import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mixColour } from './index.ts';

// An independent reference: CSS Color 4's route, sRGB to XYZ (D65) to OKLab and back, with the matrices as that
// specification writes them (from XYZ, not from linear sRGB as the model does).
type V3 = [number, number, number];
const mul = (m: readonly V3[], v: V3): V3 => m.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]) as V3;
const SRGB_XYZ: V3[] = [
  [506752 / 1228815, 87881 / 245763, 12673 / 70218],
  [87098 / 409605, 175762 / 245763, 12673 / 175545],
  [7918 / 409605, 87881 / 737289, 1001167 / 1053270],
];
const XYZ_SRGB: V3[] = [
  [12831 / 3959, -329 / 214, -1974 / 3959],
  [-851781 / 878810, 1648619 / 878810, 36519 / 878810],
  [705 / 12673, -2585 / 12673, 705 / 667],
];
const XYZ_LMS: V3[] = [
  [0.819022437996703, 0.3619062600528904, -0.1288737815209879],
  [0.0329836539323885, 0.9292868615863434, 0.0361446663506424],
  [0.0481771893596242, 0.2642395317527308, 0.6335478284694309],
];
const LMS_XYZ: V3[] = [
  [1.2268798758459243, -0.5578149944602171, 0.2813910456659647],
  [-0.0405757452148008, 1.112286803280317, -0.0717110580655164],
  [-0.0763729366746601, -0.4214933324022432, 1.5869240198367816],
];
const LMS_LAB: V3[] = [
  [0.210454268309314, 0.7936177747023054, -0.0040720430116193],
  [1.9779985324311684, -2.4285922420485799, 0.450593709617411],
  [0.0259040424655478, 0.7827717124575296, -0.8086757549230774],
];
const LAB_LMS: V3[] = [
  [1, 0.3963377773761749, 0.2158037573099136],
  [1, -0.1055613458156586, -0.0638541728258133],
  [1, -0.0894841775298119, -1.2914855480194092],
];
const lin = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gam = (c: number): number => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function reference(a: string, b: string, p: number): string {
  const lab = (hex: string): V3 => {
    const rgb = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255)) as V3;
    return mul(LMS_LAB, mul(XYZ_LMS, mul(SRGB_XYZ, rgb)).map(Math.cbrt) as V3);
  };
  const [la, lb] = [lab(a), lab(b)];
  const mixed = la.map((c, i) => c + (lb[i]! - c) * p) as V3;
  const rgb = mul(XYZ_SRGB, mul(LMS_XYZ, mul(LAB_LMS, mixed).map((c) => c ** 3) as V3));
  return `#${rgb.map((c) => Math.round(gam(Math.min(1, Math.max(0, c))) * 255).toString(16).padStart(2, '0')).join('')}`;
}

const channels = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const apart = (a: string, b: string): number => Math.max(...channels(a).map((c, i) => Math.abs(c - channels(b)[i]!)));

test('the OKLab mid-point of red and blue equals the reference within one 8-bit step', () => {
  const ours = mixColour('#ff0000', '#0000ff', 0.5);
  assert.ok(apart(ours, reference('#ff0000', '#0000ff', 0.5)) <= 1, ours);
  // Neither grey nor muddy: OKLab's middle of red and blue is a clear violet.
  assert.ok(apart(ours, '#8c53a2') <= 1, ours);
});

test('every pair of ten colours at 21 points agrees with the reference within one step', () => {
  const colours = ['#000000', '#ffffff', '#ff0000', '#00ff00', '#0000ff', '#6155b1', '#f5d90a', '#14b8a6', '#808080', '#ff00ff'];
  for (const a of colours) for (const b of colours) for (let i = 0; i <= 20; i++) assert.ok(apart(mixColour(a, b, i / 20), reference(a, b, i / 20)) <= 1, `${a} ${b} ${i}`);
});

test('the ends are the colours as written; alpha mixes straight; text that is no colour gives the other', () => {
  assert.equal(mixColour('#AbCdEf', '#000000', 0), '#AbCdEf');
  assert.equal(mixColour('#000000', '#AbCdEf', 1), '#AbCdEf');
  assert.equal(mixColour('#00000000', '#000000ff', 0.5), '#00000080');
  assert.equal(mixColour('red', '#000000', 0.5), '#000000');
  assert.equal(mixColour('#000000', 'nothing', 0.5), '#000000');
});
