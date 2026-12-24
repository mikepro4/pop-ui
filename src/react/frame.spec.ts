import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Frame',
  family: 'picture',
  release: '0.1',
  entry: '/react',
  exports: [
    'Frame',
    'View',
    'Mods',
    'FrameProps',
    'PictureDrag',
    'useFrame',
  ],
  purpose: 'The one frame every control on a picture is drawn in: a head with its name and a few actions, the picture (a still of the piece, a map, a graph), the handles over it, and a foot for the exact numbers of the values the handles move. A pinch zooms its view; it takes the place of a pad of its own for each control.',
  anatomy: [
    { part: 'Frame', measure: 'A column with 6 px between its parts; as wide as its container (container-type: inline-size)', note: 'Touch: full width' },
    { part: 'Head', measure: 'At least 28 px: the title 12 px weight 600 in ink 1, cut; actions IconButtons of 24 px, 2 px apart, at the end (touch 44, 8 apart)', note: '`head` false: none, and `actions` are not drawn' },
    { part: 'Picture', measure: 'Its ratio (16:9 by default), radius 8, the sunken ground, an even 1 px ring of the line inside; the picture fills it', note: 'data-surface: what is on it is pressed' },
    { part: 'Overlay', measure: 'Over the picture, the same box; handles stand on it at their places in shares of the picture, moved by the view' },
    { part: 'View', measure: 'Zoom 1 (fit) to 8 about the fingers or the pointer; x and y the middle shown, in shares; a handle outside what is shown is drawn at the edge as a ring' },
    { part: 'Foot', measure: 'ValueRows, 4 px apart: the same values the handles move, exact' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';
// MenuEntry: see Menu.

/** The frame a control on a picture is drawn in. */
export function Frame(props: FrameProps): JSX.Element;

/** What the frame shows of its picture: zoom 1 fits; x and y the middle shown, in shares of the picture. */
export type View = {
  zoom: number;
  x: number;
  y: number;
};

/** The modifier keys held during a gesture. */
export type Mods = {
  shift: boolean;
  alt: boolean;
  meta: boolean;
};

/** A drag on a frame's picture: where it began and where it is, in shares of the picture. \`gesture\` is one for each drag. */
export type PictureDrag = {
  from: {
    x: number;
    y: number;
  };
  at: {
    x: number;
    y: number;
  };
  mods: Mods;
  gesture: string;
};

export type FrameProps = {
  /** The picture's well breathes until your data or renderer is ready; everything that already works keeps working. */
  loading?: boolean;
  title: string;
  /** false: no head, where what it stands in already shows the name. The title is still its accessible name; \`actions\` are not
   *  drawn. */
  head?: boolean;
  /** IconButtons, 24 px, 2 px apart. */
  actions?: ReactNode;
  /** The consumer's picture: a still, a canvas, a map, a graph (PlainLights for lights). */
  picture?: ReactNode;
  /** Width over height of the picture. Default 16 / 9. */
  ratio?: number;
  view?: View;
  defaultView?: View;
  /** Once when a pinch, a wheel or a fit ends. Never history. */
  onView?(view: View): void;
  /** A press or a double press on the picture where no handle is, in shares of the picture. */
  onPicture?(at: {
    x: number;
    y: number;
  }, how: 'press' | 'double', mods: Mods): void;
  /** A drag on the picture where no handle is: at most once a frame. Two fingers are still the view's, and a hold that opened
   *  a menu is the menu's however it goes on. */
  onPictureDragInput?(drag: PictureDrag): void;
  /** It is let go: once a drag, with where it came to. */
  onPictureDragCommit?(drag: PictureDrag): void;
  /** Esc, or two fingers for the view: nothing else is told of that drag. */
  onPictureDragCancel?(gesture: string): void;
  /** The exact numbers the handles move. */
  foot?: ReactNode;
  /** The handles. */
  children?: ReactNode;
  /** The menu of the picture, and of a handle on it that has none of its own. With none, or no line in it, a press is for
   *  what is round the frame; the browser's never shows on a picture. */
  menu?: readonly MenuEntry[] | false;
  /** Its accessible name when the title is not enough. */
  label?: string;
  /** The handles are not drawn; the picture stays at full strength; the reason is shown under it. */
  disabled?: boolean | string;
  ref?: Ref<HTMLElement>;
};

/** Inside a Frame: its view and the conversion between the picture's shares and the frame's pixels. */
export function useFrame(): {
  view: View;
  toPixels(at: {
    x: number;
    y: number;
  }): {
    x: number;
    y: number;
  };
  toShares(px: {
    x: number;
    y: number;
  }): {
    x: number;
    y: number;
  };
};`,
  example: `function Spot({ src }: { src: string }) {
  const [at, setAt] = useState({ x: 0.5, y: 0.5 });
  return (
    <Frame title="Spot" ratio={16 / 9} picture={<img src={src} alt="" style={{ inlineSize: '100%', blockSize: '100%', objectFit: 'cover' }} />}
      foot={<ValueRow label="Across" value={at.x} min={0} max={1} step={0.01} resetValue={0.5} onInput={(x) => setAt({ ...at, x })} onCommit={(c) => setAt({ ...at, x: c.value })} onCancel={(x) => setAt({ ...at, x })} />}>
      <Handle kind="point" label="Spot" x={at.x} y={at.y} value={'across ' + at.x.toFixed(2) + ', down ' + at.y.toFixed(2)}
        onInput={setAt} onCommit={(c) => setAt(c.value)} onCancel={setAt} />
    </Frame>
  );
}`,
  contract: [
    'The handles (`children`) and the foot’s rows are yours over one value: apply the inputs of both to it, and a drag on a handle shows in its row at once and a typed number moves the handle. Each commits once a gesture.',
    'View: a pinch or ⌘ with the wheel zooms about the fingers (useTrackpad; useTouchView under touch), two fingers pan it; zoom held from 1 to 8; onView once when the gesture ends (180 ms after the wheel’s last event) and after a key; ⇧ 1 fits. A plain wheel scrolls the page unless the view is zoomed, and again from the view’s edge. A view is never a step of history.',
    'Handles are placed by the Frame from shares of the picture through the view, so a handle stays on its spot of the picture at any zoom and at any scale the frame is drawn at.',
    'A handle whose place lies outside what is shown is drawn at the picture’s edge as a ring, still pressable; dragging it from there keeps the distance between the pointer and its true place.',
    '⇥ goes through the handles in the order they are given, then into the foot; Esc during a drag cancels it (the handle’s), otherwise takes the keyboard from the handle to the picture round it.',
    'A press on the picture where no handle is calls onPicture(at, "press"); a double press onPicture(at, "double") (Lights adds a light there); a right click opens `menu`.',
    'A drag on the picture where no handle is: onPictureDragInput at most once a frame, in shares of the picture, and onPictureDragCommit once as it is let go. Esc, or two fingers for the view, is onPictureDragCancel and commits nothing.',
    'Never: draws a pad of its own for one control; lets the browser zoom the page on a pinch; lets the browser’s menu show on the picture.',
  ],
  states: [
    { state: 'rest', shows: 'The picture in its well with its handles; the foot.' },
    { state: 'hover', shows: 'A handle under the pointer grows ×1.2, and its tooltip (its name and value) shows after 350 ms.' },
    { state: 'focus', shows: 'The focused handle’s accent ring; the frame draws no ring of its own.' },
    { state: 'dragging', shows: 'The handle under the pointer, the picture and the foot following as you apply its inputs.' },
    { state: 'disabled', shows: 'The handles not drawn, the picture at full strength, a reason given as words under it. The foot’s rows are yours to disable.' },
    { state: 'loading', shows: 'The picture’s well breathes once in 1.6 s while the picture comes; handles and foot work.' },
  ],
  keys: [
    { keys: '⇥', does: 'The next handle, then the foot’s controls.' },
    { keys: '⇧ 1', does: 'With the keyboard on the picture or a handle: fit the view.' },
    { keys: '⌘ +', does: 'With the keyboard there: zoom the view in about its middle, by a quarter.' },
    { keys: '⌘ −', does: 'With the keyboard there: zoom the view out.' },
    { keys: '⇧ ⌘ −', does: 'The same, for a ⇧ still held from ⌘ +.' },
    { keys: 'Esc', does: 'During a drag: cancel it. On a handle otherwise: the keyboard goes to the picture round it.' },
    { keys: '⇧ F10', does: 'The menu of the focused handle, or of the picture.' },
  ],
  pointer: [
    'Drag a handle: its place is told as onInput, at most once a frame.',
    'Press or double press the empty picture: onPicture; drag it: onPictureDragInput; right click it: `menu`, never the browser’s.',
    'Pinch, or ⌘ with the wheel: zoom about the pointer; two fingers, or a wheel, over a zoomed view: pan.',
  ],
  touch: [
    'Full width; handles 28 px seen, 44 px to hit; one given `selected` false takes a tap to choose before a drag moves it.',
    'Two fingers are the view: a pinch zooms the picture about the fingers, never a handle’s size; a second finger during a handle drag cancels it.',
    'A long press on a handle or the picture: its menu as a sheet of lines.',
  ],
  a11y: {
    role: 'A group (role group) named by the title, aria-busy while loading, holding the handles (each role slider, aria-roledescription “handle”, aria-valuetext its value in words, moved by the arrows) and the foot.',
    name: 'The title, or `label`.',
    says: 'Nothing of its own; each handle’s name holds its value (see Handles).',
    notes: [
      'Give every value a handle moves a row in the foot, so nothing needs the picture.',
    ],
  },
  tokens: [
    '--pu-ground-sunken',
    '--pu-line',
    '--pu-ink-1',
    '--pu-type-title',
    '--pu-control-sm',
    '--pu-handle-hit',
    '--pu-frame-radius',
    '--pu-frame-gap',
    '--pu-frame-head',
  ],
  doDont: [
    { do: 'Draw every control on a picture in a Frame, with its foot of exact numbers.', dont: 'Draw a pad of its own with its own handles and arrow keys.' },
    { do: 'Put the picture in the consumer’s hands (a still, a canvas, PlainLights).', dont: 'Ship a picture made by an engine inside the component.' },
  ],
  size: 31969,
};
