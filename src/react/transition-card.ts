'use client';
// What is opened from a transition: its card (which kind it is, how long it lasts, how it eases, and a way to see it
// play), or the whole library of easings for it. Each control changes the one transition as a gesture of its own; a rest
// on a kind or on an easing only tries it on. Under a finger both are sheets.
import { createElement as h, useRef, useState, type JSX } from 'react';
import { PlayIcon } from '../icons/icons.ts';
import { PRESETS } from '../time/presets.ts';
import type { Ease } from '../time/types.ts';
import { Button } from './button.ts';
import { EaseLibrary, offered, openAll, type EaseChoices, type EaseLibraryProps } from './ease-library.ts';
import { EaseRow } from './ease-row.ts';
import { easeTitle } from './ease-words.ts';
import type { Anchor } from './parts.ts';
import { Popover } from './popover.ts';
import { Select, type SelectEntry } from './select.ts';
import type { JoinKind } from './transition-chip.ts';
import { kindsInGroups } from './transition-lines.ts';
import type { TransitionsMessages } from './transitions-messages.ts';
import type { ValueEvents } from './types.ts';
import { useEaseWords } from './use-ease-words.ts';
import { ValueRow } from './value-row.ts';

export type TransitionCardProps = {
  /** Which easings it may have: the application's own among them, and none that it does not allow. */
  easings: EaseChoices;
  what: 'card' | 'library';
  anchor: Anchor;
  touch: boolean;
  /** What it is called: its kind, or a cut. */
  name: string;
  /** Its kind's id; null on a plain cut. */
  kind: string | null;
  kinds: readonly JoinKind[];
  frames: number;
  most: number;
  ease: Ease;
  fps: number;
  words: TransitionsMessages;
  onFrames: ValueEvents<number>;
  onEase: ValueEvents<Ease>;
  onKind: ValueEvents<string | null>;
  /** An easing tried on; null puts back what was. Then one kept: `false` when it was not taken. */
  onWear(ease: Ease | null): void;
  onKeep(ease: Ease): unknown;
  /** The easings starred and the last ones kept: the same in the card and in the library, and from one cut to the next. */
  shelves: Pick<EaseLibraryProps, 'starred' | 'onStarred' | 'recent'>;
  /** Your own picker of kinds. */
  onChooseKind: (() => void) | undefined;
  onPlay: (() => void) | undefined;
  /** `outside`: by a press beside it. */
  onClose(outside: boolean): void;
};

/** The easings a transition is most often given: they lead the strip, before the starred and the last ones kept. */
const USUAL: readonly Ease[] = ['linear', 'in', 'out', 'in-out'];

/** The kinds as lines of a list, a group's under its name. */
const kindLines = (kinds: readonly JoinKind[]): SelectEntry[] =>
  kindsInGroups(kinds).flatMap(({ name, kinds: some }): SelectEntry[] => [...(name === undefined ? [] : [{ type: 'label' as const, label: name }]), ...some.map((kind) => ({ value: kind.id, label: kind.name, ...(kind.icon ? { icon: kind.icon } : {}) }))]);

export function TransitionCard(props: TransitionCardProps): JSX.Element {
  const { what, name, frames, most, ease, words, easings } = props;
  const easeWords = useEaseWords();
  const body = useRef<HTMLDivElement | null>(null);
  /** How long it was as this opened, which Reset goes back to. */
  const [first] = useState(frames);
  const picks = { value: ease, onPreview: props.onWear, onPick: props.onKeep as (ease: Ease) => void, ...props.shelves, ...offered(easings) };
  const usual = USUAL.filter((one) => easings.allows?.(one) !== false).map((one) => ({ id: one, ease: one, name: easeTitle(one, easeWords, PRESETS, easings.own) }));
  const children =
    what === 'library'
      ? h(EaseLibrary, { ...picks, layout: props.touch ? 'sheet' : 'dock', label: easeWords.easings })
      : [
          props.onChooseKind
            ? h(Button, { key: 'kind', wide: true, onClick: props.onChooseKind, children: words.chooseKind })
            : props.kinds.length
              ? h(Select, { key: 'kind', label: words.kind, value: props.kind, options: kindLines(props.kinds), placeholder: words.cut, ...props.onKind })
              : null,
          h(ValueRow, {
            key: 'length',
            label: words.length,
            value: frames,
            resetValue: first,
            min: 0,
            max: most,
            step: 1,
            unit: words.framesShort,
            units: { s: props.fps },
            menu: false,
            ...props.onFrames,
          }),
          h('div', { key: 'ease', className: 'pu-transitions__ease' }, h(EaseRow, { ...easings, ease, onOpenLibrary: () => void openAll(body.current), ...props.onEase }), h(EaseLibrary, { ...picks, layout: 'strip', first: usual, label: easeWords.easings })),
          props.onPlay ? h(Button, { key: 'play', icon: PlayIcon, wide: true, onClick: props.onPlay, children: words.playShort }) : null,
        ];
  return h(Popover, {
    label: [name, what === 'library' ? easeWords.everyEasing : frames ? words.frames(frames) : ''].filter(Boolean).join(', '),
    // With the kinds in a list of its own the first line of the card names it: its title says what the card is of.
    title: what === 'card' && !props.onChooseKind && props.kinds.length ? words.kind : name,
    open: true,
    anchor: props.anchor,
    side: 'top',
    align: 'center',
    onOpenChange: (open, how) => !open && props.onClose(how === 'outside'),
    children: h('div', { ref: body, className: 'pu-transitions__card', 'data-what': what }, children),
  });
}
