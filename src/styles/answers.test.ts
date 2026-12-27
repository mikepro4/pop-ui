// The surfaces that answer, their stylesheets read as text: each scope's measures; a badge's true pill, what hangs it off
// its parent and lets every press through; an empty place in the middle of its place, its picture flat; and what each of
// them keeps in a contrast theme. What only a browser shows (where the ink stands, what covers what) is measured in one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheets, props, selectors, type Block } from '../../scripts/styles/css.ts';
import { PRELUDE, blockOf } from '../../scripts/styles/contrast.ts';
import { CLOSE_MS, DIM_MS } from '../react/sheet.ts';

const sheets = loadSheets();
const forced = '@media (forced-colors: active)';
/** The declarations of one sheet's rules whose chain of selectors, joined, is `where`; in a media block only if named. */
function reader(file: string) {
  const { blocks } = sheets.find((s) => s.file === `components/${file}.css`)!;
  const at = (where: string, under?: string): Block[] =>
    blocks.filter((b) => {
      const chain = b.path.filter((p) => !p.startsWith('@'));
      const joined = chain.slice(1).reduce((all, p) => all.flatMap((a) => selectors(p).map((s) => s.replaceAll('&', a))), selectors(chain[0] ?? ''));
      return joined.includes(where) && (under ? b.path.includes(under) : !b.path.some((p) => p.startsWith('@media')));
    });
  return { blocks, decl: (where: string, prop: string, under?: string): string | undefined => at(where, under).flatMap((b) => b.decls).findLast((d) => d.prop === prop)?.value };
}

test('every scope sets the measures: badges of 16, 20 and 22 px, toasts of 36 and 48 with 44 px to press under a finger, tiles of 24 and 44', () => {
  const names = ['--pu-badge-h', '--pu-badge-on-h', '--pu-badge-pad', '--pu-badge-type', '--pu-badge-count', '--pu-badge-dot', '--pu-empty-icon', '--pu-empty-side', '--pu-toast-h', '--pu-toast-act', '--pu-toast-act-gap'];
  const want = {
    compact: ['16px', '14px', '6px', '11px', '10px', '6px', '24px', '24px', '36px', '24px', '4px'],
    comfortable: ['20px', '14px', '8px', '12px', '10px', '6px', '24px', '24px', '36px', '24px', '4px'],
    touch: ['22px', '20px', '8px', '13px', '12px', '8px', '44px', '16px', '48px', '44px', '8px'],
  } as const;
  for (const [scope, values] of Object.entries(want)) {
    const map = props(blockOf(sheets, PRELUDE[scope as keyof typeof want]));
    assert.deepEqual(names.map((n) => map.get(n)), [...values], scope);
  }
});

test('a badge is a true pill, never narrower than it is tall, its word in the middle with the same room at both sides', () => {
  const { decl } = reader('badge');
  assert.equal(decl('.pu-badge', 'border-radius'), 'calc(var(--pu-badge-h) / 2)', 'half its height: a round corner of 50% is an oval');
  assert.equal(decl('.pu-badge', 'corner-shape'), 'round');
  assert.equal(decl('.pu-badge', 'min-inline-size'), 'var(--pu-badge-h)');
  assert.equal(decl('.pu-badge', 'justify-content'), 'center');
  assert.equal(decl('.pu-badge', 'padding-inline'), 'var(--pu-badge-pad)');
  assert.equal(decl('.pu-badge[data-form="count"]', 'padding-inline'), 'calc(var(--pu-badge-h) / 4)', 'one figure stands in a circle');
  assert.equal(decl('.pu-badge[data-form="count"]', 'font-variant-numeric'), 'tabular-nums');
  assert.equal(decl('.pu-badge__word', 'text-box'), 'trim-both cap alphabetic');
  assert.equal(decl('.pu-badge__word', 'overflow'), undefined, 'cut at its end alone: what hangs under the line is whole');
  assert.deepEqual([decl('.pu-badge__dot', 'inline-size'), decl('.pu-badge__dot', 'block-size'), decl('.pu-badge__dot', 'corner-shape')], ['var(--pu-badge-dot)', 'var(--pu-badge-dot)', 'round']);
});

test('hung off its parent it is out of the flow, opaque, and every press goes through it', () => {
  const { decl } = reader('badge');
  const hung = '.pu-badge[data-on]';
  const pill = `${hung}:not([data-form="dot"])`;
  assert.deepEqual([decl(hung, 'position'), decl(hung, 'pointer-events')], ['absolute', 'none']);
  assert.deepEqual([decl(hung, 'inset-block-start'), decl(hung, 'inset-inline-end')], ['calc(-1 * var(--pu-badge-over))', 'calc(-1 * var(--pu-badge-over))']);
  assert.match(decl(pill, 'background') ?? '', / var\(--pu-badge-ground\)$/);
  assert.match(decl(pill, 'inset-block-start') ?? '', /^min\(-1 \* var\(--pu-badge-over\), 50% - /, 'its foot over a word in the middle, and never less than past the edge');
  assert.deepEqual([decl(pill, 'translate'), decl(`${pill}:dir(rtl)`, 'translate')], ['-50% 0', '50% 0'], 'its middle stays as it grows');
});

test('an empty place stands in the middle of its place and draws no box of its own: no ground, no line, no shadow', () => {
  const { blocks, decl } = reader('empty-state');
  assert.deepEqual([decl('.pu-empty', 'align-items'), decl('.pu-empty', 'justify-content'), decl('.pu-empty', 'text-align')], ['center', 'center', 'center']);
  assert.equal(decl('.pu-empty:only-child', 'min-block-size'), '100%');
  assert.equal(decl('.pu-empty__text', 'max-inline-size'), 'min(100%, var(--pu-empty-text))');
  assert.equal(decl('.pu-empty__picture', 'max-inline-size'), 'var(--pu-empty-picture)');
  assert.equal(decl('.pu-empty__title', '-webkit-line-clamp'), '2');
  for (const b of blocks) for (const d of b.decls) assert.ok(!['box-shadow', 'filter', 'border', 'outline'].includes(d.prop) && (d.prop !== 'background' || b.prelude === '.pu-empty__icon'), `${b.path.join(' ')} sets ${d.prop}`);
});

test('why a try failed is drawn over a dialog’s buttons, which stand still: the window is drawn up by its room, no part of the room it takes, and may stand in what is kept clear over it; tried again, that room alone is left', () => {
  const { decl } = reader('dialog');
  assert.equal(decl('.pu-dialog', 'margin-top'), 'calc(-1 * var(--pu-dialog-why))');
  assert.match(decl('.pu-dialog-layer', 'grid-template-rows') ?? '', /^minmax\(calc\(var\(--pu-dialog-away\) \+ var\(--pu-dialog-why\)\), 1fr\) /);
  assert.equal(decl('.pu-dialog__error', 'box-sizing'), 'border-box', 'its height is all of its room');
  assert.ok(['margin', 'margin-top', 'margin-bottom', 'margin-block'].every((prop) => decl('.pu-dialog__error', prop) === undefined));
  assert.equal(decl('.pu-dialog__error[aria-hidden="true"]', 'visibility'), 'hidden');
});

test('what scrolls in a dialog, or has nowhere to go in it, stops at its edge, in both its forms', () => {
  for (const [file, surface] of [['dialog', '.pu-dialog'], ['sheet', '.pu-sheet']] as const) {
    assert.deepEqual([reader(file).decl(surface, 'overflow'), reader(file).decl(surface, 'overscroll-behavior')], ['hidden', 'contain']);
  }
});

test('one dialog gives way to another: the scrim that comes begins where the page is, and the one that goes is seen no more, or stays to its end', () => {
  for (const [file, closed, name] of [['dialog', '.pu-dialog-layer[data-state="closed"] > .pu-dialog__scrim', '--pu-dialog-dim'], ['sheet', '.pu-sheet-layer[data-closing] > .pu-sheet__scrim', '--pu-sheet-dim']] as const) {
    const { blocks, decl } = reader(file);
    const first = blocks.filter((b) => b.path.some((p) => p === '@starting-style' || p === '@keyframes pu-sheet-fade') && b.decls.some((d) => d.value === `var(${name})` && d.prop === 'opacity'));
    assert.equal(first.length, 1, file);
    assert.deepEqual([decl(closed, 'opacity'), decl(`${closed}[data-stays]`, 'opacity'), decl(`${closed}[data-given]`, 'visibility')], ['0', '1', 'hidden'], file);
    // Under both it waits before it goes, and is gone as they are.
    const waits = reader('dialog').decl(file === 'dialog' ? closed : `${closed}:has(+ .pu-dialog-sheet)`, 'transition');
    assert.equal(waits, `opacity calc(var(--pu-duration-sheet-close) / 2) var(--pu-ease-colour) ${DIM_MS}ms`, file);
    assert.equal(DIM_MS, CLOSE_MS / 2);
    // Whatever becomes of its inert mark, what goes takes no press from the page.
    assert.equal(decl(file === 'dialog' ? '.pu-dialog-layer[data-state="closed"]' : closed, 'pointer-events'), 'none', file);
  }
});

test('in a contrast theme a badge keeps an edge, a dot is the theme’s text, and a dialog and a toast keep theirs', () => {
  const badge = reader('badge');
  const pill = '.pu-badge.pu-badge:is([data-form="word"], [data-form="count"])';
  assert.deepEqual(['forced-color-adjust', 'border', 'background', 'color'].map((p) => badge.decl(pill, p, forced)), ['none', '1px solid CanvasText', 'Canvas', 'CanvasText']);
  assert.equal(badge.decl('.pu-badge > .pu-badge__dot.pu-badge__dot', 'background', forced), 'CanvasText');
  for (const file of ['dialog', 'toast']) assert.ok(reader(file).blocks.some((b) => b.path.includes(forced)), file);
});

test('two lines of a notice, where they are asked for, are there in a window of any width', () => {
  const { blocks, decl } = reader('toast');
  assert.deepEqual(blocks.flatMap((b) => b.path).filter((p) => p.startsWith('@container')), []);
  assert.equal(decl('.pu-toasts[data-lines] .pu-toast__line', 'white-space'), 'normal');
  assert.equal(decl('.pu-toasts[data-lines] .pu-toast__line > span', '-webkit-line-clamp'), '2');
  assert.equal(decl('.pu-toasts[data-lines] .pu-toast', 'height'), 'auto');
});

test('toasts that make room for one more go up together and set off slowly, the one pushed out too; the new one is seen once they are on their way', () => {
  const { decl } = reader('toast');
  const going = decl('.pu-toast', 'transition')!;
  assert.match(going, /translate var\(--pu-duration-open\) var\(--pu-ease-colour\)/);
  assert.match(going, /opacity calc\(var\(--pu-duration-open\) \* 0\.7\) var\(--pu-ease-colour\) calc\(var\(--pu-duration-open\) \* 0\.3\)/);
  assert.equal(decl('.pu-toast[data-state="closed"]', 'transition-duration'), 'var(--pu-duration-open), var(--pu-duration-close)');
});
