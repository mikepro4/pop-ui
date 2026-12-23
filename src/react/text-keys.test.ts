// The keys a text being typed in keeps to itself, and those it lets the application have, on a Mac and elsewhere.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Platform } from './match-keys.ts';
import { keepsKey, type TextPress } from './text-keys.ts';

const HELD = { '⌘': 'metaKey', '⌃': 'ctrlKey', '⌥': 'altKey', '⇧': 'shiftKey' } as const;
/** "⇧ ⌘ ArrowLeft" as a press. A letter's place on the keyboard is its own. */
function pressOf(words: string): TextPress {
  const parts = words.split(' ');
  const key = parts.pop()!;
  const press: TextPress = { key: key === 'Space' ? ' ' : key, code: /^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : key, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false };
  for (const part of parts) press[HELD[part as keyof typeof HELD]] = true;
  return press;
}
const MOVES = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'Backspace', 'Delete'];
const every = (held: string[], keys: string[]) => held.flatMap((h) => keys.map((k) => (h ? `${h} ${k}` : k)));

const KEPT: Record<string, string[]> = {
  mac: [
    ...every(['', '⇧', '⌥', '⌥ ⇧'], ['a', 'K', '7', 'é', 'Space', 'Enter', 'PageUp', 'PageDown', 'Dead', ...MOVES]),
    ...every(['⌘', '⇧ ⌘', '⌃', '⌃ ⇧'], MOVES),
    '⌘ a', '⌘ c', '⌘ x', '⌘ v', '⇧ ⌘ V', '⌥ ⇧ ⌘ v', '⌘ z', '⇧ ⌘ Z',
    '⌃ a', '⌃ e', '⌃ k', '⌃ h', '⌃ d', '⌃ t', '⌃ y', '⌃ ⇧ F', '⌃ ⌥ b', '⌃ ⌥ Backspace',
  ],
  windows: [
    ...every(['', '⇧'], ['a', 'K', '7', 'é', 'Space', 'Enter', 'PageUp', 'Insert', ...MOVES]),
    ...every(['⌃', '⌃ ⇧'], MOVES),
    '⌃ a', '⌃ c', '⌃ x', '⌃ v', '⌃ ⇧ V', '⌃ Insert', '⌥ Backspace', '⌃ z', '⌃ ⇧ Z', '⌃ y',
  ],
};
const PASSED: Record<string, string[]> = {
  mac: ['⌘ s', '⌘ y', '⌃ z', '⌘ k', '⌘ d', '⇧ ⌘ a', '⇧ ⌘ C', '⌥ ⌘ c', '⌥ ⌘ v', '⌥ ⌘ ArrowLeft', '⌘ PageDown', '⌘ Enter', '⌃ s', '⌃ ⌘ f', 'Tab', 'Escape', 'F5', '⇧ F10', 'Shift', '⇧ Meta'],
  windows: ['⌃ s', '⌃ k', '⌃ d', '⌃ e', '⌃ h', '⌃ ⇧ A', '⌃ ⇧ C', '⌃ PageDown', '⌥ ArrowLeft', '⌥ a', '⌃ ⌥ ArrowUp', '⌘ a', '⌘ ArrowLeft', 'Tab', 'Escape', 'F5', 'Control'],
};
KEPT.linux = KEPT.windows!;
PASSED.linux = PASSED.windows!;

for (const platform of ['mac', 'windows', 'linux'])
  test(`on ${platform}: what writes, moves the caret or takes text away is the text's; the application's chords are not`, () => {
    assert.deepEqual(KEPT[platform]!.filter((k) => !keepsKey(pressOf(k), platform as Platform)), [], 'let through');
    assert.deepEqual(PASSED[platform]!.filter((k) => keepsKey(pressOf(k), platform as Platform)), [], 'taken');
  });

test('a chord is read by its place where the layout writes another letter; a sign written with AltGr is the text’s', () => {
  assert.equal(keepsKey({ ...pressOf('⌘ c'), key: 'с' }, 'mac'), true, 'a Cyrillic layout’s ⌘ C');
  assert.equal(keepsKey({ ...pressOf('⌘ s'), key: 'ы' }, 'mac'), false);
  const euro = { ...pressOf('⌃ ⌥ e'), key: '€' };
  assert.equal(keepsKey(euro, 'windows'), false);
  assert.equal(keepsKey({ ...euro, getModifierState: (name) => name === 'AltGraph' }, 'windows'), true);
});

test('Firefox says AltGraph of ⌥ on a Mac, where it is a key to hold: a chord with it is the application’s all the same', () => {
  const says = { getModifierState: (name: string) => name === 'AltGraph' };
  assert.equal(keepsKey({ ...pressOf('⌥ ⌘ 1'), key: '¡', ...says }, 'mac'), false);
  assert.equal(keepsKey({ ...pressOf('⌥ e'), key: '€', ...says }, 'mac'), true, 'and what ⌥ writes is still the text’s');
});
