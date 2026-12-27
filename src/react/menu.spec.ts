import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Menu',
  family: 'overlays',
  release: '0.1',
  entry: '/react',
  exports: [
    'Menu',
    'Side',
    'Align',
    'Anchor',
    'MenuItem',
    'MenuEntry',
    'MenuProps',
    'IconLike',
  ],
  purpose: 'A list of commands that opens from a button or at a point (a right click), as wide as its longest line with its keys at the end, every label on one line, with submenus. A sheet of lines under the touch scope. The mechanism every right-click menu of POP UI is drawn with.',
  anatomy: [
    { part: 'Panel', measure: 'At least 212 px (compact); as wide as its longest line with its keys; at most the window less 16 px; 4 px inset; radius 10; the raised ground (#1a1a1d in the dark theme) with the floating shadow (dark: a 1 px ring of the line, and 0 12px 32px of black at 50%)', note: '6 px from its anchor, 2 px from a point; flips to the other side when it does not fit' },
    { part: 'Line', measure: '26 px tall (32 at comfortable), 8 px sides, radius 6 (concentric: 10 less 4), 8 px between its parts', note: 'Its label is never wrapped. With `more` it is 40 px: what it does stands under the label, 11 px in ink 2, and wraps at 20 em' },
    { part: 'Icon', measure: '12 px in ink 2, before the word; a column kept for it when any line has one' },
    { part: 'Word', measure: '12 px in ink 1; danger lines in the danger colour, off in the disabled ink as every other' },
    { part: 'Keys', measure: '11 px in ink 3 at the line’s end, 24 px or more from the word', note: 'As the platform writes them: ⌘ ⇧ on a Mac, Ctrl Shift elsewhere. A `hint` stands there where there are none' },
    { part: 'Check and submenu', measure: 'A 12 px check at the end for a ticked line; a 12 px chevron for a submenu' },
    { part: 'Separator', measure: '1 px of the line colour, 4 px above and below, 6 px in from the sides' },
    { part: 'Group label', measure: '11 px in ink 3, 8 px sides, 8 px above and 4 below' },
    { part: 'Touch', measure: 'A sheet fitted to its lines: lines of 48 px or more, 15 px words, 20 px icons, no keys, a title of 17 px, Done in its head' },
  ],
  api: `import type { ComponentType, JSX, ReactElement, ReactNode, RefObject } from 'react';

/** The menu: a trigger that opens it, or an anchor it opens at. */
export function Menu(props: MenuProps): JSX.Element;

/** A side of the thing a floating part is placed beside. */
export type Side = 'top' | 'right' | 'bottom' | 'left';

/** Where along that side it lines up. */
export type Align = 'start' | 'center' | 'end';

/**
 * What a floating thing is placed beside: an element, or a point in the window (a right click). A point may name the
 * element it was taken on (\`from\`), whose theme, density, direction and language the floating thing then takes, and
 * without which a menu closes, once that is scrolled away; not named, it is the element at the point.
 */
export type Anchor = RefObject<HTMLElement | null> | {
  x: number;
  y: number;
  from?: Element | null;
};

export type MenuItem = {
  id: string;
  label: string;
  /** What it does, in a few words, on a second line under its label. It widens a menu only so far, and then wraps. */
  more?: string;
  icon?: ReactNode;
  /** As the key table writes them, a Mac's order: "⌥ ⌘ C". Shown as the platform writes them; not at all where it has
   *  no form of them (both ⌃ and ⌘, off a Mac) and \`otherKeys\` gives none. */
  keys?: string;
  /** Their spelling off a Mac, where it is not the one the rule gives: "Ctrl C" for a key of both ⌃ and ⌘. */
  otherKeys?: string;
  /** Quiet text at the end where there are no keys: a value. */
  hint?: ReactNode;
  /** true, or the reason, said and shown on rest. */
  disabled?: boolean | string;
  danger?: boolean;
  /** A tick line: choosing it calls \`onSelect\`, where you flip it, and the menu stays open. */
  checked?: boolean;
  /** A submenu. */
  items?: readonly MenuEntry[];
  onSelect?(): void;
};

export type MenuEntry = MenuItem | {
  type: 'separator';
} | {
  type: 'label';
  label: string;
};

export type MenuProps = {
  items: readonly MenuEntry[];
  /** The button that opens it; it gets aria-haspopup, aria-expanded and the keys. */
  trigger?: ReactElement;
  /** Open beside an element or at a point, without a trigger. */
  anchor?: Anchor;
  /** Its accessible name; on a phone, the sheet's title. */
  label?: string;
  /** On a phone, the sheet's title where that is another: the name of the thing it is the menu of ("Glow", of "Glow menu"). */
  title?: string;
  side?: Side;
  align?: Align;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?(open: boolean): void;
  minWidth?: number;
  /** Lines still coming: drawn as that many quiet lines, and the menu keeps its least width. */
  loading?: number;
  /**
   * How a menu without a trigger was opened. From the keyboard (⇧ F10, the Menu key) focus lands on its first line;
   * by a pointer, or by a hold (a finger or a pen held still, still down as it opens), on the menu itself. Left out,
   * it is read from whether the keyboard had focus. With a trigger it is read from its press; "keyboard" then puts
   * focus on the first line at a desk however it was pressed: a menu that is walked by the keys more often than not.
   */
  openedBy?: 'keyboard' | 'pointer' | 'hold';
};

/** An icon: a component (drawn with aria-hidden) or an element drawn as it is. */
export type IconLike = ReactElement | ComponentType<Record<never, never>>;`,
  contract: [
    'Every label is on one line: the menu is as wide as its longest line with its keys, up to the window less 16 px. Only the second line of a line with `more` wraps.',
    'Opened from the keyboard, focus lands on the first line (↑ on the trigger: the last); opened by a press, on the menu itself, and the pointer moves focus as it goes. `openedBy` says which it was, for a menu without a trigger.',
    'Choosing a line closes the menu, returns focus to the trigger (without one, to what had it, or to the thing right-clicked if that can take it), then runs the line, so a dialog the line opens returns focus there. A tick line (`checked` given) runs and the menu stays open: the tick is yours to flip.',
    'A submenu opens to the end side (the start side when it does not fit, else below its line) after 100 ms of rest, or at once by a press, → or ↵; the pointer may cross other lines on its way to it: only 100 ms on another line closes it, and as the pointer reaches it, its own line is lit again.',
    'Esc closes one level and returns focus; a press outside closes all without moving focus; ⇥ closes and focus moves on from the trigger. At a desk it closes too when a scroll moves what it stands at, when the window changes size and when the window loses focus.',
    'It is closed at once, and what is seen to go is a picture of it: an inert copy, hidden from a reader (`data-pu-leaving`), which fades for --pu-duration-close. With less motion asked for there is none.',
    'A right click on an open menu’s line does what a press on it does.',
    'It sits on the layer stack: Esc reaches only the top layer; a menu over a modal is itself on top.',
    'Under the touch scope it is a Sheet fitted to its lines (detent fit), titled by `title`, else by `label`, else by the trigger’s own name; a first line of type label that says the same is left out there. The menu of a part of the kit is headed by the thing’s own name (“Glow”), and a reader hears it as its menu (“Glow menu”). Submenus become pages of the sheet’s stack.',
    'The keys’ writing (⌘ on a Mac, Ctrl elsewhere) is done by the same small formatter KeyHint uses.',
    'Never: the browser’s menu over its own lines; a label on two lines; one line lit by the pointer and another by the keys.',
  ],
  states: [
    { state: 'rest', shows: 'Lines in ink 1, icons in ink 2, keys in ink 3.' },
    { state: 'hover', shows: 'The line under the pointer takes the well’s hover fill (it is also the focused line).' },
    { state: 'pressed', shows: 'The line takes the pressed fill while it is held down.' },
    { state: 'focus', shows: 'The focused line’s fill (the same as hover: one look for the line in hand).' },
    { state: 'disabled', shows: 'The line in the disabled ink, skipped by the arrows but reached by the pointer and by its letters; its reason, if it has one, is its description and shows in a tooltip.' },
    { state: 'loading', shows: 'As many skeleton lines as `loading` says, each as tall as a line; the menu keeps its least width.' },
  ],
  keys: [
    { keys: '↑ ↓', does: 'The line before or after; from the trigger, open on the first (↓) or the last (↑).' },
    { keys: 'Home', does: 'The first line.' },
    { keys: 'End', does: 'The last line.' },
    { keys: '↵', does: 'Run the line in focus, or open its submenu.' },
    { keys: 'Space', does: 'The same as ↵.' },
    { keys: '→', does: 'Open the submenu (to the left in a right-to-left page).' },
    { keys: '←', does: 'Close the submenu, and focus is on its line (→ in a right-to-left page).' },
    { keys: 'Type', does: 'The next line that starts with the letters, a disabled one too.' },
    { keys: 'Esc', does: 'Close one level and return focus.' },
    { keys: '⇥', does: 'Close, and focus moves on from the trigger (⇧ ⇥: back from it).' },
  ],
  pointer: [
    'Press the trigger: open; press again: close.',
    'Hover a line: focus follows, and a line cut by the list’s edge stays as it is; rest 100 ms on a submenu’s line: it opens.',
    'Press a line or right-click it: run it, flip its tick or open its submenu.',
    'Press outside: close.',
    'Wheel: scrolls a menu taller than its room (its height is held to the room on its side).',
  ],
  touch: [
    'A sheet of lines: fitted to its lines, 48 px tall or more, 15 px words; a pull down, Done, a press on the scrim or the system’s Back closes it.',
    'A disabled line says why under its word; a tap on it runs nothing.',
    'Opened by a tap on its trigger, or by you from a long press (useLongPress) with openedBy="hold": the release does not then choose the line under the finger.',
    'Submenus are pages of the sheet with Back; Esc and the system’s Back go back a page first.',
  ],
  a11y: {
    role: 'menu with menuitem, menuitemcheckbox and separators (the APG Menu Button and Menu patterns); a submenu’s line is a menuitem with aria-haspopup and, at a desk, aria-expanded. The trigger gets aria-haspopup, aria-expanded and aria-controls.',
    name: '`label`: give it always. Without one the sheet takes the trigger’s name, and the menu at a desk has none.',
    says: 'The menu’s name; then of each line its label, its keys (aria-keyshortcuts), its tick (aria-checked), whether it is off (aria-disabled), and as its description what it does and why it is off.',
    notes: [
      'Letters typed within 600 ms of each other are read as one word.',
      'Reduced motion: it appears without scaling.',
    ],
  },
  tokens: [
    '--pu-ground-raised',
    '--pu-radius-xl',
    '--pu-corner-shape',
    '--pu-shadow-float',
    '--pu-line',
    '--pu-menu-row',
    '--pu-menu-min',
    '--pu-well-hover',
    '--pu-press',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-ink-3',
    '--pu-ink-off',
    '--pu-danger',
    '--pu-type',
    '--pu-type-sm',
    '--pu-icon-sm',
    '--pu-duration-open',
    '--pu-duration-close',
    '--pu-open-scale',
    '--pu-close-scale',
    '--pu-ease-out',
  ],
  doDont: [
    { do: 'Make the menu as wide as its longest line.', dont: 'Wrap a line onto two, or cut it with an ellipsis at a desk.' },
    { do: 'Order lines most used first, destructive last after a separator.', dont: 'Put Delete beside the most frequent line.' },
    { do: 'Show keys as the platform writes them, quiet at the line’s end.', dont: 'Write keys louder than the word.' },
  ],
  size: 26213,
};
