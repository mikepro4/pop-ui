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
