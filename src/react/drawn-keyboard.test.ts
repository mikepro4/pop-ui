// The keyboards drawn beside the keys: each lit by what a person at that system presses, every key of a US keyboard on them,
// and every row as wide as the next.
import { dom } from './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { DrawnKeyboard, litBy } from './drawn-keyboard.ts';
import { NAMED, US_SIGNS } from './key-names.ts';
import type { Platform } from './match-keys.ts';

afterEach(cleanup);

/** What stands on the keys that are lit, in the order they are drawn. */
const lit = (keys: string, platform: Platform, other?: string): string => {
  const { host, unmount } = mount(h(DrawnKeyboard, { platform, keys, other }));
  const words = Array.from(host.querySelectorAll('[data-lit]'), (key) => key.textContent || 'Space').join(' ');
  unmount();
  return words;
};

test('a Mac lights what is written, on both its sides', () => {
  assert.equal(lit('⌘ S', 'mac'), 'S ⌘ ⌘');
  assert.equal(lit('⌥ ⇧ ⌘ V', 'mac'), '⇧ V ⇧ ⌥ ⌘ ⌘ ⌥');
  assert.equal(lit('⌃ ⌘ C', 'mac', 'Ctrl Shift C'), 'C ⌃ ⌘ ⌘');
  assert.equal(lit('Esc', 'mac'), 'esc');
  assert.equal(lit('⌫', 'mac'), '⌫');
  assert.equal(lit('↵', 'mac'), '↵');
  assert.equal(lit('⇥', 'mac'), '⇥');
  assert.equal(lit('Space', 'mac'), 'Space');
  assert.equal(lit('⇧ F9', 'mac'), 'F9 ⇧ ⇧');
});

test('Windows and Linux light a PC’s: Ctrl for ⌘ and for ⌃, Alt for ⌥, and a spelling of its own over both', () => {
  for (const platform of ['windows', 'linux', 'other'] as const) {
    assert.equal(lit('⌘ S', platform), 'S Ctrl Ctrl');
    assert.equal(lit('⌃ S', platform), 'S Ctrl Ctrl');
    assert.equal(lit('⌥ ⇧ ⌘ V', platform), 'Shift V Shift Ctrl Alt Alt Ctrl');
    assert.equal(lit('⌃ ⌘ C', platform, 'Ctrl Shift C'), 'Shift C Shift Ctrl Ctrl');
    assert.equal(lit('⌫', platform), 'Backspace');
    assert.equal(lit('⌦', platform), 'Del');
    assert.equal(lit('Home', platform), 'Home');
    assert.equal(lit('PgDn', platform), 'PgDn');
  }
});

test('a Mac has no key for ⌦, Home, End and the pages: fn is lit with the one it is pressed with', () => {
  assert.equal(lit('⌦', 'mac'), '⌫ fn');
  assert.equal(lit('Home', 'mac'), 'fn ←');
  assert.equal(lit('End', 'mac'), 'fn →');
  assert.equal(lit('PgUp', 'mac'), 'fn ↑');
  assert.equal(lit('PgDn', 'mac'), 'fn ↓');
});

test('a sign that is typed with ⇧ lights ⇧ and its key, but for +, which ⌘ takes without it', () => {
  assert.equal(lit('?', 'mac'), '⇧ / ⇧');
  assert.equal(lit('⇧ ⌘ >', 'windows'), 'Shift . Shift Ctrl Ctrl');
  assert.equal(lit('⌘ +', 'mac'), '= ⌘ ⌘');
  assert.equal(lit('⌘ −', 'mac'), '− ⌘ ⌘');
});

test('several keys, a range and what is held for a gesture are all lit; a gesture’s own word is no key', () => {
  assert.equal(lit('← →', 'mac'), '← →');
  assert.equal(lit('⌘ [ ⌘ ]', 'mac'), '[ ] ⌘ ⌘');
  assert.equal(lit('1 … 5', 'windows'), '1 2 3 4 5');
  assert.equal(lit('⌥ Drag', 'mac'), '⌥ ⌥');
  assert.equal(lit('⇧ Click', 'windows'), 'Shift Shift');
  assert.equal(lit('Space Drag', 'mac'), 'Space');
  assert.equal(lit('', 'mac'), '');
});

test('every key a table can name is on both keyboards', () => {
  const letters = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i));
  const signs = Object.values(US_SIGNS).flatMap((pair) => [...pair]);
  const every = [...letters, ...signs, 'Space', 'Home', 'End', 'Insert', ...Array.from({ length: 12 }, (_, i) => `F${i + 1}`), ...Object.keys(NAMED)];
  for (const platform of ['mac', 'windows'] as const) {
    const m = mount(h(DrawnKeyboard, { platform, keys: every.join(' ') }));
    const dark = m.all('.pu-keyboard__key:not([data-lit])').map((key) => key.textContent);
    assert.deepEqual(dark, platform === 'mac' ? ['', '⇪', '⌃', '⌥', '⌘', '⌘', '⌥'] : ['', 'Caps', 'Ctrl', 'Win', 'Alt', 'Alt', 'Fn', 'Ctrl'], platform);
    for (const keys of every) {
      // A Mac's keyboard has no Insert.
      if (platform === 'mac' && keys === 'Insert') continue;
      m.render(h(DrawnKeyboard, { platform, keys }));
      const names = [...litBy(keys, platform)];
      assert.ok(names.length > 0 && m.all('[data-lit]').length >= names.length, `${keys} on ${platform}: ${names.join(' ')}`);
    }
    m.unmount();
  }
});

test('every row is as wide as the next, in whole pixels from key to key; and a reader is told none of it', () => {
  for (const [platform, wide] of [['mac', 432], ['windows', 435.75]] as const) {
    const { host, unmount } = mount(h(DrawnKeyboard, { platform, keys: '⌘ S' }));
    const board = host.firstElementChild!;
    assert.equal(board.getAttribute('aria-hidden'), 'true');
    assert.equal(board.getAttribute('data-of'), platform === 'mac' ? 'mac' : 'pc');
    const rows = Array.from(board.children, (row) => Array.from(row.children, (place) => parseFloat(((place.matches('.pu-keyboard__pair') ? place.firstElementChild : place) as HTMLElement).style.width)));
    assert.deepEqual(rows.map((row) => row.reduce((sum, width) => sum + width + 3, -3)), Array.from({ length: 6 }, () => wide));
    unmount();
  }
});

test('a key is lit without the others being drawn again', () => {
  const m = mount(h(DrawnKeyboard, { platform: 'mac', keys: '⌘ S' }));
  const before = m.all('.pu-keyboard__key');
  m.render(h(DrawnKeyboard, { platform: 'mac', keys: '⌘ D' }));
  const after = m.all('.pu-keyboard__key');
  assert.ok(after.length === before.length && after.every((key, i) => key === before[i]));
  assert.equal(after.filter((key) => key.hasAttribute('data-lit')).map((key) => key.textContent).join(' '), 'D ⌘ ⌘');
  assert.ok(dom.document.querySelectorAll('.pu-keyboard').length === 1);
});
