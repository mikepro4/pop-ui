// A look in its states: a field a state does not set is rest's; what is read is checked as a look is; and the rules written
// for a page put each state's own values, and nothing else, on that state.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lookVars } from './look-css.ts';
import { readable } from './look-sums.ts';
import { lookIn, lookStatesCss, readLookStates, stateVars, type LookStates } from './look-states.ts';
import { readLook, type Look, type LookShadow } from './look.ts';

const NAVY = { paint: { kind: 'solid', colour: '#1b2a6b' }, opacity: 1 } as const;
const ROSE = { paint: { kind: 'solid', colour: '#b03060' }, opacity: 1 } as const;
const SOFT: LookShadow = { kind: 'drop', x: 0, y: 0.2, blur: 0.6, spread: 0, colour: '#000000', opacity: 0.4 };
const REST: Look = {
  v: 1,
  shape: { corners: 0.6, smooth: true, padX: 1.1, padY: 0.6 },
  fills: [NAVY],
  border: null,
  ring: null,
  shadows: [SOFT],
  glass: null,
  light: { top: 0, edge: 0 },
  words: { size: 15, weight: 600, tracking: 0, caps: false, family: 'sans', colour: '#ffffff' },
  icon: { name: 'plus', side: 'start', colour: '#ffffff', size: 1, gap: 0.4 },
  ground: 'both',
};
const STATES: LookStates = { rest: REST, hover: { fills: [ROSE], ink: '#ffe0e8' }, press: { corners: 'pill' }, off: { shadows: [] } };

test('a state is rest with what it has of its own, and follows rest in all else, whatever rest becomes', () => {
  assert.equal(lookIn(STATES, 'rest'), REST);
  const hover = lookIn(STATES, 'hover');
  assert.deepEqual([hover.fills, hover.words.colour, hover.icon!.colour, hover.shadows, hover.words.size], [[ROSE], '#ffe0e8', '#ffe0e8', [SOFT], 15]);
  const later = { ...STATES, rest: { ...REST, shadows: [], words: { ...REST.words, size: 20 }, icon: { ...REST.icon!, colour: '#00ff00' } } };
  const then = lookIn(later, 'hover');
  assert.deepEqual([then.shadows, then.words.size, then.words.colour, then.icon!.colour], [[], 20, '#ffe0e8', '#00ff00'], 'an icon of its own colour keeps it');
  assert.equal(lookIn(STATES, 'press').shape.corners, 'pill');
  assert.equal(lookIn({ ...STATES, rest: { ...REST, shape: { ...REST.shape, corners: 'circle' } } }, 'press').shape.corners, 'circle', 'a circle stays one');
});

test('states are read from text and from an object, a plain look as one with nothing else; what is not theirs is dropped', () => {
  assert.deepEqual(readLookStates(JSON.stringify(STATES)).states, STATES);
  assert.deepEqual(readLookStates(STATES).states, STATES);
  assert.deepEqual(readLookStates(REST).states, { rest: REST });
  assert.deepEqual(readLookStates(JSON.stringify(REST)).states, { rest: REST });
  const read = readLookStates({ ...STATES, hover: { size: 40, ink: 'rgb(255 0 0)', border: null }, press: {}, off: undefined, drag: { ink: '#000000' } }).states;
  assert.deepEqual(read, { rest: REST, hover: { border: null, ink: '#ff0000' } });
});

test('what cannot be read is refused, and the fault says in which state and where', () => {
  const faults = (given: unknown): (string | undefined)[] => {
    const { states, fault } = readLookStates(given);
    assert.equal(states, null);
    return [fault!.field, fault!.why];
  };
  assert.deepEqual(faults('{'), ['', 'text']);
  assert.deepEqual(faults(null), ['', 'kind']);
  assert.deepEqual(faults({ rest: { ...REST, v: 2 } }), ['rest.v', 'version']);
  assert.deepEqual(faults({ rest: REST, hover: [] }), ['hover', 'kind']);
  assert.deepEqual(faults({ rest: REST, hover: { ink: 'url(x)' } }), ['hover.ink', 'colour']);
  assert.deepEqual(faults({ rest: REST, press: { corners: 'circle' } }), ['press.corners', 'kind']);
  assert.deepEqual(faults({ rest: REST, off: { shadows: [{ ...SOFT, blur: '1' }] } }), ['off.shadows.0.blur', 'kind']);
  assert.match(readLookStates({ rest: REST, off: { shadows: [{ ...SOFT, blur: '1' }] } }).fault!.words, /^off\.shadows\.0\.blur /);
  const trap = { rest: REST, get hover(): never { throw new Error('no'); } };
  assert.deepEqual(faults(trap), ['', 'kind']);
});

test('a shadow switched off is kept, and neither drawn nor counted under the words', () => {
  const inner: LookShadow = { ...SOFT, kind: 'inner', blur: 4, opacity: 1, colour: '#ffffff', off: true };
  const look = readLook({ ...REST, shadows: [inner, { ...SOFT, off: false }] }).look!;
  assert.deepEqual(look.shadows, [inner, SOFT]);
  assert.ok(!lookVars(look)['--pu-plate-shadow']!.includes('inset'));
  assert.equal(readable(look, '#000000').words, readable(REST, '#000000').words);
  for (const off of ['yes', 1, null]) {
    const { states, fault } = readLookStates({ rest: REST, hover: { shadows: [SOFT, { ...SOFT, off }] } });
    assert.deepEqual([states, fault?.field, fault?.why, fault?.words], [null, 'hover.shadows.1.off', 'kind', 'hover.shadows.1.off is not true or false.']);
  }
});

test('written for a page: a rule for each state with something of its own, holding that alone', () => {
  const css = lookStatesCss(STATES, '#ffffff', 'buy');
  const rule = (state: string): string => css.slice(css.lastIndexOf(state)).split('}')[0]!;
  assert.ok(css.startsWith('.buy {'));
  const [hover, press, off] = [rule('.buy:is(button, a):hover'), rule('.buy:is(button, a):active'), rule('.buy:is(:disabled')];
  assert.match(hover, /--pu-plate-fills: linear-gradient\(#b03060 0 0\);/);
  assert.match(hover, /--pu-plate-ink: #ffe0e8;/);
  assert.match(hover, /--pu-plate-step: transparent;/);
  assert.ok(!/shadow|radius/.test(hover));
  // Pressed, it is under the pointer as well: what that state has is put back, and the plate deepens by itself again.
  assert.match(press, /--pu-plate-fills: linear-gradient\(#1b2a6b 0 0\);/);
  assert.match(press, /--pu-plate-radius: 999em;/);
  assert.match(press, /--pu-plate-step: var\(--pu-plate-down\);/);
  assert.match(off, /--pu-plate-shadow: none;/);
  assert.ok(!off.includes('opacity'), 'it dims by itself until it has a fill of its own');
  assert.match(lookStatesCss({ rest: REST, off: { fills: [ROSE] } }, '#ffffff'), /\.look:is\(:disabled, \[aria-disabled="true"\]\) \{\n {2}--pu-plate-fills: [^\n]+\n {2}opacity: 1;\n\}\n$/);
  assert.ok(lookStatesCss({ rest: REST }, '#ffffff', 'buy').endsWith(css.slice(css.indexOf('@media (forced-colors'), css.lastIndexOf('@media (hover: hover)')).trimEnd() + '\n'), 'nothing more with no state');
});

test('in one style, for a Label: what differs has a value for each state, all else is as at rest', () => {
  const [vars, rest] = [stateVars(STATES, '#ffffff'), lookVars(REST, '#ffffff')];
  assert.equal(vars['--pu-plate-ink'], 'var(--pu-plate-at-rest, #ffffff) var(--pu-plate-at-hover, #ffe0e8) var(--pu-plate-at-press, #ffffff) var(--pu-plate-at-off, #ffffff)');
  assert.match(vars['--pu-plate-shadow']!, /var\(--pu-plate-at-off, none\)$/);
  assert.deepEqual([vars['--pu-plate-line'], vars['--pu-plate-size'], vars['--pu-plate-down']], [rest['--pu-plate-line'], rest['--pu-plate-size'], rest['--pu-plate-down']]);
  // A fill of its own is seen as it is: no step over it, and not dimmed.
  assert.deepEqual([vars['--pu-plate-hover'], vars.opacity], ['transparent', undefined]);
  assert.equal(stateVars({ rest: REST, off: { fills: [ROSE] } }).opacity, 1);
  assert.deepEqual(stateVars({ rest: REST }, '#ffffff'), rest);
});

test('under a finger nothing is hovered: every such rule, of the sheet and of a page, is for a pointer that can rest', () => {
  const sheet = readFileSync(new URL('../styles/components/plate.css', import.meta.url), 'utf8');
  for (const [css, count] of [[sheet, 2], [lookStatesCss(STATES, '#ffffff', 'buy'), 2]] as const) {
    assert.equal(css.match(/:hover/g)!.length, count);
    assert.equal(css.match(/@media \(hover: hover\) \{\s+[^{}]+:hover[^{}]+\{/g)?.length, count);
    // Pressed, it is another rule, and stands under no such condition.
    assert.match(css, /\n(?: {2})?\.[\w-]+:is\(button, a\):active/);
  }
});
