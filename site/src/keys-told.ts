// What the check of the keys (truth.test.ts) cannot read from a source by itself.

/** The other sources a part's own handlers stand in, beside the one of its name. */
export const SOURCES: Readonly<Record<string, readonly string[]>> = {
  focus: ['focus-point'],
  layers: ['layer-tree'],
  readiness: ['readiness-store', 'readiness-badge', 'readiness-list'],
  'selection-box': ['selection-press', 'turning', 'turn-knob'],
  switch: ['toggle'],
  'text-field': ['writing'],
  'text-in-place': ['writing'],
  'turn-handle': ['turning', 'turn-knob'],
};

/** For a part of a part: the sources of the whole that hears for it. */
export const WITHIN: Readonly<Record<string, readonly string[]>> = {
  'fold-strip': ['timeline'],
  playhead: ['timeline'],
  ruler: ['timeline'],
  'track-bar-key': ['timeline'],
};

const MINUS = 'It is ⌘ − with ⇧ still down from ⌘ +, or as some keyboards send it.';
const PASTE = 'The browser pastes: the part only writes the key in the words Paste says when the clipboard is kept from it.';

/** A key a part hears, or only writes, and does not tell of, and why that is right. */
export const KEPT_QUIET: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  'canvas-view': { '⇧ ⌘ −': MINUS, '⌘ _': MINUS },
  'chat-list': { Space: 'It is named only to be left out of what goes to the search.' },
  'command-palette': { '⌘ V': PASTE },
  'context-menu': { '⌘ V': PASTE },
  frame: { '⌘ _': MINUS },
  'layer-row': { '⇧ ⌘ H': 'Written in the eye’s tooltip; Layers, which holds the row, hears it.', '⇧ ⌘ L': 'Written in the lock’s tooltip; Layers, which holds the row, hears it.' },
  'layers-rail': { '⇧ ⌘ H': 'Written beside Hide in a tile’s menu; the rail does not hear it.', '⇧ ⌘ L': 'Written beside Lock in a tile’s menu; the rail does not hear it.' },
  'rest-options': { '⌘ Z': 'Written on Undo this; the application’s own history hears it.' },
  'top-bar': { '⌘ S': 'Written on the button that saves; the application hears it.' },
};

/** A key a part tells of that is heard outside its sources, and where. */
export const HEARD_ELSEWHERE: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  'editor-shell': { F6: 'Heard through the shell’s table of keys, which `keys` can spell anew.', '⇧ F6': 'Heard as ⇧ with the same key of that table.' },
  'picture-field': { '⌘ V': 'The browser makes a paste of it, and the field hears the paste.' },
};
