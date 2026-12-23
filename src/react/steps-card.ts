'use client';
// StepsCard: something does not work yet, and these few steps are what is missing. They are numbered and said in the
// application's words. Each is done, next or to come, and the next one alone has a button. Once all of them are done the
// card holds `done` in their place: what the person can do now. Of its own it says only which step of how many this is,
// to a person who hears the page.
//
// - The states are the application's and are drawn as given. Of several that are next, the first alone has the button.
// - A press asks once, however it is made. Answered with a promise, the button shows that it is worked on until then.
// - A button that goes with its step hands the keyboard to the next step's button; with none, to the card.
// - What changes is said once: the step that is next now and what stands by it, or that all is done; not the button
//   that the keyboard has just come to, which says its step itself.
import { createElement as h, useEffect, useId, useMemo, useRef, useState, type JSX, type MouseEvent as ReactMouseEvent, type ReactNode, type Ref } from 'react';
import { CheckIcon } from '../icons/icons.ts';
import { announce } from './announce.ts';
import { heed } from './ask-once.ts';
import { Button } from './button.ts';
import { useChatMessages } from './chat-messages.ts';
import { useInPlace } from './in-place.ts';
import { joinRefs } from './parts.ts';
import { guardSecondPress, pressOnce } from './second-press.ts';
import { keysOf } from './talk-model.ts';

export type CardStepState = 'done' | 'next' | 'to-come';

export type CardStep = {
  id: string;
  title: string;
  more?: string;
  state: CardStepState;
  /** The word on its button, which only the next step has. */
  action?: string;
  /** Where the next step has no `action`: what stands in the button's place, such as a code to compare. */
  aside?: ReactNode;
};

export type StepsCardProps = {
  /** What to do, rather than what is wrong: "Turn sharing on", not "Sharing is off". */
  title: string;
  lead?: string;
  /** A small picture over the words; it is made no taller than 72 px. */
  picture?: ReactNode;
  steps: readonly CardStep[];
  /** A press of the next step's button. Answer with a promise, and the button shows that it is worked on until then. */
  onAction?(step: string): void;
  /** Quiet words under the steps. */
  foot?: ReactNode;
  /** What stands in the place of the title and the steps once every step is done. Left out, the steps stay. */
  done?: { title: string; lead?: string };
  /** Its name for a screen reader. Default: its title. */
  label?: string;
  ref?: Ref<HTMLElement>;
};

/** The one step whose action runs: from the press until its promise is answered, and a moment more (the application's
 *  own state may change a moment after its answer). */
function useRunning(): { is(key: string): boolean; run(key: string, act: () => unknown): void } {
  const [now, setNow] = useState<{ key: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return {
    is: (key) => now?.key === key,
    run(key, act) {
      const answer = act();
      if (typeof (answer as PromiseLike<unknown> | null | undefined)?.then !== 'function') return;
      const mine = { key };
      const end = (): void => setNow((was) => (was === mine ? null : was));
      clearTimeout(timer.current);
      setNow(mine);
      heed(answer, end, (ms) => {
        timer.current = setTimeout(end, ms);
      });
    },
  };
}

const sentence = (...words: (string | null | undefined)[]): string => words.filter(Boolean).join('. ');

export function StepsCard(props: StepsCardProps): JSX.Element {
  const { onAction, picture, foot } = props;
  const words = useChatMessages();
  const id = useId();
  const card = useRef<HTMLElement | null>(null);
  const list = useRef<HTMLOListElement | null>(null);
  const ref = useMemo(() => joinRefs(card, props.ref), [props.ref]);
  const running = useRunning();

  const steps = props.steps.filter((step) => step.title || step.more);
  const keys = keysOf(steps);
  const all = steps.length > 0 && steps.every((step) => step.state === 'done');
  const end = all ? props.done : undefined;
  const { title, lead } = end ?? props;
  const at = steps.findIndex((step) => step.state === 'next');
  const next = steps[at];
  const action = onAction && next?.action;
  // What the next step shows beside its words: its button, or what stands in the button's place.
  const shows = next ? `${keys[at]}\n${action ? 'action' : 'aside'}` : '';
  const button = (): HTMLElement | null => card.current?.querySelector<HTMLElement>('.pu-stepscard__action') ?? null;
  const place = useInPlace(list, next ? [shows] : [], () => button() ?? card.current);

  const placeOf = (i: number): string => {
    const { state } = steps[i]!;
    return words.stepOf(i + 1, steps.length, words.stepStates[state] ?? words.stepStates['to-come']);
  };
  const said = useRef({ shows, all });
  useEffect(() => {
    const before = said.current;
    if (before.shows === shows && before.all === all) return;
    said.current = { shows, all };
    const doc = card.current!.ownerDocument;
    const on = doc.activeElement;
    // (The card itself, given the keyboard, is named by its title.)
    if (end) announce(sentence(on === card.current && !props.label ? null : end.title, end.lead), doc);
    else if (all) announce(sentence(`${steps.at(-1)!.title}, ${placeOf(steps.length - 1)}`), doc);
    else if (next && !(action && on === button())) announce(sentence(`${next.title}, ${placeOf(at)}`, card.current!.querySelector('.pu-stepscard__aside')?.textContent), doc);
  }, [shows, all]);

  const press = (event: ReactMouseEvent<HTMLElement>): void => {
    guardSecondPress(event.nativeEvent);
    running.run(shows, () => onAction!(next!.id));
  };
  const step = (one: CardStep, i: number): JSX.Element => {
    const textId = `${id}-${i}`;
    const state = one.state === 'done' || one.state === 'next' ? one.state : 'to-come';
    return h(
      'li',
      { key: keys[i], 'data-key': i === at ? shows : undefined, 'data-state': state, className: 'pu-stepscard__step' },
      h('span', { className: 'pu-stepscard__number', 'aria-hidden': true }, state === 'done' ? h(CheckIcon) : i + 1),
      h(
        'div',
        { id: textId, className: 'pu-stepscard__text' },
        h('span', { className: 'pu-stepscard__name', dir: 'auto' }, one.title),
        h('span', { className: 'pu-stepscard__said' }, `, ${placeOf(i)}`),
        one.more ? h('span', { className: 'pu-stepscard__more', dir: 'auto' }, one.more) : null,
      ),
      i !== at
        ? null
        : action
          ? h(Button, { tone: 'chosen', className: 'pu-stepscard__action', loading: running.is(shows), 'aria-describedby': textId, onKeyDownCapture: pressOnce, onClick: press, children: action })
          : one.aside === undefined || one.aside === null || one.aside === false
            ? null
            : h('div', { className: 'pu-stepscard__aside' }, one.aside),
    );
  };

  return h(
    'section',
    { ref, tabIndex: -1, className: 'pu-stepscard', 'data-done': all || undefined, 'aria-label': props.label ?? title },
    picture === undefined || picture === null ? null : h('div', { className: 'pu-stepscard__picture' }, picture),
    h(
      'div',
      { className: 'pu-stepscard__head' },
      h('span', { className: 'pu-stepscard__title', dir: 'auto' }, title),
      lead ? h('span', { dir: 'auto' }, lead) : null,
    ),
    steps.length && !end ? h('ol', { ...place, ref: list, role: 'list', className: 'pu-stepscard__steps' }, steps.map(step)) : null,
    foot === undefined || foot === null ? null : h('div', { className: 'pu-stepscard__foot', dir: 'auto' }, foot),
  );
}
