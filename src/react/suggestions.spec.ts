import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Suggestions',
  family: 'chat',
  release: '0.3',
  entry: '/draft',
  exports: [
    'Suggestions',
    'Suggestion',
    'SuggestionsProps',
  ],
  purpose: 'A row of at most four next steps that arrived with an answer, over the field: drawn only when an answer carried some, taken away by the application while the person types or work goes on, each one refused with “Not this”. It holds no list of its own: with nothing relevant to offer it draws nothing at all and keeps no room.',
  anatomy: [
    { part: 'Row', measure: 'Chips 4 px apart, wrapping; 2 px above; put between the talk and the Composer it grows upward, so the field and Send never move' },
    { part: 'Chip', measure: '24 px tall (touch 44), a full pill, 9 px each side (equal: the words stand in the middle), the well; 12 px weight 500 in ink 2, one line, never wrapped: one wider than the row ends in dots' },
    { part: 'Tooltip', measure: 'The whole request and messages.chat.why(reason) after 350 ms, or at once on focus from the keyboard; none for a chip with no reason whose words fit' },
    { part: 'Menu', measure: 'On a right click or ⇧ F10: Send it (↵), Put it in the field (with onDraft), a separator, Not this (⌫, with onDismiss)' },
  ],
  api: `import type { JSX } from 'react';

export function Suggestions(props: SuggestionsProps): JSX.Element | null;

/**
 * Something the person could say next. \`text\` is what would be sent and \`why\` a reason to; \`preview\` says that the
 * consumer can show what it would do before it is sent.
 */
export type Suggestion = {
  id: string;
  text: string;
  why?: string;
  preview?: boolean;
};

export type SuggestionsProps = {
  /** What came with the last answer. Four are drawn at most; none, and nothing is. */
  items: readonly Suggestion[];
  /**
   * A press: send its words. Asked once: until the step has left \`items\`, another press of it asks for nothing, unless
   * this answers \`false\` or gives a promise that fails.
   */
  onPick(item: Suggestion): void;
  /** Its menu's "Put it in the field". Left out, there is no such line. */
  onDraft?(item: Suggestion): void;
  /** "Not this", from its menu or with ⌫: take it out of \`items\`. Left out, none can be refused. */
  onDismiss?(item: Suggestion): void;
  /** Told of the step that is rested on, where it has a \`preview\`; and of null as that ends. */
  onPreview?(item: Suggestion | null): void;
  /** The row's name: who wrote them (\`writtenBy\` of the chat's messages). Default: "Next steps". */
  label?: string;
};`,
  example: `function Next({ turns, typing, working, send }: { turns: readonly Turn[]; typing: boolean; working: boolean; send: (text: string) => void }) {
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const items = typing || working ? [] : nextOf(turns).filter((s) => !hidden.has(s.id));
  return <Suggestions items={items} label="Written for this piece by Ada" onPick={(s) => send(s.text)}
    onDismiss={(s) => setHidden((h) => new Set(h).add(s.id))} />;
}`,
  contract: [
    'Data only: the suggestions arrive with an answer (Turn.next, read by nextOf). The component holds no list, no default, no fallback and no example; with no items it renders nothing (null) and keeps no room, no empty row and no placeholder.',
    'At most four are drawn, in the order given; a fifth and more are ignored.',
    'A press sends the request (onPick). Put it in the field (onDraft) and Not this (onDismiss) are on its menu; ⌫ or Delete on a focused chip is Not this. Without onDismiss there is no such line and no such key.',
    'Resting on a chip whose preview is true, with the pointer or from the keyboard, or opening its menu, calls onPreview(item) at once; leaving the row, or resting on a chip with none, calls onPreview(null). What a preview shows is the consumer’s.',
    'It is the consumer that hides them while the person types, while work goes on and when nobody answers, by passing no items; nextOf already gives nothing unless the last turn is done.',
    'Each chip comes in 200 ms (opacity and 4 px).',
    'A refused chip fades where it stood in 140 ms while the others move up to it; the keyboard goes to the one that stands there now.',
    'Never: a fixed list, canned starts, examples shipped in the package, or a chip that sends something other than its words.',
  ],
  states: [
    { state: 'rest', shows: 'Up to four pills on the well, words in ink 2.' },
    { state: 'hover', shows: 'One step of fill and ink 1 in 140 ms; the tooltip with why after 350 ms; onPreview is told where the chip has a preview.' },
    { state: 'pressed', shows: 'Gives to 0.97 in 90 ms (not under a finger).' },
    { state: 'sent', shows: 'Until the application takes it away: words in ink 3, no hover, and another press asks for nothing.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring inside the pill.' },
    { state: 'empty', shows: 'No items: nothing rendered at all.' },
  ],
  keys: [
    { keys: '← →', does: 'The chip before or after, round the ends (the row is a toolbar with one tab stop).' },
    { keys: 'Home End', does: 'The first chip, the last.' },
    { keys: '↵', does: 'Send it.' },
    { keys: 'Space', does: 'Send it (a focused button keeps its own key).' },
    { keys: '⌫', does: 'Not this, where onDismiss is given (Delete as well).' },
    { keys: '⇧ F10', does: 'Its menu (the Menu key as well).' },
  ],
  pointer: [
    'Press: send. Rest: its why in a tooltip; a preview where the consumer prepared one.',
    'Right click: its menu at the pointer (Send it, Put it in the field, Not this), never the browser’s.',
  ],
  touch: [
    'The same component under the touch scope.',
    '44 px pills, 8 px apart, 15 px words, in one row that scrolls sideways and fades at an end with more behind it; none is cut.',
    'A tap sends; a long press opens its menu as a sheet of lines with why as its first line (no hover).',
  ],
  a11y: {
    role: 'toolbar (one tab stop, arrows between chips) of buttons.',
    name: '`label`, for which messages.chat.writtenBy(name) has the words (“Written for this piece by Ada”), else “Next steps”; each chip its words, why as its description.',
    says: '“Written for this piece by Ada, toolbar. Ease the ending the same way, button.” A new set is not announced when it arrives.',
  },
  tokens: [
    '--pu-well',
    '--pu-well-hover',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-radius-round',
    '--pu-corner-shape',
    '--pu-control-sm',
    '--pu-target',
    '--pu-type',
    '--pu-weight-label',
    '--pu-duration-fast',
    '--pu-duration-open',
    '--pu-duration-press',
    '--pu-press-scale',
    '--pu-focus-ring',
    '--pu-tooltip-delay',
    '--pu-suggestions-gap',
    '--pu-suggestions-pad',
    '--pu-suggestions-fade',
    '--pu-suggestions-before',
    '--pu-suggestions-after',
  ],
  doDont: [
    { do: 'Show only what the answer carried, and nothing when it carried nothing.', dont: 'Fill the row with a fixed list when there is nothing relevant: an empty row of filler teaches people to ignore the row.' },
    { do: 'Word each as a request in the person’s voice, verb first, naming what it acts on.', dont: 'Offer vague chips (“Improve it”, “More options”).' },
    { do: 'Let the row grow upward from the composer.', dont: 'Reserve an empty strip for chips that may come: the field would jump when they do not.' },
  ],
  size: 32295,
};
