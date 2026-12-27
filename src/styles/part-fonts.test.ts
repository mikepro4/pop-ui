// A part carries how its words are set: on a page that says nothing of it, the words of a part drawn at the end of the body (a
// popover, a tooltip, the key's popover) or standing alone (an easing's glyph) are never the browser's serif; and on one that
// sets its own in the middle, in capitals or on tall lines, those of a part are as they are anywhere. Found in a browser, by
// walking every part's root on such pages; held here by the root rules that carry it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheets, selectors } from '../../scripts/styles/css.ts';

const sheets = loadSheets();
const blocks = sheets.flatMap((s) => s.blocks).filter((b) => b.file.startsWith('components/'));
const fontOf = (selector: string): string | undefined => {
  for (const b of blocks) if (selectors(b.prelude).includes(selector)) for (const d of b.decls) if (d.prop === 'font-family' || d.prop === 'font') return d.value;
  return undefined;
};

test('the roots a page can show on their own carry the library’s font', () => {
  for (const root of ['.pu-popover', '.pu-tooltip', '.pu-keypopover', '.pu-easeglyph', '.pu-dial', '.pu-sheet', '.pu-timeline', '.pu-panel', '.pu-value', '.pu-value-row', '.pu-frame', '.pu-lights', '.pu-easerow', '.pu-easelibrary', '.pu-bezierpad', '.pu-springpad', '.pu-staggerpad', '.pu-curves', '.pu-talk', '.pu-steps', '.pu-jobs', '.pu-choice', '.pu-choice__window']) {
    assert.match(fontOf(root) ?? '', /var\(--pu-font-sans\)|var\(--pu-font-/, root);
  }
});

/** The roots whose words, if they have any, do not begin with them. */
const OTHERS: Readonly<Record<string, readonly string[]>> = {
  'it holds a page, a picture or words of the application’s own, set as those are': ['canvas', 'dock', 'frame', 'group', 'plate', 'safe-area', 'selection', 'shell', 'sidenav-shell', 'tabs', 'textinplace'],
  'it is a sign, with no word in it': ['chatbutton', 'easeglyph', 'glyph', 'iconbutton', 'keyframe', 'loupe', 'pad', 'plain-lights', 'ring', 'skeleton', 'skeleton-bar', 'skeleton-kind', 'skeleton-line', 'skeleton-row', 'skeleton-rows', 'skeleton-shape', 'skeleton-well', 'spinner', 'swatch'],
  'it stands in another part, or on the element of one': ['chat-sheet', 'checkbox', 'command-layer', 'command-sheet', 'dialog-layer', 'dialog-sheet', 'held', 'inspector', 'key-tile', 'keyboard', 'librarybrowser-sheet', 'lookrow', 'popover-sheet', 'sheet-layer', 'sheetmenu-sheet', 'suggestions-place'],
};

test('a part’s words begin with the part, whatever a page says of its own', () => {
  const rule = sheets.find((s) => s.file === 'base.css')!.blocks.find((b) => selectors(b.prelude).includes('.pu-panel'))!;
  // All that words take from what they stand in, but their size and their ink, which every part sets where they are.
  assert.deepEqual(rule.decls.map((d) => d.prop).sort(), ['font-family', 'font-style', 'font-weight', 'letter-spacing', 'line-height', 'text-align', 'text-indent', 'text-shadow', 'text-transform', 'word-spacing']);
  const begins = selectors(rule.prelude).map((one) => one.replace(/^\.pu-/, ''));
  const roots = [...new Set(blocks.flatMap((b) => [...b.prelude.matchAll(/\.pu-([a-z\d]+(?:-[a-z\d]+)*)(?![\w-])/g)].map(([, name = '']) => name)))];
  const others = Object.values(OTHERS).flat();
  assert.deepEqual(roots.filter((one) => !begins.includes(one) && !others.includes(one)).sort(), [], 'a new part’s root is in the list of base.css, or here with why it is not');
  assert.deepEqual(begins.filter((one) => !one.includes('__') && !roots.includes(one)), [], 'and what is no part any more is in neither');
  assert.deepEqual(others.filter((one) => !roots.includes(one) || begins.includes(one)), []);
});
