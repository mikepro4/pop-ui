import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Scrollbars',
  family: 'shell',
  release: '0.3',
  entry: '/draft',
  exports: [
    'Scrollbars',
    'osScript',
    'osOf',
    'useSidewaysWheel',
    'ScrollbarsProps',
    'Os',
    'OsClues',
    'markOs',
  ],
  purpose: 'None of POP UI’s on a Mac, an iPad, ChromeOS or a phone: their own bars stay. On Windows and Linux, where bars are classic, a quiet one in line with the rest: a round thumb, no arrows, 12 px on a page, 10 in a panel, 8 in the compact scope, none under touch. A script marks the platform on <html> before the first paint; a strip that only scrolls sideways moves under a vertical wheel there.',
  anatomy: [
    { part: 'Mark', measure: 'data-os on <html>: windows, linux, mac, ios, android, chromeos or other, from what the browser says of itself (an iPad says Mac and has touch points), set by an inline script in the head' },
    { part: 'Bar', measure: 'Windows and Linux only, outside forced colours: 12 px on a page, 10 in a panel of the comfortable scope, 8 in the compact scope, none under touch; transparent; no arrows', note: 'A page is the window, and any scroller marked data-pu-scroll="page"' },
    { part: 'Thumb', measure: 'A true pill inset by a clear border of 2 px (3 on a page), 1 px less under the pointer and held, and caught across the whole bar; ink at 30%, 44% under the pointer (46% in light), 56% held; at least 32 px long (24 in compact)' },
    { part: 'Lane', measure: 'Ink at 4% under the pointer; it stops 4 px short of each end so the thumb’s round end never runs into a rounded corner' },
    { part: 'Firefox', measure: 'scrollbar-width: thin and scrollbar-color with the same thumb, told apart by -moz-appearance' },
    { part: 'Wheel', measure: 'Windows and Linux: over an element marked data-wheel="x" (or one the `wheel` selector names) a vertical wheel moves it sideways while it can; a notch is glided, a small turn, or any with less motion asked for, is not; at its end the page scrolls on' },
  ],
  api: `import type { JSX } from 'react';

/**
 * The page's scroll bars, drawn once as near its root as can be (in <head>, or first in <body>): a script that marks the
 * system on <html data-os> before the first paint, and the wheel over sideways strips. If React draws your <html>, give it
 * suppressHydrationWarning: the mark is on it before React comes.
 */
export function Scrollbars(props: ScrollbarsProps): JSX.Element;

/** The inline script for the top of <head>. It holds \`osOf\` itself, so it needs no import and no other file. */
export const osScript: string;

/**
 * The system, from what the browser says. Self-contained on purpose: \`osScript\` carries its source into the page,
 * so it reads nothing outside itself.
 */
export function osOf(clues: OsClues): Os;

/**
 * Over strips that scroll only sideways, a wheel turned up or down moves them along while they can go that way, and then
 * the page. Only where bars are classic (Windows, Linux): on a Mac a hand goes sideways itself. \`selector\` says which:
 * those marked data-wheel="x" by default; false for none. <Scrollbars> does it for a whole page.
 *
 * A wheel that turns on stays where it has begun: while the page scrolls by it, or a list, a strip that comes under the
 * pointer does not take it. It is the strip's after a pause, or turned the other way.
 *
 * What may hold the page's scroll listens on a strip alone, from when the pointer is first over it: scrolling anywhere else
 * never waits for a script.
 */
export function useSidewaysWheel(selector?: string | false): void;

export type ScrollbarsProps = {
  /** Your page's nonce, if its content policy asks for one. */
  nonce?: string;
  /** Which strips a wheel turned up or down moves along: those marked data-wheel="x" (the default), those of a selector of
   *  your own, or none (false). */
  wheel?: boolean | string;
};

/** The systems told apart. Only "windows" and "linux" get POP UI's scrollbar. */
export type Os = 'windows' | 'linux' | 'mac' | 'ios' | 'android' | 'chromeos' | 'other';

/** What a browser says of itself. Every field may be missing. */
export type OsClues = {
  /** navigator.userAgentData.platform, where the browser gives it ("Windows", "macOS", "Linux", "Android" …). */
  uaPlatform?: string | undefined;
  /** navigator.platform ("Win32", "MacIntel", "Linux x86_64" …). */
  platform?: string | undefined;
  /** navigator.userAgent. */
  userAgent?: string | undefined;
  /** navigator.maxTouchPoints: an iPad says it is a Mac, but a Mac has no touch points. */
  maxTouchPoints?: number | undefined;
};

/**
 * Marks <html> with data-os unless it is marked already, and returns the mark. For a page that cannot run the head
 * script; \`osScript\` does the same before the first paint.
 */
export function markOs(doc?: Document, nav?: Navigator): Os | string;`,
  example: `function Head({ nonce }: { nonce: string }) {
  return <Scrollbars nonce={nonce} />;
}

function Strip({ children }: { children: ReactNode }) {
  return <div data-wheel="x" style={{ overflowX: 'auto' }}>{children}</div>;
}`,
  contract: [
    'On a Mac, an iPad, ChromeOS, Android and iOS nothing of POP UI’s is drawn: the system’s bars stay, darkened by color-scheme dark; a Mac set to always show scroll bars keeps its own.',
    'On Windows and Linux every rule sits under [data-os="windows"] or [data-os="linux"] and outside forced colours (a contrast theme draws the system’s own bar in the system’s colours).',
    'Chrome ignores every ::-webkit-scrollbar part on a scroller whose scrollbar-width or scrollbar-color is not auto, and scrollbar-color is inherited: a scroller of yours that sets either must hand both back to auto under the mark. scrollbar-width: none, a bar hidden on purpose, stays hidden.',
    'Scrollbars draws a one-line script that cannot throw and takes the page’s nonce: served in the page, it runs before the first paint. On a page reached inside the app the mark is set as Scrollbars mounts. ?os=windows, linux or mac in the address shows that system’s bars on any machine.',
    'osScript is that script’s line for a page you write yourself, markOs does the same from your own code, and osOf reads the clues and marks nothing. A mark that is already there is kept.',
    'The sideways wheel adds its listener only to a strip when the pointer first comes over it, and only where data-os is windows or linux; it takes a vertical wheel only while the strip can move that way, and lets anything under the pointer that scrolls up and down have it first.',
    'Never: a visible bar of POP UI’s on a Mac; arrows on a bar.',
  ],
  states: [
    { state: 'rest', shows: 'Windows and Linux: the thumb at 30% on no lane. A Mac: the system’s.' },
    { state: 'hover', shows: 'The lane at 4%, eased in 140 ms; the thumb at 44% (46% in light) and 2 px wider, at once.' },
    { state: 'dragging', shows: 'The thumb held at 56%.' },
    { state: 'forced colours', shows: 'The system’s own bar: nothing of POP UI’s.' },
  ],
  keys: [
    { keys: '—', does: 'None: a scroller keeps the browser’s keys (arrows, Page Up, Page Down, Space in a page).' },
  ],
  pointer: [
    'The thumb and the lane are the browser’s: dragging and pressing them do what they do there.',
    'Over a sideways strip on Windows and Linux: the vertical wheel scrolls it sideways while it can.',
  ],
  touch: [
    'None of POP UI’s: phones and an iPad keep their own bars, and in the touch scope Windows and Linux do too.',
  ],
  a11y: {
    role: 'None: the browser’s scrollbar keeps its own semantics.',
    name: 'None.',
    says: 'Nothing.',
    notes: [
      'Under the pointer and held, the thumb keeps at least 3 : 1 on every ground in both themes; at rest it is quieter, and never the only way to scroll (the wheel and the keys do too).',
      'Forced colours: nothing of ours; the system’s bar.',
    ],
  },
  tokens: [
    '--pu-scrollbar',
    '--pu-scrollbar-page',
    '--pu-scrollbar-panel',
    '--pu-scrollbar-compact',
    '--pu-scrollbar-thumb',
    '--pu-scrollbar-thumb-hover',
    '--pu-scrollbar-thumb-held',
    '--pu-scrollbar-lane-hover',
    '--pu-scrollbar-inset',
    '--pu-scrollbar-least',
    '--pu-scrollbar-lane-gap',
  ],
  doDont: [
    { do: 'Leave a Mac’s bars to the system.', dont: 'Draw a bar of your own on every system.' },
    { do: 'Mark a sideways strip with data-wheel="x".', dont: 'Leave a Windows mouse unable to reach a strip whose bar is hidden.' },
    { do: 'Set scrollbar-width and scrollbar-color back to auto under the mark on a scroller that sets either.', dont: 'Write scrollbar-width: thin on a scroller and wonder why Chrome ignores the parts.' },
  ],
  size: 1854,
};
