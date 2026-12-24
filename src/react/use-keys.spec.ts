import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'useKeys',
  family: 'hooks',
  release: '0.3',
  entry: '/draft',
  exports: [
    'useKeys',
    'KeyPress',
    'KeyHandler',
    'KeyBinding',
    'UseKeysOptions',
    'matchKeys',
    'useQuietKeys',
    'KeyFacts',
  ],
  purpose: 'The one place a key is bound. A component names the keys as the key table writes them (the Mac’s way) or a command of the application’s table, says where they answer (anywhere, or inside a panel, and in fields too when asked), and gets a handler called once per press. ⌘ is Ctrl and ⌥ is Alt elsewhere; typing never fires a letter; Space on a focused button presses the button; two bindings of one key in one place are reported in development.',
  anatomy: [
    { part: 'One listener', measure: 'One keydown listener on the document for every useKeys of the page, in the bubbling phase (and one in the capture phase while a binding asks for it), with one each for keyup, pointerdown and the window’s blur; none while nothing is bound', note: 'Bindings are kept in a list outside React; mounting and unmounting edit the list, a press renders nothing' },
    { part: 'Places', measure: 'window: anywhere outside a modal layer; a panel: while focus is inside its element, or, with focus on the page itself, while the last press landed there (the focus rule); a field: only what holds ⌘ or ⌃, or is bound with inFields' },
    { part: 'Order', measure: 'The innermost place first (the panel that holds focus, then the panel of the last press, then the window); inside one place the useKeys drawn last first, and in one list the first in it; the first that takes the press ends it' },
    { part: 'Matching', measure: 'Exact modifiers (⌘ Z is not ⇧ ⌘ Z); ⌘ is Meta on a Mac and Ctrl elsewhere, ⌃ is Control, and off a Mac Ctrl as ⌘ is (the two together have no form there: the table gives other); a letter by what the key types, in either case, and by its US place where ⌥ on a Mac or another alphabet hides it; digits and signs by what is typed, then by place' },
    { part: 'Names', measure: 'Esc, ↵, ⇥, ⌫, ⌦, Space, ← → ↑ ↓, Home, End, PgUp, PgDn, F1 to F12, and the table’s +, −, ?, [ ], \\ as written' },
    { part: 'Holds', measure: 'A binding with release: run on the press, release when the key comes up, the window loses the keyboard or the binding goes' },
  ],
  api: `import type { RefObject } from 'react';
// Platform: see KeyHint.

export function useKeys(bindings: readonly KeyBinding[], options?: UseKeysOptions): void;

/** A press as a handler is given it. */
export type KeyPress = {
  key: string;
  code: string;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  /** The key is held down and the keyboard repeats it. */
  repeat: boolean;
  /** What had the keyboard; null for the page itself. */
  target: Element | null;
};

/** true or nothing: the press is taken, by this binding alone, and the browser does nothing with it. false: it had nothing to
 *  act on, and the press goes on to the next binding, and then to the browser. What is typed in a field of POP UI's is kept,
 *  and drawn, before it is called: it reads the value as it is then. Not at Esc, which puts back what was typed. */
export type KeyHandler = (press: KeyPress) => boolean | void;

export type KeyBinding = ({
  /** As a table of keys writes it, the Mac's way: "⌥ ⌘ 1". Several spellings of one act in a list. */
  keys: string | readonly string[];
  command?: undefined;
} | {
  /** A command of the KeysProvider's table: the keys of its rows are read there, so the table alone decides them. At the
   *  window, those of its rows that answer everywhere. */
  command: string;
  keys?: undefined;
}) & {
  run: KeyHandler;
  /** After a press that \`run\` took: its key came up, the window lost the keyboard, or the binding is gone. Once a press. */
  release?(): void;
  /** Held, the key's repeats call \`run\` again. Default false: one run a press. */
  repeat?: boolean;
  /** Also while text is typed. By default only a chord with ⌘ or ⌃ is heard there. ⌘ A, ⌘ C, ⌘ V and ⌘ X stay the text's
   *  own either way, and ⌘ Z does while the text has something of its own to undo. */
  inFields?: boolean;
  /** What a developer is told of when two bindings meet in one key. Default: the command, or the keys. */
  name?: string;
  /** Default true. Off, its press goes on to the next binding, and then to the browser. What is typed is kept before that is
   *  asked, and may turn it on: a "Save" that is on only once something has changed runs at the first ⌘ S, with the text still
   *  in its field. So bind it always, and turn it on and off here; one bound only while it is on is not there for that press. */
  enabled?: boolean;
};

export type UseKeysOptions = {
  /** The window (default), or a panel: its keys answer while the keyboard is inside it, or, with the keyboard on the page
   *  itself, while the last press was. While a modal layer, a menu or a list is open, only the panels inside it hear keys;
   *  and Esc and ⇥ stay that layer's own. */
  place?: 'window' | RefObject<HTMLElement | null>;
  /** Heard before the page's own listeners, on the way down. Default false. */
  capture?: boolean;
  /** All of them at once, as a binding's own \`enabled\`. Default true. */
  enabled?: boolean;
};

/** Whether a press is the keys written: "⇧ ⌘ Z", or any of several ("← →"). */
export function matchKeys(press: KeyFacts, keys: string, platform: Platform): boolean;

/** While mounted, nothing bound at the window is heard but the keys or commands listed: for a surface over the page with keys of
 *  its own. What is bound in a panel inside that surface, or in a field of it, still answers. */
export function useQuietKeys(but?: readonly string[]): void;

/** What a key event says of a press. A browser's event and React's fit as they are. */
export type KeyFacts = {
  key: string;
  code: string;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  /** The old number of the key. Two things are only said here: 229, a press an input method has taken, and the letter a
   *  key types without the keys held (65 is A), which ⌥ on a Mac hides everywhere else. */
  keyCode?: number;
  isComposing?: boolean;
  getModifierState?(name: string): boolean;
};`,
  example: `function PictureKeys({ zoomIn, zoomOut, fit }: { zoomIn: () => void; zoomOut: () => void; fit: () => void }) {
  const area = useRef<HTMLDivElement>(null);
  useKeys([
    { keys: ['⌘ +', '+'], run: () => zoomIn(), name: 'Zoom in' },
    { keys: ['⌘ −', '−'], run: () => zoomOut(), name: 'Zoom out' },
    { keys: '⇧ 1', run: () => fit(), name: 'Zoom to fit' },
  ], { place: area });
  return <div ref={area} tabIndex={-1} role="region" aria-label="Picture" />;
}`,
  contract: [
    'One press, one run: a keydown that matches calls the first binding in order whose place holds; returning true or nothing takes the press (preventDefault, no other binding); false leaves it to the next binding and then to the browser. A held key calls run once unless repeat. release is called once: on its keyup, or as the window loses the keyboard or the binding goes. What is typed in a POP UI field is kept before run is called, but for Esc.',
    'Typing never fires a letter: while focus is in an editable element (a text input, a textarea, contenteditable, role textbox) a binding answers only if inFields, or if its keys hold ⌘ or ⌃ and are none the text edits with (⌘ ←, ⌃ A on a Mac). ⌘ A, ⌘ C, ⌘ V and ⌘ X are the field’s own either way, and so are ⌘ Z and ⇧ ⌘ Z while the text has something of its own to undo. A number field keeps its arrows.',
    'Space and ↵ on a focused button, checkbox, radio, switch, link, tab or summary press it and never reach a binding, unless ⌘ or ⌃ is held (⌘ ↵ on a link stays the browser’s). Any control brought into focus by ⇥ keeps Space until the next pointer press. A slider and a radio keep the arrows, a select and a date field the letters too.',
    'An IME composition is never interrupted: no binding hears a press while isComposing is true or its keyCode is 229.',
    'The platform is usePlatform’s (data-os on <html>): on a Mac ⌘ is Meta and ⌃ Control; on Windows and Linux ⌘ and ⌃ are Ctrl, ⌥ is Alt, and a binding with both ⌃ and ⌘ answers only to the table’s other spelling.',
    'Places: a panel’s binding holds while focus is inside its element, or, when focus is on the page itself, while the last pointer press landed inside it (the focus rule that lets ⌘ A choose layers or keys). A layer that has the keyboard to itself (a Dialog, a modal Sheet, an open Menu, a Select’s list, the palette) makes every binding outside it deaf: Esc and ⇥ belong to the top layer.',
    'command names rows of the KeysProvider’s table (KeyTable): their keys and other spellings come from there. The place does not: it is the `place` you give, and at the window the rows that answer everywhere are taken, or, with none, all of them, with a warning in development. Without a provider, or with an id the table lacks, nothing is bound, and development warns once.',
    'In development: two enabled bindings of one press in the same place warn once, naming both, unless they run the same function or the table settles the key; a key the browser keeps (⌘ N, ⌘ T, ⌘ W, with ⇧ or without, ⌘ Q, ⌃ ⇥, ⌃ ⇧ ⇥) warns; keys written out of the order ⌃ ⌥ ⇧ ⌘ or without spaces warn with the right spelling. Production warns of nothing, and a key the browser keeps is bound in neither.',
    'useQuietKeys: while any is mounted, window bindings are deaf but the listed ones (a full-screen surface with its own keys); what is bound in a panel still answers.',
    'Never: a React render per press; a listener per component; stopPropagation on a press it did not take; a binding that fires in a field because a single letter was typed.',
  ],
  states: [],
  keys: [
    { keys: '—', does: 'None of its own: it binds the keys you give it, as the table writes them.' },
  ],
  pointer: [
    'A pointer press records the last place for the focus rule (one pointerdown listener on the document in the capture phase); it never prevents the press.',
    'A pointer press ends what ⇥ began: Space is again the bindings’ on a control that is not pressed by it (a slider).',
  ],
  touch: [
    'The same bindings under the touch scope, for a tablet with a keyboard; without one no key press comes.',
    'A touch press records the last place as a mouse press does.',
  ],
  a11y: {
    role: 'None: it binds; the component that offers the act carries aria-keyshortcuts (IconButton and a menu’s lines do, from their `keys`).',
    name: 'None.',
    says: 'Nothing itself: what an act changes is for the component it changes to say.',
    notes: [
      'Give every key’s act a button or a menu line too, which a pointer and ⇥ reach.',
      'Single-letter keys (A, T, K) answer only outside fields, unless bound with inFields, and letters={false} on the KeysProvider turns them all off (WCAG 2.1.4).',
    ],
  },
  tokens: [],
  doDont: [
    { do: 'Bind a command of your table (command: "zoom-in") so the table alone decides its keys.', dont: 'Write the same key in two components by hand.' },
    { do: 'Give a panel’s keys its element as place, so the focus rule decides between two panels.', dont: 'Bind ⌘ A at the window in both the layers and the timeline.' },
    { do: 'Return false from a handler that has nothing to act on, so the key goes on.', dont: 'Take a key and do nothing with it.' },
  ],
  size: 6796,
};
