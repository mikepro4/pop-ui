import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'IconButton',
  family: 'values',
  release: '0.1',
  entry: '/react',
  exports: [
    'IconButton',
    'IconButtonProps',
  ],
  purpose: 'A press of one icon in a 24 px square (28 in a bar, 32 in the comfortable scope, 44 under a finger): always named, its tooltip says the name and the key; pressed for a toggle, chosen for the tool in hand, disabled with a reason.',
  anatomy: [
    { part: 'Button', measure: '--pu-iconbutton: a square of 24 px in the compact scope, 32 comfortable, 44 under touch; at least 28 in a TopBar, a Transport and a timeline’s head; the control’s radius (7 in the compact scope) as a superellipse', note: 'A place may set the token; there is no size prop' },
    { part: 'Icon', measure: 'The icon’s middle size: 14 px in the compact scope, 16 comfortable, 20 under touch; ink 2, ink 1 on hover', note: 'Drawn at its own size, never squeezed' },
    { part: 'Pressed', measure: 'A toggle that is on: the chosen fill (14% in dark, 11% in light) and ink 1' },
    { part: 'Chosen tone', measure: 'The tool in hand: --pu-accent-fill with the white icon while pressed' },
    { part: 'Key tone', measure: 'Something keyed in time: the key colour’s soft fill with the key colour while pressed' },
    { part: 'Danger tone', measure: 'Delete and the like: the danger soft fill and ink on hover only' },
    { part: 'Tooltip', measure: 'The Tooltip’s: the name, the key tiles and `more`; when disabled with a reason, the reason alone; on the side asked for (`side`, top by default)' },
  ],
  api: `import type { ButtonHTMLAttributes, JSX, Ref } from 'react';
// IconLike, MenuEntry, Side: see Menu.
// RenderProp: see Value.

export function IconButton(props: IconButtonProps): JSX.Element;

export type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'disabled' | 'aria-label'> & {
  icon: IconLike;
  /** Its name: the accessible name and the tooltip's first words. Required. */
  label: string;
  /** As the key table writes it: "⇧ ⌘ Z". */
  keys?: string;
  /** Their spelling off a Mac, where it is not the one the rule gives: "Ctrl C" for a key of both ⌃ and ⌘. */
  otherKeys?: string;
  /** One sentence in the tooltip. */
  more?: string;
  /** The tooltip's side. Default top. */
  side?: Side;
  /** A toggle: aria-pressed. */
  pressed?: boolean;
  /** plain (default), chosen (the tool in hand), key (keyed in time), danger. */
  tone?: 'plain' | 'chosen' | 'key' | 'danger';
  loading?: boolean;
  /** true, or the reason as words (then focusable, aria-disabled, the reason in its tooltip). */
  disabled?: boolean | string;
  /** Its own right-click menu; left out, its surface's answers. */
  menu?: readonly MenuEntry[] | false;
  render?: RenderProp<{
    pressed: boolean;
    disabled: boolean;
  }>;
  ref?: Ref<HTMLButtonElement>;
};`,
  example: `function GlowBar() {
  const [glow, setGlow] = useState(0);
  const history = useHistory({ keys: true });
  const more = () => {
    setGlow(glow + 1);
    history.push({ label: 'Glow', undo: () => setGlow(glow), redo: () => setGlow(glow + 1) });
  };
  return (
    <>
      <IconButton icon={PlusIcon} label="More glow" onClick={more} />
      <IconButton icon={UndoIcon} label={history.undoLabel ? 'Undo ' + history.undoLabel : 'Undo'} keys="⌘ Z"
        disabled={history.canUndo ? false : 'Nothing to undo'} onClick={() => history.undo()} />
      <output>{glow}</output>
    </>
  );
}`,
  contract: [
    'label is required: it is the accessible name and the tooltip’s first words; the tooltip adds `keys` (as the platform writes them) and `more`. The tooltip is hidden from assistive technology, so the name is not read twice; `more` and the reason are the button’s description.',
    '`keys` is shown and written to aria-keyshortcuts, and binds nothing: bind the key yourself (useKeys, useHistory).',
    'pressed makes a toggle: the chosen fill while on (chosen tone: the accent; key tone: the key colour). Nothing about the button moves or changes size between its states; its name stays the same (“Snapping”) and aria-pressed says on or off.',
    'loading: the Spinner in place of the icon, no press, aria-busy.',
    'disabled with a reason: focusable, aria-disabled, the reason in the tooltip and the description. disabled: true is the button’s own disabled: no focus and no tooltip.',
    'The gap is its place’s: --pu-tool-gap is 2 px in the compact scope, 4 comfortable, 8 under touch.',
    'menu gives it its own right-click menu; otherwise a right click goes on to its surface.',
    'Never: an icon button without a label; an icon squeezed into the square.',
  ],
  states: [
    { state: 'rest', shows: 'The icon in ink 2 on no fill.' },
    { state: 'hover', shows: 'One step of fill (the well’s hover) and ink 1 in 140 ms; the tooltip after 350 ms (at once moving from a neighbour’s).' },
    { state: 'pressed', shows: 'Gives to 0.97 in 90 ms (not under touch, where the pressed fill answers); a toggle that is on keeps the chosen fill (or its tone’s).' },
    { state: 'focus', shows: 'An even 1.5 px accent ring inside the square (white on the chosen tone while pressed); the tooltip at once.' },
    { state: 'disabled', shows: 'At 40%, no hover; the reason, where one is given, in the tooltip.' },
    { state: 'loading', shows: 'The Spinner in place of the icon.' },
  ],
  keys: [
    { keys: '↵', does: 'Press it.' },
    { keys: 'Space', does: 'Press it (a focused button keeps its own key).' },
    { keys: '⇧ F10', does: 'Its own menu, when it has one; the Menu key too.' },
  ],
  pointer: [
    'Press: onClick. Rest 350 ms: the name, the key and `more`.',
    'Right click: its menu; with none, its surface’s, and the browser’s where that has none.',
  ],
  touch: [
    'The same at 44 px, icons 20 px, 8 px between.',
    'A long press shows its name over it for 1,400 ms when it has no menu of its own; with one, the menu’s sheet is titled by its name.',
  ],
  a11y: {
    role: 'button (the APG Button pattern); a toggle with aria-pressed.',
    name: '`label`; the key is in aria-keyshortcuts (Meta+Z on a Mac, Control+Z elsewhere).',
    says: 'Its name, that it is a button, its key, whether it is pressed, and the reason when it is disabled with one.',
    notes: [
      'Ink 2, and ink 1 on the chosen fill, keep 4.5 : 1 on every ground in both themes; so does white on the accent fill.',
      'Under touch it is 44 px; where a place draws it smaller, keep a target of --pu-target round it.',
    ],
  },
  tokens: [
    '--pu-control-sm',
    '--pu-control-md',
    '--pu-target',
    '--pu-radius-control',
    '--pu-corner-shape',
    '--pu-well-hover',
    '--pu-fill-chosen',
    '--pu-accent',
    '--pu-on-accent',
    '--pu-key',
    '--pu-key-soft',
    '--pu-danger',
    '--pu-danger-soft',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-icon-md',
    '--pu-focus-ring',
    '--pu-tooltip-delay',
    '--pu-duration-fast',
    '--pu-duration-press',
    '--pu-press-scale',
    '--pu-iconbutton',
  ],
  doDont: [
    { do: 'Name every icon button and give its tooltip the key.', dont: 'Leave an icon to explain itself.' },
    { do: 'Keep --pu-tool-gap between them.', dont: 'Let two icon buttons touch.' },
    { do: 'Show on as the chosen fill.', dont: 'Draw a dot or a line along one edge for on.' },
  ],
  size: 28356,
};
