// A part is seen wherever it is put. One that goes by its own width (it is a container), or cuts its words to fit, takes no
// width from what is in it: in a flex row, or in a column that puts what it holds in the middle, it would be a line nobody
// sees. base.css gives each a width of its own. Found in a browser, by putting every part into such places; held here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheets, selectors, type Block } from '../../scripts/styles/css.ts';

const sheets = loadSheets();
const root = (selector: string): string | undefined => /^\.pu-([a-z\d]+(?:-[a-z\d]+)*)$/.exec(selector)?.[1];
const said = (block: Block, prop: string): string | undefined => block.decls.find((one) => one.prop === prop)?.value;

/** The containers that need none. */
const OTHERS: Readonly<Record<string, string>> = {
  'dialog-layer': 'it is the whole window',
  inspector: 'it says its own, the width it has at rest',
  'sidenav-shell': 'it holds a whole page',
};

test('a part that goes by its own width has one where nothing gives it any, and gives it up where there is less room', () => {
  const rules = sheets.find((one) => one.file === 'base.css')!.blocks.filter((one) => said(one, 'contain-intrinsic-inline-size'));
  assert.deepEqual(rules.map((one) => said(one, 'contain-intrinsic-inline-size')), ['var(--pu-own-width)', 'var(--pu-own-width-wide)']);
  for (const one of rules) assert.deepEqual([said(one, 'min-inline-size'), said(one, 'max-inline-size')], ['0', '100%']);
  const have = rules.flatMap((one) => selectors(one.prelude).map(root));
  const containers = sheets.filter((one) => one.file.startsWith('components/')).flatMap((one) => one.blocks)
    .filter((one) => /\b(?:inline-)?size$/.test(said(one, 'container') ?? said(one, 'container-type') ?? ''))
    .flatMap((one) => selectors(one.prelude).map(root).filter((name) => name !== undefined));
  assert.ok(containers.length > 8);
  assert.deepEqual(containers.filter((one) => !have.includes(one) && !OTHERS[one]), [], 'a new container is in the list of base.css, or here with why it is not');
});
