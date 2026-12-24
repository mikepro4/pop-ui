import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Readiness',
  family: 'feedback',
  release: '0.4',
  entry: '/draft',
  exports: [
    'createReadiness',
    'NeedState',
    'Need',
    'ReadinessSnapshot',
    'Readiness',
    'useReadiness',
    'ReadinessKind',
    'ReadinessBadge',
    'ReadinessList',
    'ProgressRing',
    'FeedbackMessages',
    'ReadinessOptions',
    'ReadinessBadgeProps',
    'ReadinessListProps',
    'ProgressRingProps',
    'FEEDBACK_MESSAGES',
  ],
  purpose: 'Loading a large piece, said clearly: everything it needs (fonts, pictures, sound, programs) in five states (waiting, loading, getting ready, ready, could not load), one store every loader reports to, a badge beside the title with a whole ring and a count, the list of every need with Try again and Replace, and a ring for any part that can show a share. Nothing shows for a load that ends in under 400 ms.',
  anatomy: [
    { part: 'Store', measure: 'createReadiness: the needs by id with their states, bytes and soon flags; subscribers told at most six times a second; fills painted to CSS variables each frame, outside React' },
    { part: 'Badge', measure: 'A 24 px button in the place of the saved dot (TopBar’s status): a 12 px whole ring with a 1.5 px line, 6 px, then 11 px words weight 500, tabular: “14 of 39”, then “Ready to play · 31 of 43”; failed: a 6 px dot and “1 could not load”, both in the danger colour', note: 'What it says grows away from the title, so nothing moves under the pointer' },
    { part: 'List', measure: 'A popover 480 px wide, at most 548 px tall, under the badge: a head (its name, the kinds and their counts, Close), with `part` a Segmented of Everything and that part (“This scene”), groups by kind, each with how many are here, a foot (“4.1 MB of 13.6 MB · about 3 s left”)' },
    { part: 'Row', measure: '30 px, straight (radius 0) with a hairline along its top between rows: a 24 × 18 picture or the kind’s icon in its hue, the name, where it is used, its size, its state (a 32 px bar while loading, the seconds it took once ready, On this device, Waiting, Offline, Could not load)' },
    { part: 'Failed row', measure: 'Under it, its reason in plain words and what it means (`leftOut` of its kind, or “Its layer is left out.”), then Try again (quiet) and Replace… (plain)' },
    { part: 'Ring', measure: 'ProgressRing: a whole circle inside its box (icon sizes), even all round, a 1.5 px line (2 px at lg); a faint track, the fill in the colour of the text round it, growing clockwise from the top', note: 'The determinate twin of the Spinner' },
  ],
  api: `import type { JSX, ReactNode } from 'react';
// Anchor, IconLike: see Menu.
// KindHue: see Timeline.
// IconSize: see Icons.

/** One store for a piece. It fetches nothing: each loader tells it what comes of its own work. */
export function createReadiness(options?: ReadinessOptions): Readiness;

/** Where one thing a piece needs stands. */
export type NeedState = 'waiting' | 'loading' | 'preparing' | 'ready' | 'failed';

export type Need = {
  id: string;
  /** A picture's file name, a font's family. */
  name: string;
  /** The consumer's kind, a key of the list's kinds: "font", "picture". */
  kind: string;
  state: NeedState;
  /** How many bytes there are to come, and how many have come. */
  bytes?: number;
  got?: number;
  /** Seconds it took, once ready. Left out, the store's own measure, from the word that it was loading. */
  took?: number;
  /** It was on the device already: ready at once, and said as here. */
  cached?: boolean;
  /** Needed soon: the part looked at and what follows it. Mark what the first seconds need: Play waits for that alone. */
  soon?: boolean;
  /** Where it is used, in the consumer's words: "Scenes 3, 4". */
  usedIn?: string;
  /** Why it could not load, in plain words. */
  reason?: string;
};

/** What a store knows at a moment. A \`Transport\` takes it as its \`ready\`, as it is. */
export type ReadinessSnapshot = {
  /** In the order they were first told of. */
  needs: readonly Need[];
  total: number;
  /**
   * How many are here. While a load lasts one asked for again is counted still, so that it goes back only by what is taken
   * out or could not load; but never all of them while one is on its way. Once nothing was on its way it is counted anew.
   */
  ready: number;
  failed: number;
  /**
   * 0 to 1, weighed by bytes where they are known, else by count. While a load lasts, what is added or asked for again does
   * not lower it; as something is taken out it becomes what has come of the rest, which may be less by more than that one.
   * Once nothing was on its way it is filled anew by what is asked for next.
   */
  share: number;
  /**
   * Nothing needed soon is still on its way: what could not load is left out, and keeps nobody waiting. With nothing marked
   * \`soon\` it is true from the start, and Play waits for nothing.
   */
  soonReady: boolean;
  /** Seconds left at the pace seen so far, or null while there is none. */
  left: number | null;
  /** Something is to be shown: a load that has lasted longer than \`showAfter\`, or a thing that could not load. */
  shown: boolean;
  /** Everything is ready or could not load; and where a load was shown, it has been for \`hold\`, and nothing more was asked for. */
  done: boolean;
  offline: boolean;
};

export type Readiness = {
  /** One call for each event of a loader: a new need, or a change to one. A change to one that it does not have is let go. */
  set(need: Need | (Partial<Need> & {
    id: string;
  })): void;
  remove(id: string): void;
  get(): ReadinessSnapshot;
  /** Told of changes, at most six times a second. */
  subscribe(listener: (snapshot: ReadinessSnapshot) => void): () => void;
  /**
   * Writes \`--pu-ready-share\` on the element, and on whatever inside it carries a need's id as \`data-need\` that need's own
   * share as \`--pu-ready-p\`: now, and once a frame as they change, outside React.
   */
  paint(element: HTMLElement): () => void;
  setOffline(offline: boolean): void;
};

export function useReadiness(store: Readiness): ReadinessSnapshot;

/** A kind of thing a piece needs: "Font", "Fonts", its icon and its hue. */
export type ReadinessKind = {
  name: string;
  plural: string;
  icon?: IconLike;
  hue?: KindHue;
  /** Said of one that could not load, after its reason: "The film plays without it." Default messages.feedback.leftOut, which
   *  speaks of a layer. */
  leftOut?: string;
};

export function ReadinessBadge(props: ReadinessBadgeProps): JSX.Element;

export function ReadinessList(props: ReadinessListProps): JSX.Element;

export function ProgressRing(props: ProgressRingProps): JSX.Element;

export type FeedbackMessages = {
  /** The five states of a thing. */
  waiting: string;
  loading: string;
  preparing: string;
  ready: string;
  couldNotLoad: string;
  /** In place of the seconds it took: it was on the device. */
  here: string;
  /** Everything needed soon is here. */
  readyToPlay: string;
  /** The list's first choice, beside the consumer's part. */
  everything: string;
  everythingHere: string;
  offline: string;
  tryAgain: string;
  replace: string;
  /** What it means that a thing could not load, after its reason. */
  leftOut: string;
  /** In place of a reason that nobody gave. */
  noReason: string;
  copyReason: string;
  /** The list's name and its title. */
  whatItNeeds: string;
  /** Said as a load comes to be shown. */
  loadingNeeds: string;
  /** What a press on the badge gives, in its tooltip. */
  badgeHint: string;
  /** What "ready to play" means, before it. */
  playableHint: string;
  ofTotal: (ready: number, total: number) => string;
  failedCount: (count: number) => string;
  secondsLeft: (seconds: number) => string;
  took: (seconds: number) => string;
  /** How much has come, of how much, in bytes: one size when it is all here. */
  sizeOf: (got: number, all: number) => string;
};

export type ReadinessOptions = {
  /** How long a load lasts before anything of it is shown, in milliseconds. Default 400. */
  showAfter?: number;
  /** How long it is shown once it is, in milliseconds. Default 600. */
  hold?: number;
};

export type ReadinessBadgeProps = {
  store: Readiness;
  /** What stands in its place while nothing is loading: the saved dot. */
  rest?: ReactNode;
  /** Whether its list is open: it stays then, to be pressed again. */
  open?: boolean;
  /** A press on it. Left out, it is no button: it says how the load goes, and that is all. */
  onOpen?(open: boolean): void;
};

export type ReadinessListProps = {
  store: Readiness;
  /** The kinds by the key a need names; a kind that is not here is called by its key. */
  kinds: Readonly<Record<string, ReadinessKind>>;
  /** Your part to narrow the list to: "This scene", with the ids of what it needs. */
  part?: {
    label: string;
    ids: readonly string[];
  };
  /** A row pressed: choose what uses it. Left out, a row is only read. */
  onPick?(id: string): void;
  /** Try again: tell the store that it is loading, and load it. Left out, no such button. */
  onRetry?(id: string): void;
  onReplace?(id: string): void;
  /** A need's picture, 24 by 18: its still, or "Ag" in its face. Default its kind's icon. */
  picture?(need: Need): ReactNode;
  /** Default true. Kept in the page and closed by this, its sheet goes down under a finger; taken away, it goes at once. */
  open?: boolean;
  onClose?(): void;
  /** What it stands under. Default the ReadinessBadge of the same store. */
  anchor?: Anchor;
  /** Its name and its title. Default messages.feedback.whatItNeeds. */
  label?: string;
};

export type ProgressRingProps = {
  /** 0 to 1. What is not a number is nothing yet. */
  value: number;
  /** The icon's size in the scope. Default md. */
  size?: IconSize;
  /** What it is a share of, for a reader, when no words beside it say so. Left out, it is decoration. */
  label?: string;
};

export const FEEDBACK_MESSAGES: FeedbackMessages;`,
  example: `function Loading({ store, saved, load }: { store: Readiness; saved: ReactNode; load: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <ReadinessBadge store={store} rest={saved} open={open} onOpen={setOpen} />
      <ReadinessList store={store} open={open} onClose={() => setOpen(false)}
        kinds={{ font: { name: 'Font', plural: 'Fonts' }, picture: { name: 'Picture', plural: 'Pictures' } }}
        onRetry={(id) => { store.set({ id, state: 'loading' }); load(id); }} />
    </>
  );
}`,
  contract: [
    'Five states for every need: waiting (in the queue), loading (bytes coming), preparing (here, being made ready: a font decoded, a program built), ready, failed with a reason. The loaders are the consumer’s; each reports through set; the store fetches nothing.',
    'Nothing shows for a load that ends within showAfter (400 ms). Once shown, the badge stays at least hold (600 ms); when every need is ready it gives way to rest (the saved dot), unless its list is open: then it says “Everything is here”.',
    'The ring weighs by bytes where they are known and by count where not. It never goes back while a load lasts, unless a need is removed, and is not full before everything is here. Its fill is painted to a CSS variable once a frame (paint), and React hears the snapshot at most six times a second.',
    'Ready to play: when every need marked soon is ready, the badge says messages.feedback.readyToPlay with the count; what soon means (the open scene and the next few seconds, say) is the consumer’s. A soon need that could not load keeps nobody waiting. The snapshot can be given to Transport as its `ready`, so that Play and the badge tell of the same load.',
    'A failure stays: the badge turns the danger colour with failedCount and keeps it until no need is failed. Try again and Replace… only call onRetry and onReplace: tell the store that the need is loading, and load it.',
    'The list orders failed, then loading and preparing, then waiting, then ready, and its groups by the first of each. While a pointer or a finger is over the rows, or the keyboard on one, they keep their order. `part` narrows it to the consumer’s ids; a row pressed tells onPick, and without onPick a row is only read.',
    'Offline: setOffline(true) makes the badge say offline with the soon count; what is here still counts as ready.',
    'ProgressRing is a whole circle inside its box at every share, its line even all round; the Spinner is for work with no share.',
    'Never: fetches or retries anything itself; writes a percentage; draws React for each byte.',
  ],
  states: [
    { state: 'rest', shows: 'Nothing loading: the badge draws rest (the saved dot) and nothing else.' },
    { state: 'waiting', shows: 'A need in the queue: its row’s state says Waiting in ink 3.' },
    { state: 'loading', shows: 'The badge: the ring filling and “14 of 39”; a row: a 32 px bar filling and Loading.' },
    { state: 'preparing', shows: 'A row: the bar full and pulsing once a second, Getting ready.' },
    { state: 'playable', shows: 'Every soon need ready: the ring in ink 3 and “Ready to play · 31 of 43”, while the rest goes on loading.' },
    { state: 'ready', shows: 'A row: the seconds it took in ink 3, or “On this device” when it was `cached`; the badge gives way to rest once all are.' },
    { state: 'error', shows: 'Could not load: the danger dot and “1 could not load” on the badge; the row first in the list with its reason, Try again and Replace….' },
    { state: 'offline', shows: 'No connection: the badge says Offline with the soon count; a row still to come says Offline.' },
    { state: 'hover', shows: 'The badge one step of fill in 140 ms; with onPick a row takes the well’s fill under its line.' },
    { state: 'pressed', shows: 'The pressed fill; the badge holds the chosen fill while its list is open.' },
    { state: 'focus', shows: 'The badge’s even 1.5 px accent ring; in the list, the focused row’s ring inside its straight edges.' },
  ],
  keys: [
    { keys: '↵', does: 'On the badge: open or close the list. On a row: onPick.' },
    { keys: 'Space', does: 'The same as ↵.' },
    { keys: 'Esc', does: 'With the list open: close it, and the keyboard is back on the badge.' },
    { keys: '↑ ↓', does: 'In the list: the row before or after; from the list itself, ↓ the first and ↑ the last.' },
    { keys: 'Home', does: 'In the list: the first row.' },
    { keys: 'End', does: 'In the list: the last row.' },
    { keys: '⇥', does: 'From a failed row: to Try again, then Replace….' },
    { keys: '⇧ F10', does: 'On a failed row: its menu; the Menu key does the same.' },
  ],
  pointer: [
    'Press the badge: the list under it; again, or Esc, closed.',
    'Rest 350 ms on the badge: what it says in a sentence (how many are here, what ready to play means).',
    'Press a row: onPick; press Try again or Replace… on a failed row.',
    'Right click a failed row: Try again, Replace…, Copy the reason.',
  ],
  touch: [
    'In a phone’s TopBar the ring (16 px, in a 44 px target) stands at the end of the name and its words under the name.',
    'The list is a Sheet of 52 px rows, a name over its details; Try again and Replace… are 44 px. A hold on a failed row opens its menu.',
  ],
  a11y: {
    role: 'The badge: a button with aria-haspopup and aria-expanded; without onOpen, an img. The list: a dialog (a Popover, not modal) with a group for each kind and in it a list of rows, one tab stop. ProgressRing: progressbar with aria-valuenow, or aria-hidden beside words that say the share.',
    name: 'The badge: “Loading: 14 of 39”, “Ready to play: 31 of 43”, “1 could not load”. The list: `label`, or messages.feedback.whatItNeeds. A row: its name, where it is used, its size and its state.',
    says: 'Once when it shows (“Loading what this piece needs”), once when ready to play, once when everything is here, once when the connection goes, and each failure once with its reason (several at one moment as a count), all politely; never every count. It is the badge that says them.',
    notes: [
      'The ring is never the only sign: the count is written beside it.',
      'Reduced motion: the preparing bar does not pulse, and the bars fill without easing.',
    ],
  },
  tokens: [
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-ink-3',
    '--pu-danger',
    '--pu-well-hover',
    '--pu-fill-chosen',
    '--pu-line',
    '--pu-hairline',
    '--pu-ground-raised',
    '--pu-shadow-float',
    '--pu-radius-control',
    '--pu-radius-round',
    '--pu-type-sm',
    '--pu-weight-label',
    '--pu-focus-ring',
    '--pu-duration-fast',
    '--pu-duration-open',
    '--pu-ease-out',
    '--pu-ready-share',
    '--pu-ready-p',
    '--pu-ready-list',
    '--pu-ready-row',
    '--pu-ready-bar',
    '--pu-ring-line',
    '--pu-ring-track',
  ],
  doDont: [
    { do: 'Report every loader’s events to one store and let every part read it.', dont: 'Give the badge, Play and the layers three counts of their own.' },
    { do: 'Say what failed, where it is used and why, and offer Try again and Replace.', dont: 'Leave a hole in the picture with nothing to say why.' },
    { do: 'Stay silent for a load under 400 ms.', dont: 'Flash a ring on every small piece.' },
  ],
  size: 42524,
};
