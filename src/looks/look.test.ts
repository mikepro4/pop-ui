// A look read from anywhere, its sums, and what is written from it: nothing of what a look holds reaches a style as text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { iconVars, lookCss, lookJsx, lookVars, PLATE_RULES } from './look-css.ts';
import { readable, sampleLook, stepOf } from './look-sums.ts';
import { LOOK_MOST, parseLook, readLook, type Look } from './look.ts';
import { PLAIN_LOOKS } from './plain-looks.ts';

const plain = (id: string): Look => PLAIN_LOOKS.find((one) => one.id === id)!.look;
/** One plain look with one field of it changed, as somebody's JSON. */
const changed = (id: string, path: string, value: unknown): Record<string, unknown> => {
  const copy = JSON.parse(JSON.stringify(plain(id))) as Record<string, unknown>;
  const keys = path.split('.');
  let at = copy;
  for (const key of keys.slice(0, -1)) at = at[key] as Record<string, unknown>;
  at[keys.at(-1)!] = value;
  return copy;
};
const BLACK_TO_WHITE = { paint: { kind: 'linear', angle: 90, stops: [[0, '#ffffff'], [1, '#000000']] }, opacity: 1 };

test('every plain look is the same after a round through JSON, as text and as an object, and can be read on its ground', () => {
  for (const { id, look } of PLAIN_LOOKS) {
    assert.deepEqual(parseLook(JSON.stringify(look)), look, id);
    assert.deepEqual(parseLook(JSON.parse(JSON.stringify(look))), look, id);
    const grounds = look.ground === 'both' ? ['#000000', '#ffffff'] : [look.ground === 'dark' ? '#000000' : '#ffffff'];
    for (const ground of grounds) assert.ok(readable(look, ground).passes, `${id} on ${ground}`);
  }
});

test('numbers out of range are brought in, colours are kept as hex, stops put in order, and what is not a look’s is dropped', () => {
  assert.equal(parseLook(changed('ink', 'fills.0.opacity', 1.4))!.fills[0]!.opacity, 1);
  assert.equal(parseLook(changed('ink', 'words.colour', 'rgb(255 0 0 / 50%)'))!.words.colour, '#ff000080');
  const read = parseLook(changed('dusk', 'fills.0.paint.stops', [[1, '#000000'], [0, 'oklch(1 0 0)', 'link']]))!.fills[0]!.paint;
  assert.deepEqual(read.kind === 'linear' && read.stops, [[0, '#ffffff'], [1, '#000000']]);
  const more = parseLook('{"__proto__":{"glass":1},"extra":"x",' + JSON.stringify(plain('ink')).slice(1))!;
  assert.deepEqual(more, plain('ink'));
  assert.equal(more.glass, null);
});

test('what cannot be read is refused, and the fault says where and why', () => {
  const HOSTILE: [unknown, string, string][] = [
    ['', '', 'text'],
    ['{"v":1', '', 'text'],
    [' '.repeat(1_000_000), '', 'text'],
    ['['.repeat(100_000), '', 'text'],
    ['null', '', 'kind'],
    [undefined, '', 'kind'],
    [[], '', 'kind'],
    [{}, 'v', 'missing'],
    [changed('ink', 'v', 2), 'v', 'version'],
    [Object.create(plain('ink')), 'v', 'missing'],
    [changed('ink', 'words.colour', 'url(https://example.com/x.png)'), 'words.colour', 'colour'],
    [changed('ink', 'words.colour', 'red;} body{display:none'), 'words.colour', 'colour'],
    [changed('ink', 'words.colour', 'expression(alert(1))'), 'words.colour', 'colour'],
    [changed('ink', 'words.colour', '</style><script>'), 'words.colour', 'colour'],
    [changed('ink', 'words.colour', '#'.repeat(100_000)), 'words.colour', 'colour'],
    [changed('ink', 'icon.name', 'x"onload="y'), 'icon.name', 'kind'],
    [changed('ink', 'light', { top: Number.NaN, edge: 0 }), 'light.top', 'kind'],
    [changed('ink', 'light', { top: 0, edge: '1' }), 'light.edge', 'kind'],
    [changed('ink', 'shape.corners', 'constructor'), 'shape.corners', 'kind'],
    [changed('ink', 'fills', Array(10_000).fill(BLACK_TO_WHITE)), 'fills', 'many'],
    [changed('ink', 'fills.0.paint', { kind: 'linear', angle: 0, stops: [[0, '#fff']] }), 'fills.0.paint.stops', 'few'],
    [changed('dashes', 'border.paint', BLACK_TO_WHITE.paint), 'border.paint', 'kind'],
    [{ get v() { throw new Error('no'); } }, '', 'kind'],
  ];
  for (const [given, field, why] of HOSTILE) {
    const { look, fault } = readLook(given);
    assert.equal(look, null, `${field} ${why}`);
    assert.deepEqual([fault!.field, fault!.why], [field, why]);
    assert.ok(fault!.words.length > 10);
    assert.equal(parseLook(given), null);
  }
});

test('a look that was never read is still written safely: no text of it reaches a style or a rule', () => {
  const bad = 'red;} </style><b>url(x)';
  const look = {
    ...plain('dashes'),
    fills: [{ paint: { kind: 'solid', colour: bad }, opacity: Number.NaN }, { paint: { kind: 'conic', angle: bad, x: 0, y: Infinity, stops: Array(99).fill([bad, bad]) }, opacity: 1 }],
    border: { width: 1, paint: { kind: 'solid', colour: bad }, opacity: 1, style: 'dashed' },
    shadows: [{ kind: 'drop', x: bad, y: 0, blur: 0, spread: 0, colour: bad, opacity: 1 }],
    words: { ...plain('ink').words, colour: bad, weight: bad },
    icon: { ...plain('ink').icon!, colour: bad, size: bad },
  } as never as Look;
  for (const text of [...Object.values(lookVars(look, bad)), ...Object.values(iconVars(look.icon!)), lookCss(look, bad, bad)]) assert.doesNotMatch(text, /red;|style>|url\(|NaN|Infinity/);
  assert.ok(lookCss(look, '#fff', 'a b{}').startsWith('.look {'));
});

test('a circle keeps the room across at both sides, and is never less than one line and the room down', () => {
  const round = { ...plain('round'), shape: { ...plain('round').shape, padX: 0.7, padY: 0.5 } } as Look;
  const read = (look: Look) => (['pad-x', 'pad-y', 'least', 'ratio'] as const).map((one) => lookVars(look)[`--pu-plate-${one}`]);
  assert.deepEqual(read(round), ['0.7em', '0px', '2.2em', '1']);
  assert.ok(lookCss(round, '#000').includes('--pu-plate-pad-x: 0.7em;'));
  assert.deepEqual(read({ ...round, shape: { ...round.shape, corners: 'pill' } }), ['0.7em', '0.5em', '0', 'auto']);
});

test('readable takes the worst colour a gradient passes through, not the worst of its stops', () => {
  const grey = { ...plain('ink'), fills: [BLACK_TO_WHITE], words: { ...plain('ink').words, colour: '#767676' }, icon: null } as unknown as Look;
  assert.ok(readable(grey, '#ffffff').words < 1.2);
  assert.ok(!readable(grey, '#ffffff').passes);
  // Nothing under the words but the ground, and a ground seen through a fill.
  assert.ok(readable(plain('outline'), '#ffffff').passes && !readable(plain('outline'), '#000000').passes);
  assert.ok(!readable({ ...plain('pane'), fills: [], glass: null }, '#ffffff').passes);
  // Words that are large need less.
  const large = { ...plain('round'), fills: [{ paint: { kind: 'solid', colour: '#e8503d' }, opacity: 1 }] } as Look;
  assert.deepEqual([17, 24].map((size) => readable({ ...large, words: { ...large.words, size } }, '#000').passes), [false, true]);
});

test('a state steps to light on a dark plate and to shade on a light one, one way for hover and press, and never costs the words their contrast', () => {
  const steps = (id: string, ground: string): string[] => [stepOf(plain(id), ground, 0.08, 1.12), stepOf(plain(id), ground, 0.14, 1.25)];
  assert.deepEqual(steps('ink', '#ffffff'), ['#ffffff14', '#ffffff24']);
  assert.deepEqual(steps('paper', '#000000').map((one) => one.slice(0, 7)), ['#000000', '#000000']);
  // White words on a strong red: light would wash them out.
  assert.deepEqual(steps('round', '#ffffff').map((one) => one.slice(0, 7)), ['#000000', '#000000']);
  // A plate the ground shows through, with no ground named, steps by the theme's ink.
  assert.match(lookVars(plain('outline'))['--pu-plate-hover']!, /^rgb\(var\(--pu-ink-rgb/);
  assert.equal(lookVars(plain('ink'))['--pu-plate-hover'], '#ffffff14');
});

test('what is written: gradients in OKLab, a hairline of a pixel, one stylesheet for every look, and JSX that holds the look', () => {
  const dusk = lookVars(plain('dusk'), '#fff');
  assert.equal(dusk['--pu-plate-fills'], 'linear-gradient(100deg in oklab, #3b4bd8 0%, #7a3fd0 55%, #b32d8c 100%)');
  assert.equal(lookVars(plain('paper'), '#fff')['--pu-plate-line-width'], 'max(var(--pu-plate-hairline), 0.06em)');
  for (const { look } of PLAIN_LOOKS) assert.deepEqual(Object.keys(lookVars(look, '#fff')), Object.keys(dusk));
  const css = lookCss(plain('dusk'), '#fff', 'try-it');
  assert.ok(css.startsWith('.try-it {\n  --pu-press-scale: 0.97;\n  --pu-plate-fills:') && !css.includes('.pu-plate'));
  // Every property the rules read is one the look, or the rules themselves, set.
  const set = new Set([...css.matchAll(/(--pu-plate-[\w-]+):/g)].map((m) => m[1]));
  for (const [, name] of css.matchAll(/var\((--pu-plate-[\w-]+)/g)) assert.ok(set.has(name!), name);
  const jsx = lookJsx(plain('ink'), 'Say "hi" {now}', true);
  assert.deepEqual(parseLook(/look=\{(.+)\} iconFor/.exec(jsx)![1]), plain('ink'));
  assert.ok(jsx.endsWith('onClick={() => {}}>{"Say \\"hi\\" {now}"}</Label>'));
  // The plate's sheet is these rules, in POP UI's layer; its second block is the marks of a look with states.
  const sheet = readFileSync(new URL('../styles/components/plate.css', import.meta.url), 'utf8');
  assert.equal(/@layer pop-ui\.components \{\n([\s\S]*?)\n\}\n/.exec(sheet)![1]!.replaceAll(/^ {2}/gm, ''), PLATE_RULES.trimEnd());
});

test('sampleLook weighs each colour by its opacity, as the browser does', () => {
  const [, middle] = sampleLook([[0, '#ff0000'], [1, '#0000ff00']], 3);
  const [r, , b] = middle!.match(/[\d.]+/g)!.map(Number);
  assert.ok(r! > 250 && b! < 5, middle);
  assert.equal(sampleLook([[0, '#000000']], LOOK_MOST.stops).length, 32);
});
