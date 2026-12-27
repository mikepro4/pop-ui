'use client';
// AnswererChip: the name of whoever answers in a chat, and whether they can. A small sign before the name tells that by
// its colour and its shape, and words tell it wherever something is in the way. Given a sheet the chip is a button for
// it; given none it is only read. Connecting, and choosing who, are the application's.
//
// - The name keeps its place through all six states, for every sign is drawn in a box of one size. What follows the name
//   (the detail while it can answer, else the state) gives way first.
// - A change of its state is said once. An answer that ends is not (what was answered is), nor is work that goes on after
//   a moment's pause: that is one answer still.
import {
  createElement as h,
  Fragment,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type FocusEvent,
  type JSX,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { ChevronDownIcon } from '../icons/icons.ts';
import { announce } from './announce.ts';
import { describe, keepPressKeys } from './button.ts';
import { useChatMessages } from './chat-messages.ts';
import { joinRefs, type Side } from './parts.ts';
import { Popover } from './popover.ts';
import { pressOnce } from './second-press.ts';
import { Spinner } from './spinner.ts';
import { Tooltip } from './tooltip.ts';

export type AnswererState = 'connected' | 'working' | 'connecting' | 'not-connected' | 'update' | 'offline';

export type AnswererChipProps = {
  /** Who answers, by name: "Ada". */
  name: string;
  state: AnswererState;
  /** After the name while it is connected or working; in every other state the word for the state stands there. */
  detail?: string;
  /** One sentence for its tooltip. */
  more?: string;
  /** What a press opens: yours, about whoever answers. Left out, the chip takes no press. */
  sheet?: ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?(open: boolean): void;
  /** On which side the sheet and the tooltip stand. Default top. */
  side?: Side;
  ref?: Ref<HTMLElement>;
};

/** A pause in its work shorter than this is within one answer (ms). */
const PAUSE_MS = 3000;

const answers = (state: AnswererState): boolean => state === 'connected' || state === 'working';

/** Says a change of the state, once: not the one it was drawn with, nor what goes on within an answer. */
function useSaid(state: AnswererState, words: string, at: { current: Element | null }): void {
  const was = useRef({ state, rested: Number.NEGATIVE_INFINITY });
  useEffect(() => {
    const before = was.current;
    if (before.state === state) return;
    const now = performance.now();
    was.current = { state, rested: before.state === 'working' ? now : before.rested };
    if (state === 'connected' && before.state === 'working') return;
    if (state === 'working' && before.state === 'connected' && now - before.rested < PAUSE_MS) return;
    announce(words, at.current?.ownerDocument);
  }, [state]);
}

export function AnswererChip(props: AnswererChipProps): JSX.Element {
  const { name, state, sheet, side = 'top' } = props;
  const words = useChatMessages();
  const self = useRef<HTMLElement | null>(null);
  const ref = useMemo(() => joinRefs(self, props.ref), [props.ref]);
  // (A state it does not know has no word: the name stands alone.)
  const word = words.answerer[state] ?? '';
  const detail = answers(state) ? props.detail || undefined : undefined;
  useSaid(state, word && words.answererSaid(name, word), self);
  const face: Face = {
    name,
    state,
    word,
    after: answers(state) ? detail : word || undefined,
    says: word ? words.answererNamed(name, detail, word) : name,
    more: props.more,
    side,
    ref,
  };
  if (sheet === undefined || sheet === null || sheet === false) return h(Chip, { face });
  return h(Popover, {
    label: words.whoAnswers,
    title: words.whoAnswers,
    side,
    align: 'end',
    ...(props.open === undefined ? {} : { open: props.open }),
    ...(props.defaultOpen === undefined ? {} : { defaultOpen: props.defaultOpen }),
    ...(props.onOpenChange ? { onOpenChange: props.onOpenChange } : {}),
    trigger: h(Chip, { face, presses: true }),
    children: sheet,
  });
}

type Face = {
  name: string;
  state: AnswererState;
  word: string;
  /** What stands after the name. */
  after: string | undefined;
  says: string;
  more: string | undefined;
  side: Side;
  ref: Ref<HTMLElement>;
};

type ChipProps = { face: Face; presses?: boolean; ref?: Ref<HTMLElement> } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'name'>;

/** The chip drawn: a button for the Popover, whose own properties it takes, or what says a state. */
function Chip(props: ChipProps): JSX.Element {
  const { face, presses = false, ref: theirs, ...given } = props;
  const { name, state, after } = face;
  const about = describe(useId(), face.more, undefined);
  const ref = useMemo(() => joinRefs<HTMLElement | null>(theirs, face.ref), [theirs, face.ref]);
  // What follows the name does not fit: found as the pointer or the keyboard comes to it.
  const [cut, setCut] = useState(false);
  const look = (event: ReactPointerEvent<HTMLElement> | FocusEvent<HTMLElement>): void => {
    const el = event.currentTarget.querySelector('.pu-answerer__after');
    setCut(Boolean(el && el.scrollWidth > el.clientWidth));
  };
  const own = {
    ref,
    className: 'pu-answerer',
    'data-state': state,
    'aria-label': face.says,
    'aria-describedby': about.describedBy,
    onPointerEnter: look,
  };
  const drawn = h(
    Fragment,
    null,
    h('span', { className: 'pu-answerer__sign', 'aria-hidden': true }, state === 'working' ? h(Spinner, { size: 'sm' }) : null),
    h('bdi', { className: 'pu-answerer__name' }, name),
    after === undefined
      ? null
      : h('span', { className: 'pu-answerer__after' }, h('span', { className: 'pu-answerer__between', 'aria-hidden': true }, '·'), h('bdi', null, after)),
    presses ? h(ChevronDownIcon, { className: 'pu-answerer__opens' }) : null,
  );
  const chip = presses
    ? h('button', { ...given, ...own, type: 'button', tabIndex: 0, onFocus: look, onKeyDownCapture: pressOnce, onKeyDown: keepPressKeys, onKeyUp: keepPressKeys }, drawn)
    : // (Its changes are said by the announcer alone, once: not by the chip as well.)
      h('span', { ...own, role: 'status', 'aria-live': 'off' }, drawn);
  const more = [cut ? after : undefined, face.more].filter((line): line is string => Boolean(line));
  const label = [name, face.word].filter(Boolean).join(' · ');
  return h(
    Fragment,
    null,
    h(Tooltip, { label, ...(more.length ? { more } : {}), kind: 'label', side: face.side, ...(given['aria-expanded'] ? { open: false } : {}), children: chip }),
    about.node,
  );
}
