// For tests only (named *.test-helper.ts, so a published build leaves it out with the tests): a failed assertion on a
// value too large to print, a DOM node, an event, a React element, says one short line instead of taking the
// machine's memory.
//
// The work is done by scripts/bounded-assert.mjs, which the test runner (`npm test`) already loads into every test
// process. Importing it here as well covers a DOM test that is run by hand, outside the runner: dom.test-helper.ts
// imports this file first.
//
// `same(actual, expected, message?)` is the plain way to say "these are the same node".
export { same } from '../../scripts/bounded-assert.mjs';
