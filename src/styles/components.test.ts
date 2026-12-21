// The components' CSS, read as text: every rule scoped to POP UI's own classes, in the components layer; the craft
// rules that can be read from a stylesheet (a menu line on one line and the menu as wide as its longest line, the
// word in the middle of a button, no coloured line along one edge, a press that gives only by the scope's token,
// white words only on the accent's fill); and every size a part reads set by each density scope.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHEETS, loadSheets, props, selectors, type Block } from '../../scripts/styles/css.ts';
import { PRELUDE, blockOf } from '../../scripts/styles/contrast.ts';

const sheets = loadSheets();
const parts = sheets.filter((s) => s.file.startsWith('components/'));
const blocks = parts.flatMap((s) => s.blocks);
const rule = (selector: string): Block[] => blocks.filter((b) => selectors(b.prelude).some((s) => s === selector));
const decl = (selector: string, prop: string): string | undefined => {
  for (const b of rule(selector)) for (const d of b.decls) if (d.prop === prop) return d.value;
  return undefined;
};

test('every component sheet is imported and sits in the components layer', () => {
  assert.ok(parts.length >= 5);
  for (const s of parts) assert.ok(SHEETS.includes(s.file as (typeof SHEETS)[number]));
  for (const b of blocks) assert.equal(b.path[0], '@layer pop-ui.components', `${b.file}: ${b.path.join(' > ')}`);
});

test('every rule is scoped to POP UI’s own classes (or is a step of its own keyframes)', () => {
  for (const b of blocks) {
    if (b.path.some((p) => p.startsWith('@keyframes'))) continue;
    // A nested rule (&…) belongs to the rule it sits in, which the walk reads as its own block.
    const scoped = b.path.filter((p) => !p.startsWith('@')).some((p) => /\.pu-/.test(p));
    assert.ok(scoped, `${b.file}: ${b.path.join(' > ')}`);
  }
});

test('a menu line is one line, and the menu is as wide as its longest line, up to the window less 16 px', () => {
  assert.equal(decl('.pu-menu__line', 'white-space'), 'nowrap');
  assert.equal(decl('.pu-menu', 'width'), 'max-content');
  assert.equal(decl('.pu-menu', 'min-width'), 'var(--pu-menu-min)');
  assert.equal(decl('.pu-menu', 'max-width'), 'calc(100vw - 16px)');
  assert.equal(decl('.pu-menu__group', 'white-space'), 'nowrap');
  assert.equal(decl('.pu-tooltip__line', 'white-space'), 'nowrap');
});

test('a button’s word stands in the middle: equal padding, centred, never wrapped; its height from the scope', () => {
  assert.equal(decl('.pu-button', 'padding'), '0 var(--pu-button-pad)');
  assert.equal(decl('.pu-button', 'justify-content'), 'center');
  assert.equal(decl('.pu-button', 'white-space'), 'nowrap');
  assert.equal(decl('.pu-button', 'height'), 'var(--pu-button-h)');
  assert.equal(decl('.pu-iconbutton', 'width'), 'var(--pu-iconbutton)');
  assert.equal(decl('.pu-iconbutton', 'height'), 'var(--pu-iconbutton)');
});

test('no coloured line along one edge of a rounded shape: no one-sided borders, no inset edge shadows', () => {
  for (const b of blocks)
    for (const d of b.decls) {
      assert.ok(!/^border-(left|right|bottom|inline|block)/.test(d.prop), `${b.file}: ${b.prelude} sets ${d.prop}`);
      if (d.prop === 'border-top-color') assert.ok(b.decls.some((x) => x.prop === 'border-radius' && /round/.test(x.value)), 'only a spinner turns a quarter of its ring');
      if (d.prop === 'box-shadow') assert.ok(!/inset\s+-?\d+px\s+0\s+0\s|inset\s+0\s+-?\d+px\s+0\s/.test(d.value), `${b.prelude}: ${d.value}`);
    }
});

test('a press gives only by the scope’s token (nothing scales under a thumb); opening scales by the motion token', () => {
  for (const b of blocks)
    for (const d of b.decls)
      if (d.prop === 'scale' || d.prop === 'transform') {
        const opening = b.path.some((p) => p.startsWith('@keyframes'));
        assert.equal(d.value, opening ? 'var(--pu-open-scale)' : 'var(--pu-press-scale)', `${b.prelude}`);
      }
});

test('white words only on the accent’s fill, never on the plain accent', () => {
  for (const b of blocks)
    if (b.decls.some((d) => d.prop === 'color' && d.value === 'var(--pu-on-accent)'))
      assert.ok(b.decls.some((d) => d.prop === 'background' && /--pu-accent-fill/.test(d.value)), `${b.prelude}`);
  for (const b of blocks) for (const d of b.decls) if (d.prop === 'background') assert.notEqual(d.value, 'var(--pu-accent)', b.prelude);
});

test('floating parts take no room until placed, and a tooltip takes no press', () => {
  for (const s of ['.pu-menu', '.pu-popover', '.pu-tooltip']) {
    assert.equal(decl(s, 'position'), 'fixed', s);
    assert.equal(decl(s, 'visibility'), 'hidden', s);
  }
  assert.equal(decl('.pu-tooltip', 'pointer-events'), 'none');
});

test('every density scope sets the measures the buttons read', () => {
  for (const [scope, h, pad, square] of [
    ['compact', '24px', '10px', '24px'],
    ['comfortable', '32px', '16px', '32px'],
    ['touch', '44px', '16px', '44px'],
  ] as const) {
    const map = props(blockOf(sheets, PRELUDE[scope]));
    assert.equal(map.get('--pu-button-h'), h, scope);
    assert.equal(map.get('--pu-button-pad'), pad, scope);
    assert.equal(map.get('--pu-iconbutton'), square, scope);
  }
});
