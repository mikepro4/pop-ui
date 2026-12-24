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
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.spec.ts') && !f.endsWith('.test.ts'))) {
    const text = readFileSync(new URL(file, dir), 'utf8');
    for (const [, from] of text.matchAll(/\bfrom\s+'([^']+)'/g)) assert.match(from!, /^\.\/[a-z]+\.ts$/, `${file} imports ${from}`);
    assert.doesNotMatch(text, /\b(require|document|window)\s*[.(]/, file);
  }
});

test('the parts a page may leave out have no top-level side effects, so a bundler can drop them', () => {
  // The presets above all: a page that reads values but shows no library must not carry the list.
  for (const file of ['presets.ts', 'feel.ts', 'css.ts', 'colour.ts', 'clock.ts']) {
    const text = readFileSync(new URL(file, new URL('./', import.meta.url)), 'utf8');
    const lines = text.split('\n');
    for (const [n, line] of lines.entries()) {
      if (!/^\S/.test(line)) continue;
      if (/^(\/\/|\/\*\*| \*|\*\/|import |export (type|function|\{)|type |function |}|\)|]|;)/.test(line)) continue;
      const declared = /^(?:export )?const [\w$]+(?::[^=]+)? = (.*)$/.exec(line);
      assert.ok(declared, `${file}:${n + 1} runs at the top level: ${line}`);
      const start = declared[1]!;
      const quiet = /^(\[|\{|'|"|`|\d|-?\d|\/(?!\*)|\(|new Set<|new Map<|new WeakMap<|\/\* @__PURE__ \*\/)/.test(start) || /^\w+ =>|^\([^)]*\)(?::[^=]+)? =>/.test(start);
      assert.ok(quiet, `${file}:${n + 1} may have a side effect: ${line}`);
    }
  }
});
