// The react entry exports the motion core's hooks.
import './dom.test-helper.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as entry from './index.ts';

test('the react entry exports every hook of the motion core', () => {
  for (const name of ['useValue', 'usePointerDrag', 'useTrackpad', 'useTouchView', 'useLongPress', 'useHistory', 'MessagesProvider']) {
    assert.equal(typeof (entry as Record<string, unknown>)[name], 'function', name);
  }
});

test('the react entry exports the shell’s parts and the Dial, with their compound parts', () => {
  const all = entry as Record<string, unknown>;
  for (const name of ['Sheet', 'useSheetStack', 'SafeArea', 'useSafeArea', 'Panel', 'Section', 'Dial']) assert.equal(typeof all[name], 'function', name);
  assert.equal(typeof (all.Sheet as { Stack?: unknown }).Stack, 'function', 'Sheet.Stack');
  assert.equal(typeof (all.Section as { Group?: unknown }).Group, 'function', 'Section.Group');
  assert.equal(typeof (all.Dial as { Pad?: unknown }).Pad, 'function', 'Dial.Pad');
});
