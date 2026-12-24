import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Tabs',
  family: 'shell',
  release: '0.2',
  entry: '/draft',
  exports: [
    'Tabs',
    'Tab',
    'TabsProps',
    'TabsPanel',
  ],
  purpose: 'Views of one panel, one shown at a time: the chosen tab is one step of fill with its word in the middle, a count or a dot hanging off the word. In a narrow panel the words give way to their icons and never run under the panel’s actions.',
  anatomy: [
    { part: 'List', measure: 'A row of tabs 1 px apart; in a panel’s head it starts 6 px before the head’s inset, as much as a tab’s padding there, so the first word stands on the inset', note: 'It scrolls inside its own room and never runs under the actions' },
    { part: 'Tab', measure: '24 px tall compact, 32 comfortable, 44 touch; at least as wide as tall; padding 0 8 px (6 in a panel’s head); radius --pu-radius-control', note: 'As wide as its word: in a Sheet’s head they share its width equally' },
    { part: 'Word', measure: '12 px (15 touch) weight 500, the same weight chosen or not; ink 3 at rest, ink 1 on hover and chosen; centred' },
    { part: 'Count', measure: '9 px weight 600 in ink 3, tabular, hung at the tab’s top end (1 px from the top, 2 from the end), out of the flow' },
    { part: 'Dot', measure: '5 px true circle at the tab’s top end, the accent (or the key colour), out of the flow' },
    { part: 'Icon form', measure: 'When the words do not fit: each tab with an icon shows that alone, 14 px in a 24 px square, its word in its tooltip with its key' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';
// IconLike: see Menu.

/** The tabs, and Tabs.Panel (also the named export TabsPanel: a server component reaches a client component's parts
 *  only by their own names). */
export const Tabs: typeof TabsList & {
  Panel: typeof TabsPanel;
};

export type Tab<T extends string = string> = {
  id: T;
  /** One word, sentence case. */
  label: string;
  /** Needed for the icon form in a narrow panel. */
  icon?: IconLike;
  /** A number, or one already written for its reader ("1,000"). */
  count?: number | string;
  /** Something new or keyed in this view: a dot of the accent or the key colour. */
  dot?: 'accent' | 'key';
  /** Shown in its tooltip: "⌥ 1". */
  keys?: string;
  /** true, or the reason, said and shown on rest. */
  disabled?: boolean | string;
};

export type TabsProps<T extends string = string> = ({
  value: T;
  defaultValue?: undefined;
} | {
  value?: undefined;
  defaultValue?: T;
}) & {
  /** Names the tablist: "Inspector views". Not shown. */
  label: string;
  tabs: readonly Tab<T>[];
  /** A view changed: not a document change, so not a commit. */
  onChange?(id: NoInfer<T>): void;
  /** The base of the ids that join each tab to its Tabs.Panel. */
  id?: string;
  /** The icon form: 'auto' (default) when the words do not fit, always, or never. */
  icons?: 'auto' | 'always' | 'never';
  className?: string;
  ref?: Ref<HTMLDivElement>;
};

/** The view of one tab, wherever it is drawn (a panel's body). \`of\` is the Tabs' id, \`id\` the tab's. It is a stop of ⇥,
 *  so that a view of words alone can be reached; \`stop={false}\` for one whose controls are the stops. */
export function TabsPanel(props: {
  of: string;
  id: string;
  children: ReactNode;
  className?: string;
  stop?: boolean;
  ref?: Ref<HTMLDivElement>;
}): JSX.Element;

// Not exported: what the types above are made of.

function TabsList<T extends string = string>(props: TabsProps<T>): JSX.Element;`,
  example: `function LightPanel() {
  const [view, setView] = useState<'spread' | 'colour'>('spread');
  const [spread, setSpread] = useState(20);
  return (
    <Panel id="light" label="Light" head={
      <Tabs id="light-views" label="Light views" value={view} onChange={setView} tabs={[
        { id: 'spread', label: 'Spread', icon: StarIcon },
        { id: 'colour', label: 'Colour', icon: PaletteIcon, count: 1 },
      ]} />}>
      <Tabs.Panel of="light-views" id={view}>
        {view === 'spread'
          ? <ValueRow label="Spread" unit="px" value={spread} min={0} max={100} step={1} resetValue={20} onInput={setSpread} onCommit={(c) => setSpread(c.value)} />
          : <p>One colour, white.</p>}
      </Tabs.Panel>
    </Panel>
  );
}`,
  contract: [
    'Choosing another tab calls onChange(id); a view change is not a step of history and not a commit. Uncontrolled, it begins at defaultValue, else at the first tab that is not disabled.',
    'The arrows move focus and the view together; one tab stop, the chosen tab.',
    'A tab’s keys (“⌥ 1”) are shown in its tooltip and not bound: hear them yourself.',
    'The word stands in the middle of its tab whatever hangs off it: the count and the dot are placed out of the flow at the top end, and no room is kept for them.',
    'Fit: when the words would come within 2 px of the end of the list’s room and every tab has an icon, every tab takes its icon form (icons="always" and "never" settle it); if the form drawn does not fit, the list scrolls sideways with a 16 px fade at its end, and the focused tab scrolls into view. Every tab can be reached.',
    'Under the touch scope the same tabs at 44 px; in a Sheet’s head they fill its width.',
  ],
  states: [
    { state: 'rest', shows: 'Words in ink 3, the chosen tab at the fill 3 with its word in ink 1.' },
    { state: 'hover', shows: 'The word in ink 1 in 140 ms; no fill of its own.' },
    { state: 'pressed', shows: 'The press fill, on a tab that is not chosen; nothing scales.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring inside the focused tab.' },
    { state: 'disabled', shows: 'The word in the disabled ink, passed by the arrows; the reason on rest, when it is given as words.' },
    { state: 'keyed', shows: 'dot="key": a 5 px dot of the key colour at the tab’s top end (this view holds keyed values); dot="accent" the same in the accent.' },
  ],
  keys: [
    { keys: '← →', does: 'The tab before or after, and its view (wrapping).' },
    { keys: 'Home', does: 'The first tab, and its view.' },
    { keys: 'End', does: 'The last tab, and its view.' },
    { keys: '⇥', does: 'From the chosen tab on, past any actions beside it, to its view: a Tabs.Panel is a stop itself, unless stop={false}.' },
  ],
  pointer: [
    'Press a tab: its view.',
    'Rest 350 ms on a tab: its name, its key and its count in a tooltip (always in the icon form; in the word form only when it has a key); on a disabled tab, the reason.',
    'Right click on a tab: nothing of its own; what is round it answers (a panel’s menu, a context-menu provider’s).',
    'Wheel sideways, or up and down with ⇧, over a list that scrolls: scrolls it; never changes the view.',
  ],
  touch: [
    'The same component: 44 px tabs, 15 px words, 8 px between tabs; the icon form at 20 px icons in 44 px squares.',
    'A long press (450 ms) on a tab: its name beside it for 1,400 ms.',
  ],
  a11y: {
    role: 'tablist with tabs and tabpanels (the APG Tabs pattern, automatic activation); a disabled tab is aria-disabled, its reason its description.',
    name: 'The list by `label`; each tab by its word (also in the icon form, where it is the aria-label).',
    says: 'The word, then its count and its key dot: “Effects, 1”, “Motion, keyed” (messages.frame.keyedTab); aria-selected on the chosen one. An accent dot is not said.',
    notes: [
      'aria-controls joins each tab to its Tabs.Panel (by id and of).',
      'Reduced motion: no fill transition.',
    ],
  },
  tokens: [
    '--pu-control-sm',
    '--pu-fill-3',
    '--pu-press',
    '--pu-ink-1',
    '--pu-ink-3',
    '--pu-ink-off',
    '--pu-accent',
    '--pu-key',
    '--pu-radius-control',
    '--pu-radius-round',
    '--pu-corner-shape',
    '--pu-focus-ring',
    '--pu-type',
    '--pu-weight-label',
    '--pu-icon-md',
    '--pu-duration-fast',
    '--pu-tabs-pad',
    '--pu-tabs-count',
    '--pu-tabs-dot',
    '--pu-tabs-fade',
  ],
  doDont: [
    { do: 'Use Tabs for views of one place.', dont: 'Use Tabs for a value (that is Segmented).' },
    { do: 'Give every tab an icon so a narrow panel can show them all.', dont: 'Let tabs be cut off at the panel’s end where no one can reach them.' },
    { do: 'Show chosen as one step of fill.', dont: 'Draw a coloured bar along an edge of the chosen tab.' },
  ],
  size: 10964,
};
