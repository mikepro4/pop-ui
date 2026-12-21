// Tests of the typed sums and of keeping a value inside its limits: pure functions, no DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decimalsOf, precisionOf, readTyped, roundTo, settleValue, stepFactor, unitFactor, writeValue } from './sums.ts';

const at = (current: number, more: Partial<Parameters<typeof readTyped>[1]> = {}) => ({ current, ...more });

test('plain numbers, with a point or a comma', () => {
  assert.equal(readTyped('12', at(0)), 12);
  assert.equal(readTyped('-3.5', at(0)), -3.5);
  assert.equal(readTyped('.5', at(0)), 0.5);
  assert.equal(readTyped('0,5', at(0)), 0.5);
  assert.equal(readTyped('  7  ', at(0)), 7);
  assert.equal(readTyped('\u22124', at(0)), -4, 'the typographic minus');
});

test('a single minus is a number below zero, not a change', () => {
  assert.equal(readTyped('-10', at(50)), -10);
});

test('changes to the number that is there: *2, /2, +10, --10', () => {
  assert.equal(readTyped('*2', at(40)), 80);
  assert.equal(readTyped('/2', at(40)), 20);
  assert.equal(readTyped('+10', at(40)), 50);
  assert.equal(readTyped('--10', at(40)), 30);
  assert.equal(readTyped('+ 2 * 3', at(1)), 7, 'the change takes a whole sum');
  assert.equal(readTyped('\u00d73', at(2)), 6, 'the times sign');
  assert.equal(readTyped('\u00f74', at(2)), 0.5, 'the division sign');
});

test('sums with brackets and the order of signs', () => {
  assert.equal(readTyped('100/4', at(0)), 25);
  assert.equal(readTyped('(1080-96)/2', at(0)), 492);
  assert.equal(readTyped('2+3*4', at(0)), 14);
  assert.equal(readTyped('-(2+3)', at(0)), -5);
  assert.equal(readTyped('1920 x 0.5', at(0)), 960);
  assert.equal(readTyped('3x4', at(0)), 12);
});

test('shares: 50% is half of what is there, 50 in a field of percent, 0.5 in a field from 0 to 1', () => {
  assert.equal(readTyped('50%', at(300)), 150);
  assert.equal(readTyped('50%', at(20, { unit: '%', min: 0, max: 100 })), 50);
  assert.equal(readTyped('50%', at(0.2, { min: 0, max: 1 })), 0.5);
  assert.equal(readTyped('+10%', at(200)), 220);
  assert.equal(readTyped('*50%', at(200)), 100);
});

test('units are turned into the field’s own: 500ms, 2s, 90°', () => {
  assert.equal(readTyped('500ms', at(1, { unit: 's' })), 0.5);
  assert.equal(readTyped('2s', at(0, { unit: 'ms' })), 2000);
  assert.equal(readTyped('2 s', at(0, { unit: 's' })), 2);
  assert.equal(readTyped('90°', at(0, { unit: '°' })), 90);
  assert.equal(readTyped('90deg', at(0, { unit: 'turn' })), 0.25);
  assert.equal(readTyped('0.5turn', at(0, { unit: '°' })), 180);
  assert.ok(Math.abs(readTyped('1rad', at(0, { unit: 'deg' }))! - 57.29577951308232) < 1e-12);
  assert.equal(readTyped('20px', at(0, { unit: 'px' })), 20);
  assert.equal(readTyped('20 PX', at(0, { unit: 'px' })), 20, 'a unit in capitals');
  assert.equal(readTyped('1s + 250ms', at(0, { unit: 's' })), 1.25, 'units inside a sum');
  assert.equal(readTyped('+500ms', at(1, { unit: 's' })), 1.5, 'a unit inside a change');
});

test('a field’s own table of units is added to the built-in one', () => {
  assert.equal(readTyped('3f', at(0, { unit: 's', units: { f: 1 / 30 } })), 0.1);
  assert.equal(readTyped('500ms', at(0, { unit: 'beats', units: { ms: 0.002 } })), 1);
  assert.equal(unitFactor('ms', 's'), 0.001);
  assert.equal(unitFactor('px', 's'), null);
});

test('text that is not understood gives null and changes nothing', () => {
  for (const text of ['', '   ', 'abc', '12abc', '2px3', '1e3', '*', '--', '(1+2', '1+2)', '1++', 'x2', '5/0', '20px', '500ms', '1;alert(1)', 'Math.PI']) {
    assert.equal(readTyped(text, at(10)), null, `"${text}"`);
  }
  assert.equal(readTyped('500ms', at(10, { unit: 'px' })), null, 'time in a field of pixels');
  assert.equal(readTyped('('.repeat(200) + '1' + ')'.repeat(200), at(0)), null, 'brackets past the bounded depth');
});

test('settleValue clamps to min and max and rounds to the precision', () => {
  assert.equal(settleValue(140, { min: 0, max: 100, precision: 1 }), 100);
  assert.equal(settleValue(-3, { min: 0, max: 100, precision: 1 }), 0);
  assert.equal(settleValue(0.64 + 0.001, { precision: 3 }), 0.641);
  assert.equal(settleValue(0.1 + 0.2, { precision: 3 }), 0.3);
  assert.equal(settleValue(1.005, { precision: 2 }), 1.01);
  assert.equal(settleValue(-0.0001, { precision: 2 }), 0, 'never -0');
  assert.ok(!Object.is(settleValue(-0.0001, { precision: 2 }), -0));
  assert.equal(settleValue(12.3456, { precision: 2 }), 12.35, 'a typed number is rounded to the precision, not snapped to the step');
});

test('the step’s decimals and the precision one past them', () => {
  assert.equal(decimalsOf(1), 0);
  assert.equal(decimalsOf(0.05), 2);
  assert.equal(decimalsOf(1e-3), 3);
  assert.equal(decimalsOf(1e-7), 7);
  assert.equal(decimalsOf(0), 0);
  assert.equal(precisionOf(0.01), 3);
  assert.equal(precisionOf(1), 1);
  assert.equal(roundTo(2.675, 2), 2.68);
});

test('⇧ ten steps, ⌥ a tenth, ⇧ wins over ⌥', () => {
  assert.equal(stepFactor({}), 1);
  assert.equal(stepFactor({ shiftKey: true }), 10);
  assert.equal(stepFactor({ altKey: true }), 0.1);
  assert.equal(stepFactor({ shiftKey: true, altKey: true }), 10);
});

test('a value is written in the document’s language, without grouping, between the step’s decimals and the precision', () => {
  assert.equal(writeValue(0.64, { locale: 'en', decimals: 2, precision: 3 }), '0.64');
  assert.equal(writeValue(0.641, { locale: 'en', decimals: 2, precision: 3 }), '0.641');
  assert.equal(writeValue(5, { locale: 'en', decimals: 0, precision: 1 }), '5');
  assert.equal(writeValue(1080, { locale: 'en', decimals: 0, precision: 1 }), '1080');
  assert.equal(writeValue(0.5, { locale: 'fr', decimals: 1, precision: 2 }), '0,5');
  assert.equal(writeValue(-0, { locale: 'en', decimals: 0, precision: 1 }), '0');
  assert.equal(writeValue(2, { locale: 'not a language!', decimals: 0, precision: 1 }), '2');
  assert.equal(readTyped(writeValue(0.5, { locale: 'fr', decimals: 1, precision: 2 }), at(0)), 0.5, 'what is written can be typed back');
});
