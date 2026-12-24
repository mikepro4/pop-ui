import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'ChoiceTurn',
  family: 'chat',
  release: '0.3',
  entry: '/draft',
  exports: [
    'ChoiceTurn',
    'ChoiceTurnProps',
  ],
  purpose: 'Options shown as pictures inside an answer: resting on one shows it on the consumer’s picture at once, leaving returns it, a press keeps it as one step, and Full screen lays them side by side at the window’s size. Any option can be referred to in the next message. Built on RestOptions.',
  anatomy: [
    { part: 'Text', measure: 'The answer’s sentence at the reading size; the consumer’s note under it at 11 px in ink 3 (“3 of 8 shown”)' },
    { part: 'Options', measure: 'RestOptions in the lead layout in a column under 560 px (three: the first wide, two under it; otherwise two a row); at 560 px and wider equal columns, three a row, or two for two and four', note: 'Pictures in the options’ own ratio (`ratio`, 16:9 by default)' },
    { part: 'Foot', measure: 'RestOptions’ foot: the hint, or “Kept” with the option’s name, Undo this (with onUnkeep) and `keptExtra`; then Full screen (F), quiet, 24 px, and the consumer’s `actions` (More like these)' },
    { part: 'Full screen', measure: 'A modal window over the page: the options as large as it allows, 24 px apart, side by side where that costs them little and in rows where it does not, their names and why under them; Esc, Close and a press beside it close' },
  ],
  api: `import type { JSX, ReactNode } from 'react';
// RestOption: see RestOptions.

export function ChoiceTurn(props: ChoiceTurnProps): JSX.Element;

export type ChoiceTurnProps = {
  text: string;
  options: readonly RestOption[];
  /** Which of the options stands now, by its id. */
  kept?: string | null;
  /** Called with an option to show for the moment, and with null when there is none to show any more. */
  onPreview?(option: RestOption | null): void;
  /** Called as an option is chosen. What the consumer does then should be one step to undo. */
  onKeep(option: RestOption): void;
  onUnkeep?(): void;
  /** Called from an option's menu when the person wants to write about it: attach it to what they write next. */
  onRefer?(option: RestOption): void;
  /** A quieter line after the sentence, such as how many others were tried. */
  note?: string;
  /** The shape of the pictures, as RestOptions takes it. */
  ratio?: number;
  /** Buttons of the consumer's at the end of the foot: to ask for others, for instance. */
  actions?: ReactNode;
  /** One more button of the consumer's, next to Undo this and only there with it. */
  keptExtra?: ReactNode;
  full?: boolean;
  defaultFull?: boolean;
  onFull?(full: boolean): void;
  label?: string;
  /** Options still being made: drawn as that many skeletons, in place of \`options\`. Best kept until all are here: one
   *  that comes later goes under those that stand, and moves none of them. */
  loading?: number;
};`,
  example: `function Grounds({ options, show }: { options: readonly RestOption[]; show: (id: string | null) => void }) {
  const [kept, setKept] = useState<string | null>(null);
  return (
    <ChoiceTurn text="Three grounds in your colours. Rest on one to see it; press to keep it." options={options}
      note="8 made, 5 thrown away, 3 shown" kept={kept}
      onPreview={(o) => show(o ? o.id : kept)} onKeep={(o) => { setKept(o.id); show(o.id); }}
      onUnkeep={() => { setKept(null); show(null); }} />
  );
}`,
  contract: [
    'Everything of RestOptions holds: rest (pointer or focus) on an option calls onPreview(option) at once; leaving the set calls onPreview(null); a press calls onKeep(option), and one on the option already kept nothing; Undo this calls onUnkeep.',
    'Keeping is one step of the consumer’s history; the component never applies anything. A second keep of another option is another step.',
    'Full screen (the button, F with focus in the turn, an option’s menu) opens the same options at the window’s size in a modal layer; ← → walk and preview there too, a press or ↵ keeps and closes, Esc closes and calls onPreview(null).',
    'Refer to this (on each option’s menu, with onRefer) calls onRefer(option), and closes Full screen: the consumer puts it with the next message.',
    'The pictures are the consumer’s (RestOption.picture). Inside a LiveLimit the option rested on is told that its picture may play, the rest are stills; outside one every picture is a still.',
    'The note and the options’ why lines are the consumer’s words; the component writes no count of its own.',
    'Never: shows an option the consumer did not give; keeps on rest, or on a finger’s first tap (that shows an option, and a second tap on it keeps it).',
  ],
  states: [
    { state: 'rest', shows: 'The options with their names and why lines, the hint in the foot.' },
    { state: 'hover', shows: 'The option under the pointer: its picture ringed in the accent line (1.5 px, all round) and shown on the consumer’s picture.' },
    { state: 'pressed', shows: 'The picture gives to 0.97 in 90 ms (not under a finger).' },
    { state: 'focus', shows: 'The option in hand carries a 1.5 px accent ring 2 px outside it and is previewed as on hover: the keyboard previews as the pointer does.' },
    { state: 'loading', shows: 'As many skeleton options as `loading` says, of the pictures’ ratio, while the options are being made; the text and the foot stand, Full screen off.' },
    { state: 'kept', shows: 'The kept option ringed 2 px in the accent with a tick over its picture’s corner (out of the flow); the foot says “Kept Second cover” and Undo this.' },
  ],
  keys: [
    { keys: '← →', does: 'The option before or after, round the ends: preview it.' },
    { keys: '↑ ↓', does: 'The same, in a turn under 560 px wide (not in Full screen).' },
    { keys: '↵ Space', does: 'Keep the option in focus.' },
    { keys: 'Esc', does: 'Leave the options: the picture returns (onPreview(null)); in full screen, close it.' },
    { keys: 'F', does: 'Full screen, with focus in the turn and not in a field.' },
    { keys: '⇧ F10', does: 'The focused option’s menu: Keep, Refer to this, Full screen (the Menu key as well).' },
  ],
  pointer: [
    'Rest on an option: it shows on the picture; leave the set: it returns; press: keep.',
    'Right click on an option: its menu (Keep, Refer to this, Full screen), never the browser’s.',
  ],
  touch: [
    'A tap on an option shows it, a second tap on it keeps it; a tap outside the options, or Done, gives the picture back.',
    'Options two a row (of three under 560 px, the first wide); Full screen is a full Sheet with the options as a sideways strip.',
  ],
  a11y: {
    role: 'RestOptions’ group (role group), named by the text, of buttons (aria-pressed on the kept one).',
    name: 'The answer’s text, or `label`.',
    says: '“Second cover, A pale ground, the title at the left, toggle button, not pressed.” On keep: “Kept Second cover” in a polite live region.',
    notes: [
      'Full screen is a modal dialog with the turn’s name: focus is moved in, held there and returned, to the option just kept if one was.',
      'Reduced motion: full screen opens without scaling.',
    ],
  },
  tokens: [
    '--pu-talk-type',
    '--pu-ink-3',
    '--pu-type-sm',
    '--pu-accent',
    '--pu-accent-line',
    '--pu-scrim',
    '--pu-ground-panel',
    '--pu-z-modal',
    '--pu-duration-open',
    '--pu-choice-wide',
    '--pu-choice-full-gap',
  ],
  doDont: [
    { do: 'Offer three good options, or fewer, and say how many were thrown away.', dont: 'Pad the turn with options that failed the consumer’s checks.' },
    { do: 'Show the option on the real picture while the pointer rests.', dont: 'Ask the person to judge taste from a list of words.' },
  ],
  size: 39252,
};
