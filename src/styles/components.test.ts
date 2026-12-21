// The components' stylesheets read as text: every state a part marks has its look, every class a part draws has its
// rule, the parts read only tokens that exist, and nothing in them sizes itself by a prop.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { SHEETS, STYLES_DIR, loadSheets, selectors } from '../../scripts/styles/css.ts';

const REACT_DIR = new URL('../react/', import.meta.url);
const sheets = loadSheets().filter((s) => s.file.startsWith('components/'));
const allSelectors = sheets.flatMap((s) => s.blocks.flatMap((b) => selectors(b.prelude)));
const has = (pattern: RegExp, what: string) => assert.ok(allSelectors.some((s) => pattern.test(s)), `no rule for ${what}`);

test('every component stylesheet is imported by index.css and sits in the components layer', () => {
  const files = readdirSync(STYLES_DIR + 'components').filter((f) => f.endsWith('.css'));
  for (const f of files) assert.ok((SHEETS as readonly string[]).includes(`components/${f}`), f);
  for (const s of sheets) for (const b of s.blocks) assert.equal(b.path[0], '@layer pop-ui.components', `${s.file}: ${b.prelude}`);
});

test('Value: a look for each of its states', () => {
  has(/\.pu-value\b.*__well:hover/, 'hover');
  has(/\.pu-value\[data-look="track"\].*:active/, 'pressed (a track only)');
  has(/__well:focus-within/, 'focus (a field)');
  for (const state of ['dragging', 'scrubbing', 'disabled', 'mixed', 'error', 'loading'])
    has(new RegExp(`\\.pu-value\\[data-state="${state}"\\]`), state);
  has(/\.pu-value\[data-keyed="some"\]/, 'between');
  assert.ok(!allSelectors.some((s) => /\.pu-value\[data-state="keyed"\]/.test(s)), 'keyed is drawn as at rest');
});

test('ValueRow: the name’s ink for each state, and the empty diamond shown on hover and focus', () => {
  for (const mark of ['data-changed', 'data-keyed', 'data-state="scrubbing"', 'data-disabled']) has(new RegExp(`\\.pu-value-row\\[${mark.replace(/[[\]"]/g, '\\$&')}\\] \\.pu-value-row__name`), mark);
  has(/\.pu-value-row\[data-stacked\]/, 'stacked');
  has(/\.pu-value-row:hover .*\[data-state="none"\]/, 'the empty diamond on hover');
  has(/\.pu-value-row:focus-within .*\[data-state="none"\]/, 'the empty diamond on focus');
  const text = readFileSync(STYLES_DIR + 'components/value-row.css', 'utf8');
  assert.match(text, /@container \(min-width: 320px\)/, 'the wider name from a 320 px row');
  assert.match(text, /container-type: inline-size/);
});

test('ValueRow: the container query measures the row itself, and under a finger the row is stacked', () => {
  const blocks = sheets.find((s) => s.file === 'components/value-row.css')!.blocks;
  const container = blocks.filter((b) => b.decls.some((d) => d.prop === 'container-type'));
  assert.deepEqual(container.map((b) => b.prelude), ['.pu-value-row']);
  // A padding on the container is taken out of what @container measures: 320 px would then be 320 px inside the inset.
  assert.deepEqual(container[0]!.decls.filter((d) => /^padding|^border/.test(d.prop)).map((d) => d.prop), [], 'no padding or border on the container');
  const grid = blocks.find((b) => b.prelude === '.pu-value-row__grid')!;
  assert.ok(grid.decls.some((d) => d.prop === 'padding-inline' && d.value === 'var(--pu-row-inset)'), 'the inset is the grid’s');
  assert.ok(grid.decls.some((d) => d.prop === 'grid-template-areas' && d.value === 'var(--pu-row-areas)'), 'the scope chooses the form');
  const scopes = readFileSync(STYLES_DIR + 'scopes.css', 'utf8');
  const areas = [...scopes.matchAll(/--pu-row-areas: ([^;]+);/g)].map((m) => m[1]);
  assert.deepEqual(areas, ['"head control key"', '"head control key"', '"head head key" "control control control"', '"head head key" "control control control"'], 'one line at a desk; under touch, chosen or by the pointer, stacked');
});

test('Keyframe: three shapes, hover, pressed and disabled in one box', () => {
  has(/\.pu-keyframe\[data-state="here"\] \.pu-keyframe__shape/, 'here, filled');
  has(/\.pu-keyframe__dot/, 'some, the dot');
  has(/\.pu-keyframe:not\(:disabled\):hover/, 'hover');
  has(/\.pu-keyframe:not\(:disabled\):active/, 'pressed');
  has(/\.pu-keyframe:disabled/, 'disabled');
  const text = readFileSync(STYLES_DIR + 'components/keyframe.css', 'utf8');
  for (const p of ['width: var(--pu-row-key)', 'height: var(--pu-row-key)']) assert.ok(text.includes(p), p);
});

test('every pu- class a component draws has a rule, and every rule’s class is drawn by a component', () => {
  const sources = readdirSync(REACT_DIR).filter((f) => f.endsWith('.ts') && !f.includes('.test'));
  const drawn = new Set<string>();
  for (const f of sources)
    for (const m of readFileSync(new URL(f, REACT_DIR), 'utf8').matchAll(/className: (?:'|`|theirs \? `\$\{theirs\} )(pu-[a-z0-9_-]+)/g)) drawn.add(m[1] ?? '');
  const styled = new Set(allSelectors.flatMap((s) => [...s.matchAll(/\.(pu-[a-z0-9_-]+)/g)].map((m) => m[1] ?? '')));
  assert.deepEqual([...drawn].filter((c) => !styled.has(c)).sort(), []);
  assert.deepEqual([...styled].filter((c) => !drawn.has(c)).sort(), []);
});

test('a circle is a true circle and nothing draws a line along one edge of a rounded shape', () => {
  for (const s of sheets)
    for (const b of s.blocks)
      for (const d of b.decls) {
        assert.ok(!/^border-(left|right|top|bottom)$/.test(d.prop), `${s.file}: ${b.prelude} draws ${d.prop}`);
        if (d.prop === 'box-shadow') assert.ok(!/inset\s+-?\d+px\s+0\s+0\s+0|inset\s+0\s+-?\d+px\s+0\s+0/.test(d.value) || /inset 0 0 0/.test(d.value), `${b.prelude}: a shadow along one edge`);
      }
});
