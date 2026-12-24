import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'useLongPress',
  family: 'hooks',
  release: '0.1',
  entry: '/react',
  exports: [
    'useLongPress',
    'LongPressAt',
    'LongPressHandlers',
    'LongPressOptions',
  ],
  purpose: 'A long press is the right click: held still for 450 ms it calls what a right click calls, and the release that follows is not a press. One handler serves the mouse’s right click and the finger’s long press.',
  anatomy: [
    { part: 'Timer', measure: '450 ms from pointerdown' },
    { part: 'Slop', measure: '8 px: more travel stops the timer (it was a drag or a scroll); so does a second finger' },
    { part: 'Swallow', measure: 'After it fires, the next click anywhere is stopped once (it would land on the menu’s first line); taken off 80 ms after the release' },
    { part: 'Tick', measure: 'navigator.vibrate(10) where there is one, when it fires' },
  ],
  api: `import type { MouseEvent, PointerEvent, RefObject } from 'react';

export function useLongPress(onLong: (at: LongPressAt) => void, options?: LongPressOptions): {
  handlers: LongPressHandlers;
  fired: RefObject<boolean>;
};

/** Where the press was, on the screen (client pixels), what it landed on, and by what. */
export type LongPressAt = {
  x: number;
  y: number;
  target: Element;
  pointerType: Kind;
};

export type LongPressHandlers = {
  onPointerDown(event: PointerEvent<HTMLElement>): void;
  onPointerMove(event: PointerEvent<HTMLElement>): void;
  onPointerUp(event: PointerEvent<HTMLElement>): void;
  onPointerCancel(event: PointerEvent<HTMLElement>): void;
  onPointerLeave(event: PointerEvent<HTMLElement>): void;
  /** A right click calls onLong too, at once, in place of the browser's menu (which shows while \`disabled\`, and for a finger's hold that \`accept\` refuses). */
  onContextMenu(event: MouseEvent<HTMLElement>): void;
};

export type LongPressOptions = {
  /** How long the press is held still. Default 450. */
  ms?: number;
  /** Travel, in the element's own pixels, that stops the timer (a drag or a scroll). Default 8. */
  slop?: number;
  /** The pointers the timer runs for. Default touch and pen: a mouse held still on a row opens nothing. */
  pointers?: readonly Kind[];
  disabled?: boolean;
  /**
   * Lift, then decide: when the hold is reached, onLift is called instead of onLong (lift the thing, a tick); travel
   * past the slop after that is a carry (a usePointerDrag with afterHold takes it) and onLong is never called; a
   * release without that travel calls onLong at the press's place, so the menu still opens.
   */
  onLift?: (at: LongPressAt) => void;
  /**
   * Whether a hold reached here is this element's. False lets it go by unanswered (no tick, no click swallowed, not
   * marked answered), so what is round it (a row's menu, a context-menu provider) may answer it: say false wherever
   * onLong would show nothing. A right click is not asked.
   */
  accept?: (at: LongPressAt) => boolean;
  /** A hold that a part inside answered first (its own menu, on the same pointer) is let go by, unanswered here. */
  yieldInside?: boolean;
};

// Not exported: what the types above are made of.

type Kind = 'mouse' | 'pen' | 'touch';`,
  example: `function LayerName({ name, items }: { name: string; items: readonly MenuEntry[] }) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const hold = useLongPress(({ x, y }) => setAt({ x, y }));
  return (
    <>
      <div {...hold.handlers} style={{ userSelect: 'none', WebkitTouchCallout: 'none' }}>{name}</div>
      {at ? <Menu label={name} anchor={at} open onOpenChange={(open) => !open && setAt(null)} items={items} /> : null}
    </>
  );
}`,
  contract: [
    'A touch or pen press held still (under 8 px) for 450 ms calls onLong once, with the press’s place; `fired` is true until the next press.',
    'A right click (contextmenu from a mouse) calls onLong at once with pointerType mouse, and prevents the browser’s menu. The timer runs for touch and pen only by default (`pointers`), so a mouse held still on a row does not open a menu.',
    'Android’s own contextmenu after a long press is joined: if the timer has fired it is ignored; if it comes first, it counts as the long press and the timer stops.',
    'The release after it fires is not a press: the click it would make is stopped once, wherever it falls.',
    'Travel over 8 px, a second finger, pointerup, pointercancel or leaving the element stops the timer: whichever of a long press and a drag comes first wins.',
    'Give the element user-select: none and -webkit-touch-callout: none, so that a held finger neither selects its text nor shows the system’s callout: the hook sets neither, and warns once in development when they are missing.',
    'A hold that `accept` refuses, or that a part inside has answered (`yieldInside`), goes by unanswered: no tick, no click stopped, and what is round it may answer it.',
    'With onLift (a thing that is carried by a hold: a layer’s row, a list item, a palette’s colour, a scene): at 450 ms onLift, not onLong; then a carry past 8 px belongs to usePointerDrag (afterHold) and the menu never opens; a still release opens the menu (onLong). One gesture, one meaning at each moment, so a hold that carries and a hold that opens the menu never fight.',
    'Never: a second onLong for the same press. The browser’s menu shows only where the hook is disabled, or where `accept` refuses a finger’s or a pen’s hold.',
  ],
  states: [],
  keys: [
    { keys: '—', does: 'None bound. Where the browser sends a contextmenu for its menu key, that is answered as a right click; the component that opens the menu binds the key itself for the others.' },
  ],
  pointer: [
    'A right click calls onLong; a mouse held still does nothing (by default).',
  ],
  touch: [
    'It is the phone form: held 450 ms under 8 px, it calls onLong.',
    'A tick where the browser can vibrate; elsewhere what opens is the only sign.',
  ],
  a11y: {
    role: 'None.',
    name: 'None.',
    says: 'Nothing itself: what onLong opens speaks for itself.',
    notes: [
      'The same menu must open by the keyboard too: bind ⇧ F10 and the Menu key where you open it.',
    ],
  },
  tokens: [],
  doDont: [
    { do: 'Open the very same menu as the right click.', dont: 'Give the long press a menu of its own that a mouse never sees.' },
    { do: 'Check `fired` in the element’s click before acting.', dont: 'Let the release after a long press also select or open the thing.' },
  ],
  size: 2620,
};
