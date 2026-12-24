import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'useTrackpad',
  family: 'hooks',
  release: '0.1',
  entry: '/react',
  exports: [
    'useTrackpad',
    'TrackpadPoint',
    'TrackpadOptions',
  ],
  purpose: 'The trackpad on anything that has a scale: a pinch zooms about the fingers, two fingers sideways pan, and a swipe with nowhere left to go is swallowed so it is never the browser’s Back. Chrome’s and Firefox’s Control-wheel and Safari’s gesture events both, kept from zooming the page.',
  anatomy: [
    { part: 'area', measure: 'The whole surface that answers (the head and names of a timeline included)' },
    { part: 'scroller', measure: 'The part that pans; points are given in its own pixels from its top left, divided by the scale it is drawn at' },
    { part: 'Zoom step', measure: 'factor = exp(−deltaY × 0.01), deltaY held to ±30 per event: a pinch arrives in small steps; a mouse notch (100 or more) is held to about a third of a notch (×0.74 or ×1.35)' },
    { part: 'Listeners', measure: 'wheel (passive: false), gesturestart, gesturechange, gestureend on the area; pointerdown on the area and pointerup, pointercancel on the window to count touches' },
    { part: 'End', measure: 'onEnd called endAfter ms (default 180) after the last zoom event' },
  ],
  api: `import type { RefObject } from 'react';

/**
 * \`area\` is the whole surface that answers (a timeline's head and names included); \`scroller\` is the part that
 * pans. onZoom is called outside React: write styles there, and commit the view in options.onEnd. \`deps\` lists
 * what mounts the two elements anew.
 */
export function useTrackpad(area: RefObject<HTMLElement | null>, scroller: RefObject<HTMLElement | null>, onZoom: (factor: number, at: TrackpadPoint) => void, deps?: readonly unknown[], options?: TrackpadOptions): void;

/** Where the fingers are, in the scroller's own pixels from its top left, and whether they are over it. */
export type TrackpadPoint = {
  x: number;
  y: number;
  inside: boolean;
};

export type TrackpadOptions = {
  /** Called endAfter ms after the last zoom event: commit the view here. */
  onEnd?(): void;
  /** Default 180. */
  endAfter?: number;
  /** Swallow a sideways swipe that has nowhere to go, and set overscroll-behavior-x: none on the area and the scroller. Default true. Read when the hook mounts its elements. */
  swallowBack?: boolean;
};`,
  example: `function WideStrip({ children }: { children: ReactNode }) {
  const area = useRef<HTMLDivElement>(null);
  const lanes = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const zoom = useRef(1);
  const [shown, setShown] = useState(1);
  useTrackpad(area, lanes, (factor, at) => {
    const next = Math.min(40, Math.max(1, zoom.current * factor));
    const left = (lanes.current!.scrollLeft + at.x) * (next / zoom.current) - at.x;
    zoom.current = next;
    inner.current!.style.width = next * 100 + '%';
    lanes.current!.scrollLeft = left;
  }, [], { onEnd: () => setShown(zoom.current) });
  return (
    <div ref={area}>
      <output>{Math.round(shown * 100) + '%'}</output>
      <div ref={lanes} style={{ overflowX: 'auto', contain: 'inline-size' }}>
        <div ref={inner}>{children}</div>
      </div>
    </div>
  );
}`,
  contract: [
    'A pinch (Chrome and Firefox: a wheel with ctrlKey; Safari on a Mac: gesturechange) and ⌘ with a wheel (a mouse) call onZoom(factor, at) and prevent the page’s zoom.',
    'Safari’s gesturechange counts only while no touch pointer is down, so a pinch on an iPad’s screen, which also sends pointers, is left to useTouchView.',
    'A sideways two-finger swipe over the scroller is the browser’s own scroll (smooth); over the rest of the area it is passed to the scroller’s scrollLeft.',
    'A sideways swipe with nowhere to go (scrollLeft at 0 going left, at its end going right, or nothing to scroll) is prevented, so it is never the browser’s Back or Forward. swallowBack: false leaves it; otherwise overscroll-behavior-x: none is set on the area and the scroller too, while they are mounted.',
    'Up and down are left alone: the rows scroll if there are rows, the page otherwise.',
    'A scroller whose content grows with the zoom must set contain: inline-size, or its content widens what holds it and nothing is left to scroll.',
    'onZoom is called outside React; the consumer writes styles and commits on onEnd. A view change is not a change of the document: it never goes into history.',
    'Never: zooms the page; takes a vertical scroll; adds a passive: false listener anywhere but the area.',
  ],
  states: [],
  keys: [
    { keys: '—', does: 'None of its own. The consumer binds the zoom keys from its key table (⌘ + and ⌘ −, say).' },
  ],
  pointer: [
    'Pinch: zoom about the fingers.',
    'Two fingers sideways: pan.',
    '⌘ with a mouse wheel: zoom about the pointer.',
    'A swipe with nowhere to go: swallowed.',
  ],
  touch: [
    'Its phone form is useTouchView: a touch screen sends pointers, not wheels, and Safari’s gesture events are not answered while a finger is on the area.',
  ],
  a11y: {
    role: 'None.',
    name: 'None.',
    says: 'Nothing; show the zoom and offer it by keys and buttons yourself.',
    notes: [
      'Every zoom the trackpad gives must also exist as a key and a button: a pinch is a shortcut, never the only way.',
    ],
  },
  tokens: [],
  doDont: [
    { do: 'Use it on every timeline, strip, map and canvas.', dont: 'Leave a surface with a scale where a pinch zooms the page instead.' },
    { do: 'Set contain: inline-size on a scroller whose content grows with the zoom.', dont: 'Let the zoomed content widen its parents.' },
  ],
  size: 1317,
};
