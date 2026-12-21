// The room's arithmetic: the steps a group of docked panels stands on, worked out from the panels' own numbers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boundsOf, heldTo, lastStep, needAt, shapeAt, stepFor, type RoomOf } from './dock-room.ts';
import { shellBounds } from './editor-shell.ts';

const layers = { id: 'layers', min: 200, max: 360, rest: 240 };
const inspector = { id: 'inspector', min: 240, max: 400, rest: 264 };
const row: RoomOf = { docks: [layers, inspector], gap: 8, least: 560, rail: 40 };

test('the steps: every panel at rest, at its least, then folded in order with the others back at rest', () => {
  assert.equal(lastStep(row), 3);
  assert.deepEqual(shapeAt(row, 0), { layers: { size: 240, folded: false }, inspector: { size: 264, folded: false } });
  assert.deepEqual(shapeAt(row, 1), { layers: { size: 200, folded: false }, inspector: { size: 240, folded: false } });
  assert.deepEqual(shapeAt(row, 2), { layers: { size: 240, folded: true }, inspector: { size: 264, folded: false } });
  assert.deepEqual(shapeAt(row, 3), { layers: { size: 240, folded: true }, inspector: { size: 264, folded: true } });
  assert.deepEqual(shapeAt(row, 9), shapeAt(row, 3), 'past the last: the last');
  assert.deepEqual(boundsOf(row), [1080, 1016, 880, 656]);
});

test('with the default panels and the shell’s 8 px a side, the widths of the fold table: 1096, 1032, 896, 672', () => {
  assert.deepEqual(shellBounds(layers, inspector), [1096, 1032, 896, 672]);
  const at = (shell: number) => stepFor(row, shell - 16);
  assert.equal(at(1440), 0);
  assert.equal(at(1096), 0);
  assert.equal(at(1095), 1);
  assert.equal(at(1032), 1);
  assert.equal(at(1031), 2, 'the start panel a rail under 1032');
  assert.equal(at(896), 2);
  assert.equal(at(895), 3, 'both rails under 896');
  assert.equal(at(672), 3);
  assert.equal(at(671), 4, 'over: the bar form under 672');
});

test('a column: the dock at rest, at its least, folded; the shell’s foot folds under 552 px tall', () => {
  const column: RoomOf = { docks: [{ id: 'timeline', min: 136, max: 600, rest: 256 }], gap: 8, least: 344, rail: 40 };
  // The column is the shell less its padding (16), its bar (40) and the gap under it (8).
  const at = (tall: number) => stepFor(column, tall - 64);
  assert.equal(at(900), 0);
  assert.equal(at(672), 0, "at rest from 672 tall");
  assert.equal(at(671), 1);
  assert.equal(at(552), 1);
  assert.equal(at(551), 2);
  assert.equal(needAt(column, 2), 344 + 8 + 40);
});

test('no panel: one step; a size held to its least and most', () => {
  assert.equal(lastStep({ docks: [], gap: 8, least: 560, rail: 40 }), 0);
  assert.equal(stepFor({ docks: [], gap: 8, least: 560, rail: 40 }, 100), 1);
  assert.equal(heldTo(100, layers), 200);
  assert.equal(heldTo(500, layers), 360);
  assert.equal(heldTo(300, layers), 300);
});
