import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'usePointerDrag',
  family: 'hooks',
  release: '0.1',
  entry: '/react',
  exports: [
    'usePointerDrag',
    'DragAt',
    'PointerDragOptions',
  ],
  purpose: 'A drag that is measured right at any scale its element is drawn at, with the pointer captured, a slop before it starts, ⇧ ⌥ ⌘ read on every move, Esc and a lost pointer as a cancel, and the moves handed over outside React. POP UI’s own handles and tracks run on the same engine.',
  anatomy: [
    { part: 'ref', measure: 'A callback ref that puts native listeners on the element' },
    { part: 'Slop', measure: '3 px for a mouse or pen, 8 px for a finger, in the element’s own pixels' },
    { part: 'Scale', measure: 'The drawn width over offsetWidth and the drawn height over offsetHeight, measured at the press', note: 'So a frame drawn at 50% in a docs page drags as at 100%' },
    { part: 'Units', measure: 'px: the element’s own CSS pixels from its top left; share: 0 to 1 across the element and down it, past either end when the pointer is outside' },
    { part: 'Edge', measure: 'A touch that starts within 16 px of the left or right side of the screen is the system’s (its Back) and starts nothing' },
    { part: 'data-dragging', measure: 'Set on the element from the start to the end of a drag, by the hook, not by React' },
  ],
  api: `/**
 * A drag on an element of your own. Put \`ref\` on the element; the hook listens to it natively, so React does not
 * render per move.
 */
export function usePointerDrag<E extends HTMLElement = HTMLElement>(options: PointerDragOptions): {
  ref: (element: E | null) => void;
  cancel(): void;
};

/** A point of a drag, in the element's own CSS pixels (units 'px') or in shares of it (units 'share'). */
export type DragAt = {
  x: number;
  y: number;
  /** Since the press, in the same units. */
  dx: number;
  dy: number;
  shiftKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  /** ⌃ on a Mac, Ctrl elsewhere, while held after the drag has started. */
  ctrlKey: boolean;
  pointerType: 'mouse' | 'pen' | 'touch';
  /** "drag:7" */
  gesture: string;
};

export type PointerDragOptions = {
  units?: 'px' | 'share';
  /** Travel before a drag starts, in the element's own pixels. Default 3 for a mouse or pen, 8 for a finger. */
  slop?: number;
  /**
   * The press is the drag's start, with no slop and no travel asked for: what is under the pointer is given at once (a
   * colour's field, a strip), and a press let go where it was is a whole drag, its end told with \`moved\` true. Default
   * false.
   */
  fromPress?: boolean;
  axis?: 'x' | 'y' | 'both';
  /** A touch that starts this near a side of the screen starts nothing (the system's swipe). Default 16. */
  edge?: number;
  disabled?: boolean;
  /** The press, before the slop. */
  onPress?(at: DragAt): void;
  /**
   * Whether the travel is this drag's: asked as the slop is passed, before anything else. false leaves it to the browser
   * (a finger's scroll goes on), and what is typed elsewhere on the page as it is. Anything else begins the drag: a text
   * still being typed is then kept first, and drawn, so that \`onStart\` reads what was kept.
   */
  accept?(at: DragAt): boolean;
  /** The slop passed. Return false to refuse: nothing is captured and the browser keeps the gesture. */
  onStart?(at: DragAt): boolean | void;
  /** At most once a frame, with the latest point. */
  onMove(at: DragAt): void;
  /** At the release; \`moved\` is false when the slop was never passed (a click). */
  onEnd?(at: DragAt, moved: boolean): void;
  /** Esc, pointercancel, a lost capture, a second finger, or cancel(). Nothing else is called for that gesture after it. */
  onCancel?(gesture: string): void;
  /** A second finger landing mid-drag: 'cancel' (the default: two fingers are the view), or a function that hears it while the first finger drags on. */
  secondPointer?: 'cancel' | ((at: DragAt) => void);
  /**
   * Under touch, start only after a long press has lifted the thing (useLongPress with onLift), and then with no
   * slop of its own: the drag starts the moment the hold's travel makes it a carry. Travel before the lift hands the
   * gesture back to the browser (a scroll). A mouse or a pen drags as usual. Give the element touch-action: pan-y
   * (pan-x in a sideways list), so that a swipe before the hold scrolls the list. Default false.
   */
  afterHold?: boolean;
  /**
   * The \`touch-action\` the part gives the element on purpose, when it is not one this hook expects (none, or the pan
   * across a one-axis drag): a drag that yields to the browser's own scroll by design. In development the element's
   * value is then checked against this too, and a value that is neither (a stylesheet that changed it) is said, with
   * both named. Written as CSS writes it ("pan-x pan-y"; the order of its words does not matter).
   */
  touchAction?: string;
};`,
  example: `function PlaceField({ onCommit }: { onCommit: (commit: Commit<{ x: number; y: number }>) => void }) {
  const puck = useRef<HTMLSpanElement>(null);
  const place = useRef({ x: 0.5, y: 0.5 });
  const inside = (share: number) => Math.min(1, Math.max(0, share));
  const draw = (at: { x: number; y: number }) => {
    puck.current!.style.left = inside(at.x) * 100 + '%';
    puck.current!.style.top = inside(at.y) * 100 + '%';
  };
  const drag = usePointerDrag<HTMLDivElement>({
    units: 'share',
    fromPress: true,
    onMove: draw,
    onEnd: (at) => {
      const value = { x: inside(at.x), y: inside(at.y) };
      onCommit({ value, from: place.current, gesture: at.gesture, label: 'Place' });
      place.current = value;
    },
    onCancel: () => draw(place.current),
  });
  return (
    <div ref={drag.ref} style={{ position: 'relative', height: 160, touchAction: 'none', background: 'var(--pu-well)' }}>
      <span ref={puck} style={{ position: 'absolute', left: '50%', top: '50%', width: 12, height: 12, margin: -6, borderRadius: 6, background: 'var(--pu-accent)' }} />
    </div>
  );
}`,
  contract: [
    'onPress at pointerdown of the primary button (a finger, a pen tip, the left mouse button); nothing for the right button.',
    'After the slop, `accept` and then onStart are asked; false from either hands the gesture back, nothing captured and nothing more called. Otherwise the pointer is captured and data-dragging is set. With `fromPress` all of it happens at the press.',
    'onMove at most once an animation frame with the latest point, and once more at the release if the pointer has moved since; never through React state.',
    'onEnd(at, moved) at pointerup; moved is false when the slop was never passed (a click), and always true with `fromPress`.',
    'onCancel, once a drag has started, on Esc, pointercancel, a lost capture, a second finger landing (unless secondPointer is a function: then that function hears it and the drag goes on), the window losing focus, the element leaving the page, or cancel(). After it nothing else is called for that gesture. Before the start the same things give the press up and call nothing.',
    'Esc is heard on the window in the capture phase and stopped there, so a sheet or a dialog round the drag does not close by the same press.',
    'axis x or y: travel on the other axis before the slop refuses the drag (the browser scrolls); after the slop the other axis is ignored.',
    'In development it warns once if the element’s computed touch-action would let the browser take the drag (anything but none, pan-y for axis x, pan-x for axis y, or the value named in `touchAction`).',
    'Never: setState per move; preventDefault on pointerdown (focus and clicks keep working); a listener left behind after unmount.',
  ],
  states: [
    { state: 'dragging', shows: 'data-dragging on the element from the start to the end of a drag; styles read it.' },
  ],
  keys: [
    { keys: 'Esc', does: 'During a drag, wherever the focus is: cancel it (onCancel), and nothing else hears the press.' },
  ],
  pointer: [
    'Mouse: the left button only; ⇧ ⌥ ⌃ ⌘ read on every move, so a key pressed in the middle changes the next move; ⌃ held at the press on a Mac is a right click (contextmenu) and starts no drag.',
    'Pen: as a mouse; its pressure is not read.',
    'The scale is measured at the press; an element that is resized during a drag keeps the press’s scale.',
  ],
  touch: [
    '8 px of slop; a second finger landing cancels the drag (two fingers are the view: useTouchView).',
    'A touch starting within 16 px of the left or right side of the screen starts nothing.',
    'With `afterHold` a finger drags only once useLongPress (with onLift) has lifted the thing, so a swipe before that still scrolls the list; give the element touch-action: pan-y.',
  ],
  a11y: {
    role: 'None of its own.',
    name: 'Given by the element that uses it.',
    says: 'Nothing; the component announces the committed change.',
    notes: [
      'A component built on it must offer the same change by keys.',
    ],
  },
  tokens: [],
  doDont: [
    { do: 'Write the moved element’s style (a transform or a custom property) in onMove and tell React once in onEnd.', dont: 'Call setState in onMove: React would draw once a frame for the whole drag.' },
    { do: 'Give the element touch-action: none (or pan-y for a sideways drag).', dont: 'Rely on preventDefault in a touchmove listener: touch-action decides before the first move.' },
  ],
  size: 2692,
};
