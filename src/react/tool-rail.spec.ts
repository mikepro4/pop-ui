import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'ToolRail',
  family: 'shell',
  release: '0.2',
  entry: '/draft',
  exports: [
    'ToolRail',
    'Tool',
    'ToolRailProps',
  ],
  purpose: 'The phone’s tools for the thing in hand: a strip of filled chips, each an icon beside its word, as wide as its word, scrolling sideways; a chip that holds more tools drills into them with Back in the first place.',
  anatomy: [
    { part: 'Rail', measure: '64 px tall; the raised ground --pu-ground-raised; a straight hairline along its foot; 8 px plus the safe side at its start' },
    { part: 'First place', measure: '44 px, fixed (it does not scroll): Back at depth one or more, else the “where” tile (44 × 44, radius 12, its kind hue at 16% with the icon in the hue; the well without one), then a 1 × 24 px divider with 6 px each side; with neither, nothing' },
    { part: 'Track', measure: 'Chips 8 px apart, scrolling sideways with no scrollbar, a 28 px fade at its end while there is more there; 16 px of room after the last chip plus the safe end side' },
    { part: 'Chip', measure: '44 px tall, 12 px in at its start and 14 at its end, radius 12; the well; the icon 20 px in ink 2 beside the word, 7 px apart; the word 13 px weight 500 in ink 1, one line' },
    { part: 'More', measure: 'A chip that holds tools: a 4 px circle in ink 3 after its word (a sign, not a target)' },
    { part: 'Chosen', measure: 'A tool that holds no others: the accent at 30%, the icon in ink 1' },
    { part: 'Level change', measure: 'The track slides 24 px from the end side (forward) or the start side (back) in 220 ms with a fade' },
  ],
  api: `import type { JSX, Ref } from 'react';
// IconLike: see Menu.
// KindHue: see Timeline.

export function ToolRail(props: ToolRailProps): JSX.Element;

export type Tool = {
  id: string;
  /** Its word, on one line. It always stands beside the icon: a phone has no tooltip. */
  label: string;
  icon: IconLike;
  /** What it does, in a few words: shown with its name under a finger held on it, and heard after it. */
  hint?: string;
  /** The tools it holds: a press goes down into them. */
  tools?: readonly Tool[];
  /** key: it keys a value, so its icon is in the key colour. danger: it takes something away; it stands last, after a line. */
  tone?: 'key' | 'danger';
  /** true, or the reason it cannot be used, shown over it as it is pressed. */
  disabled?: boolean | string;
};

export type ToolRailProps = {
  /** Names the toolbar at the top level: "Text tools". Not shown. */
  label: string;
  tools: readonly Tool[];
  /** What the tools act on, in the first place at the top level. */
  where?: {
    label: string;
    icon: IconLike;
    hue?: KindHue;
  };
  /** The chosen tool: its sheet is open. Give null for none, and every tool that holds no others says whether it is on. */
  chosen?: string | null;
  /** A press on a tool, with the tools above it. A press on one that holds tools goes down into them too. */
  onPick(tool: Tool, path: readonly Tool[]): void;
  /** The thing in hand: another, and the way goes back to the top and the strip to its start. Default: the ids of the top
   *  tools; give one where tools come and go with the same thing in hand. */
  resetKey?: string;
  className?: string;
  ref?: Ref<HTMLDivElement>;
};`,
  example: `function TextTools({ layer }: { layer: { id: string; name: string } }) {
  const [chosen, setChosen] = useState<string | null>(null);
  return (
    <ToolRail label="Text tools" resetKey={layer.id} chosen={chosen}
      where={{ label: layer.name, icon: TextIcon, hue: 1 }}
      tools={[
        { id: 'colour', label: 'Colour', icon: PaletteIcon },
        { id: 'effects', label: 'Effects', icon: WandIcon, tools: [{ id: 'glow', label: 'Glow', icon: StarIcon }] },
      ]}
      onPick={(tool) => { if (!tool.tools) setChosen(tool.id === chosen ? null : tool.id); }} />
  );
}`,
  contract: [
    'A press on a chip calls onPick(tool, path). A chip with tools also drills in: the track slides to its tools, Back takes the first place, the toolbar is renamed messages.places.toolsOf(label) and that name is said; focus goes to the first chip of the new level.',
    'Back goes up one level, the strip where it was left; focus returns to the chip that was drilled into.',
    'The path goes back to the top, and the strip to its start, when resetKey changes (by default, the ids of the top tools), and not because a tools array was made again. When a tool on the way is taken away, it goes up to the last level still there.',
    'The chosen chip is scrolled into view when it changes, but not under a finger that is on the track.',
    'Distinct from the tab bar: filled chips, the icon beside the word, as wide as their words, scrolling.',
    'A chip that holds tools is a way to them and is never itself chosen. `chosen` null says none is, and each other tool then says whether it is on (aria-pressed); left out, none says so.',
  ],
  states: [
    { state: 'rest', shows: 'Chips on the well, words in ink 1, icons in ink 2.' },
    { state: 'hover', shows: 'The well’s hovered fill (a mouse).' },
    { state: 'pressed', shows: 'The press fill, and 0.97 in 90 ms at a desk; under the touch scope the fill only.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring inside the chip’s edge.' },
    { state: 'disabled', shows: 'The chip in the disabled ink; a press shows the reason, when given as words, over it for 1,400 ms.' },
    { state: 'keyed', shows: 'tone="key": the chip’s icon in the key colour (a tool that keys a value).' },
    { state: 'error', shows: 'tone="danger": the word and icon in the danger colour (Delete), last in the track after a divider.' },
  ],
  keys: [
    { keys: '← →', does: 'Focus to the chip before or after, Back among them, going round at the ends (one tab stop for the rail).' },
    { keys: 'Home', does: 'The first chip.' },
    { keys: 'End', does: 'The last chip.' },
    { keys: '↵', does: 'Press the chip (drill in when it holds tools).' },
    { keys: 'Space', does: 'The same.' },
    { keys: 'Esc', does: 'Back one level, when deeper than the top.' },
  ],
  pointer: [
    'A mouse presses chips as a finger does; a sideways wheel scrolls the track, and so does an upright one with ⇧, on Windows and Linux without it.',
    'Right click on a chip: the menu a context-menu provider has for it, else what is round the rail; never the browser’s.',
  ],
  touch: [
    'Its measures are a phone’s and the same in every scope: 44 px chips 8 px apart in a 64 px rail; a sideways swipe scrolls the track; a press chooses.',
    'In an EditorShell’s phone form (phone.rail) it is hidden while a sheet is open, and not drawn when the phone is turned.',
    'A long press (450 ms) on a chip: its name and its hint over it for 1,400 ms, unless a context-menu provider has a menu for it.',
  ],
  a11y: {
    role: 'toolbar (the APG Toolbar pattern) of buttons; a chip that holds tools drills in place, so it has no aria-haspopup; its description says how many it holds (messages.places.moreTools).',
    name: '`label`, then messages.places.toolsOf(the chip’s label) at a deeper level.',
    says: 'A chip is named by its word; its description is the reason it is off, how many tools it holds (“4 more tools”), then its hint. After drilling in, “Effects tools” in a polite live region.',
    notes: [
      'The where tile is an image named by its label.',
      'Reduced motion: levels change without sliding.',
    ],
  },
  tokens: [
    '--pu-ground-raised',
    '--pu-well',
    '--pu-press',
    '--pu-accent',
    '--pu-line',
    '--pu-hairline',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-ink-3',
    '--pu-ink-off',
    '--pu-key',
    '--pu-danger',
    '--pu-kind',
    '--pu-kind-tint',
    '--pu-safe-left',
    '--pu-safe-right',
    '--pu-type-sm',
    '--pu-weight-label',
    '--pu-icon-md',
    '--pu-radius-lg',
    '--pu-radius-round',
    '--pu-duration-page',
    '--pu-ease-out',
    '--pu-toolrail-h',
    '--pu-toolrail-chip',
    '--pu-toolrail-fade',
    '--pu-toolrail-slide',
    '--pu-toolrail-start',
    '--pu-toolrail-end',
    '--pu-toolrail-radius',
    '--pu-toolrail-icon',
    '--pu-toolrail-type',
    '--pu-toolrail-more',
    '--pu-toolrail-chosen',
    '--pu-toolrail-where',
    '--pu-toolrail-apart',
    '--pu-toolrail-fades',
    '--pu-toolrail-from',
  ],
  doDont: [
    { do: 'Name every chip with a word beside its icon.', dont: 'Give a tool an empty label: under a finger nothing else names it.' },
    { do: 'Reset the path when the thing in hand changes (resetKey).', dont: 'Leave a person deep in another layer’s tools after they chose a new layer.' },
  ],
  size: 13253,
};
