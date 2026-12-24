import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Focus',
  family: 'pictures',
  release: '0.5',
  entry: '/draft',
  exports: [
    'Focus',
    'Crop',
    'FocusValue',
    'FocusProps',
    'keptBox',
  ],
  purpose: 'The point of a picture that stays in view and sharp when its box changes shape, and the part of it kept (the crop), set on the picture itself in a Frame: a point handle, the crop’s corners and body, and under it the exact numbers that move with them. It can show what boxes of other shapes would keep around the point.',
  anatomy: [
    { part: 'Frame', measure: 'Frame’s: a head (with a `title` or `actions`), the picture as wide as its place in its own ratio (across a 16:9 well when it is wider), the foot of exact numbers', note: 'Touch: the picture at most 60% of the window’s height, narrower where it must be; handles 28 seen, 44 hit' },
    { part: 'Point', measure: 'A point handle (Handle kind point) of 12 px in the accent: a dark and a light ring so it reads on any picture; 20 px to hit (touch 44)' },
    { part: 'Crop', measure: 'An even 1.5 px white ring round the part kept, the rest of the picture under black at 45%; its four corners shape handles (8 px squares, 20 to hit), its body drags it', note: 'With no crop the corners stand at the picture’s own; `crop` false: no corners, no body, no numbers of it' },
    { part: 'Kept for a box', measure: 'For each of boxes: the part a box of that shape keeps round the point, an even 1 px dashed ring of white at 60% with its ratio (“1:1”, “9:16”) in 10 px at its top start, moved aside where two would lie on each other' },
    { part: 'Foot', measure: 'Two Pairs of Values in %: Focus across and down (X, Y); Crop left and right, top and bottom (with `crop`); 4 px between rows', note: 'Touch: a row for each number' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';
// ValueEvents: see useValue.
// PictureSlot: see Card.

export function Focus(props: FocusProps): JSX.Element;

/** The part of a picture kept: its edges as shares of the picture's width and height, from 0 to 1. */
export type Crop = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

/** The point kept in view (shares of the picture), and the crop, or none. */
export type FocusValue = {
  x: number;
  y: number;
  crop?: Crop | null;
};

export type FocusProps = ValueEvents<FocusValue> & {
  /** The point, and the crop or none, in shares of the picture. */
  value: FocusValue;
  /** Your still of the picture. A function is told it is near and not live: a still is asked for. */
  picture: PictureSlot;
  /** The picture's width over its height, as it is shown (a picture turned on its side: after the turn). */
  ratio: number;
  /** The crop's handles and numbers. Default true. A crop given is drawn either way. */
  crop?: boolean;
  /** The least the crop keeps, as a share of each side. Default 0.1; never less than 0.01, an arrow's step. */
  least?: number;
  /** Shapes of boxes (width over height) whose kept part is drawn round the point. */
  boxes?: readonly number[];
  title?: string;
  /** IconButtons in the head. */
  actions?: ReactNode;
  /** Its accessible name. Default the title, else "Focus". */
  label?: string;
  /** The still is on its way: the well breathes, the handles and the numbers work. An \`img\` still loading is seen by
   *  itself; say it for a picture you draw yourself. */
  loading?: boolean;
  /** true, or the reason as words. */
  disabled?: boolean | string;
  ref?: Ref<HTMLDivElement>;
};

/**
 * The part a box of \`boxRatio\` (width over height) keeps of a picture of \`pictureRatio\`: as large as fits the crop, the
 * point as near its middle as the crop allows.
 */
export function keptBox(value: FocusValue, pictureRatio: number, boxRatio: number): Crop;`,
  example: `function Kept({ src, ratio }: { src: string; ratio: number }) {
  const [focus, setFocus] = useState<FocusValue>({ x: 0.62, y: 0.38, crop: null });
  const history = useHistory({ keys: true });
  return (
    <Focus title="Focus and crop" picture={<img src={src} alt="" />} ratio={ratio} value={focus} boxes={[1, 9 / 16]}
      onInput={setFocus} onCancel={setFocus}
      onCommit={(c) => { setFocus(c.value); history.record(c, setFocus); }} />
  );
}`,
  contract: [
    'Every gesture is input then one commit of the whole value: the point dragged (label messages.pictures.focus), a crop corner (messages.pictures.crop), the crop’s body (messages.pictures.moveCrop), a number typed or scrubbed in the foot; onInput at most once a frame, one onCommit on release; Esc, a lost pointer or a second finger cancels with onCancel(from). One that ends where it began is a cancel too.',
    'Drags go through usePointerDrag in shares of the picture, the drawn scale divided out, so a handle stays under the pointer at any size the Frame is shown at.',
    'The point is held inside the crop: a crop dragged past the point carries the point to its nearest edge in the same commit. A crop corner keeps at least `least` of each side (0.1); ⇧ keeps the crop’s shape while a corner is dragged; the body moves the crop whole, held inside the picture.',
    'Keys on a handle: arrows by 0.01 of the picture (⇧ 0.1, ⌥ 0.001), a held key one commit on key up; the foot’s numbers are Values (step 1%, precision 0.1%).',
    'keptBox gives, for a box of another shape, the largest part of that shape inside the crop with the point as near its middle as the crop allows: what a consumer’s re-layout keeps when the format changes, drawn for each of boxes.',
    'Show it whole (the menu) sets the crop to none, one commit; the point stays. A crop drawn out to the whole picture is none too.',
    'The picture is the consumer’s still, flat in its well: an element, or a function that is asked for a still. An `img` in it that has not come yet shows the loading state by itself.',
    'Never: a crop of nothing (least is held); a point outside the crop; a React render per pointer move inside the picture (handles and the shade are written by style during a drag).',
  ],
  states: [
    { state: 'rest', shows: 'The picture, the crop’s ring with the shade outside it, its corners, the point, the kept boxes dashed; the numbers in the foot.' },
    { state: 'hover', shows: 'A handle ×1.2, and its name and value after 350 ms; over the crop’s body the arrow, kept while it is moved.' },
    { state: 'pressed', shows: 'A handle pressed is chosen (Handle’s chosen look), and the crop’s body (its ring in the accent); a press on the picture outside the crop chooses none.' },
    { state: 'focus', shows: 'A focused handle with an even 1.5 px accent ring, the crop’s body with one inside its own; each is a stop of ⇥, and the arrows move it.' },
    { state: 'dragging', shows: 'The handle under the pointer, the shade, the kept boxes and the numbers following at once.' },
    { state: 'disabled', shows: 'The handles, the crop and the kept boxes at 40%, the picture at full strength; nothing moves and no number changes. The reason is the group’s description, and in the handles’ tooltip.' },
    { state: 'loading', shows: 'The picture’s well breathing once in 1.6 s while the still comes; handles and numbers work.' },
  ],
  keys: [
    { keys: '← → ↑ ↓', does: 'On a handle or the crop’s body: by 0.01 of the picture (⇧ 0.1, ⌥ 0.001); a held key is one commit.' },
    { keys: '⇥', does: 'The point, the crop, its corners, then the foot’s numbers.' },
    { keys: 'Esc', does: 'During a drag, or with a key held: cancel it. On a handle otherwise: the keyboard goes to the picture round it.' },
    { keys: '⇧ F10', does: 'On the picture or a handle: the menu: Reset the point to the middle, Show it whole.' },
    { keys: '⇧ 1', does: 'On the picture or a handle: fit the Frame’s view (⌘ + and ⌘ − zoom it).' },
  ],
  pointer: [
    'Drag the point: the point kept in view. Drag a crop corner: the crop (⇧ keeps its shape). Drag inside the crop: move it whole.',
    'Double-click the picture: the point there, held inside the crop, one commit.',
    'Pinch or ⌘ with the wheel: Frame’s view (zoom about the pointer), never the value.',
    'Right click: its menu, never the browser’s.',
  ],
  touch: [
    'Handles 28 px seen and 44 to hit, the picture at most 60% of the window’s height: a tap chooses a handle, one finger drags what is chosen; two fingers are the Frame’s view, never the crop; a second finger during a drag cancels it.',
    'A double tap on the picture puts the point there; a long press opens the menu. The foot’s numbers open the Dial in a sheet. Nothing starts in the outer 16 px of the screen.',
  ],
  a11y: {
    role: 'Frame’s group: the handles and the crop’s body as sliders (Handles’ pattern, moved by the arrows, the value text saying every number), the foot’s Values as spinbuttons; each kept box an img, “Kept for 9:16”.',
    name: '`label`, default the title, else “Focus”; the point “The point kept in view, across 62%, down 38%”; a corner “Crop, left 8%, top 6%”; the body “Move the crop”, with all four edges.',
    says: 'After each commit its label and the new numbers (“Crop, left 8%, top 6%”).',
    notes: [
      'Everything a handle does, a number does: the picture is never the only way.',
      'Reduced motion: nothing moves that is not dragged.',
    ],
  },
  tokens: [
    '--pu-handle-hit',
    '--pu-handle-dot',
    '--pu-frame-radius',
    '--pu-ink-1',
    '--pu-focus-ring',
    '--pu-type-sm',
    '--pu-focuspoint-shade',
    '--pu-focuspoint-crop-line',
    '--pu-focuspoint-kept',
    '--pu-focus-width',
    '--pu-focus-gap',
    '--pu-focus-ring-on-accent',
  ],
  doDont: [
    { do: 'Give the picture’s ratio and your own still; keep the value as shares.', dont: 'Store the handles’ pixels: they change with the panel.' },
    { do: 'Draw what other formats would keep (boxes) where formats change.', dont: 'Let a re-layout guess where the face is.' },
  ],
  size: 61654,
};
