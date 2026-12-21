// The lights' geometry and field, worked out numerically: the fall-off at one radius and away from it at every edge,
// the two ways between the frame and the arrangement and the turn's direction, the drawn cells against fieldAt, OKLab
// mixing, a fixed picture's hash, the outlines on the 0.61 contour, and numbers that are not numbers drawing something
// sane. No React and no DOM: the module runs in Node as it runs in a page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mixColour } from '../time/colour.ts';
import { channelsOf, colourAt, colourOfLight, drawLights, fieldAt, frameToLights, gridOf, lightAt, lightsToFrame, outlineOf, paintLights, sequenceTable, type Light, type LightsValue } from './field.ts';

const ONE_RADIUS = Math.exp(-0.5);

const value = (more: Partial<LightsValue> = {}): LightsValue => ({
  zoom: 1,
  x: 0,
  y: 0,
  turn: 0,
  edge: 2,
  aspect: 16 / 9,
  reading: 'sequence',
  sequence: [
    [0, '#000000'],
    [1, '#ffffff'],
  ],
  lights: [{ id: 'a', x: 0.8, y: 0.5, rx: 0.4, ry: 0.2, angle: 30, strength: 1 }],
  ...more,
});

test('at one radius a light has fallen to 0.61 of its strength, at edge 2, 4 and 8, bent or not', () => {
  for (const edge of [2, 4, 8])
    for (const light of [
      { id: 'a', x: 0.5, y: 0.5, rx: 0.4, ry: 0.2, angle: 0, strength: 0.7 },
      { id: 'b', x: 0.3, y: 0.6, rx: 0.25, ry: 0.5, angle: 37, strength: -0.4, bend: 1.5, sBend: -2 },
    ] as Light[]) {
      for (const p of outlineOf(light, 1, 24)) {
        const f = lightAt(light, edge, p);
        assert.ok(Math.abs(f - ONE_RADIUS * light.strength) < 0.001, `edge ${edge}, ${light.id}: ${f}`);
      }
      assert.ok(Math.abs(lightAt(light, edge, { x: light.x, y: light.y }) - light.strength) < 1e-12, 'its strength at its middle');
    }
});

test('a light switched off adds nothing; the field is the sum of the lights that are on', () => {
  const v = value({ lights: [{ id: 'a', x: 0.8, y: 0.5, rx: 0.4, ry: 0.2, angle: 0, strength: 0.5 }, { id: 'b', x: 0.8, y: 0.5, rx: 0.4, ry: 0.2, angle: 0, strength: 0.25 }] });
  const middle = lightsToFrame(v, 16 / 9, { x: 0.8, y: 0.5 });
  assert.ok(Math.abs(fieldAt(v, 16 / 9, middle) - 0.75) < 1e-12);
  const off = { ...v, lights: [v.lights[0]!, { ...v.lights[1]!, on: false }] };
  assert.ok(Math.abs(fieldAt(off, 16 / 9, middle) - 0.5) < 1e-12);
});

test('frameToLights after lightsToFrame gives the place back within 1e-9, zoomed, turned and shifted', () => {
  for (const whole of [{}, { zoom: 2.3, turn: 33, x: 0.12, y: -0.2 }, { zoom: 0.4, turn: -150, aspect: 1, x: -0.3 }])
    for (const ratio of [16 / 9, 1, 9 / 16]) {
      const v = value(whole);
      for (const p of [{ x: 0, y: 0 }, { x: 0.7, y: 0.3 }, { x: 1.9, y: 1.4 }, { x: -0.5, y: 2 }]) {
        const back = frameToLights(v, ratio, lightsToFrame(v, ratio, p));
        assert.ok(Math.abs(back.x - p.x) < 1e-9 && Math.abs(back.y - p.y) < 1e-9, JSON.stringify({ whole, ratio, p, back }));
      }
    }
});

test('the arrangement covers the frame: its middle on the frame’s middle, scaled by the greater of ratio ÷ aspect and 1', () => {
  const v = value({ aspect: 1 });
  const mid = lightsToFrame(v, 16 / 9, { x: 0.5, y: 0.5 });
  assert.deepEqual([mid.x, mid.y], [0.5, 0.5]);
  // An arrangement 1 wide on a frame 16/9 wide: scaled by 16/9, so its left edge lands on the frame's left edge.
  assert.ok(Math.abs(lightsToFrame(v, 16 / 9, { x: 0, y: 0.5 }).x) < 1e-12);
  // Shifted by a tenth of the frame across: its middle a tenth to the right.
  assert.ok(Math.abs(lightsToFrame({ ...v, x: 0.1 }, 16 / 9, { x: 0.5, y: 0.5 }).x - 0.6) < 1e-12);
});

test('fieldAt equals the drawn cell’s value at 20 places', () => {
  const v = value({ edge: 3, lights: [{ id: 'a', x: 0.6, y: 0.4, rx: 0.5, ry: 0.3, angle: 20, strength: 0.9 }, { id: 'b', x: 1.2, y: 0.7, rx: 0.3, ry: 0.4, angle: -40, strength: 0.5, bend: 1 }], zoom: 1.2, turn: 10 });
  const ratio = 16 / 9;
  const { width, height } = gridOf(160, ratio);
  const out = new Uint8ClampedArray(width * height * 4);
  paintLights(v, ratio, width, height, out);
  const table = sequenceTable(v.sequence);
  for (let k = 0; k < 20; k += 1) {
    const i = (k * 37) % width;
    const j = (k * 11) % height;
    const f = fieldAt(v, ratio, { x: (i + 0.5) / width, y: (j + 0.5) / height });
    const t = Math.round(Math.min(1, Math.max(0, f)) * 255) * 3;
    const at = (j * width + i) * 4;
    assert.deepEqual([out[at], out[at + 1], out[at + 2], out[at + 3]], [table[t], table[t + 1], table[t + 2], 255], `cell ${i}, ${j}`);
  }
});

test('the same value draws the same pixels: a fixed picture of each reading hashes the same', () => {
  const v = value({ lights: [{ id: 'a', x: 0.6, y: 0.4, rx: 0.5, ry: 0.3, angle: 20, strength: 0.9, colour: '#6ea8ff' }, { id: 'b', x: 1.2, y: 0.7, rx: 0.3, ry: 0.4, angle: -40, strength: -0.4, colour: '#f47ac0' }] });
  const hash = (reading: 'sequence' | 'paint') => {
    const out = new Uint8ClampedArray(32 * 18 * 4);
    paintLights({ ...v, reading, ground: '#101014' }, 16 / 9, 32, 18, out);
    return createHash('sha256').update(out).digest('hex').slice(0, 16);
  };
  assert.equal(hash('sequence'), hash('sequence'));
  assert.equal(hash('paint'), hash('paint'));
  assert.notEqual(hash('sequence'), hash('paint'));
});

test('a sequence is mixed in OKLab through 256 colours, its ends exactly as written', () => {
  const seq = [
    [0, '#ff0040'],
    [1, '#00c8ff'],
  ] as const;
  const table = sequenceTable(seq);
  assert.deepEqual([...table.slice(0, 3)], [255, 0, 64]);
  assert.deepEqual([...table.slice(255 * 3)], [0, 200, 255]);
  const mid = mixColour('#ff0040', '#00c8ff', 128 / 255);
  assert.deepEqual([...table.slice(128 * 3, 128 * 3 + 3)], channelsOf(mid));
  // OKLab keeps the middle as light as the ends: no dark band where sRGB mixing would dip.
  const lum = (c: readonly number[]) => 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
  const srgbMid = [128, 100, 160];
  assert.ok(lum([...table.slice(128 * 3, 128 * 3 + 3)]) > lum(srgbMid), 'lighter than the plain sRGB mix');
});

test('paint: one light alone at its middle shows its own colour; a shadow takes the ground toward black', () => {
  const v = value({ reading: 'paint', ground: '#336699', lights: [{ id: 'a', x: 0.8, y: 0.5, rx: 0.1, ry: 0.1, angle: 0, strength: 1, colour: '#ff8800' }] });
  const at = lightsToFrame(v, 16 / 9, { x: 0.8, y: 0.5 });
  assert.equal(colourAt(v, 16 / 9, at), '#ff8800');
  assert.equal(colourAt(v, 16 / 9, { x: 0.02, y: 0.02 }), '#336699', 'the ground where no light reaches');
  const dark = { ...v, lights: [{ ...v.lights[0]!, strength: -1 }] };
  assert.equal(colourAt(dark, 16 / 9, at), '#000000');
});

test('colours: #rgb, #rrggbb, #rrggbbaa and rgb() are read; anything else is not, the same in Node as in a page', () => {
  assert.deepEqual(channelsOf('#f80'), [255, 136, 0]);
  assert.deepEqual(channelsOf('#ff880080'), [255, 136, 0]);
  assert.deepEqual(channelsOf('rgb(1 2 3)'), [1, 2, 3]);
  assert.equal(channelsOf('tomato'), null);
  assert.equal(channelsOf(42), null);
  assert.equal(channelsOf(undefined), null);
});

test('the outlines drawn by the control lie on the 0.61 contour of the field at three zooms and turns', () => {
  for (const [zoom, turn] of [
    [1, 0],
    [2, 45],
    [0.5, -120],
  ] as const) {
    const v = value({ zoom, turn, lights: [{ id: 'a', x: 0.8, y: 0.5, rx: 0.3, ry: 0.15, angle: 25, strength: 1, bend: 0.8 }] });
    for (const p of outlineOf(v.lights[0]!, 1, 32)) {
      const f = fieldAt(v, 16 / 9, lightsToFrame(v, 16 / 9, p));
      assert.ok(Math.abs(f - ONE_RADIUS) < 1e-9, `${zoom}, ${turn}: ${f}`);
    }
  }
});

test('16 lights at 160 cells: drawn well under a frame on this machine (the browser is measured apart)', () => {
  const lights: Light[] = Array.from({ length: 16 }, (_, i) => ({ id: `l${i}`, x: (i % 4) * 0.5, y: Math.floor(i / 4) * 0.3, rx: 0.3, ry: 0.2, angle: i * 20, strength: 0.4, bend: 0.3 }));
  const v = value({ lights, edge: 5 });
  const { width, height } = gridOf(160, 16 / 9);
  const out = new Uint8ClampedArray(width * height * 4);
  paintLights(v, 16 / 9, width, height, out);
  const t0 = performance.now();
  for (let k = 0; k < 5; k += 1) paintLights(v, 16 / 9, width, height, out);
  const each = (performance.now() - t0) / 5;
  assert.ok(each < 50, `${each.toFixed(2)} ms`);
});

test('away from one radius: at two radii along the length (q = 4) a light gives strength × exp(−½ × 4^(edge ÷ 2))', () => {
  for (const edge of [2, 3, 4, 8]) {
    const light: Light = { id: 'a', x: 0.5, y: 0.5, rx: 0.2, ry: 0.1, angle: 0, strength: 0.9 };
    const f = lightAt(light, edge, { x: 0.9, y: 0.5 });
    const want = 0.9 * Math.exp(-0.5 * Math.pow(4, edge / 2));
    assert.ok(Math.abs(f - want) < 1e-12, `edge ${edge}: ${f} against ${want}`);
  }
});

test('the fall-off is cut only where it is invisible: at three radii (edge 2) the light still gives exp(−4.5)', () => {
  const light: Light = { id: 'a', x: 0.5, y: 0.5, rx: 0.1, ry: 0.1, angle: 0, strength: 1 };
  assert.ok(Math.abs(lightAt(light, 2, { x: 0.8, y: 0.5 }) - Math.exp(-4.5)) < 1e-12);
  assert.ok(Math.abs(lightAt(light, 2, { x: 1.2, y: 0.5 }) - Math.exp(-24.5)) < 1e-12, 'seven radii away: still there');
  assert.ok(lightAt(light, 2, { x: 2, y: 0.5 }) < 1e-12, 'far away: nothing');
});

test('the turn goes clockwise on the screen: turned by 90°, a place to the right of the middle lands below it', () => {
  const v = value({ aspect: 1, turn: 90 });
  const p = lightsToFrame(v, 1, { x: 0.7, y: 0.5 });
  assert.ok(Math.abs(p.x - 0.5) < 1e-12 && Math.abs(p.y - 0.7) < 1e-12, JSON.stringify(p));
  // A light turned by 90° lies along the frame's height.
  const lying = value({ aspect: 1, lights: [{ id: 'a', x: 0.5, y: 0.5, rx: 0.3, ry: 0.05, angle: 90, strength: 1 }] });
  assert.ok(fieldAt(lying, 1, { x: 0.5, y: 0.75 }) > 0.5 && fieldAt(lying, 1, { x: 0.75, y: 0.5 }) < 0.01);
});

test('numbers that are not numbers draw something sane: a light with one is left out, the whole falls back', () => {
  const good: Light = { id: 'a', x: 0.8, y: 0.5, rx: 0.4, ry: 0.2, angle: 0, strength: 0.7 };
  const at = lightsToFrame(value(), 16 / 9, { x: 0.8, y: 0.5 });
  const alone = fieldAt(value({ lights: [good] }), 16 / 9, at);
  for (const bad of [{ x: NaN }, { rx: NaN }, { angle: Infinity }, { strength: NaN }, { bend: NaN }]) {
    const v = value({ lights: [good, { ...good, id: 'b', ...bad } as Light] });
    assert.equal(fieldAt(v, 16 / 9, at), alone, JSON.stringify(bad));
  }
  const whole = fieldAt(value({ lights: [good], zoom: NaN, turn: Infinity, x: NaN, aspect: NaN }), 16 / 9, at);
  assert.ok(Number.isFinite(whole), 'the arrangement’s defaults');
  assert.equal(fieldAt(value({ lights: [good], aspect: 16 / 9 }), Infinity, at), fieldAt(value({ lights: [good], aspect: 16 / 9 }), 16 / 9, at), 'a ratio of Infinity is 16 / 9');
  assert.deepEqual(gridOf(NaN, 16 / 9), { width: 160, height: 90 });
  assert.deepEqual(gridOf(1e9, 16 / 9), { width: 1024, height: 576 });
  assert.deepEqual(gridOf(160, NaN), { width: 160, height: 90 });
});

test('a colour that cannot be read is drawn as the fallback, and a sequence with no colours is the ground', () => {
  const light = { id: 'a', x: 0.8, y: 0.5, rx: 0.1, ry: 0.1, angle: 0, strength: 1, colour: 42 as unknown as string };
  const paint = value({ reading: 'paint', ground: 'not a colour', lights: [light] });
  assert.equal(colourAt(paint, 16 / 9, lightsToFrame(paint, 16 / 9, light)), '#ffffff', 'a light white');
  assert.equal(colourAt(paint, 16 / 9, { x: 0.02, y: 0.02 }), '#000000', 'the ground black');
  const empty = value({ sequence: [], ground: '#336699' });
  assert.deepEqual([...sequenceTable(empty.sequence, empty.ground).slice(0, 3)], [0x33, 0x66, 0x99]);
  assert.deepEqual([...sequenceTable([[0.5, 'tomato']] as unknown as LightsValue['sequence'], '#102030').slice(600, 603)], [0x10, 0x20, 0x30]);
  assert.equal(colourOfLight(value({ reading: 'paint' }), light), '#ffffff');
});

test('a light’s own colour: as paint the colour it is given; through a sequence, the sequence’s colour at its strength', () => {
  const light: Light = { id: 'a', x: 0.8, y: 0.5, rx: 0.1, ry: 0.1, angle: 0, strength: 1, colour: '#ff8800' };
  assert.equal(colourOfLight(value({ reading: 'paint' }), light), '#ff8800');
  assert.equal(colourOfLight(value(), light), '#ffffff', 'at full strength: the sequence’s last colour');
  assert.equal(colourOfLight(value(), { ...light, strength: -0.5 }), '#000000', 'a shadow: its first');
});

test('drawLights runs in Node on a plain pixel buffer: any object with a 2D context’s two calls', () => {
  let put: Uint8ClampedArray | null = null;
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ({
      createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: (image: { data: Uint8ClampedArray }) => void (put = image.data),
    }),
  };
  drawLights(canvas as unknown as OffscreenCanvas, value(), { cells: 32, ratio: 16 / 9 });
  assert.deepEqual([canvas.width, canvas.height], [32, 18]);
  assert.ok(put !== null && (put as Uint8ClampedArray).length === 32 * 18 * 4);
  const out = new Uint8ClampedArray(32 * 18 * 4);
  paintLights(value(), 16 / 9, 32, 18, out);
  assert.equal(createHash('sha256').update(put!).digest('hex'), createHash('sha256').update(out).digest('hex'));
});
