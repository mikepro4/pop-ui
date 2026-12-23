// A part carries its font: on a page that sets none, the words of a part drawn at the end of the body (a popover, a
// tooltip, the key's popover) or standing alone (an easing's glyph) are never the browser's serif. Found in a browser
// by walking every part's root on such a page; held here by the root rules that carry the font.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheets, selectors } from '../../scripts/styles/css.ts';

const blocks = loadSheets().flatMap((s) => s.blocks).filter((b) => b.file.startsWith('components/'));
const fontOf = (selector: string): string | undefined => {
  for (const b of blocks) if (selectors(b.prelude).includes(selector)) for (const d of b.decls) if (d.prop === 'font-family' || d.prop === 'font') return d.value;
  return undefined;
};

test('the roots a page can show on their own carry the library’s font', () => {
  for (const root of ['.pu-popover', '.pu-tooltip', '.pu-keypopover', '.pu-easeglyph', '.pu-dial', '.pu-sheet', '.pu-timeline', '.pu-panel', '.pu-value', '.pu-value-row', '.pu-frame', '.pu-lights', '.pu-easerow', '.pu-easelibrary', '.pu-bezierpad', '.pu-springpad', '.pu-staggerpad', '.pu-curves', '.pu-talk', '.pu-steps', '.pu-jobs', '.pu-choice', '.pu-choice__window']) {
    assert.match(fontOf(root) ?? '', /var\(--pu-font-sans\)|var\(--pu-font-/, root);
  }
});
