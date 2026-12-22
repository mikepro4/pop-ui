// The stylesheets of choosing and typing read as text: segments of one width whose word never changes weight, a list as
// wide as its longest line, a true pill and a true circle, a field a finger can type in without a zoom, measures from
// the density scope, and an indicator for every state that matters in a contrast theme.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheets, props, selectors, type Block } from '../../scripts/styles/css.ts';
import { PRELUDE, blockOf } from '../../scripts/styles/contrast.ts';

const sheets = loadSheets();
const FILES = ['field', 'segmented', 'select', 'toggle', 'text-field'].map((f) => `components/${f}.css`);
const blocks = sheets.filter((s) => FILES.includes(s.file)).flatMap((s) => s.blocks);
const forced = (b: Block): boolean => b.path.includes('@media (forced-colors: active)');
const decl = (selector: string, prop: string, contrast = false): string | undefined => {
  // The last one written: these rules weigh the same.
  let value: string | undefined;
  for (const b of blocks) if (forced(b) === contrast && selectors(b.prelude).includes(selector)) for (const d of b.decls) if (d.prop === prop) value = d.value;
  return value;
};

test('segments are of one width whatever is chosen, and no state of theirs changes a weight or a size', () => {
  assert.equal(decl('.pu-segmented__track', 'grid-auto-columns'), 'minmax(0, 1fr)');
  assert.equal(decl('.pu-segmented__track', 'grid-auto-flow'), 'column');
  assert.equal(decl('.pu-segmented__segment', 'white-space'), 'nowrap');
  assert.equal(decl('.pu-segmented__word', 'text-overflow'), 'ellipsis');
  for (const b of blocks.filter((x) => x.file === 'components/segmented.css'))
    if (/\[data-chosen\]|:hover|:active|:focus/.test(b.prelude)) for (const d of b.decls) assert.ok(!/^(font|padding|width|height|margin|transform|scale)/.test(d.prop), `${b.prelude}: ${d.prop}`);
});

test('a Select’s list is as wide as its longest line, never held to the menu’s least; twelve lines, then it scrolls', () => {
  assert.equal(decl('.pu-select__list', 'min-width'), '0', 'the field’s width is written on it');
  assert.equal(decl('.pu-select__list', 'width'), undefined, 'the menu’s: max-content');
  assert.equal(decl('.pu-select__list', '--pu-select-most'), '12');
  assert.match(decl('.pu-select__list > .pu-select__scroll', 'max-height') ?? '', /var\(--pu-select-most\)/);
  for (const b of blocks) if (/chevron/.test(b.prelude)) for (const d of b.decls) assert.ok(!/^(rotate|transform|transition)/.test(d.prop), 'the chevron never turns');
});

test('a switch is a true pill with a true circle in it, whatever corner the theme draws', () => {
  for (const part of ['.pu-switch__track', '.pu-switch__thumb']) assert.equal(decl(part, 'corner-shape'), 'round', part);
});

test('under a finger a text is 16 px, a control 44 px tall, a switch 44 by 26, a box 22, an area at least 88', () => {
  assert.match(decl('.pu-textfield__input', 'font') ?? '', /var\(--pu-font-field\)/);
  assert.match(decl('.pu-textarea__input', 'font') ?? '', /var\(--pu-type-field\)/);
  assert.match(decl('.pu-select__query', 'font') ?? '', /var\(--pu-font-field\)/);
  for (const part of ['.pu-segmented__track', '.pu-select__field', '.pu-textfield__well']) assert.equal(decl(part, 'height'), 'var(--pu-value-height)', part);
  assert.equal(decl('.pu-toggle__target', 'min-height'), 'var(--pu-value-height)');
  const wanted = { compact: ['24px', '12px', '28px', '16px', '14px'], comfortable: ['32px', '15px', '32px', '20px', '18px'], touch: ['44px', '16px', '44px', '26px', '22px'] } as const;
  for (const [scope, sizes] of Object.entries(wanted)) {
    const map = props(blockOf(sheets, PRELUDE[scope as keyof typeof wanted]));
    assert.deepEqual(['--pu-value-height', '--pu-type-field', '--pu-switch-w', '--pu-switch-h', '--pu-checkbox-box'].map((n) => map.get(n)), sizes, scope);
  }
  assert.equal(props(blockOf(sheets, PRELUDE.touch)).get('--pu-textarea-least'), '88px');
});

test('a hold selects none of their words, and a text field still selects its own', () => {
  assert.equal(decl('.pu-field', 'user-select'), 'none');
  assert.equal(decl('.pu-field', '-webkit-touch-callout'), 'none');
  assert.equal(decl('.pu-textfield__input', 'user-select'), 'text');
  assert.equal(decl('.pu-textarea__input', '-webkit-user-select'), 'text');
});

test('a contrast theme: what is chosen or on is Highlight, every control keeps an edge, what is off is GrayText', () => {
  assert.equal(decl('.pu-segmented .pu-segmented__segment[data-chosen]', 'background', true), 'Highlight');
  assert.equal(decl('.pu-switch .pu-toggle__input:checked + .pu-switch__track', 'background', true), 'Highlight');
  for (const part of ['.pu-segmented__track', '.pu-switch__track', '.pu-checkbox__box', '.pu-textfield__well']) assert.match(decl(part, 'outline', true) ?? '', /solid ButtonText/, part);
  assert.match(decl('.pu-select__field', 'border', true) ?? '', /solid ButtonText/);
  assert.equal(decl('.pu-segmented__segment[aria-disabled]', 'color', true), 'GrayText');
  assert.equal(decl('.pu-select__lines .pu-menu__line[aria-disabled]', 'color', true), 'GrayText');
});

test('a control that is wrong has the danger ring, a switch’s track too, and the focus ring still shows over it', () => {
  const at = (selector: string): number => blocks.findIndex((b) => !forced(b) && selectors(b.prelude).includes(selector) && b.decls.some((d) => d.prop === 'box-shadow'));
  for (const [wrong, focus] of [['.pu-switch[data-wrong] .pu-switch__track', '.pu-toggle__input:focus-visible + .pu-switch__track'], ['.pu-checkbox[data-wrong] .pu-checkbox__box', '.pu-toggle__input:focus-visible + .pu-checkbox__box']] as const) {
    assert.equal(decl(wrong, 'box-shadow'), 'inset 0 0 0 1px var(--pu-danger)');
    // As many classes in each, so the later wins.
    assert.ok(at(wrong) >= 0 && at(focus) > at(wrong), focus);
  }
});

test('a switch or a box with no words beside it is still a finger’s target', () => {
  assert.equal(decl('.pu-toggle__end:only-child > .pu-toggle__target', 'min-width'), 'var(--pu-target)');
  assert.equal(props(blockOf(sheets, PRELUDE.touch)).get('--pu-target'), '44px');
});
