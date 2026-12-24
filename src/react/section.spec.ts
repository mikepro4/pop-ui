import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Section',
  family: 'shell',
  release: '0.1',
  entry: '/react',
  exports: [
    'Section',
    'SectionProps',
  ],
  purpose: 'A titled group of rows in a panel whose head folds it, and which says its values when folded (“0.64 s · 12 px”), so a folded panel stays useful. ⌥ with a click on a head folds or opens every section of its Section.Group.',
  anatomy: [
    { part: 'Section', measure: '4 px top and bottom, 8 px sides; a straight hairline between two sections' },
    { part: 'Head', measure: '28 px tall (touch 44); the toggle fills it but the actions, 4 px in at its end, 6 px between its parts' },
    { part: 'Chevron', measure: '12 px in ink 3 (ink 2 with the pointer on the toggle), 2 px into the margin before the title; always shown; turns 90° when open in 200 ms', note: 'It stays where it is under the pointer' },
    { part: 'Title', measure: '12 px weight 600 (touch 15)' },
    { part: 'Count', measure: '11 px weight 500 in ink 3, tabular' },
    { part: 'Hint', measure: '11 px in ink 3 at the head’s end, only when folded, cut with an ellipsis' },
    { part: 'Actions', measure: 'Icon buttons of 24 px, 2 px apart, at 55% opacity, full on the section’s hover or with focus among them (touch: full, 44 px, 8 px apart)' },
    { part: 'Rows', measure: '4 px apart, besides what a row has of its own; 2 px above, 8 px below' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';
// MenuEntry: see Menu.
// RenderProp: see Value.

export const Section: ((props: SectionProps) => JSX.Element) & {
  Group: (props: {
    children: ReactNode;
  }) => JSX.Element;
};

export type SectionProps = {
  /** Sentence case: "Colour balance". */
  title: string;
  count?: ReactNode;
  /** What it says folded: its values in short. */
  hint?: string;
  actions?: ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?(open: boolean): void;
  /** Remembers on this device whether it was left open, under this name. */
  storageKey?: string;
  /** The heading level. Default 3. */
  level?: 2 | 3 | 4;
  /** It does not fold; its title in the disabled ink. */
  disabled?: boolean;
  /** Rows still coming: the head stays, the rows are quiet bars. */
  loading?: boolean;
  menu?: readonly MenuEntry[] | false;
  className?: string;
  children: ReactNode;
  ref?: Ref<HTMLElement>;
  render?: RenderProp<{
    open: boolean;
  }>;
};`,
  example: `function Groups() {
  const [glow, setGlow] = useState(20);
  const [shadow, setShadow] = useState(0);
  return (
    <Section.Group>
      <Section title="Glow" hint={glow + ' px'}>
        <ValueRow label="Spread" unit="px" value={glow} min={0} max={100} step={1} resetValue={20} onInput={setGlow} onCommit={(c) => setGlow(c.value)} />
      </Section>
      <Section title="Shadow" hint={shadow ? shadow + ' px' : 'Off'} defaultOpen={false}>
        <ValueRow label="Drop" unit="px" value={shadow} min={0} max={100} step={1} resetValue={0} onInput={setShadow} onCommit={(c) => setShadow(c.value)} />
      </Section>
    </Section.Group>
  );
}`,
  contract: [
    'The whole head (but its actions) is the toggle. A press folds or opens; ⌥ with a click folds or opens every section of its Section.Group to match (alone, just this one).',
    'Controlled by open and onOpenChange, or uncontrolled by defaultOpen; storageKey remembers a person’s choice on this device (localStorage) and, uncontrolled, applies it after the first paint so the server’s markup and the first client render agree.',
    'Folding animates only after a person has pressed a head, never while a page restores itself; the body is inert when folded.',
    'Folded, the hint says the values in short; its words are yours.',
    'The chevron stands before the title and is always shown: it turns a quarter as the section opens and does not come and go with the pointer. Never: a chevron at the END of a head (there it reads as a menu); a hint shown while open; actions that fold the section when pressed.',
  ],
  states: [
    { state: 'rest', shows: 'Open: the chevron (turned down, ink 3), the title and the count, the actions at 55%. Folded: the chevron (pointing right), the title, the count, the hint and the actions.' },
    { state: 'hover', shows: 'The chevron takes ink 2 with the pointer on the toggle, and the actions come to full with it anywhere on the section, both in 140 ms; nothing appears or disappears.' },
    { state: 'pressed', shows: 'The toggle at the fill 2; nothing scales.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring inside the toggle’s edge.' },
    { state: 'disabled', shows: 'The title in the disabled ink; it does not fold.' },
    { state: 'loading', shows: 'The head stays; two quiet rows of a value row’s height in the rows’ place, and the section is aria-busy.' },
  ],
  keys: [
    { keys: '↵', does: 'Fold or open (the toggle is a button).' },
    { keys: 'Space', does: 'Fold or open (a focused button keeps its own key).' },
    { keys: '⌥ Click', does: 'On a head: fold or open every section of the group (⌥ with ↵ or Space too).' },
    { keys: '⇧ F10', does: 'With focus on the head’s toggle: the section’s `menu`.' },
  ],
  pointer: [
    'Press the head: fold or open; ⌥ with the press: all of the group.',
    'Right click on the head: the section’s `menu`; without one, what is round it answers (its panel’s menu, else the browser’s).',
    'Rest on the hint: its full text in a tooltip when it is cut.',
  ],
  touch: [
    'The same component at touch sizes: a 44 px head, the chevron always shown, the actions at full and 44 px, 8 px apart.',
    'A long press (450 ms) on the head, but not on its actions: its `menu`.',
  ],
  a11y: {
    role: 'A heading of `level` (default 3) holding a button with aria-expanded and aria-controls (the APG Disclosure pattern).',
    name: 'The title (the count and the hint in the button’s text after it).',
    says: 'The button “Glow 2 0.64 s” with aria-expanded false when folded, “Glow 2” with aria-expanded true when open.',
    notes: [
      'The body is inert while folded.',
      'Reduced motion: it folds at once.',
    ],
  },
  tokens: [
    '--pu-section-head',
    '--pu-type-title',
    '--pu-type-sm',
    '--pu-ink-1',
    '--pu-ink-3',
    '--pu-line',
    '--pu-hairline',
    '--pu-duration-open',
    '--pu-ease-out',
    '--pu-icon-sm',
    '--pu-focus-ring',
  ],
  doDont: [
    { do: 'Say the values in the folded head, so a folded panel stays useful.', dont: 'Fold a section to a bare title.' },
    { do: 'Draw the chevron in the margin before the title, always, in the third ink.', dont: 'Show it only under the pointer (the head changes as the pointer passes), or put it at the end of the head, where it reads as a menu.' },
  ],
  size: 28871,
};
