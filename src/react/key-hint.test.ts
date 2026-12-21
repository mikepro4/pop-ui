// Keys as the platform writes them: a Mac's signs on a Mac, words in the usual order elsewhere, and the same keys for
// aria-keyshortcuts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ariaKeys, keyTiles, platformOf, writeKeys } from './key-hint.ts';

test('a Mac keeps the signs as given', () => {
  assert.deepEqual(keyTiles('⇧ ⌘ Z', 'mac'), ['⇧', '⌘', 'Z']);
  assert.equal(writeKeys('⌥ ⌫', 'mac'), '⌥ ⌫');
});

test('elsewhere: Ctrl, Alt, Shift in that order, then the key, in words', () => {
  assert.deepEqual(keyTiles('⇧ ⌘ Z', 'other'), ['Ctrl', 'Shift', 'Z']);
  assert.deepEqual(keyTiles('⌥ ⌘ C', 'other'), ['Ctrl', 'Alt', 'C']);
  assert.deepEqual(keyTiles('⌥ ⌫', 'other'), ['Alt', 'Backspace']);
  assert.deepEqual(keyTiles('⌃ ⌘ F', 'other'), ['Ctrl', 'F']);
  assert.equal(writeKeys('⌘ ↵', 'other'), 'Ctrl+Enter');
  assert.deepEqual(keyTiles('K', 'other'), ['K']);
});

test('aria-keyshortcuts in its own spelling', () => {
  assert.equal(ariaKeys('⇧ ⌘ Z', 'mac'), 'Shift+Meta+Z');
  assert.equal(ariaKeys('⇧ ⌘ Z', 'other'), 'Control+Shift+Z');
  assert.equal(ariaKeys('Esc', 'mac'), 'Escape');
  assert.equal(ariaKeys('⌥ ⌫', 'other'), 'Alt+Backspace');
});

test('the platform: the page’s data-os first, then what the browser says', () => {
  const doc = (os: string | null, platform: string) =>
    ({ documentElement: { getAttribute: () => os }, defaultView: { navigator: { platform, userAgent: '' } } }) as unknown as Document;
  assert.equal(platformOf(doc('windows', 'MacIntel')), 'other');
  assert.equal(platformOf(doc('ios', 'Win32')), 'mac');
  assert.equal(platformOf(doc(null, 'MacIntel')), 'mac');
  assert.equal(platformOf(doc(null, 'Linux x86_64')), 'other');
  assert.equal(platformOf(undefined), 'mac');
});
