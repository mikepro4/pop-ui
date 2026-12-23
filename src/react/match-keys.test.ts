// The one matcher: every keyboard of the table is asked for every key that could be written, and what is written, on
// each system, is what is pressed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ariaKeys, formatKeys } from './key-format.ts';
import { platformOf as writtenOn } from './key-hint.ts';
import { BOARDS, toldBy } from './keyboards.test-helper.ts';
import { heldAs, keyNamed, strokesOf, US_SIGNS } from './key-names.ts';
import { matchKeys, namesAsked, namesOf, platformOf, type KeyFacts, type Platform } from './match-keys.ts';

const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
const DIGITS = [...'1234567890'];
const SIGNS = [...'!"#$%&\'()*+,−./:;<=>?@[\\]^_`{|}~'];
const NAMES = ['↵', 'Esc', '⇥', '⌫', '⌦', 'Space', '←', '→', '↑', '↓', 'Home', 'End', 'PgUp', 'PgDn', 'Insert', 'F1', 'F9', 'F12'];
const KEYS = [...LETTERS, ...DIGITS, ...SIGNS, ...NAMES];
/** Every way to hold ⌃ ⌥ ⇧ ⌘, in the order they are written. ⌃ is ⌘ off a Mac: there it is left out. */
const held = (mac: boolean): string[] =>
  Array.from({ length: 16 }, (_, n) => ['⌃', '⌥', '⇧', '⌘'].filter((_s, i) => n & (1 << i)).join(' ')).filter((h) => mac || !h.includes('⌃'));
const chords = (mac: boolean): string[] => held(mac).flatMap((h) => KEYS.map((k) => (h ? `${h} ${k}` : k)));
const EVERY = { mac: chords(true), other: chords(false) };

for (const { board, on, from, rows } of BOARDS)
  test(`${board} (${from}): each press is the keys written for it, and no other`, () => {
    for (const row of rows) {
      const press = toldBy(row);
      const every = EVERY[on === 'mac' ? 'mac' : 'other'];
      const is = every.filter((keys) => matchKeys(press, keys, on));
      const said = `${row[0]} "${row[1]}" at ${row[2]}`;
      assert.deepEqual(is.sort(), row[3].split('  ').filter(Boolean).sort(), said);
      // The surest first: what is typed before its place, so of two bound keys the one a person meant runs.
      const names = namesOf(press, on);
      const order = is.map((keys) => names.indexOf(namesAsked(keys, on)[0]!)).sort((a, b) => a - b);
      const written = row[3].split('  ').filter(Boolean).map((keys) => names.indexOf(namesAsked(keys, on)[0]!));
      assert.deepEqual(written, order, `${said}: the order`);
    }
  });

test('the system is what <html> is marked with, else what the browser says; what writes a key and what hears it agree', () => {
  const pageOn = (os: string | null, platform: string, userAgent = ''): Document => ({ documentElement: { getAttribute: () => os }, defaultView: { navigator: { platform, userAgent } } }) as unknown as Document;
  const pages: (readonly [heard: string, page: Document])[] = [
    ['windows', pageOn('windows', 'MacIntel')],
    ['mac', pageOn('ios', 'Win32')],
    ['linux', pageOn('chromeos', '')],
    ['linux', pageOn('android', 'MacIntel')],
    ['mac', pageOn(null, 'MacIntel')],
    ['mac', pageOn(null, 'iPhone')],
    ['mac', pageOn(null, '', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')],
    ['windows', pageOn(null, 'Win32')],
    ['linux', pageOn(null, 'Linux x86_64')],
    ['linux', pageOn(null, '', 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0)')],
    ['other', pageOn(null, 'PlayStation')],
  ];
  for (const [i, [heard, page]] of pages.entries()) {
    assert.equal(platformOf(page), heard, String(i));
    assert.equal(writtenOn(page), heard === 'mac' ? 'mac' : 'other', String(i));
  }
});

test('AltGr counts off a Mac only: Firefox says it of every ⌥ on a Mac, where ⌥ is a key to hold', () => {
  const press: KeyFacts = { key: 'ç', code: 'KeyC', keyCode: 67, altKey: true, ctrlKey: false, metaKey: true, shiftKey: false, getModifierState: (name) => name === 'AltGraph' || name === 'Alt' };
  assert.ok(matchKeys(press, '⌥ ⌘ C', 'mac'));
  assert.ok(!matchKeys({ ...press, ctrlKey: true, metaKey: false }, '⌥ ⌘ C', 'windows'));
});

test('a letter that ⌥ hides is asked of the old key code first, and of its place where that says nothing', () => {
  const press: KeyFacts = { key: 'œ', code: 'KeyQ', altKey: true, ctrlKey: false, metaKey: false, shiftKey: false };
  assert.ok(matchKeys(press, '⌥ Q', 'mac'));
  assert.ok(matchKeys({ ...press, keyCode: 0 }, '⌥ Q', 'mac'));
  assert.ok(matchKeys({ ...press, keyCode: 81 }, '⌥ Q', 'mac'));
  assert.ok(matchKeys({ ...press, keyCode: 65 }, '⌥ A', 'mac') && !matchKeys({ ...press, keyCode: 65 }, '⌥ Q', 'mac'), 'a French keyboard’s A');
});

test('a held key by itself: ⌘ on a Mac is Ctrl elsewhere, whether or not the browser counts it as held already', () => {
  const alone = (key: string, more: Partial<KeyFacts> = {}): KeyFacts => ({ key, code: `${key}Left`, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, ...more });
  for (const press of [alone('Meta'), alone('Meta', { metaKey: true })]) {
    assert.ok(matchKeys(press, '⌘ Hold', 'mac') && matchKeys(press, '⌘', 'mac'));
    assert.ok(!matchKeys(press, '⌘ Hold', 'windows') && !matchKeys(press, '⌃ Hold', 'mac'));
  }
  for (const [key, flag, sign] of [['Control', 'ctrlKey', '⌃'], ['Alt', 'altKey', '⌥'], ['Shift', 'shiftKey', '⇧'], ['Meta', 'metaKey', '⌘']] as const)
    for (const press of [alone(key), alone(key, { [flag]: true })]) assert.deepEqual(['⌃', '⌥', '⇧', '⌘'].filter((held) => matchKeys(press, `${held} Hold`, 'mac')), [sign]);
  for (const press of [alone('Control'), alone('Control', { ctrlKey: true })]) assert.ok(matchKeys(press, '⌘ Hold', 'windows'));
  assert.ok(matchKeys(alone('Shift', { metaKey: true, shiftKey: true }), '⇧ ⌘ Hold', 'mac'), 'with another held');
  assert.ok(!matchKeys(alone('Shift', { metaKey: true, shiftKey: true }), '⇧ Hold', 'mac'));
  assert.deepEqual(namesOf(alone('AltGraph'), 'windows'), []);
});

const nothing = { altKey: false, ctrlKey: false, metaKey: false, shiftKey: false };

test('what an input method has is nobody’s, by either of the two marks that browsers give it', () => {
  const enter: KeyFacts = { ...nothing, key: 'Enter', code: 'Enter', keyCode: 13 };
  assert.deepEqual(namesOf(enter, 'mac'), [':Enter']);
  assert.deepEqual(namesOf({ ...enter, isComposing: true }, 'mac'), []);
  // Safari, for the ↵ that ends a word: the word has ended already.
  assert.deepEqual(namesOf({ ...enter, isComposing: false, keyCode: 229 }, 'mac'), []);
});

test('a key the browser has no name for, or a dead one, is asked of its place', () => {
  assert.ok(matchKeys({ ...nothing, key: 'Unidentified', code: 'KeyZ', ctrlKey: true }, '⌘ Z', 'linux'));
  assert.ok(matchKeys({ ...nothing, key: 'Dead', code: 'BracketLeft' }, '[', 'windows'));
});

test('on a Mac with ⌥ and ⇧ a letter is that letter alone, though a US keyboard has a sign at its place', () => {
  // Dvorak’s Q is where a US keyboard has ' and ".
  assert.deepEqual(namesOf({ ...nothing, key: 'Œ', code: 'Quote', keyCode: 81, altKey: true, shiftKey: true }, 'mac'), ['AS:q']);
});

test('the number pad types without ⇧ or ⌥: what is held beside it is held', () => {
  const pad = (key: string, code: string, more: Partial<KeyFacts> = {}): KeyFacts => ({ ...nothing, key, code, ...more });
  assert.deepEqual(namesOf(pad('1', 'Numpad1', { altKey: true }), 'mac'), ['A:1']);
  assert.deepEqual(namesOf(pad('+', 'NumpadAdd', { shiftKey: true }), 'windows'), ['S:+']);
});

test('one spelling may name several presses; how a key is pressed is not one, and a gesture is none', () => {
  const read = (keys: string): string[] => strokesOf(keys).map((s) => [...s.held, s.tile].join(' ').trim());
  assert.deepEqual(read('⇧ ⌘ Z'), ['⇧ ⌘ Z']);
  assert.deepEqual(read('← → ↑ ↓'), ['←', '→', '↑', '↓']);
  assert.deepEqual(read('⌥ ⇧ ← →'), ['⌥ ⇧ ←', '⌥ ⇧ →'], 'the held keys go with every key after them');
  assert.deepEqual(read('⌘ [ ⌘ ]'), ['⌘ [', '⌘ ]']);
  assert.deepEqual(read('Esc ⌘ .'), ['Esc', '⌘ .']);
  assert.deepEqual(read('1 … 4 0'), ['1', '2', '3', '4', '0']);
  assert.deepEqual(read('⌘ 1 … ⌘ 3'), ['⌘ 1', '⌘ 2', '⌘ 3']);
  assert.deepEqual(read('F9 … F12'), ['F9', 'F10', 'F11', 'F12']);
  assert.deepEqual(read('? Hold'), ['?']);
  assert.deepEqual(read('⇧ Space Drag'), ['⇧ Space']);
  assert.deepEqual(read('⌥ Hold'), ['⌥']);
  for (const gesture of ['⇧ Click', 'Right-click', '⌥ Drag handle', '⌘ Scroll', 'Pinch', 'Double-click', '⌃ Drag', '']) assert.deepEqual(read(gesture), [], gesture);
  assert.deepEqual(namesAsked('⌃ ⌘ F', 'windows'), [], 'no such key off a Mac');
  assert.deepEqual(namesAsked('⌃ ⌘ F', 'windows', 'Ctrl Alt F'), namesAsked('⌥ ⌘ F', 'windows'));
  assert.deepEqual(namesAsked('⌃ ⌘ F', 'mac', 'Ctrl Alt F'), namesAsked('⌃ ⌘ F', 'mac'), 'a Mac never reads the other spelling');
});

/** What a US keyboard's letters type with ⌥ on a Mac, and with ⌥ ⇧, A to Z; a dead key as "·". Read as the table's rows
 *  were. */
const WITH_OPTION = [[...'å∫ç∂·ƒ©˙·∆˚¬µ·øπœ®ß†·√∑≈¥Ω'], [...'ÅıÇÎ´Ï˝ÓˆÔ\uf8ffÒÂ˜Ø∏Œ‰Íˇ¨◊„˛Á¸']] as const;

/** A press of the tiles written, by a person at a US keyboard. */
function pressed(held: readonly [boolean, boolean, boolean, boolean], name: string, platform: Platform): KeyFacts {
  const [ctrlKey, altKey, shiftKey, metaKey] = held;
  const press = { altKey, ctrlKey, metaKey, shiftKey };
  if (/^[a-z]$/.test(name)) {
    const code = `Key${name.toUpperCase()}`;
    const optioned = WITH_OPTION[shiftKey ? 1 : 0][name.charCodeAt(0) - 97]!;
    const key = platform === 'mac' && altKey ? (optioned === '·' ? 'Dead' : optioned) : shiftKey && !metaKey ? name.toUpperCase() : name;
    return { ...press, code, keyCode: name.toUpperCase().charCodeAt(0), key };
  }
  if (name.length > 1) return { ...press, key: name, code: name };
  if (name === ' ') return { ...press, key: platform === 'mac' && altKey ? '\u00a0' : ' ', code: 'Space' };
  const [code, signs] = Object.entries(US_SIGNS).find(([, s]) => s.includes(name))!;
  // A sign that needs ⇧ is pressed with it, though it is not written; and ⌘ on a Mac types as if ⇧ were up.
  const shift = shiftKey || signs[1] === name;
  const typed = platform === 'mac' && (metaKey || ctrlKey) ? signs[0]! : signs[shift ? 1 : 0]!;
  return { ...press, shiftKey: shift, code, key: platform === 'mac' && altKey ? 'º' : typed };
}
const WORD_OF: Record<string, readonly [string, string]> = { mac: ['⌘', '⌃'], windows: ['Win', 'Ctrl'], linux: ['Win', 'Ctrl'] };

for (const platform of ['mac', 'windows', 'linux'] as const)
  test(`on ${platform}: a person who presses the tiles that are written, or what aria-keyshortcuts says, runs that key`, () => {
    const mac = platform === 'mac';
    const missed: string[] = [];
    for (const keys of EVERY[mac ? 'mac' : 'other']) {
      const tiles = formatKeys(keys, platform);
      const has = (...t: string[]): boolean => t.some((x) => tiles.slice(0, -1).includes(x));
      const [meta, ctrl] = WORD_OF[platform]!;
      const byTiles = pressed([has(ctrl), has('⌥', 'Alt'), has('⇧', 'Shift'), has(meta)], keyNamed(tiles.at(-1)!)!, platform);
      if (!matchKeys(byTiles, keys, platform)) missed.push(`${keys}: ${tiles.join(' ')}`);
      const aria = ariaKeys(keys, platform)!.split('+');
      const key = aria.pop()!;
      const byAria = pressed([aria.includes('Control'), aria.includes('Alt'), aria.includes('Shift'), aria.includes('Meta')], { Plus: '+', Space: ' ' }[key] ?? (key.length === 1 ? key.toLowerCase() : key), platform);
      if (!matchKeys(byAria, keys, platform)) missed.push(`${keys}: aria ${aria.concat(key).join('+')}`);
    }
    assert.deepEqual(missed, []);
  });

test('aria-keyshortcuts: each press that a spelling names, the words the standard has for + and the space, none for a gesture', () => {
  assert.equal(ariaKeys('⌘ +', 'mac'), 'Meta+Plus');
  assert.equal(ariaKeys('⌘ −', 'windows'), 'Control+-');
  assert.equal(ariaKeys('⇧ Space', 'mac'), 'Shift+Space');
  assert.equal(ariaKeys('⌘ [ ⌘ ]', 'windows'), 'Control+[ Control+]');
  assert.equal(ariaKeys('⌥ ← →', 'mac'), 'Alt+ArrowLeft Alt+ArrowRight');
  assert.equal(ariaKeys('? Hold', 'mac'), '?');
  assert.equal(ariaKeys('⌘ Hold', 'mac'), undefined, 'a held key alone is not a shortcut there');
  assert.equal(ariaKeys('⇧ Click', 'mac'), undefined);
});

test('off a Mac a spelling of several keys is written as it stands, each held key in its place', () => {
  assert.deepEqual(formatKeys('⌘ [ ⌘ ]', 'windows'), ['Ctrl', '[', 'Ctrl', ']']);
  assert.deepEqual(formatKeys('Esc ⌘ .', 'windows'), ['Esc', 'Ctrl', '.'], 'never Ctrl Esc');
  assert.deepEqual(formatKeys('⌥ ⇧ ← →', 'windows'), ['Alt', 'Shift', '←', '→']);
  assert.deepEqual(heldAs(['⌃', '⌥', '⌘'], false), null);
});
