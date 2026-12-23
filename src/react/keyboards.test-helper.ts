// The world's keyboards as the events a page is given, and which keys each press is. What a press is, is written in full:
// it is those keys and no other of the thousand that could be written.
//
// WHERE EACH ROW COMES FROM
//   MAC      Read on a Mac, from the layouts it carries (macOS 26.6): UCKeyTranslate for the key, the keys held and the
//            layout, handed on by the rule of Chromium (ui/events/keycodes/keyboard_code_conversion_mac.mm,
//            DomKeyFromNSEvent) and of WebKit (PlatformEventFactoryMac.mm, keyForKeyEvent), which agree on these. The
//            matcher was also run over every key of all 249 of those layouts.
//   From documents only, for no such machine was at hand:
//   WINDOWS  Microsoft's layout tables (kbdlayout.info) and Chromium's platform_key_map_win.cc with its tests; for AltGr
//            also Firefox's widget/windows/KeyboardLayout.cpp. Both browsers tell a sign written with AltGr as AltGraph
//            alone; older ones, and the standard's note on it (UI Events, 4.3.1), as Ctrl and Alt held.
//   LINUX    xkeyboard-config's symbols files.
//   METHOD   An input method's keys: UI Events 3.6.5 (isComposing) and 7.3.1 (229), UI Events key values ("Process").
//            Safari ends the composition before its ↵ and Esc, so those come with 229 and no isComposing.
import type { KeyFacts, Platform } from './match-keys.ts';

/** The keys held, key, code, what the press is (two spaces between), and the old keyCode where it says a letter. */
export type Row = readonly [held: string, key: string, code: string, is: string, keyCode?: number];
export type Board = { board: string; on: Platform; from: 'MAC' | 'WINDOWS' | 'LINUX' | 'METHOD'; rows: readonly Row[] };

export const BOARDS: readonly Board[] = [
  {
    board: 'US on a Mac',
    on: 'mac',
    from: 'MAC',
    rows: [
      ['', 'z', 'KeyZ', 'Z', 90],
      ['⌘', 'z', 'KeyZ', '⌘ Z', 90],
      ['⇧⌘', 'z', 'KeyZ', '⇧ ⌘ Z', 90],
      ['⌃', 'a', 'KeyA', '⌃ A', 65],
      ['⌥', 'å', 'KeyA', '⌥ A', 65],
      ['⌥⇧', 'Å', 'KeyA', '⌥ ⇧ A', 65],
      ['⌥⌘', 'å', 'KeyA', '⌥ ⌘ A', 65],
      ['⌥', 'Dead', 'KeyE', '⌥ E', 69],
      ['⇧', '!', 'Digit1', '⇧ !  !  ⇧ 1'],
      ['⇧⌘', '1', 'Digit1', '⇧ ⌘ 1  ⇧ ⌘ !  ⌘ !'],
      ['⌥', '¡', 'Digit1', '⌥ 1'],
      // With ⌃ as well it types what it types with neither.
      ['⌃⌥', '1', 'Digit1', '⌃ ⌥ 1'],
      ['⌃⌥', '.', 'Period', '⌃ ⌥ .'],
      ['⇧', '?', 'Slash', '⇧ ?  ?  ⇧ /'],
      ['⌘', '/', 'Slash', '⌘ /'],
      ['⇧⌘', '/', 'Slash', '⇧ ⌘ /  ⇧ ⌘ ?  ⌘ ?'],
      // ⌃ hides what ⇧ typed in Chromium, and not in Safari.
      ['⌃⇧', '/', 'Slash', '⌃ ⇧ /  ⌃ ⇧ ?  ⌃ ?'],
      ['⌃⇧', '?', 'Slash', '⌃ ⇧ ?  ⌃ ?  ⌃ ⇧ /'],
      ['⌥⇧', '¿', 'Slash', '⌥ ⇧ /  ⌥ ⇧ ?  ⌥ ?'],
      ['', '=', 'Equal', '=  +'],
      ['⇧', '+', 'Equal', '⇧ +  +  ⇧ ='],
      ['⌘', '=', 'Equal', '⌘ =  ⌘ +'],
      ['⇧⌘', '=', 'Equal', '⇧ ⌘ =  ⇧ ⌘ +  ⌘ +'],
      ['', '-', 'Minus', '−'],
      ['⇧', '_', 'Minus', '⇧ _  _  ⇧ −'],
      ['⌘', '[', 'BracketLeft', '⌘ ['],
      ['⇧⌘', '[', 'BracketLeft', '⇧ ⌘ [  ⇧ ⌘ {  ⌘ {'],
      ['⌥', '“', 'BracketLeft', '⌥ ['],
      ['', ' ', 'Space', 'Space'],
      ['⇧', ' ', 'Space', '⇧ Space'],
      ['⌥', '\u00a0', 'Space', '⌥ Space'],
    ],
  },
  {
    board: 'US with Caps Lock on, on a Mac',
    on: 'mac',
    from: 'MAC',
    rows: [
      ['⇪', 'A', 'KeyA', 'A', 65],
      ['⇪⇧', 'A', 'KeyA', '⇧ A', 65],
      ['⇪⌘', 'a', 'KeyA', '⌘ A', 65],
      ['⇪', '1', 'Digit1', '1'],
    ],
  },
  {
    board: 'US on Windows',
    on: 'windows',
    from: 'WINDOWS',
    rows: [
      ['Ctrl', 'z', 'KeyZ', '⌘ Z', 90],
      ['Ctrl Shift', 'Z', 'KeyZ', '⇧ ⌘ Z', 90],
      // Caps Lock and ⇧ write a small letter, and ⇧ is held all the same.
      ['⇪ Shift', 'a', 'KeyA', '⇧ A', 65],
      ['Ctrl Alt', 'k', 'KeyK', '⌥ ⌘ K', 75],
      ['Ctrl Shift', '!', 'Digit1', '⇧ ⌘ !  ⌘ !  ⇧ ⌘ 1'],
      ['Ctrl Shift', '?', 'Slash', '⇧ ⌘ ?  ⌘ ?  ⇧ ⌘ /'],
      ['Ctrl', '=', 'Equal', '⌘ =  ⌘ +'],
      ['Win', 'k', 'KeyK', '', 75],
    ],
  },
  {
    board: 'French (AZERTY) on a Mac',
    on: 'mac',
    from: 'MAC',
    rows: [
      ['⌘', 'z', 'KeyW', '⌘ Z', 90],
      ['⌘', 'a', 'KeyQ', '⌘ A', 65],
      ['⌘', 'w', 'KeyZ', '⌘ W', 87],
      ['⌥', 'æ', 'KeyQ', '⌥ A', 65],
      // The digits are typed with ⇧; the same keys without it are the digits too.
      ['', '&', 'Digit1', '&  1'],
      ['⇧', '1', 'Digit1', '⇧ 1  1'],
      ['⌘', '&', 'Digit1', '⌘ &  ⌘ 1'],
      ['⇧⌘', '1', 'Digit1', '⇧ ⌘ 1  ⇧ ⌘ !  ⌘ !'],
      ['⇧', '?', 'KeyM', '⇧ ?  ?'],
      ['⇧⌘', '?', 'KeyM', '⇧ ⌘ ?  ⌘ ?'],
      ['⇧', '.', 'Comma', '⇧ .  .  ⇧ ,'],
      ['⇧⌘', '.', 'Comma', '⇧ ⌘ .  ⌘ .  ⇧ ⌘ ,'],
      ['⇧⌘', '/', 'Period', '⇧ ⌘ /  ⌘ /  ⇧ ⌘ .'],
      ['', '=', 'Slash', '=  +'],
      ['⌥⇧', '[', 'Digit5', '⌥ ⇧ 5  ⌥ ⇧ %  ⌥ %  ['],
      // A dead key writes nothing yet: it is the key at its place.
      ['', 'Dead', 'BracketLeft', '['],
      ['⌘', 'Dead', 'BracketLeft', '⌘ ['],
    ],
  },
  {
    board: 'French (AZERTY) on Windows',
    on: 'windows',
    from: 'WINDOWS',
    rows: [
      ['', '-', 'Digit6', '−  6'],
      ['Shift', '6', 'Digit6', '⇧ 6  6'],
      ['Ctrl', '&', 'Digit1', '⌘ &  ⌘ 1'],
      ['⇪', '1', 'Digit1', '1'],
      ['⇪ Shift', '&', 'Digit1', '⇧ &  &  ⇧ 1'],
      ['Ctrl', 'z', 'KeyW', '⌘ Z', 90],
      ['Ctrl Alt', 'c', 'KeyC', '⌥ ⌘ C', 67],
      // A sign written with AltGr is that sign, whatever key it is on; a letter or a dead key is nobody's.
      ['AltGr', '#', 'Digit3', '#'],
      ['AltGr', '{', 'Digit4', '{'],
      ['AltGr', '[', 'Digit5', '['],
      ['AltGr', '@', 'Digit0', '@'],
      ['AltGr', ']', 'Minus', ']'],
      ['AltGr', '}', 'Equal', '}'],
      ['AltGr', '€', 'KeyE', '', 69],
      ['AltGr', 'Dead', 'Digit2', ''],
      ['AltGr', 'AltGraph', 'AltRight', ''],
      ['Ctrl Alt AltGr', '€', 'KeyE', '', 69],
      ['Ctrl Alt AltGr', '[', 'Digit5', '['],
    ],
  },
  {
    board: 'German (QWERTZ) on a Mac',
    on: 'mac',
    from: 'MAC',
    rows: [
      ['⌘', 'z', 'KeyY', '⌘ Z', 90],
      ['⌘', 'y', 'KeyZ', '⌘ Y', 89],
      ['⌥', 'Ω', 'KeyY', '⌥ Z', 90],
      ['⇧', '?', 'Minus', '⇧ ?  ?  ⇧ −'],
      ['⇧', '/', 'Digit7', '⇧ /  /  ⇧ 7'],
      ['⌥', '[', 'Digit5', '⌥ 5  ['],
      ['⌥', '@', 'KeyL', '⌥ L  @', 76],
      ['', 'ü', 'BracketLeft', '['],
      ['⌘', 'ü', 'BracketLeft', '⌘ ['],
      ['', '+', 'BracketRight', '+'],
      ['⌘', '-', 'Slash', '⌘ −'],
    ],
  },
  {
    board: 'German (QWERTZ) on Windows',
    on: 'windows',
    from: 'WINDOWS',
    rows: [
      ['Ctrl', 'z', 'KeyY', '⌘ Z', 90],
      ['Ctrl Alt', 'ü', 'BracketLeft', '⌥ ⌘ ['],
      ['AltGr', '{', 'Digit7', '{'],
      ['AltGr', '[', 'Digit8', '['],
      ['AltGr', ']', 'Digit9', ']'],
      ['AltGr', '}', 'Digit0', '}'],
      ['AltGr', '@', 'KeyQ', '@', 81],
      ['AltGr', 'µ', 'KeyM', '', 77],
      ['Ctrl Alt AltGr', '@', 'KeyQ', '@', 81],
      // The key beside the left Shift, which writes its third sign with AltGr; Alt is held beside it.
      ['Alt', '<', 'IntlBackslash', '⌥ <'],
      ['AltGr', '|', 'IntlBackslash', '|'],
    ],
  },
  {
    board: 'Italian on a Mac',
    on: 'mac',
    from: 'MAC',
    rows: [
      ['', 'è', 'BracketLeft', '['],
      ['⌥', '[', 'BracketLeft', '⌥ [  ['],
      // The key of +, with ⌘ too: ] is written no other way.
      ['', '+', 'BracketRight', '+'],
      ['⌥', ']', 'BracketRight', '⌥ ]  ]'],
      ['⌥⌘', ']', 'BracketRight', '⌥ ⌘ ]  ⌘ ]'],
      ['⌥⇧', '{', 'BracketLeft', '⌥ ⇧ [  ⌥ ⇧ {  ⌥ {  {'],
      ['⌥', '@', 'Semicolon', '⌥ ;  @'],
    ],
  },
  {
    board: 'Spanish on a Mac',
    on: 'mac',
    from: 'MAC',
    rows: [
      ['⌥⌘', ']', 'BracketRight', '⌥ ⌘ ]  ⌘ ]'],
      ['⌥', '{', 'Quote', "⌥ '  {"],
      // The sign that ⇧ types there on a US keyboard, and ⌥ here.
      ['⌥', '@', 'Digit2', '⌥ 2  @'],
      ['⌥⌘', '@', 'Digit2', '⌥ ⌘ 2  ⌘ @'],
      // The key beside the left ⇧, º, which no US keyboard has.
      ['⌥', '\\', 'IntlBackslash', '⌥ \\  \\'],
      ['⌥⌘', '\\', 'IntlBackslash', '⌥ ⌘ \\  ⌘ \\'],
    ],
  },
  {
    board: 'Swedish on a Mac',
    on: 'mac',
    from: 'MAC',
    rows: [
      ['⌘', '-', 'Slash', '⌘ −'],
      // With ⌘ it types as if ⇧ were up: ⇧ is held, and this is not ⌘ −.
      ['⇧⌘', '-', 'Slash', '⇧ ⌘ −  ⇧ ⌘ /'],
    ],
  },
  {
    board: 'Dvorak on a Mac',
    on: 'mac',
    from: 'MAC',
    rows: [
      ['⌘', 'z', 'Slash', '⌘ Z', 90],
      ['', ',', 'KeyW', ','],
      ['', '=', 'BracketRight', '=  +'],
      ['⌥', 'ø', 'KeyS', '⌥ O', 79],
      ['⇧⌘', '-', 'Quote', '⇧ ⌘ −  ⇧ ⌘ \''],
    ],
  },
  {
    board: 'Dvorak that is QWERTY with ⌘, on a Mac',
    on: 'mac',
    from: 'MAC',
    rows: [
      ['⌘', 'z', 'KeyZ', '⌘ Z', 90],
      ['', ';', 'KeyZ', ';'],
    ],
  },
  {
    board: 'Russian on a Mac',
    on: 'mac',
    from: 'MAC',
    rows: [
      ['', 'я', 'KeyZ', 'Z', 90],
      ['⇧', 'Я', 'KeyZ', '⇧ Z', 90],
      ['⌘', 'z', 'KeyZ', '⌘ Z', 90],
      ['⌃', 'я', 'KeyZ', '⌃ Z', 90],
      ['⌥', 'ђ', 'KeyZ', '⌥ Z', 90],
      ['', 'х', 'BracketLeft', '['],
      ['⇧', '?', 'Slash', '⇧ ?  ?  ⇧ /'],
      ['⌥', '@', 'Digit2', '⌥ 2  @'],
      // With ⌘ it types as a US keyboard does, with ⌥ or without: ⌥ is held, and this is not ⌘ −.
      ['⌥⌘', '-', 'Minus', '⌥ ⌘ −'],
      ['⌥⌘', '1', 'Digit1', '⌥ ⌘ 1'],
      ['⌥⇧⌘', '+', 'Equal', '⌥ ⇧ ⌘ =  ⌥ ⇧ ⌘ +  ⌥ ⌘ +'],
    ],
  },
  {
    board: 'Russian (PC) on a Mac',
    on: 'mac',
    from: 'MAC',
    rows: [
      ['', '.', 'Slash', '.'],
      ['⇧', '?', 'Digit7', '⇧ ?  ?  ⇧ 7'],
      // ⌥ writes a Latin letter that is another key's.
      ['⌥', 'd', 'KeyA', '⌥ A', 68],
    ],
  },
  {
    board: 'Russian on Windows',
    on: 'windows',
    from: 'WINDOWS',
    rows: [
      ['Ctrl', 'я', 'KeyZ', '⌘ Z', 90],
      ['Ctrl Shift', 'Я', 'KeyZ', '⇧ ⌘ Z', 90],
      ['Ctrl Alt', 'л', 'KeyK', '⌥ ⌘ K', 75],
    ],
  },
  {
    board: 'Greek',
    on: 'mac',
    from: 'MAC',
    rows: [
      ['', 'α', 'KeyA', 'A', 65],
      ['⌘', 'a', 'KeyA', '⌘ A', 65],
      ['⌥', '±', 'KeyV', '⌥ V', 86],
      ['', 'Dead', 'Semicolon', ';'],
    ],
  },
  {
    board: 'Greek on Windows',
    on: 'windows',
    from: 'WINDOWS',
    rows: [
      ['Ctrl', 'ω', 'KeyV', '⌘ V', 86],
      // The key of Q writes the Greek question mark; only its old number says the letter.
      ['', ';', 'KeyQ', ';  Q', 81],
    ],
  },
  {
    board: 'Turkish Q',
    on: 'mac',
    from: 'MAC',
    rows: [
      ['', 'ı', 'KeyI', 'I', 73],
      ['', 'i', 'Quote', 'I', 73],
      ['⇧', 'I', 'KeyI', '⇧ I', 73],
      ['⇧', 'İ', 'Quote', '⇧ I'],
      ['⌘', 'ı', 'KeyI', '⌘ I', 73],
    ],
  },
  { board: 'Turkish F', on: 'mac', from: 'MAC', rows: [['', 'ı', 'KeyR', 'I', 82]] },
  { board: 'Turkish Q on Windows', on: 'windows', from: 'WINDOWS', rows: [['Ctrl', 'ı', 'KeyI', '⌘ I', 73], ['AltGr', 'i', 'KeyI', '', 73]] },
  {
    board: 'Hebrew and Arabic',
    on: 'mac',
    from: 'MAC',
    rows: [
      ['', 'ש', 'KeyA', 'A', 65],
      // Two characters at once: a letter with its point.
      ['⇧', 'שׁ', 'KeyA', '⇧ A', 65],
      ['', '١', 'Digit1', '1'],
    ],
  },
  {
    board: 'Japanese (Kana) and Korean, where no text is being written',
    on: 'mac',
    from: 'MAC',
    rows: [
      ['', 'ち', 'KeyA', 'A', 65],
      ['⌥', 'a', 'KeyA', '⌥ A', 65],
      ['', 'ㅁ', 'KeyA', 'A', 65],
      ['⌘', 'a', 'KeyA', '⌘ A', 65],
    ],
  },
  {
    board: 'Letters of A to Z on a Japanese (JIS) Mac',
    on: 'mac',
    from: 'MAC',
    rows: [
      // Its own two keys: ¥, where ⌥ writes \, and _.
      ['⇧', '|', 'IntlYen', '⇧ |  |'],
      ['⌥', '\\', 'IntlYen', '⌥ \\  \\'],
      ['⌥⌘', '\\', 'IntlYen', '⌥ ⌘ \\  ⌘ \\'],
      ['', '_', 'IntlRo', '_'],
    ],
  },
  {
    board: 'An input method at work in a text',
    on: 'mac',
    from: 'METHOD',
    rows: [
      ['composing', 'a', 'KeyA', '', 229],
      ['composing', 'Enter', 'Enter', '', 229],
      ['composing', 'Escape', 'Escape', '', 229],
      ['composing', 'ArrowDown', 'ArrowDown', '', 229],
      ['', 'a', 'KeyA', '', 229],
      ['', 'Enter', 'Enter', '', 229],
      ['', 'Escape', 'Escape', '', 229],
    ],
  },
  { board: 'An input method on Windows', on: 'windows', from: 'METHOD', rows: [['', 'Process', 'KeyA', '', 229], ['Ctrl', 'Process', 'KeyZ', '', 229]] },
  {
    board: 'The number pad',
    on: 'mac',
    from: 'MAC',
    rows: [
      ['', '1', 'Numpad1', '1'],
      ['⇧', '1', 'Numpad1', '⇧ 1'],
      ['', '+', 'NumpadAdd', '+'],
      ['⌘', '+', 'NumpadAdd', '⌘ +'],
      ['', '-', 'NumpadSubtract', '−'],
      ['', '=', 'NumpadEqual', '='],
      ['', 'Enter', 'NumpadEnter', '↵'],
    ],
  },
  { board: 'The number pad with Num Lock off', on: 'windows', from: 'WINDOWS', rows: [['', 'End', 'Numpad1', 'End'], ['', 'ArrowLeft', 'Numpad4', '←'], ['', 'Delete', 'NumpadDecimal', '⌦']] },
  {
    board: 'Czech',
    on: 'mac',
    from: 'MAC',
    rows: [
      ['', '+', 'Digit1', '+  1'],
      ['⇧', '1', 'Digit1', '⇧ 1  1'],
    ],
  },
  {
    board: 'French on Linux',
    on: 'linux',
    from: 'LINUX',
    rows: [
      ['Ctrl', 'a', 'KeyQ', '⌘ A', 65],
      ['AltGr', '[', 'Digit5', '['],
      ['AltGr', 'æ', 'KeyQ', '', 65],
      // Held beside it by hand: a chord with AltGr is nobody's.
      ['Ctrl AltGr', '[', 'Digit5', ''],
      ['Win AltGr', '[', 'Digit5', ''],
      ['', '*', 'Backslash', '*'],
    ],
  },
  {
    board: 'The keys that type nothing',
    on: 'mac',
    from: 'MAC',
    rows: [
      ['', 'Escape', 'Escape', 'Esc'],
      ['', 'Enter', 'Enter', '↵'],
      ['⌘', 'Enter', 'Enter', '⌘ ↵'],
      ['⇧', 'Tab', 'Tab', '⇧ ⇥'],
      ['⌥', 'Backspace', 'Backspace', '⌥ ⌫'],
      ['', 'Delete', 'Delete', '⌦'],
      ['⌥', 'ArrowLeft', 'ArrowLeft', '⌥ ←'],
      ['', 'Home', 'Home', 'Home'],
      ['', 'PageDown', 'PageDown', 'PgDn'],
      ['⇧', 'F9', 'F9', '⇧ F9'],
    ],
  },
];

/** The press of a row, as a browser's event says it. */
export function toldBy([held, key, code, , keyCode]: Row): Required<KeyFacts> {
  const has = (...names: string[]): boolean => names.some((n) => held.includes(n));
  const alone = held.replace('AltGr', '');
  const ctrl = has('⌃', 'Ctrl');
  const alt = alone.includes('⌥') || alone.includes('Alt');
  const meta = has('⌘', 'Win');
  const shift = has('⇧', 'Shift');
  const on: Record<string, boolean> = { AltGraph: held.includes('AltGr'), CapsLock: has('⇪'), Alt: alt, Control: ctrl, Meta: meta, Shift: shift };
  return { key, code, altKey: alt, ctrlKey: ctrl, metaKey: meta, shiftKey: shift, keyCode: keyCode ?? 0, isComposing: has('composing'), getModifierState: (name) => on[name] ?? false };
}
