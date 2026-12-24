// What is chosen is called so in every part: "3 chosen", never "3 selected" beside it. (To select all and the selection are the
// names that the commands have everywhere.)
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

test('no words of the package’s say “selected”', () => {
  const files = readdirSync(import.meta.dirname).filter((file) => /messages\.ts$/.test(file));
  assert.ok(files.length > 10);
  for (const file of files) {
    const said = readFileSync(`${import.meta.dirname}/${file}`, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '').match(/(['`])(?:(?!\1).)*\bselected\b(?:(?!\1).)*\1/gi);
    assert.deepEqual(said, null, file);
  }
});
