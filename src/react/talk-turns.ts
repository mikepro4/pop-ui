'use client';
// One turn of a talk, by its kind. What the person said, an answer and a question have a view each in this file. Work,
// a choice and jobs are parts in their own right (Steps, ChoiceTurn, JobRows), and the turn is handed over to them.
//
// A turn whose object is the same is not drawn again, however many words arrive in another. So a turn is handed nothing
// that changes with each drawing of the talk: whose handlers it calls, and how the consumer draws a text, it reads from
// the talk as it was last given, when it needs them.
import {
  cloneElement,
  createElement as h,
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FunctionComponent,
  type JSX,
  type MouseEvent as ReactMouseEvent,
  type ReactElement,
  type ReactNode,
  type SyntheticEvent,
} from 'react';
import { CheckIcon, CopyIcon, RedoIcon, StopIcon, UndoIcon, WarningIcon } from '../icons/icons.ts';
import { announce } from './announce.ts';
import { Button, keepPressKeys } from './button.ts';
import type { ChatMessages } from './chat-messages.ts';
import { ChoiceTurn } from './choice-turn.ts';
import type { Follower } from './follow-end.ts';
import { IconButton } from './icon-button.ts';
import { JobRows } from './job-rows.ts';
import type { MenuEntry } from './menu-lines.ts';
import type { IconLike } from './parts.ts';
import type { RestOption } from './rest-options.ts';
import { guardSecondPress, pressOnce } from './second-press.ts';
import { Steps } from './steps.ts';
import { LongText } from './talk-fold.ts';
import { keysOf, type Attachment, type ChangeLine, type TalkHandlers, type Turn, type TurnOf } from './talk-model.ts';
import { PlainText } from './talk-text.ts';
import { Tooltip } from './tooltip.ts';

/** What a turn asks the consumer for, besides its handlers. */
export type TalkWays = TalkHandlers & {
  renderText?(text: string, turn: string): ReactNode;
  menu?(turn: Turn): readonly MenuEntry[] | false;
};
/** Which of them are given: a control with nothing to call is not drawn. */
export type Given = ReadonlySet<keyof TalkWays>;

/** What the turns share: one object for as long as the talk lives, read when it is needed. */
export type TalkShared = {
  ways: TalkWays;
  follower: Follower | null;
  /** Each measures its long text again. */
  measures: Set<() => void>;
};

type ViewProps<T extends Turn = Turn> = { turn: T; words: ChatMessages; given: Given; lines: number; talk: TalkShared };

// ------------------------------------------------------------------------------------------------ what a turn is

/** Whether a text holds a word. */
const says = (text: string | undefined): boolean => Boolean(text?.trim());

/** The changes an answer tells of, once it has ended. (Under words that still arrive they would move with each line.) */
export const changesOf = (turn: TurnOf<'answer'>): readonly ChangeLine[] => (turn.state === 'arriving' ? [] : (turn.changes ?? []).filter((change) => change.label));

/** Whether there is anything of it to draw: a kind this version does not know is left out, and so is an empty turn. */
export function isDrawn(turn: Turn | null | undefined): turn is Turn {
  switch (turn?.kind) {
    case 'said':
      return says(turn.text) || Boolean(turn.attachments?.length);
    case 'answer':
      return says(turn.text) || Boolean(turn.state !== 'done' || turn.undoable || turn.undone || changesOf(turn).length || turn.steps?.length);
    case 'question':
      return says(turn.text) || turn.replies.some(Boolean);
    case 'choices':
      return says(turn.text) || Boolean(turn.note || turn.options.length);
    case 'jobs':
      return says(turn.text) || turn.jobs.length > 0;
    case 'steps':
    case 'custom':
      return true;
    default:
      return false;
  }
}

/** A turn's name, as a screen reader hears it before what is in it. */
export function nameOfTurn(turn: Turn, words: ChatMessages): string {
  switch (turn.kind) {
    case 'said':
      return words.you;
    case 'steps':
      return turn.title || words.working;
    case 'custom':
      return turn.label;
    default:
      return turn.kind === 'answer' && turn.state === 'arriving' ? words.answering(turn.by) : words.said(turn.by);
  }
}

function stateOf(turn: Turn): string {
  switch (turn.kind) {
    case 'answer':
      return turn.state;
    case 'steps':
      return 'working';
    case 'question':
      return turn.answered === undefined ? 'asked' : 'answered';
    case 'choices':
      return turn.kept ? 'kept' : 'done';
    default:
      return 'done';
  }
}

// ------------------------------------------------------------------------------------------------------- pieces

/** A text of the answerer's, the consumer's way or as it was written. Drawn again only when the words are others. */
function useText({ turn: { id }, given, talk }: Pick<ViewProps, 'turn' | 'given' | 'talk'>, text: string): ReactNode {
  return useMemo(() => (says(text) ? (given.has('renderText') ? talk.ways.renderText?.(text, id) : h(PlainText, { text })) : null), [text, id, given, talk]);
}

/** A line that says itself whole in a tooltip where its words are cut: found as the pointer or the keyboard comes to it. */
function MayBeCut({ label, at, children }: { label: string; at: string; children: ReactElement }): JSX.Element {
  const [cut, setCut] = useState(false);
  const look = (event: SyntheticEvent<HTMLElement>): void => {
    const words = event.currentTarget.querySelector(at);
    setCut(Boolean(words && words.scrollWidth > words.clientWidth));
  };
  return h(Tooltip, { label, kind: 'label', ...(cut ? {} : { open: false }), children: cloneElement(children, { onPointerEnter: look, onFocus: look } as Record<string, unknown>) });
}

/** A button of a turn's: one press of a double press, and one of a key held down. */
function act(label: string, run: () => void, look: { icon?: IconLike; tone?: 'quiet' } = {}): JSX.Element {
  return h(Button, {
    ...look,
    onKeyDownCapture: pressOnce,
    onClick: (event: ReactMouseEvent<HTMLButtonElement>) => {
      guardSecondPress(event.nativeEvent);
      run();
    },
    children: label,
  });
}

/** How long Copy says how it went (ms). What went wrong takes longer to read than a tick. */
const TICK = 1400;
const REFUSED = 4000;

/**
 * Puts words on the clipboard and says how that went, once the browser has said so. Where it keeps its clipboard to
 * itself, the words are left selected, so that the person's own keys take them.
 */
export async function copyWords(turn: HTMLElement, id: string, text: string, words: ChatMessages, talk: TalkShared): Promise<boolean> {
  const doc = turn.ownerDocument;
  let worked = true;
  try {
    await doc.defaultView!.navigator.clipboard.writeText(text);
  } catch {
    worked = false;
  }
  announce(worked ? words.copied : words.copyFailed, doc);
  if (worked) talk.ways.onCopy?.(id, text);
  else if (doc.getSelection()?.isCollapsed) {
    const drawn = turn.querySelector('.pu-talk__text, .pu-talk__said');
    if (drawn) doc.getSelection()?.selectAllChildren(drawn);
  }
  return worked;
}

function CopyButton({ turn, words, talk }: { turn: TurnOf<'answer'>; words: ChatMessages; talk: TalkShared }): JSX.Element {
  const [went, setWent] = useState<boolean | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async (button: HTMLElement): Promise<void> => {
    const worked = await copyWords(button.closest<HTMLElement>('.pu-talk__turn')!, turn.id, turn.text, words, talk);
    if (!button.isConnected) return;
    setWent(worked);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setWent(null), worked ? TICK : REFUSED);
  };
  return h(IconButton, {
    icon: went === null ? CopyIcon : went ? CheckIcon : WarningIcon,
    label: went === null ? words.copy : went ? words.copied : words.copyFailed,
    className: 'pu-talk__copy',
    'data-went': went === null ? undefined : went ? 'copied' : 'refused',
    onKeyDownCapture: pressOnce,
    onClick: (event: ReactMouseEvent<HTMLButtonElement>) => void copy(event.currentTarget),
  } as Parameters<typeof IconButton>[0]);
}

// ----------------------------------------------------------------------------------------------------- the kinds

function Said({ turn, words, given, talk }: ViewProps<TurnOf<'said'>>): JSX.Element[] {
  const things = turn.attachments ?? [];
  const keys = keysOf(things);
  const thing = (one: Attachment, i: number): JSX.Element =>
    h(MayBeCut, {
      key: keys[i]!,
      label: one.label,
      at: '.pu-talk__name',
      children: h(
        'li',
        { className: 'pu-talk__thing' },
        one.thumb ? h('span', { className: 'pu-talk__thumb', 'aria-hidden': true }, one.thumb) : one.icon ? h('span', { className: 'pu-talk__icon', 'aria-hidden': true }, one.icon) : null,
        h('span', { className: 'pu-talk__name', dir: 'auto' }, one.label),
      ),
    });
  return [
    things.length ? h('ul', { key: 'went', className: 'pu-talk__went', role: 'list', 'aria-label': words.attached }, things.map(thing)) : null,
    says(turn.text) ? h('div', { key: 'said', className: 'pu-talk__said' }, h(PlainText, { text: turn.text })) : null,
    given.has('onBackTo') ? h('div', { key: 'back', className: 'pu-talk__back' }, act(words.backToHere, () => talk.ways.onBackTo?.(turn.id), { icon: UndoIcon })) : null,
  ].filter((part) => part !== null);
}

function Answer(props: ViewProps<TurnOf<'answer'>>): JSX.Element[] {
  const { turn, words, given, lines, talk } = props;
  const { id, state, undone = false } = turn;
  const text = useText(props, turn.text);
  const ended = state !== 'arriving';
  const [open, setOpen] = useState(false);

  const changes = changesOf(turn);
  const keys = keysOf(changes);
  const change = (one: ChangeLine, i: number): JSX.Element => {
    const inside = [
      h('span', { key: 'tick', className: 'pu-talk__tick', 'aria-hidden': true }, h(undone ? UndoIcon : CheckIcon, { size: 'sm' })),
      h('span', { key: 'what', className: 'pu-talk__what', dir: 'auto' }, one.label),
      one.where ? h('span', { key: 'where', className: 'pu-talk__where', dir: 'auto' }, one.where) : null,
    ];
    return h(
      'li',
      { key: keys[i]! },
      h(MayBeCut, {
        label: one.label,
        at: '.pu-talk__what',
        children: given.has('onGoTo')
          ? h(
              'button',
              {
                type: 'button',
                className: 'pu-talk__change',
                'aria-label': words.goTo([one.label, one.where].filter(Boolean).join(', ')),
                onClick: () => talk.ways.onGoTo?.(id, one),
                onKeyDownCapture: pressOnce,
                onKeyDown: keepPressKeys,
                onKeyUp: keepPressKeys,
              },
              inside,
            )
          : h('div', { className: 'pu-talk__change' }, inside),
      }),
    );
  };

  // An answer is undone as a whole, however much it changed. The same button then puts it back.
  const undo = (label: string, tone?: 'quiet'): JSX.Element | null => {
    const quiet = tone ? { tone } : {};
    if (undone) return given.has('onRedo') ? act(words.redoThis, () => talk.ways.onRedo?.(id), { icon: RedoIcon, ...quiet }) : null;
    return turn.undoable && given.has('onUndo') ? act(label, () => talk.ways.onUndo?.(id), { icon: UndoIcon, ...quiet }) : null;
  };
  const undoable = state === 'done' && (turn.undoable || undone);
  const count = undone ? words.takenBack : changes.length ? words.changes(changes.length) : '';
  /** The way on from an answer that did not finish. */
  const on =
    state === 'failed' && given.has('onRetry')
      ? act(words.tryAgain, () => talk.ways.onRetry?.(id))
      : state === 'stopped' && given.has('onGoOn')
        ? act(words.goOn, () => talk.ways.onGoOn?.(id))
        : null;
  const steps = turn.steps ?? [];

  return [
    h(LongText, { key: 'text', arriving: !ended, lines, words, talk, children: text }),
    changes.length ? h('ul', { key: 'changes', className: 'pu-talk__changes', role: 'list', 'data-undone': undone || undefined }, changes.map(change)) : null,
    undoable && (count || undo(words.undoThis)) ? h('div', { key: 'undo', className: 'pu-talk__undo' }, h('span', null, count), undo(words.undoThis)) : null,
    state === 'failed' || state === 'stopped'
      ? h(
          'div',
          { key: 'end', className: 'pu-talk__end' },
          h('p', { className: 'pu-talk__reason', dir: 'auto' }, h(state === 'failed' ? WarningIcon : StopIcon, { size: 'sm' }), h('span', null, turn.reason || words.ended[state])),
          on || undo(words.undoDone) ? h('div', { className: 'pu-talk__acts' }, on, undo(words.undoDone, 'quiet')) : null,
        )
      : null,
    ended && (says(turn.text) || steps.length || turn.took || turn.foot)
      ? h(
          'div',
          { key: 'foot', className: 'pu-talk__foot', 'data-open': open || undefined },
          says(turn.text) ? h(CopyButton, { turn, words, talk }) : null,
          steps.length ? h(Steps, { steps, over: state, onOpenChange: setOpen }) : null,
          turn.took || turn.foot ? h('span', { className: 'pu-talk__meta' }, turn.took ? h('span', null, turn.took) : null, turn.foot ? h('span', { dir: 'auto' }, turn.foot) : null) : null,
        )
      : null,
  ].filter((part) => part !== null);
}

function Question(props: ViewProps<TurnOf<'question'>>): JSX.Element[] {
  const { turn, words, given, talk } = props;
  const text = useText(props, turn.text);
  const { answered } = turn;
  const replies = turn.replies.filter(Boolean);
  const mine = answered === undefined ? -1 : replies.indexOf(answered);
  const reply = (one: string, i: number): JSX.Element => {
    const inside = [
      h('span', { key: 'number', className: 'pu-talk__number', 'aria-hidden': true }, i + 1),
      h('span', { key: 'words', className: 'pu-talk__words', dir: 'auto' }, one),
      i === mine ? h('span', { key: 'yours', className: 'pu-talk__heard' }, `, ${words.yourAnswer}`) : null,
    ];
    return h(
      'li',
      { key: i },
      answered === undefined && given.has('onReply')
        ? h(
            'button',
            {
              type: 'button',
              className: 'pu-talk__reply',
              onClick: (event: ReactMouseEvent<HTMLButtonElement>) => {
                guardSecondPress(event.nativeEvent);
                talk.ways.onReply?.(turn.id, one);
              },
              onKeyDownCapture: pressOnce,
              onKeyDown: keepPressKeys,
              onKeyUp: keepPressKeys,
            },
            inside,
          )
        : h('div', { className: 'pu-talk__reply', 'data-given': i === mine || undefined }, inside),
    );
  };
  return [
    text ? h('div', { key: 'text', className: 'pu-talk__text' }, text) : null,
    replies.length ? h('ol', { key: 'replies', className: 'pu-talk__replies', role: 'list' }, replies.map(reply)) : null,
    answered === undefined && replies.length && given.has('onReply') ? h('p', { key: 'hint', className: 'pu-talk__hint' }, words.typeYourOwn) : null,
  ].filter((part) => part !== null);
}

function Choices(props: ViewProps<TurnOf<'choices'>>): JSX.Element[] {
  const { turn, given, talk } = props;
  const { id } = turn;
  const text = useText(props, turn.text);
  return [
    text ? h('div', { key: 'text', className: 'pu-talk__text' }, text) : null,
    h(ChoiceTurn, {
      key: 'choice',
      text: '',
      label: turn.text,
      options: turn.options,
      kept: turn.kept ?? null,
      ...(turn.note ? { note: turn.note } : {}),
      onPreview: (option) => talk.ways.onPreview?.(id, option),
      onKeep: (option) => talk.ways.onKeep?.(id, option),
      ...(given.has('onUnkeep') ? { onUnkeep: () => talk.ways.onUnkeep?.(id) } : {}),
      ...(given.has('onRefer') ? { onRefer: (option: RestOption) => talk.ways.onRefer?.(id, option) } : {}),
    }),
  ].filter((part) => part !== null);
}

function Jobs(props: ViewProps<TurnOf<'jobs'>>): JSX.Element[] {
  const { turn, given, talk } = props;
  const { id } = turn;
  const text = useText(props, turn.text);
  return [
    text ? h('div', { key: 'text', className: 'pu-talk__text' }, text) : null,
    turn.jobs.length
      ? h(JobRows, {
          key: 'jobs',
          jobs: turn.jobs,
          label: turn.text,
          ...(given.has('onJobStop') ? { onStop: (job: string) => talk.ways.onJobStop?.(id, job) } : {}),
          ...(given.has('onJobAction') ? { onAction: (job: string) => talk.ways.onJobAction?.(id, job) } : {}),
        })
      : null,
  ].filter((part) => part !== null);
}

function Working({ turn, given, talk }: ViewProps<TurnOf<'steps'>>): JSX.Element {
  const { id, steps, startedAt, title } = turn;
  return h(Steps, { steps, ...(title ? { title } : {}), ...(startedAt === undefined ? {} : { startedAt }), ...(given.has('onStop') ? { onStop: () => talk.ways.onStop?.(id) } : {}) });
}

const Custom = ({ turn }: ViewProps<TurnOf<'custom'>>): ReactNode => turn.render();

const VIEWS: { [K in Turn['kind']]: FunctionComponent<ViewProps<TurnOf<K>>> } = { said: Said, answer: Answer, question: Question, choices: Choices, jobs: Jobs, steps: Working, custom: Custom };

/** One turn. Drawn again when its object is another, and as it becomes or ceases to be the last answer. */
export const TurnView = memo(function TurnView({ last, ...props }: ViewProps & { last: boolean }): JSX.Element {
  const { turn, words } = props;
  return h(
    'article',
    { className: 'pu-talk__turn', tabIndex: -1, 'aria-label': nameOfTurn(turn, words), 'data-kind': turn.kind, 'data-state': stateOf(turn), 'data-last': last || undefined },
    h(VIEWS[turn.kind] as FunctionComponent<ViewProps>, props),
  );
});
