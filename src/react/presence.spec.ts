import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Presence',
  family: 'canvas',
  release: '0.3',
  entry: '/draft',
  exports: [
    'Presence',
    'PresenceProps',
    'Person',
    'personColours',
    'PRESENCE_MESSAGES',
    'PresenceMessages',
  ],
  purpose: 'Who else is here, for the bar over a picture: a disc for each person in their colour, with the first letters of the name or their picture, the rest counted, and a list of everybody with what each is at. The people are given as a list: how your page hears of them is its own affair, and POP UI knows of no network.',
  anatomy: [
    { part: 'Disc', measure: '24 × 24 px (28 in a comfortable scope and under a finger), a true circle in the person’s colour; the first letters of the first and the last word, weight 600, at 42% of the disc, white, or black on a colour too light for white', note: 'A picture fills it, in a ring of 2 px of the colour. The letters lie under it until it is there, and where it never comes' },
    { part: 'Apart', measure: 'With `onPick` at a desk: 4 px from one to the next, each a button' },
    { part: 'Together', measure: 'Without it, and under a finger: 6 px over one another, each cut 2 px round the one after it, whatever lies behind; the whole is one button, 44 px high under a finger', note: 'A disc has the first letter alone there: the second would lie under the next' },
    { part: 'The rest', measure: 'Past `most` (5) the last disc is of the fill and counts those it stands for (“+3”), in figures of one width' },
    { part: 'Ring', measure: 'Round whom the page follows: 1.5 px of their colour, 1 px from the disc; where the discs lie together inside it, 1.5 px from its edge' },
    { part: 'List', measure: 'A Popover of 184 to 280 px, a sheet under a finger: a line of 40 px (44) for each, whether they are at something or not, with the disc, the name, what they are at in the small size under it, and a tick on whom the page follows' },
  ],
  api: `import type { JSX, Ref } from 'react';

export function Presence(props: PresenceProps): JSX.Element | null;

export type PresenceProps = {
  /** In the order they are to stand in: mostly the order they came in. Nobody: nothing is drawn. */
  people: readonly Person[];
  /** Whoever looks at this page, by their id: said so after the name, never picked and never announced. */
  you?: string;
  /** How many discs at the most, the one that counts the rest among them. Default 5. */
  most?: number;
  /** Somebody was picked, by their disc or in the list: go to where they are, or follow them. */
  onPick?(id: string): void;
  /** Whom this page follows: a ring round their disc. */
  following?: string | null;
  /** What they are called together. Default "Here now". */
  label?: string;
  className?: string;
  ref?: Ref<HTMLDivElement>;
};

export type Person = {
  /** Lasting, and the same on every screen. */
  id: string;
  name: string;
  /** Any colour of CSS. Give it where every screen has to agree on it. Left out: one of \`--pu-person-1\` to \`-7\`. */
  colour?: string;
  /** The address of a picture of them. Left out, or not to be had: the first letters of the name. */
  picture?: string;
  /** Here, and with another page or another thing before them. */
  away?: boolean;
  /** What they are at, in a few words: "In the timeline". */
  doing?: string;
};

/** The colour of each, by their id, as CSS takes it. */
export function personColours(people: readonly Person[]): ReadonlyMap<string, string>;

export const PRESENCE_MESSAGES: PresenceMessages;

export type PresenceMessages = {
  /** The name of the discs, and of the list they open: "Here now". */
  here: string;
  /** The same with how many they are: "Here now, 4 people". */
  hereNow: (count: number) => string;
  /** Whoever looks at the page: "Ana (you)". */
  you: (name: string) => string;
  /** On the disc of those that have none of their own, and its name: "+3", "3 more". */
  more: (count: number) => string;
  others: (count: number) => string;
  /** Here, and with something else before them; no longer here, in a list that is open. */
  away: string;
  gone: string;
  /** Whom this page follows, said after the name. */
  followed: string;
  /** Said once somebody has come or gone; several within a second are said together. */
  came: (names: readonly string[]) => string;
  left: (names: readonly string[]) => string;
};`,
  contract: [
    '`people` is who is here now, in the order they are to stand in: mostly the order they came in. A new list with the same people draws nothing else. Nobody: nothing is drawn.',
    'A person who gives no `colour` has one of the seven, --pu-person-1 to -7, begun at by their id; two people here have two colours as long as there are enough. Whoever has a colour keeps it, in every part and while the page is open, whoever comes and goes. Where every screen has to agree on it, give `colour`. `personColours` is the same answer for what you draw yourself.',
    'onPick(id): once a press, by the disc or in the list, which closes. Never for `you`, and never for somebody who has left. What it does is yours: bring the view to them, or follow them and say so by `following`.',
    'Without `onPick`, and under a finger, the discs are one button that opens the list. With it the list opens from “+3” alone.',
    'Under a hand nobody moves. While a pointer is on the discs, the keyboard among them, or the list open, who has left stays, dim, and who comes waits; the list has them at once, at its end.',
    'Who comes grows out of the row, who goes fades in it, and those between go to their new places in --pu-duration-open.',
    'Give the parts of presence on one page the same list of people.',
    'Never: a green dot for being here (the disc says it); an order by who was active last, which moves the discs under the eyes; a colour with no name to it.',
  ],
  states: [
    { state: 'rest', shows: 'The discs, and “+3” for those past `most`.' },
    { state: 'hover', shows: 'A disc that can be picked: an even ring of 2 px of the fill; its tooltip has the name, and what they are at.' },
    { state: 'focus', shows: 'An even accent ring round the disc.' },
    { state: 'following', shows: 'A ring in their own colour, and the tick in the list.' },
    { state: 'away', shows: 'A person with `away`: their colour is a line of 1.5 px round the disc and no longer its ground, the letters in ink 3, a picture grey; “Away” where they say nothing else.' },
    { state: 'left', shows: 'While a hand holds the row still: as one who is away, with “Has left”.' },
    { state: 'empty', shows: 'Nothing is drawn, and no room is kept.' },
  ],
  keys: [
    { keys: '⇥', does: 'To the next disc that can be picked, then to “+3”.' },
    { keys: '↵', does: 'Picks them, or opens the list.' },
    { keys: 'Space', does: 'The same.' },
    { keys: 'Esc', does: 'Closes the list; the keyboard is back on what opened it.' },
  ],
  pointer: [
    'Rest on a disc: the name, and what they are at. Press it: onPick.',
    'Press “+3”, or the whole row where nobody can be picked: the list.',
  ],
  touch: [
    'One button 44 px high for all of them, since discs of 28 px are too small to hit one by one; it opens the list as a sheet, with lines of 44 px.',
  ],
  a11y: {
    role: 'With `onPick` at a desk a group of buttons, `aria-pressed` on whom the page follows once `following` is given; elsewhere one button that opens a list.',
    name: '“Here now, 4 people”; a disc by the person’s name with what they are at: “Ben Okafor, In the timeline”.',
    says: 'Who has come and who has left, politely, a second later and together: “Ana Reyes is here.”, “Ben Okafor and Elif Kaya have left.” One who is back within that second is not told of, nor are those who are here at first, nor `you`.',
    notes: [
      'The letters and the picture are unheard: the name is said once.',
      'With less motion asked for they stand in their new places at once.',
      'The colours stay where forced colours are asked for: they are the same on the pointers and the lines of what each has chosen.',
    ],
  },
  tokens: [
    '--pu-person-1',
    '--pu-person-2',
    '--pu-person-3',
    '--pu-person-4',
    '--pu-person-5',
    '--pu-person-6',
    '--pu-person-7',
    '--pu-person',
    '--pu-on-person',
    '--pu-presence-disc',
    '--pu-fill-2',
    '--pu-fill-3',
    '--pu-ink-1',
    '--pu-ink-3',
    '--pu-accent',
    '--pu-duration-open',
  ],
  doDont: [
    { do: 'Say what each is at, in a few words (`doing`): “In the timeline”.', dont: 'Leave a row of colours that says no more than how many there are.' },
    { do: 'Keep the order people came in.', dont: 'Sort them anew whenever somebody moves.' },
  ],
  size: 35477,
};
