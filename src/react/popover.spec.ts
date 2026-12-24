import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Popover',
  family: 'overlays',
  release: '0.1',
  entry: '/react',
  exports: [
    'Popover',
    'PopoverProps',
  ],
  purpose: 'A small surface anchored to its control, holding controls of its own (a key’s value and easing, a colour picker, a short form). Non-modal by default; a sheet under the touch scope.',
  anatomy: [
    { part: 'Surface', measure: 'Radius 12 (compact), the raised ground, the floating shadow, 8 px inset; as wide as its content up to 320 px, or as `width` says; never wider than the window less 16', note: 'No arrow pointing at the control' },
    { part: 'Place', measure: '6 px from its anchor (`offset`), on the side asked for, flipping and shifting to stay 8 px inside the window; taller than its room, its body scrolls under its head' },
    { part: 'Head (optional)', measure: 'A 28 px line with its title (12 px weight 600) and a close button of 24 px with its tooltip (Close, Esc); there when `title` is given' },
    { part: 'Touch', measure: 'A sheet fitted to its content (detent fit), headed by `title`, or by `label` without one, with Done' },
  ],
  api: `import type { JSX, ReactElement, ReactNode, Ref, RefObject } from 'react';
// Align, Anchor, Side: see Menu.
// SheetProps: see Sheet.

export function Popover(props: PopoverProps): JSX.Element;

export type PopoverProps = {
  /** Its accessible name (and the sheet's title on a phone). */
  label: string;
  /** A head with this title and a close button. */
  title?: ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  /** To be opened, or closed, and then \`how\` that was asked. */
  onOpenChange?(open: boolean, how?: Closed): void;
  /** The control that opens it; it gets aria-haspopup="dialog", aria-expanded and aria-controls. */
  trigger?: ReactElement;
  anchor?: Anchor;
  side?: Side;
  align?: Align;
  /** Distance from the anchor. Default 6. */
  offset?: number;
  /** How wide it is. Left out, as its content asks up to 320 px. \`'content'\`: as its content asks, however much. A number:
   *  so many pixels, for what takes the width it is given and asks for none (a \`StaggerPad\` has its two columns from 540).
   *  Never wider than the window less 16; the sheet it is under a finger is as wide as every sheet. */
  width?: number | 'content';
  /** Hold focus inside and make the rest inert. Default false. */
  modal?: boolean;
  /** Where focus goes on opening. Default 'first' (its first control). */
  initialFocus?: RefObject<HTMLElement | null> | 'first' | 'none';
  /** Its form under the touch scope; false keeps it a popover. Default: a sheet fitted to its content (detent fit). */
  sheet?: Omit<SheetProps, 'children'> | false;
  /** Not modal, a press outside leaves it open and is a press as any other where it lands: what is changed in it is seen on
   *  the picture, which goes on being touched. Its button, its grabber, Back, Esc and ⇥ past its last control close it.
   *  \`'sheet'\`: only as the sheet it is under a finger. Default false: a press outside is the one that closes it, and
   *  does nothing more in a \`LibraryBrowser\` it was opened from, so say \`stays\` where you keep it open. */
  stays?: boolean | 'sheet';
  children: ReactNode;
  ref?: Ref<HTMLDivElement>;
};

// Not exported: what the types above are made of.

/** How it was closed: by Esc, by its button (or as its sheet was put away), by a press outside it, by ⇥ past its last
 *  control. */
type Closed = 'escape' | 'button' | 'outside' | 'tab';`,
  example: `function KeyPopover() {
  const [value, setValue] = useState(0.4);
  const [time, setTime] = useState(0.9);
  return (
    <Popover label="Key" trigger={<Button>{time.toFixed(2) + ' s'}</Button>}>
      <ValueRow label="Value" value={value} min={0} max={1} step={0.01} resetValue={0} onInput={setValue} onCancel={setValue} onCommit={(c) => setValue(c.value)} />
      <ValueRow label="Time" unit="s" value={time} min={0} max={12} step={0.01} resetValue={0} onInput={setTime} onCancel={setTime} onCommit={(c) => setTime(c.value)} />
    </Popover>
  );
}`,
  contract: [
    'Opening moves focus to initialFocus (its first control by default); closing returns it to the trigger, or to what had it when opened at an anchor. As a sheet it does not by itself put focus in a text field, which would raise the keyboard: the title has it then.',
    'Non-modal (default): role dialog without aria-modal; ⇥ moves through its controls and, past the last, closes it and goes on from the trigger; a press outside closes it without moving focus, and with `stays` leaves it open.',
    'Modal: focus held inside, the rest inert (the layer stack), closed by Esc or its close button only, so give it a `title`. As a sheet, by a press on its scrim, a pull down, Done and the system’s Back too.',
    'Esc closes it (as the top layer) unless a control inside used the Esc first (a field putting its value back). A picture tried on in it (a tile rested on) is no such use: one Esc gives it back and closes the popover. `onOpenChange` is told how it was closed: escape, button, outside or tab.',
    'Its controls keep their own contracts: a value changed inside commits as it would anywhere; closing the popover commits nothing of its own.',
    'Under the touch scope it is a Sheet fitted to its content (unless sheet={false}).',
    '`width` is for content that needs another: `content` is as wide as the content asks, however much, and a number is that many pixels, for content that takes the width it is given and asks for none (a StaggerPad has its two columns from 540). The sheet under a finger is as wide as every sheet.',
    'It goes along with its anchor as a scroll moves that, and is placed again as its content changes size: neither closes it.',
    'It is closed at once, and what is seen to go is a picture of it: an inert copy, hidden from a reader (`data-pu-leaving`), which fades for --pu-duration-close. With less motion asked for there is none.',
    'Never: opens on hover; points an arrow at its control.',
  ],
  states: [
    { state: 'rest', shows: 'Closed; the trigger at rest.' },
    { state: 'pressed', shows: 'Open: the trigger carries data-state="open" and aria-expanded, for your stylesheet to draw.' },
    { state: 'focus', shows: 'Its first control focused, with its ring when the keyboard opened it; the surface itself shows none.' },
  ],
  keys: [
    { keys: 'Esc', does: 'Close and return focus, unless a control inside used it.' },
    { keys: '⇥', does: 'Through its controls; past the last, close and go on from the trigger; ⇧ ⇥ before the first, close and be on the trigger. Modal: round inside it.' },
    { keys: '↵', does: 'On the trigger: open or close.' },
    { keys: 'Space', does: 'On the trigger: open or close.' },
  ],
  pointer: [
    'Press the trigger: open or close.',
    'Press outside: close (not when modal, nor with `stays`).',
    'Right click inside: the menus of its controls.',
  ],
  touch: [
    'A sheet fitted to its content, titled by `title` or `label`; a pull down or Done closes it. sheet={false} keeps it a popover, and `sheet` takes a Sheet’s own props.',
    'Its controls at touch sizes; 44 px targets 8 px apart.',
  ],
  a11y: {
    role: 'dialog (the APG Dialog pattern; aria-modal only when modal).',
    name: '`label`.',
    says: 'As it opens: a dialog by the name of `label`, then its first control. The trigger has aria-haspopup="dialog", aria-expanded and aria-controls.',
    notes: [
      'Focus moved in and returned.',
      'Reduced motion: it appears without scaling.',
    ],
  },
  tokens: [
    '--pu-ground-raised',
    '--pu-radius-asset',
    '--pu-corner-shape',
    '--pu-shadow-float',
    '--pu-panel-pad',
    '--pu-type-title',
    '--pu-duration-open',
    '--pu-duration-close',
    '--pu-open-scale',
    '--pu-ease-out',
  ],
  doDont: [
    { do: 'Use it for a few controls of one thing, opened from that thing.', dont: 'Use it for a list of commands (that is a Menu) or for a decision over the window (a Dialog).' },
    { do: 'Let its controls commit as they change.', dont: 'Add an OK button that commits what was already committed.' },
  ],
  size: 30557,
};
