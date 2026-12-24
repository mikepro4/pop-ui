import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'useTouchView',
  family: 'hooks',
  release: '0.1',
  entry: '/react',
  exports: [
    'useTouchView',
    'TouchViewHandlers',
    'TouchViewOptions',
  ],
  purpose: 'Two fingers are always the view: a pinch zooms about the fingers and their travel pans, both at once, while one finger stays the consumer’s (the thing). A double tap and a long press are told too. The phone’s form of useTrackpad.',
  anatomy: [
    { part: 'Pointers', measure: 'Kept in a Map by pointerId, in the area’s own pixels (divided by the scale it is drawn at)' },
    { part: 'Pinch', measure: 'At the second finger: the distance and the middle kept; on each move, factor = distance / last distance, the middle’s travel = the pan' },
    { part: 'Double tap', measure: 'The second press within 300 ms of the first release and 24 px of it, each tap under 8 px of travel and 500 ms long' },
    { part: 'Long press', measure: '450 ms still (under 8 px) with one finger (useLongPress’s rule): a tick where the browser can vibrate, and the click after it is stopped' },
    { part: 'Edge', measure: 'A touch that starts within 16 px of the left or right side of the screen is ignored' },
  ],
  api: `import type { RefObject } from 'react';

export function useTouchView(area: RefObject<HTMLElement | null>, on: TouchViewHandlers, options?: TouchViewOptions): void;

export type TouchViewHandlers = {
  /** A pinch: multiply the zoom by factor about at (the area's own pixels). Called after pan for the same move. */
  zoom(factor: number, at: {
    x: number;
    y: number;
  }): void;
  /** The fingers' middle moved, in the area's own pixels. */
  pan(dx: number, dy: number): void;
  longPress?(at: {
    x: number;
    y: number;
  }): void;
  /** Two fingers are down: cancel what one finger began. */
  start?(): void;
  /** Fewer than two fingers remain: commit the view. */
  end?(): void;
  doubleTap?(at: {
    x: number;
    y: number;
  }): void;
};

export type TouchViewOptions = {
  /** A touch that starts this near a side of the screen is the system's and is ignored. Default 16. */
  edge?: number;
  disabled?: boolean;
  /**
   * The \`touch-action\` the part gives the area on purpose, when it is not none: an area the browser still scrolls
   * with one finger, whose two fingers the part keeps from the page itself. In development the area's value is then
   * checked against this too, and a value that is neither (a stylesheet that changed it) is said, with both named.
   * Written as CSS writes it ("pan-x pan-y"; the order of its words does not matter).
   */
  touchAction?: string;
};`,
  example: `function PinchArea({ children }: { children: ReactNode }) {
  const area = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const view = useRef({ x: 0, y: 0, zoom: 1 });
  const write = (next: { x: number; y: number; zoom: number }) => {
    view.current = next;
    sheet.current!.style.transform = 'translate(' + next.x + 'px, ' + next.y + 'px) scale(' + next.zoom + ')';
  };
  useTouchView(area, {
    pan: (dx, dy) => write({ ...view.current, x: view.current.x + dx, y: view.current.y + dy }),
    zoom: (factor, at) => {
      const { x, y, zoom } = view.current;
      const next = Math.min(8, Math.max(0.25, zoom * factor));
      const by = next / zoom;
      write({ x: at.x - (at.x - x) * by, y: at.y - (at.y - y) * by, zoom: next });
    },
    doubleTap: () => write({ x: 0, y: 0, zoom: 1 }),
  });
  return (
    <div ref={area} style={{ height: 320, overflow: 'hidden', touchAction: 'none' }}>
      <div ref={sheet} style={{ transformOrigin: '0 0' }}>{children}</div>
    </div>
  );
}`,
  contract: [
    'Two touch pointers down: start(), then on each move pan(dx, dy) and after it zoom(factor, middle): applied in that order, the point under the fingers’ middle stays under it.',
    'A turn of the two fingers is ignored (no rotation from a pinch).',
    'When fewer than two pointers remain: end(). A remaining finger is told as neither a tap nor a hold until it is lifted and pressed again.',
    'One finger: nothing of the view; the hook tells only doubleTap and longPress. The thing under the finger is the consumer’s.',
    'Zoom limits are the consumer’s: the hook passes factors and never clamps.',
    'Give the area touch-action: none: the hook does not set it, and warns once in development when it is something else than that or the value named in `touchAction`.',
    'Never: zooms the page; starts anything from the outer 16 px at the left and right of the screen; draws through React per move.',
  ],
  states: [],
  keys: [
    { keys: '—', does: 'None: touch only. The keyboard’s zoom is the consumer’s.' },
  ],
  pointer: [
    'A mouse or pen is ignored: useTrackpad is the desk’s form.',
  ],
  touch: [
    'It is the phone form.',
    'Pinch: zoom about the fingers; two fingers moving together: pan; a double tap: doubleTap; a long press: longPress. What the last two do is yours (fit the view, open the menu).',
    'A second finger that lands during a one-finger drag calls start(): cancel the drag there, so that the thing is put back.',
  ],
  a11y: {
    role: 'None.',
    name: 'None.',
    says: 'Nothing; show the zoom and offer it by buttons yourself.',
    notes: [
      'A pinch must not be the only way to zoom: keep buttons for it.',
    ],
  },
  tokens: [],
  doDont: [
    { do: 'Let two fingers always mean the view, even when a pinch starts on a chosen thing.', dont: 'Size a chosen thing by a pinch: a pinch would mean two things.' },
    { do: 'Commit the view on end() as state, outside the history.', dont: 'Push a view change into undo.' },
  ],
  size: 2018,
};
