import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import * as time from './index.ts';

test('the whole API is exported from one entry', () => {
  const names = ['parseEase', 'kindOf', 'curveFor', 'easeAt', 'bezier', 'bezierOf', 'spell', 'springOf', 'spellSpring', 'feel', 'feelOf', 'stronger', 'toCSS', 'valueAt', 'speedAt', 'heldAt', 'keysNear', 'applyMoves', 'commitMoves', 'mixColour', 'createClock'];
  for (const name of names) assert.equal(typeof (time as Record<string, unknown>)[name], 'function', name);
  assert.equal(time.SAME_MOMENT, 0.00001);
  assert.equal(time.PRESETS.length, 58);
  assert.equal(time.EASE_GROUPS.length, 8);
  assert.equal(typeof time.TIME.valueAt, 'function');
});

test('the model imports nothing: no package, no React, only its own files', () => {
  const dir = new URL('./', import.meta.url);
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))) {
    const text = readFileSync(new URL(file, dir), 'utf8');
    for (const [, from] of text.matchAll(/\bfrom\s+'([^']+)'/g)) assert.match(from!, /^\.\/[a-z]+\.ts$/, `${file} imports ${from}`);
    assert.doesNotMatch(text, /\b(require|document|window)\s*[.(]/, file);
  }
});
