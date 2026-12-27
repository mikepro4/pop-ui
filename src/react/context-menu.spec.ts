import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'ContextMenu and registry',
  family: 'overlays',
  release: '0.2',
  entry: '/react',
  exports: [
    'ContextMenuProvider',
    'MenuTarget',
    'MenuHow',
    'Command',
    'MenuLine',
    'MenuRule',
    'MenuDefinition',
    'MenuRegistry',
    'defineMenus',
    'FIELD_COMMANDS',
    'useContextMenu',
    'useOwnMenu',
    'ContextMenuProviderProps',
    'OwnMenu',
    'OwnMenuOptions',
    'MenuPlace',
  ],
  purpose: 'A right click anywhere opens a menu written for the thing under it, else its surface’s, else the window’s, in place of the browser’s. The consumer writes its commands and menus once in a registry, with rules that say which menu a thing gets; one provider hears every right click, ⇧ F10, Menu key and long press, and draws the menu with Menu.',
  anatomy: [
    { part: 'Registry', measure: 'Commands (a label, keys, an icon, danger, run, enabled, checked), menus (lists of command ids, separators, group labels and one level of submenus), rules (a selector and a menu), surfaces, the window’s menu, the field’s menu' },
    { part: 'Provider', measure: 'One listener each for contextmenu, keydown and pointerdown, on the window (or on `scope`) in the capture phase; a finger’s or a pen’s hold is timed from its press; mounted once, near the root' },
    { part: 'Caption', measure: 'An optional first line: the thing’s noun and name (“Layer · Title”), Menu’s group label, 11 px in ink 3, not pressable; none over a part’s own lines, not reached by the keyboard' },
    { part: 'Menu', measure: 'Menu’s look: at least 212 px, as wide as its longest line with its keys, 26 px lines, 4 px inset, radius 10; at most twelve commands in one menu of the registry' },
    { part: 'Place', measure: 'Its corner at the pointer, 2 px under it, flipped and held 8 px inside the window; from the keyboard 2 px under a point of the focused element’s box (16 px in from its start, 4 px above its foot)' },
  ],
  api: `import type { JSX, ReactElement, KeyboardEvent as ReactKeyboardEvent, ReactNode, RefObject } from 'react';
// IconLike, MenuEntry: see Menu.
// LongPressHandlers: see useLongPress.

/** The registry's menus, opened by a right click, ⇧ F10, the Menu key or a long press anywhere inside the scope. */
export function ContextMenuProvider(props: ContextMenuProviderProps): JSX.Element;

/** What a right click, ⇧ F10 or a long press landed on, as the registry read it. */
export type MenuTarget = {
  /** The element the menu is for: the deepest match. */
  element: Element;
  menu: string;
  /** own: a part's own lines; thing: a rule or data-menu; surface; window; field: text being typed. */
  tier: 'own' | 'thing' | 'surface' | 'window' | 'field';
  /** The thing's name, for the caption and the commands. */
  name: string;
  /** How many things it stands for (3 layers chosen). */
  count: number;
  at: {
    x: number;
    y: number;
  };
  /** How it was asked for: a right click (pointer), ⇧ F10 or the Menu key (keyboard), a finger or a pen held still (hold). */
  how: MenuHow;
};

export type Command = {
  /** A verb, sentence case: "Duplicate"; or worked out per target: "Delete 3 layers". */
  label: string | ((target: MenuTarget) => string);
  /** As the key table writes it: "⌘ D". Shown only where the key works. */
  keys?: string;
  /** Their spelling off a Mac, where it is not the one the rule gives: "Ctrl C" for a key of both ⌃ and ⌘. */
  otherKeys?: string;
  icon?: IconLike;
  danger?: boolean;
  /** A dialog or a sheet follows: the label ends with an ellipsis. */
  more?: boolean;
  run(target: MenuTarget): void;
  /** false, or the reason, to show the line off for this target. */
  enabled?(target: MenuTarget): boolean | string;
  /** More words the command palette finds it by: "settings options" for Preferences. */
  words?: string;
  checked?(target: MenuTarget): boolean;
};

/** A command's id, a separator, a group's label, or a submenu (one level). */
export type MenuLine = string | {
  group: string;
} | {
  sub: string;
  label: string;
  icon?: IconLike;
};

export type MenuRule = {
  /** A CSS selector; the deepest element matching any rule wins, then the earlier rule. */
  match: string;
  menu: string;
  /** Where the name is read: '' its own text, '@attr' an attribute, a selector inside it, or a function. */
  name?: string | ((element: Element) => string);
  count?(element: Element): number;
  when?(element: Element): boolean;
};

export type MenuDefinition = {
  commands: Readonly<Record<string, Command>>;
  menus: Readonly<Record<string, readonly MenuLine[]>>;
  rules?: readonly MenuRule[];
  /** Matched when no rule is: a panel, a list, the picture's ground. */
  surfaces?: readonly MenuRule[];
  /** The menu where nothing else matches. Required: a right click always opens something (the browser's own menu, if this
   *  one has no lines). */
  window: string;
  /** The menu of text being typed. Default: Cut, Copy, Paste, Select all. */
  field?: string;
  /** Lines added after a part's own menu, by its kind: { value: ['lock-value'] }. */
  extend?: Readonly<Record<string, readonly MenuLine[]>>;
  /** What each menu's thing is called, for the caption ("Layer · Title") and the menu's name ("Layer menu"). */
  nouns?: Readonly<Record<string, string>>;
};

export type MenuRegistry = {
  /** The menu of an element, by the registry alone (a part's own lines are the provider's); '' where there is none, not
   *  even the window's. */
  resolve(element: Element): Omit<MenuTarget, 'at' | 'how'>;
  /** The lines of a target's menu, worked out for it. */
  lines(target: MenuTarget): readonly MenuEntry[];
  /** The lines \`extend\` adds after a part's own, for its kind, worked out for the target. */
  extended(kind: string, target: MenuTarget): readonly MenuEntry[];
  /** What a menu's thing is called, if the definition says. */
  noun(menu: string): string | undefined;
  readonly commands: ReadonlyMap<string, Command>;
};

/**
 * The registry: its commands, menus, rules and surfaces checked once. Throws when a menu names an unknown command, a
 * sub names no menu, a submenu holds a submenu, a sheet holds more than twelve commands, or two lines of one sheet
 * share a label or keys. Keys shared by commands of different menus are allowed.
 */
export function defineMenus(definition: MenuDefinition): MenuRegistry;

/** Always defined, usable in any menu: field.cut, field.copy, field.paste, field.select-all. */
export const FIELD_COMMANDS: Readonly<Record<string, Command>>;

/** Opens and closes the provider's menu from code; \`registry\` is null outside a provider. */
export function useContextMenu(): {
  open(element: Element, at?: {
    x: number;
    y: number;
  }): void;
  close(): void;
  registry: MenuRegistry | null;
};

/**
 * How a part with lines of its own joins. Inside a provider its lines are the own tier (and the registry's \`extend\`
 * lines for its kind follow them after a separator); with none (\`false\`) it writes its kind as data-menu, so the
 * registry's menu of that name answers. Outside one, the part opens its own Menu by a right click, a finger or a pen
 * held still, ⇧ F10 or the Menu key.
 *
 * With \`false\` or no lines it has no menu there, and each of the three goes on to what is round it (a row's menu, a
 * panel's); where nothing answers, a right click still opens nothing of the browser's, but in text being typed.
 */
export function useOwnMenu(element: RefObject<HTMLElement | null>, lines: readonly MenuEntry[] | false, kind?: string, options?: OwnMenuOptions): OwnMenu;

export type ContextMenuProviderProps = {
  registry: MenuRegistry;
  /** Before the lines are worked out: make the thing the selection unless it is already in it. */
  beforeOpen?(target: MenuTarget): void;
  /** Where the provider answers; outside it the right click is left alone. Default: the whole document. */
  scope?: RefObject<HTMLElement | null>;
  /** The application's name: the window's menu is called after it ("Spring launch menu"). Default: the frame's word. */
  label?: string;
  children: ReactNode;
};

export type OwnMenu = {
  /** Put these on the part's element: a right click, a finger or a pen held still, ⇧ F10 or the Menu key on it. */
  handlers: LongPressHandlers & {
    onKeyDown(event: ReactKeyboardEvent<HTMLElement>): void;
  };
  /** Whether the part's menu is open now. */
  open: boolean;
  /** The part's own Menu, drawn outside a provider; null inside one (the provider draws it). */
  menu: ReactElement | null;
  /** Inside a provider: the part's menu is the provider's. */
  joined: boolean;
  /**
   * Whether asking for it at \`target\` (default the part's element) opens something: its own lines, or, inside a provider,
   * what that has for the place. Where it does not, the press is for what is round the part: a hold is let go by with no
   * tick, and a right click and the menu keys go on. For a part that times a hold of its own.
   */
  opens(how: MenuHow, target?: Element | null): boolean;
  /**
   * Opens the part's menu at a place: outside a provider its own Menu; inside one, the provider's menu of \`target\`
   * (default the part's element), which is the part's own lines and the registry's for its kind, unless something
   * inside the part that the registry names is deeper.
   */
  show(place: MenuPlace, target?: Element | null): void;
  /**
   * For the part's element. With lines, data-menu-own: it has a menu, and a right click on it is not the browser's (the audit
   * holds it to that). Inside a provider, with \`false\` for lines, its kind as data-menu and its name as data-menu-name.
   */
  attributes: {
    'data-menu-own'?: '';
    'data-menu'?: string;
    'data-menu-name'?: string;
  };
};

export type OwnMenuOptions = {
  /** The thing's name: the caption of the provider's menu, and the menu's name ("Glow menu"). */
  name?: string;
  /** The own Menu's accessible name outside a provider. Default: messages.menuOf(name). */
  label?: string;
  /** Whether the part has no menu at \`target\` as things are now: the press is then for what is round it, a finger's hold too. */
  none?(target: Element): boolean;
  /** Whether a press on \`target\` is the part's (a panel takes a finger's hold only on its ground). Default: always. */
  accepts?(target: Element, how: MenuHow): boolean;
  /** As its menu opens, before the lines are worked out: a hold ends what the press under it began (a scrub). */
  before?(how: MenuHow): void;
  /** Where the focus goes back when the menu closes, and whose theme, density and direction it takes. Default: the part. */
  from?(): HTMLElement | null;
  /** Its own text field (a value's number) being typed in: the field's menu, then the part's lines after it. */
  fields?: boolean;
  /** Inside a provider, a press anywhere in it (its own number field too) is its own, not the field's or a thing's
   *  inside it: a value, whose menu copies and pastes its number. */
  ownFields?: boolean;
  /** No long press of its own (while it loads). */
  disabled?: boolean;
};

/** Where a part's own menu opens, and how: a right click (pointer), a finger or a pen held still (hold), ⇧ F10 or the
 *  Menu key (keyboard). */
export type MenuPlace = {
  x: number;
  y: number;
  how: MenuHow;
};

// Not exported: what the types above are made of.

/** How a menu was asked for: a right click (pointer), ⇧ F10 or the Menu key (keyboard), a finger or a pen held still (hold). */
type MenuHow = 'pointer' | 'keyboard' | 'hold';

/** What a part that joined tells the provider, beyond its lines. */
type HostWays = {
  /** Whether the part has no menu at \`target\` as things are now: the press is then for what is round it, a finger's hold too. */
  none?: (target: Element) => boolean;
  /** Whether a press on \`target\` is the part's (a panel takes a finger's hold only on its ground). Default: always. */
  accepts?: (target: Element, how: MenuHow) => boolean;
  /** As its menu opens, before the lines are worked out: a hold ends what the press under it began (a scrub). */
  before?: (how: MenuHow) => void;
  /** Where focus goes back when the menu closes, and whose theme, density and direction it takes. Default: the part. */
  from?: () => HTMLElement | null;
  /** Its own text field (a value's number) being typed in: the field's menu, then the part's lines after it. */
  fields?: boolean | undefined;
};`,
  contract: [
    'Inside the provider’s scope a right click opens POP UI’s menu and prevents the browser’s: the deepest of a part’s own menu, a data-menu attribute, a rule; else a surface; else the window’s menu, which is required. A menu with no command in it counts as none, so where the window’s has none and nothing else answers, the browser’s own opens. A right click that something in the page has answered itself (preventDefault) is left alone.',
    'Text being typed (an input of text, search, email, url, number, tel or password, a textarea, a contenteditable) gets the field tier first: the menu `field` names, or Cut, Copy and Paste by the Clipboard API (writeText, readText) and Select all; then the field’s own lines (the menu its data-menu names, or extend.field). Paste goes the way of the keys: the field gets a `paste` event with the text before it is written. Where the browser refuses to read the clipboard, Paste says messages.frame.pasteByKeys in a live region, and ⌘ V still works.',
    'A part with a `menu` prop (ValueRow, Keyframe, IconButton, Panel, Section and others) joins by itself, through useOwnMenu: its lines are the own tier, and the registry’s extend lines for its kind are added after a separator; with menu={false} it writes its kind as data-menu (data-menu="value") and its name as data-menu-name, and the registry’s menu of that id answers. Outside a provider it draws its own Menu. A part that has lines of its own writes data-menu-own, there and here: a right click on it is never the browser’s, and the audit holds it to that.',
    'Matching: data-menu names the menu directly (no rule needed); rules are CSS selectors, tried on the element pressed and then on each one round it; the deepest element wins, and on one element the own tier, then data-menu, then the earlier rule. A selector’s specificity counts for nothing.',
    'beforeOpen runs first (to select what is under the pointer unless it is already selected) and the target is read again; then the lines are worked out for the target: each command’s label, enabled (false or a reason: the line stays, off, its reason on rest) and checked; leading, doubled and trailing separators drop, and a group label with nothing under it.',
    'Opening: at the pointer for a right click; at the focused element for ⇧ F10 and the Menu key; at the finger for a long press (450 ms with at most 8 px of travel, or as soon as the system itself says the finger is held) of a finger or a pen, whose release chooses nothing. Under the touch scope it is a sheet of lines, however it was opened. A contextmenu event within 400 ms of an opening by the keyboard is swallowed, as is the system’s own for a hold already answered.',
    'A chosen line closes the menu, returns focus to what had it (or to the thing right-clicked, if that can take it), then runs the command with the target, so a dialog the command opens returns focus there.',
    'defineMenus throws at definition for a menu line naming no command, a sub naming no menu, a submenu inside a submenu, more than twelve commands on one sheet, two lines of one sheet with the same label or the same keys, and for a rule, a `window` or a `field` that names no menu. Keys shared by commands of different menus are allowed (⌫ deletes a layer and a keyframe).',
    'The registry is data and functions only: it holds no state and draws nothing; POP UI ships no commands but the four field commands. Commands, menus and words are the consumer’s.',
    'Never: a menu of its own on an open sheet’s or a dialog’s scrim; a menu by a finger’s hold in text being typed; a hold answered twice.',
  ],
  states: [
    { state: 'rest', shows: 'Closed: nothing drawn.' },
    { state: 'hover', shows: 'Open: Menu’s look, the line under the pointer in hand.' },
    { state: 'focus', shows: 'Opened from the keyboard: the first line in hand and focused (Menu’s rule); opened by the pointer: the menu focused, no line in hand until the pointer or an arrow picks one.' },
    { state: 'disabled', shows: 'A command off for this target: its line at the disabled ink, its reason (if `enabled` gave one) on rest and as its description; reached by its letters.' },
    { state: 'loading', shows: 'None: `enabled`, `checked` and a label worked out answer at once, so every line is there as the menu opens.' },
  ],
  keys: [
    { keys: '⇧ F10', does: 'Open the menu of what has the keyboard, at it. So does the Menu key.' },
    { keys: 'Esc', does: 'Close the menu or the submenu on top, and return focus.' },
    { keys: '↑ ↓', does: 'The line before or after (Menu’s keys, as all under this).' },
    { keys: 'Home', does: 'The first line.' },
    { keys: 'End', does: 'The last line.' },
    { keys: '↵', does: 'Run the line in hand, or open its submenu.' },
    { keys: 'Space', does: 'The same as ↵.' },
    { keys: '→', does: 'Open the submenu (← in a right-to-left page).' },
    { keys: '←', does: 'Close the submenu (→ in a right-to-left page).' },
    { keys: 'Type', does: 'The next line that starts with the letters.' },
    { keys: '⇥', does: 'Close, and focus moves on from where it was.' },
  ],
  pointer: [
    'Right click anywhere in the scope: the menu of the thing under the pointer, its corner at the pointer.',
    'A second right click elsewhere while one is open: the first closes and the new one opens.',
    'A right click on an open menu’s line runs it.',
    'A press outside, a scroll that carries off what it was opened on, a change of the window’s size or the window losing focus closes it without running anything.',
    'Two fingers tapped on a trackpad is a right click (the system sends contextmenu).',
  ],
  touch: [
    'A finger held 450 ms within 8 px: the same menu as a Sheet fitted to its lines, titled by the menu’s name, lines of 48 px or more; submenus as pages of the sheet; a pull down or Done closes it.',
    'A hold on a control, or on words, opens a menu only where a part, a data-menu or a rule answers: never a surface’s or the window’s. A second finger ends it.',
    'Inside a field the system’s long press (the loupe and its own bar) is kept; the field’s menu opens by ⇧ F10 on a keyboard, or from code (useContextMenu().open).',
    'The release that ends a long press does not choose the line under the finger.',
  ],
  a11y: {
    role: 'menu (Menu’s: the APG Menu pattern), opened as a context menu; the element it is for is unchanged.',
    name: 'messages.menuOf of the menu’s noun, with the thing’s name after it: “Layer menu, Title”. With no noun, of the thing’s name; the field’s is “Text menu”, the window’s is called after `label`, or “Editor menu”.',
    says: 'The menu’s name as it opens; then of each line what Menu gives: its label, its keys (aria-keyshortcuts), its tick, and its reason as its description when it is off (aria-disabled).',
    notes: [
      '⇧ F10 and the Menu key open the menu of what has the keyboard: a thing that cannot be focused has its menu for a pointer only, so give it a tabIndex, or its commands another place.',
      'As the menu closes, focus returns before the command runs.',
      'Reduced motion: the menu appears without scaling.',
    ],
  },
  tokens: [
    '--pu-ground-raised',
    '--pu-radius-xl',
    '--pu-shadow-float',
    '--pu-menu-row',
    '--pu-menu-min',
    '--pu-ink-1',
    '--pu-ink-3',
    '--pu-type-sm',
    '--pu-duration-open',
    '--pu-duration-close',
  ],
  doDont: [
    { do: 'Write a menu for every kind of thing a person can point at, and a surface menu for each panel and the picture’s ground.', dont: 'Leave a place where the window’s menu answers for a thing that has commands of its own.' },
    { do: 'Order lines most used first, what destroys last after a separator, in the danger ink.', dont: 'Put Delete beside Duplicate with nothing between.' },
    { do: 'Show a line that cannot act, off, with its reason.', dont: 'Hide lines that do not apply right now: the menu’s shape would change under the hand.' },
    { do: 'Select what is under the pointer before the menu opens (beforeOpen).', dont: 'Open a menu whose commands act on a selection the person cannot see.' },
  ],
  size: 33613,
};
