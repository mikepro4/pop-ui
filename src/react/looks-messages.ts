'use client';
// The words of LookEditor and ShadowList: kept in a module of their own, read only by those parts. A consumer replaces any
// of them through MessagesProvider's `looks`.
import { useMemo } from 'react';
import type { LookState } from '../looks/look-states.ts';
import type { LookPaint, LookShadow } from '../looks/look.ts';
import { useMessages } from './messages-provider.ts';

export type LooksMessages = {
  // --------------------------------------------------------------------------------------------------- ShadowList
  /** Several of one kind are told apart by their number: "Outer 2". */
  numbered: (name: string, number: number) => string;
  /** The choice of a shadow's kind, and its three words, which are its name in the list too. */
  shadowKind: string;
  shadowKinds: Readonly<Record<LookShadow['kind'], string>>;
  /** The name of one that says no kind. */
  shadow: string;
  /** What is done to a shadow, as a commit is called; the first is the button's word too. */
  addShadow: string;
  removeShadow: string;
  duplicateShadow: string;
  hideShadow: string;
  showShadow: string;
  duplicate: string;
  /** The eye's names: of a shadow that is drawn, and of one that is not. */
  hide: (name: string) => string;
  show: (name: string) => string;
  noShadows: string;
  /** Why one is not taken away: it has a value that is not to be changed, for which no reason was given. */
  keptShadow: string;
  /** Why no more can be added. */
  mostShadows: (most: number) => string;
  /** The two numbers of how far it falls, and their letters. */
  offset: string;
  across: string;
  down: string;
  letters: Readonly<Record<'across' | 'down', string>>;
  blur: string;
  spread: string;
  colour: string;
  opacity: string;
  // --------------------------------------------------------------------------------------------------- LookEditor
  look: string;
  /** The words drawn on the look, where none are given. */
  sample: string;
  /** The choice of a state, and its four words. */
  state: string;
  states: Readonly<Record<LookState, string>>;
  /** What the picture shows, to a reader: "Look, pressed". */
  shown: (label: string, state: string) => string;
  /** Under the choice, in a state with no fill of its own: what the plate does by itself. */
  byItself: Readonly<Record<Exclude<LookState, 'rest'>, string>>;
  /** What a commit is called: the group, what was changed, and the state it is of when it is not rest. */
  changed: (group: string, what: string, state: string | null) => string;
  /** What was done to a shadow in a state, which says itself what it is: "Hide a shadow, hover". */
  doneIn: (what: string, state: string) => string;
  /** Beside a group's name, in a state: it has nothing of its own; and it has. */
  asAtRest: string;
  itsOwn: string;
  /** The button that takes away what a state has of its own: "Fill: as at rest". */
  followRest: (group: string) => string;
  groups: Readonly<Record<'fill' | 'border' | 'corners' | 'words' | 'shadows', string>>;
  /** The choice of what a fill or a border is made of. */
  paint: string;
  none: string;
  paints: Readonly<Record<'solid' | 'gradient', string>>;
  gradient: string;
  gradients: Readonly<Record<Exclude<LookPaint['kind'], 'solid'>, string>>;
  angle: string;
  centre: string;
  /** Fills under the one that is edited. */
  under: (count: number) => string;
  line: string;
  lines: Readonly<Record<'solid' | 'dashed', string>>;
  width: string;
  cornerKind: string;
  corners: Readonly<Record<'pill' | 'circle' | 'round', string>>;
  radius: string;
  smooth: string;
  /** In place of the corners' controls, in a state of a look that is a circle. */
  staysCircle: string;
  size: string;
  weight: string;
  tracking: string;
  caps: string;
  room: string;
  /** Under the words' colour, in a state. */
  sameWords: string;
};

export const LOOKS_MESSAGES: LooksMessages = {
  numbered: (name, number) => `${name} ${number}`,
  shadowKind: 'Kind',
  shadowKinds: { drop: 'Outer', inner: 'Inner', glow: 'Glow' },
  shadow: 'Shadow',
  addShadow: 'Add a shadow',
  removeShadow: 'Remove a shadow',
  duplicateShadow: 'Duplicate a shadow',
  hideShadow: 'Hide a shadow',
  showShadow: 'Show a shadow',
  duplicate: 'Duplicate',
  hide: (name) => `Hide ${name}`,
  show: (name) => `Show ${name}`,
  noShadows: 'No shadows',
  keptShadow: 'It has a value that is not to be changed',
  mostShadows: (most) => `${most} at most`,
  offset: 'Offset',
  across: 'Offset across',
  down: 'Offset down',
  letters: { across: 'X', down: 'Y' },
  blur: 'Blur',
  spread: 'Spread',
  colour: 'Colour',
  opacity: 'Opacity',
  look: 'Look',
  sample: 'Button',
  state: 'State',
  states: { rest: 'At rest', hover: 'Hover', press: 'Pressed', off: 'Off' },
  shown: (label, state) => `${label}, ${state.toLowerCase()}`,
  byItself: {
    hover: 'It lifts by itself until it has a fill of its own',
    press: 'It deepens by itself until it has a fill of its own',
    off: 'It dims by itself until it has a fill of its own',
  },
  changed: (group, what, state) => [group, ...(what === group ? [] : [what.toLowerCase()]), ...(state === null ? [] : [state.toLowerCase()])].join(', '),
  doneIn: (what, state) => `${what}, ${state.toLowerCase()}`,
  asAtRest: 'As at rest',
  itsOwn: 'Its own',
  followRest: (group) => `${group}: as at rest`,
  groups: { fill: 'Fill', border: 'Border', corners: 'Corners', words: 'Words', shadows: 'Shadows' },
  paint: 'Paint',
  none: 'None',
  paints: { solid: 'Colour', gradient: 'Gradient' },
  gradient: 'Shape',
  gradients: { linear: 'Linear', radial: 'Radial', conic: 'Conic' },
  angle: 'Angle',
  centre: 'Centre',
  under: (count) => (count === 1 ? '1 more fill under it' : `${count} more fills under it`),
  line: 'Line',
  lines: { solid: 'Line', dashed: 'Dashes' },
  width: 'Width',
  cornerKind: 'Corners',
  corners: { pill: 'Pill', circle: 'Circle', round: 'Round' },
  radius: 'Radius',
  smooth: 'Smooth',
  staysCircle: 'A circle in every state',
  size: 'Size',
  weight: 'Weight',
  tracking: 'Tracking',
  caps: 'Capitals',
  room: 'Room',
  sameWords: 'Size, weight and room are as at rest in every state',
};

/** The words in force where a part is drawn: POP UI's, with the consumer's `looks` over them. */
export function useLooksMessages(): LooksMessages {
  const given = useMessages().looks;
  return useMemo(() => (given ? { ...LOOKS_MESSAGES, ...given } : LOOKS_MESSAGES), [given]);
}
