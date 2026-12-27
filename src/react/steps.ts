'use client';
// Some work and its steps. While it goes on it is a card: its name, the seconds, a way to stop it, and each step with a
// mark. Afterwards only a line is left, as short as "4 steps", and pressing that brings the steps back.
//
// The steps are drawn as they are given: nothing here advances one. The seconds are written into the page once a
// second, by one timer for every Steps on it (work-clock.ts), so React draws nothing for them. A step that begins is
// said once, politely; the list itself is not live, or a screen reader would read all of it again and again.
import { createElement as h, useEffect, useId, useRef, useState, type JSX, type MouseEvent as ReactMouseEvent, type ReactNode, type Ref } from 'react';
import { CheckIcon, ChevronDownIcon, StopIcon, WarningIcon } from '../icons/icons.ts';
import { announce } from './announce.ts';
import { Button, keepPressKeys } from './button.ts';
import { useChatMessages, type ChatMessages } from './chat-messages.ts';
import { joinRefs, useBrowserLayoutEffect } from './parts.ts';
import { guardSecondPress, pressOnce, quietAsItGoes } from './second-press.ts';
import { Spinner } from './spinner.ts';
import { keysOf } from './talk-model.ts';
import { countSeconds } from './work-clock.ts';

export type WorkStepState = 'done' | 'now' | 'next' | 'failed';
export type WorkStep = { id: string; label: string; state: WorkStepState };

export type StepsProps = {
  steps: readonly WorkStep[];
  /** Default messages.chat.working. */
  title?: string;
  /** The moment it started, as `Date.now()` has it. Left out, no seconds are shown. */
  startedAt?: number;
  /** Set once nothing goes on any more. The card is a line from then on, and the step in hand is marked with this end. */
  over?: 'done' | 'stopped' | 'failed';
  /** Shown after that line, in the consumer's own words: "38 s". */
  took?: string;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?(open: boolean): void;
  onStop?(): void;
  label?: string;
  ref?: Ref<HTMLDivElement>;
};

type Drawn = WorkStepState | 'stopped';

/** What a step is drawn as: the one in hand when the work ended is where it ended. */
const drawnAs = (state: WorkStepState, over: StepsProps['over']): Drawn => (over && state === 'now' ? over : state);

const MARKS: Readonly<Record<Drawn, () => ReactNode>> = {
  done: () => h(CheckIcon, { size: 'sm' }),
  now: () => h(Spinner, { size: 'sm' }),
  next: () => h('span', { className: 'pu-steps__dot', 'data-pu-round': '' }),
  failed: () => h(WarningIcon, { size: 'sm' }),
  stopped: () => h(StopIcon, { size: 'sm' }),
};

/** The steps, each with its mark, its words, and for a reader where it stands and how it is. */
function list(steps: readonly WorkStep[], over: StepsProps['over'], id: string, words: ChatMessages): JSX.Element {
  const keys = keysOf(steps);
  return h(
    'ol',
    { id, className: 'pu-steps__list', role: 'list' },
    steps.map((step, i) => {
      const state = drawnAs(step.state, over);
      return h(
        'li',
        { key: keys[i], className: 'pu-steps__step', 'data-state': state },
        h('span', { className: 'pu-steps__mark', 'aria-hidden': true }, (MARKS[state] ?? MARKS.next)()),
        h('span', { className: 'pu-steps__label', dir: 'auto' }, step.label),
        h('span', { className: 'pu-steps__heard' }, `, ${words.stepOf(i + 1, steps.length, words.stepStates[state] ?? state)}`),
      );
    }),
  );
}

export function Steps(props: StepsProps): JSX.Element {
  const { startedAt, over, took, defaultOpen = false, onOpenChange, onStop, ref } = props;
  const words = useChatMessages();
  const id = useId();
  const root = useRef<HTMLDivElement | null>(null);
  const time = useRef<HTMLSpanElement | null>(null);
  const fold = useRef<HTMLButtonElement | null>(null);
  const [own, setOwn] = useState(defaultOpen);
  const open = props.open ?? own;
  // A step with no words is nothing a person can read.
  const steps = (props.steps ?? []).filter((step) => step.label);
  const count = words.steps(steps.length);
  const title = props.title || words.working;

  // -------------------------------------------------------------------------------------------- the seconds
  const counts = !over && startedAt !== undefined && Number.isFinite(startedAt);
  useBrowserLayoutEffect(() => {
    const el = time.current;
    if (!el || !counts) return;
    return countSeconds(el.ownerDocument, startedAt, (seconds) => {
      el.textContent = words.seconds(seconds);
    });
  }, [counts, startedAt, words]);

  // --------------------------------------------------------------------------------- a step begins: said once
  const begun = useRef<readonly string[]>([]);
  useEffect(() => {
    const now = over ? [] : steps.filter((step) => step.state === 'now');
    const said = now.filter((step) => !begun.current.includes(step.id)).map((step) => step.label);
    begun.current = now.map((step) => step.id);
    if (said.length) announce(said.join(', '), root.current?.ownerDocument);
  });

  // ------------------------------------------------------------------ the keyboard, from Stop to what took its place
  const onStopHad = useRef(false);
  useBrowserLayoutEffect(() => {
    if (over && onStopHad.current) fold.current?.focus({ preventScroll: true });
    onStopHad.current = false;
  }, [over]);

  const toggle = (): void => {
    if (props.open === undefined) setOwn(!open);
    onOpenChange?.(!open);
  };

  return h(
    'div',
    {
      ref: joinRefs<HTMLDivElement | null>(root, ref),
      className: 'pu-steps',
      role: 'group',
      'aria-label': props.label || (over && !props.title ? count : title),
      'data-over': over,
      'data-open': (over && open) || undefined,
    },
    over
      ? [
          steps.length
            ? h(
                'button',
                { key: 'fold', ref: fold, type: 'button', tabIndex: 0, className: 'pu-steps__fold', 'aria-expanded': open, 'aria-controls': open ? `${id}-list` : undefined, onClick: toggle, onKeyDownCapture: pressOnce, onKeyDown: keepPressKeys, onKeyUp: keepPressKeys },
                count,
                h(ChevronDownIcon, { size: 'sm' }),
              )
            : null,
          took ? h('span', { key: 'took', className: 'pu-steps__time' }, took) : null,
        ]
      : h(
          'div',
          { className: 'pu-steps__head' },
          h('span', { className: 'pu-steps__ring', 'aria-hidden': true }, h(Spinner, { size: 'sm' })),
          h('span', { className: 'pu-steps__title', dir: 'auto' }, title),
          // Aria-hidden while it counts, or it would be read each second.
          counts ? h('span', { ref: time, className: 'pu-steps__time', 'aria-hidden': true }) : null,
          onStop
            ? h(Button, {
                // As the work ends by itself, a press on its way to Stop would land on what comes there: Undo this, for one.
                ref: quietAsItGoes,
                tone: 'quiet',
                icon: StopIcon,
                className: 'pu-steps__stop',
                onFocus: () => void (onStopHad.current = true),
                onBlur: () => void (onStopHad.current = false),
                onKeyDownCapture: pressOnce,
                onClick: (event: ReactMouseEvent<HTMLButtonElement>) => {
                  // The box folds as the work ends, and what stands under it comes up to where Stop was.
                  guardSecondPress(event.nativeEvent);
                  onStop();
                },
                children: words.stop,
              })
            : null,
        ),
    steps.length && (!over || open) ? list(steps, over, `${id}-list`, words) : null,
  );
}
