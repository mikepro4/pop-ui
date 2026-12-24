import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'View',
  family: 'canvas',
  release: '0.2',
  entry: '/draft',
  exports: [
    'CanvasView',
    'CanvasMessages',
    'CanvasViewProps',
    'useCanvasView',
    'CanvasViewProvider',
    'CanvasViewZoom',
    'CanvasViewNow',
    'CanvasViewZoomProps',
    'Drawn',
    'HowSeen',
    'CANVAS_MESSAGES',
  ],
  purpose: 'The view of a picture: it fits the frame with air round it, zooms about the pointer or the fingers, pans by two fingers or Space with a drag, steps through the zooms by keys, and gives the consumer the conversions between the screen and the frame’s own units. The picture inside is the consumer’s; the view only places it.',
  anatomy: [
    { part: 'Area', measure: 'As large as the place it is given, a size container; the window ground; overflow clipped', note: 'touch-action none; a sideways swipe with nowhere to go is swallowed (never the browser’s Back)' },
    { part: 'Frame', measure: 'The picture’s box at the view: fitted, it is the largest that leaves 24 px of air at each side and 28 px above and below (in a small area at most half of it), never larger than its own pixels (100%)' },
    { part: 'Transform', measure: 'translate and scale written as --pu-view-zoom, --pu-view-x, --pu-view-y on the area, outside React during a gesture' },
    { part: 'Zoom read-out', measure: 'CanvasView.Zoom: a 28 px quiet button with the true percentage (“60%”) and a chevron; its menu: Zoom in, Zoom out, Fit, 100%, Zoom to the selection, each with its key', note: 'Inside the view it stands over the picture’s bottom end corner; in a bar of your own, with a CanvasViewProvider round both, it stands where you put it' },
    { part: 'Limits', measure: 'True scale 10% to 800% (`least`, `most`), and always the fitted one; steps 10, 25, 50, 75, 100, 150, 200, 300, 400, 600, 800 with fit among them; at least 48 px of the frame always in view' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';
// Area, Box, Look, Point, Size: see Hit-test interface.
// View: see Frame.

/** The view of a picture, and its zoom read-out (\`CanvasView.Zoom\`, also exported as \`CanvasViewZoom\`). */
export const CanvasView: ((props: CanvasViewProps) => JSX.Element) & {
  Zoom: typeof CanvasViewZoom;
};

export type CanvasMessages = {
  /** The region a picture is looked at in, when it is given no name. */
  canvas: string;
  /** The read-out's name, before its number: "Zoom, 60%". */
  zoom: string;
  zoomIn: string;
  zoomOut: string;
  fit: string;
  actualSize: string;
  toSelection: string;
  /** The zoom as it is shown and said: "60%". */
  zoomOf: (percent: number) => string;
  /** What a commit is called in the history. */
  move: string;
  resize: string;
  turn: string;
  /** What is chosen, by its name and how many it is: "Title, chosen. The arrow keys move it." */
  selected: (name: string, count: number) => string;
  /** A thing with no name of its own, and several at once. */
  thing: string;
  things: (count: number) => string;
  /** On the read-out of a locked thing, and said after its name. */
  locked: string;
  isLocked: string;
  /** Said after a move: "Title, 120, 48"; after a resize: "541 by 406"; after a turn. */
  placeOf: (name: string, x: number, y: number) => string;
  sizeOf: (w: number, h: number) => string;
  turnedTo: (degrees: number) => string;
  /** The read-out's: the size at rest and while it changes, the angle while a thing is turned ("−8°"). */
  size: (w: number, h: number) => string;
  angle: (degrees: number) => string;
};

export type CanvasViewProps = {
  /** The frame's own size in its units: 1920 by 1080. */
  frame: Size;
  /** As Frame's view: zoom 1 fits; x and y the middle shown, in shares of the frame. */
  view?: View;
  defaultView?: View;
  /** Once a gesture ends (never per move). A view is never a step of history. */
  onView?(view: View, how: HowSeen): void;
  /** The true scales it may be zoomed to. Default 0.1 and 8. The fitted scale is always one of them. */
  least?: number;
  most?: number;
  /** The box ⇧ 2 zooms to, in the frame's units. Default: what a SelectionBox inside has chosen. */
  selection?: Box | null;
  /** Space tapped without a drag: the application's (Play). Space held with a drag pans. */
  onSpace?(): void;
  /** Where the keys of the view answer: with the focus inside it, which a press on it brings there (default); in the whole
   *  window, where they are what nothing else on the page has taken; or nowhere. In the window a key bound with \`useKeys\` is
   *  that binding's: play on Space with \`onSpace\`, or the picture has no hand. Of two pictures that both ask for the window
   *  the first has all of them, even with the keyboard in the second. Those pressed in a field are the field's and the
   *  browser's, in one drawn on the picture too. */
  keys?: 'within' | 'window' | false;
  /** The picture is on its way: a still well stands in the frame's box. The view works. */
  loading?: boolean;
  label?: string;
  /** The picture, drawn in the frame's units inside the frame's box; and the parts that stand on it (SelectionBox). */
  children?: ReactNode;
  ref?: Ref<HTMLDivElement>;
};

/** Inside a CanvasView (or a CanvasViewProvider): the view, the conversions and the moves. */
export function useCanvasView(): CanvasViewNow;

/**
 * Round a CanvasView and what reads it from outside: a zoom read-out in the bar over the picture, a ruler beside it. One
 * view to a provider. Not needed for what is drawn inside the view.
 */
export function CanvasViewProvider(props: {
  children?: ReactNode;
}): JSX.Element;

export function CanvasViewZoom(props: CanvasViewZoomProps): JSX.Element;

export type CanvasViewNow = {
  /** The view when its last gesture ended: zoom 1 fits; x and y the middle shown, in shares of the frame. */
  view: View;
  /** Pixels per unit of the frame, then: the true zoom (1 is 100%). */
  scale: number;
  /** A point of the page (clientX, clientY) in the frame's units, as the picture is drawn at the moment of asking. */
  toFrame(client: Point): Point;
  /** A point of the frame in the page's pixels, at the moment of asking. */
  toScreen(at: Point): Point;
  fit(): void;
  /** Zooms to a true scale, about a point of the frame (default: the middle of what is shown). */
  zoomTo(scale: number, about?: Point): void;
  /**
   * For what is drawn over the picture by a script (a ruler, somebody's pointer): \`place\` is called now, and once in
   * every frame that draws the picture elsewhere, with where it stands. Returns the way to stop.
   */
  follow(place: (now: Drawn) => void): () => void;
};

export type CanvasViewZoomProps = {
  /** What it is called, before its number. Default "Zoom". */
  label?: string;
};

/** The picture as it is drawn now. Read it when it is needed: the next frame may have another. */
export type Drawn = {
  /** The area's pixels one unit of the frame takes, and where the frame's corner stands in the area. */
  look: Look;
  area: Area;
  frame: Size;
};

/** What moved a view, as \`onView\` is told it. */
export type HowSeen = 'pinch' | 'pan' | 'keys' | 'fit' | 'resize';

export const CANVAS_MESSAGES: CanvasMessages;`,
  example: `function Stage({ src }: { src: string }) {
  const [view, setView] = useState<View>({ zoom: 1, x: 0.5, y: 0.5 });
  return (
    <div style={{ height: 480 }}>
      <CanvasView label="Poster" frame={{ width: 1920, height: 1080 }} view={view} onView={(next) => setView(next)}>
        <img src={src} alt="" width={1920} height={1080} />
        <CanvasView.Zoom />
      </CanvasView>
    </div>
  );
}`,
  contract: [
    'The view is { zoom, x, y } as Frame’s: zoom 1 is fitted, x and y the middle shown in shares of the frame. The true scale (screen pixels per frame unit, what the read-out says) is zoom times the fitted scale; useCanvasView gives both.',
    'Fitted means the largest scale that leaves 24 px of air at the sides and 28 px above and below, never above 100%: a small frame is shown at its own pixels, centred.',
    'A pinch (Chrome’s and Firefox’s Control-wheel, Safari’s gesture events: useTrackpad) and ⌘ with a wheel zoom about the pointer: the frame point under it stays under it. Plain two-finger scrolling pans both ways, and with ⇧ sideways; with nowhere to go up or down the wheel is left to the page.',
    'Keys zoom about the middle of the area: ⌘ + and ⌘ − to the next step (fit counts as a step), ⇧ 1 fits, ⇧ 0 (and ⌘ 0) is 100%, ⇧ 2 fits the selection box with the same air. They answer with focus inside the view, which a press on it brings; with keys="window" anywhere on the page, where nothing else takes them; with keys={false} never.',
    'Space held with a drag pans a picture that is zoomed past fit (the cursor grab, grabbing while it moves); Space tapped without a press on the picture calls onSpace and nothing else. On a control Space is the control’s.',
    'The view never goes past the limits and always keeps at least 48 px of the frame in view; at fit or smaller the frame is centred.',
    'During a gesture the transform is written to CSS variables at most once a frame, outside React; onView(view, how) is called once when it ends (the last finger lifted, 180 ms after the last wheel) and at once by a key or the menu. A view change is never a step of history.',
    'When the area is resized a fitted view stays fitted, and any other keeps its true scale and its middle; where that changes the view, onView is told with how "resize".',
    'Under touch: two fingers are always the view (useTouchView): a pinch zooms about them and their travel pans, both at once; one finger is the thing (SelectionBox); a double tap on the ground fits.',
    'Never: zooms the page; eases the view while fingers or the wheel move it (it follows exactly); changes the zoom on a plain wheel.',
  ],
  states: [
    { state: 'rest', shows: 'The frame at the view; the read-out with the true percentage.' },
    { state: 'focus', shows: 'The area takes focus on a press (tabIndex −1, so it is no stop of ⇥) and shows no ring: the selection inside it shows its own; the read-out button its ring.' },
    { state: 'dragging', shows: 'Space held: the cursor grab, grabbing while it moves the picture; data-viewing on the area.' },
    { state: 'scrubbing', shows: 'A pinch or a wheel zoom in progress: data-viewing; the read-out’s number follows by a text write each frame.' },
    { state: 'loading', shows: 'With `loading`, a still well in the frame’s box, and the area aria-busy; the view works on the empty frame.' },
  ],
  keys: [
    { keys: '⌘ +', does: 'With focus in the view: zoom in to the next step, about the middle.' },
    { keys: '⌘ −', does: 'Zoom out to the step before.' },
    { keys: '⇧ 1', does: 'Fit the frame.' },
    { keys: '⇧ 0', does: '100%.' },
    { keys: '⌘ 0', does: '100%.' },
    { keys: '⇧ 2', does: 'Zoom to the selection, when there is one.' },
    { keys: 'Space Drag', does: 'Pan for as long as Space is held.' },
    { keys: 'Space', does: 'Tapped without a drag: onSpace (the consumer’s Play).' },
  ],
  pointer: [
    'Pinch, or ⌘ with the wheel: zoom about the pointer.',
    'Two fingers, or the wheel: pan; the wheel with ⇧, sideways.',
    'Space held with a drag: pan.',
    'Press the read-out: its menu of zooms with their keys.',
    'Right click on the ground: the picture’s surface menu, with a ContextMenuProvider round it; never the browser’s.',
  ],
  touch: [
    'Pinch and two fingers: zoom about the fingers and pan at once; the page never zooms.',
    'A double tap on the ground fits; one finger belongs to the thing under it.',
    'Nothing starts in the outer 16 px of the screen’s sides (the system’s Back).',
  ],
  a11y: {
    role: 'A region (named) holding the consumer’s picture; the read-out a button with a menu (Menu).',
    name: '`label`, default “Picture”; the read-out “Zoom, 60%”.',
    says: 'After any change of the zoom: the new percentage, politely (“60%”); a pinch says it once, at its end.',
    notes: [
      'What a pinch does, the keys and the read-out’s menu do in steps.',
      'Reduced motion: zooms by keys and the menu jump instead of moving over 200 ms.',
    ],
  },
  tokens: [
    '--pu-ground',
    '--pu-control-md',
    '--pu-ink-1',
    '--pu-ink-3',
    '--pu-type',
    '--pu-icon-sm',
    '--pu-duration-open',
    '--pu-ease-out',
    '--pu-view-zoom',
    '--pu-view-x',
    '--pu-view-y',
  ],
  doDont: [
    { do: 'Draw the picture in the frame’s own units and let the view place it.', dont: 'Recompute every thing’s pixels on each zoom in React.' },
    { do: 'Commit the view once a gesture ends, outside history.', dont: 'Put zooms and pans into undo.' },
    { do: 'Offer every zoom by keys and the read-out’s menu.', dont: 'Make the pinch the only way to zoom.' },
  ],
  size: 42155,
};
