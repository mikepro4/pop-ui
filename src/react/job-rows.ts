'use client';
// Jobs that take a while, each a row: a sign, a title, how the job is in a word and in the consumer's own, and a
// button. There is never more than one button. It stops a job that is being made; on any other it does what that job
// asks for.
//
// A job goes on by itself, so a change of it must not move what a person is about to press. For that the column of the
// buttons remembers: each word that has been on one stays in it, unseen, and it gets no narrower. How far a job is, is
// a line under its words that takes no room. It can be told many times a second: then it is written by style, and React
// draws nothing for it.
//
// Nothing is started, stopped or retried here. A press counts for the act the button had when it went down: a job that
// finishes under the pointer does not turn a press on Stop into a press on what comes in its place.
import {
  createElement as h,
  Fragment,
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent as ReactFocusEvent,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { flushSync } from 'react-dom';
import { CheckIcon, ClockIcon, StopIcon, WarningIcon } from '../icons/icons.ts';
import { announce } from './announce.ts';
import { Button, type ButtonTone } from './button.ts';
import { useChatMessages, type ChatMessages } from './chat-messages.ts';
import { focusIsIn } from './focus.ts';
import { byPointer } from './lift-guard.ts';
import type { MenuEntry } from './menu-lines.ts';
import { isMenuKey, placeAt, useOwnMenu } from './part-menu.ts';
import { useBrowserLayoutEffect } from './parts.ts';
import { guardSecondPress, pressOnce } from './second-press.ts';
import { Skeleton } from './skeleton.ts';
import { Spinner } from './spinner.ts';
import { keysOf } from './talk-model.ts';

export type JobState = 'waiting' | 'queued' | 'making' | 'done' | 'failed' | 'stopped';

export type Job = {
  id: string;
  title: string;
  state: JobState;
  /** The consumer's own words about it, on the line of its state: "about a minute left". */
  line?: string;
  /** The reason, if it failed. It has a line of its own. */
  why?: string;
  /** How much of it is made, from 0 to 1. Left out, the ring alone says that it goes on. */
  progress?: number;
  /** What its button says. (While the job is being made the button is Stop.) Left out, there is no other button. */
  action?: string;
  actionTone?: ButtonTone;
  /** Stands before its words, cut to a square of 24 px. */
  picture?: ReactNode;
};

export type JobRowsProps = {
  jobs: readonly Job[];
  /** Called to stop one that is being made. Left out, nothing can be stopped. */
  onStop?(job: string): void;
  /** Called by the button of any other. Left out, only Stop is ever drawn. */
  onAction?(job: string): void;
  menu?(job: Job): readonly MenuEntry[] | false;
  /** Default messages.chat.working. */
  label?: string;
  /** Draws this many still rows in place of `jobs`, for as long as they are on their way. */
  loading?: number;
};

const SIGNS: Readonly<Record<JobState, () => ReactNode>> = {
  waiting: () => h(ClockIcon, { size: 'sm' }),
  queued: () => h(ClockIcon, { size: 'sm' }),
  making: () => h(Spinner, { size: 'sm' }),
  done: () => h(CheckIcon, { size: 'sm' }),
  failed: () => h(WarningIcon, { size: 'sm' }),
  stopped: () => h(StopIcon, { size: 'sm' }),
};

/** How far a job is, 0 to 1, while that is known and it is being made. */
const doneOf = (job: Job): number | null =>
  job.state === 'making' && typeof job.progress === 'number' && Number.isFinite(job.progress) ? Math.min(1, Math.max(0, job.progress)) : null;
/** The same as a length, to the hundredth of a per cent. */
const lengthOf = (done: number): string => `${Math.round(done * 10_000) / 100}%`;

const DRAWN = ['id', 'title', 'state', 'line', 'why', 'action', 'actionTone', 'picture'] as const;
/** Whether two lists are drawn alike but for how far each job is. */
function onlyProgress(a: readonly Job[], b: readonly Job[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  return a.every((job, i) => job === b[i] || (DRAWN.every((name) => job[name] === b[i]![name]) && (doneOf(job) === null) === (doneOf(b[i]!) === null)));
}

/** What a row reads of the list it stands in, as it was last given: a row is drawn again only when its job changes. */
type Told = RefObject<JobRowsProps>;

type RowProps = { job: Job; words: ChatMessages; told: Told; stops: boolean; acts: boolean; hasMenu: boolean };

const Row = memo(function Row({ job, words, told, stops, acts, hasMenu }: RowProps): JSX.Element {
  const row = useRef<HTMLLIElement | null>(null);
  const making = job.state === 'making';
  const act = making ? (stops ? words.stop : undefined) : acts ? job.action : undefined;
  const done = doneOf(job);

  // Its menu is asked for again as it opens: a row not drawn for a while would give the handlers of that time.
  const [, draw] = useState(0);
  const lines = (hasMenu && told.current.menu?.(job)) || false;
  const owned = useOwnMenu(row, lines, 'job', { name: job.title, before: () => flushSync(() => draw((n) => n + 1)) });
  // With no lines of its own a right click is left to what the list stands in: a turn of a talk, a registry.
  const has = lines !== false || owned.joined;

  /** What the button did as the press on it went down, by the pointer and by a key. */
  const aimed = useRef<{ pointer?: string; key?: string }>({});
  const doing = `${making} ${act}`;
  const button =
    act === undefined
      ? null
      : h(Button, {
          tone: (!making && job.actionTone) || 'plain',
          className: 'pu-jobs__act',
          'aria-label': making ? words.stopNamed(job.title) : words.actionNamed(act, job.title),
          ...(making ? { icon: StopIcon } : {}),
          onPointerDown: () => void (aimed.current.pointer = doing),
          onBlur: () => void (aimed.current = {}),
          onKeyDownCapture: (event: ReactKeyboardEvent<HTMLButtonElement>) => {
            if (!event.repeat) aimed.current.key = doing;
            pressOnce(event);
          },
          onClick: (event: ReactMouseEvent<HTMLButtonElement>) => {
            const at = aimed.current[byPointer(event.nativeEvent) ? 'pointer' : 'key'];
            aimed.current = {};
            if (at !== undefined && at !== doing) return;
            // What comes in its place comes under the pointer at once: a double press is one press.
            guardSecondPress(event.nativeEvent);
            if (making) told.current.onStop?.(job.id);
            else told.current.onAction?.(job.id);
          },
          children: act,
        });

  const drawn = h(
    'li',
    {
      ref: row,
      className: 'pu-jobs__row',
      'data-state': job.state,
      'data-own-menu': lines !== false || undefined,
      ...(has ? { ...owned.handlers, ...owned.attributes } : {}),
      onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
        // From its button: the menu of the row.
        if (!has || event.defaultPrevented || !isMenuKey(event) || !event.currentTarget.contains(event.target as Node)) return;
        event.preventDefault();
        event.stopPropagation();
        owned.show(placeAt(event.target as Element), event.target as Element);
      },
    },
    h('span', { className: 'pu-jobs__sign', 'aria-hidden': true }, (SIGNS[job.state] ?? SIGNS.waiting)()),
    h(
      'div',
      { className: 'pu-jobs__words' },
      job.picture ? h('span', { className: 'pu-jobs__picture', 'aria-hidden': true }, job.picture) : null,
      h(
        'div',
        { className: 'pu-jobs__text' },
        h('span', { className: 'pu-jobs__title', dir: 'auto' }, job.title),
        h(
          'span',
          { className: 'pu-jobs__line' },
          h('span', { className: 'pu-jobs__state' }, words.jobState[job.state] ?? job.state),
          job.line ? [h('span', { key: 'dot', 'aria-hidden': true }, ' · '), h('bdi', { key: 'line' }, job.line)] : null,
        ),
      ),
    ),
    button,
    job.state === 'failed' && job.why ? h('p', { className: 'pu-jobs__why', dir: 'auto' }, job.why) : null,
    done === null
      ? null
      : h(
          'span',
          { className: 'pu-jobs__progress', role: 'progressbar', 'aria-label': job.title, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(done * 100) },
          h('span', { style: { inlineSize: lengthOf(done) } }),
        ),
  );
  // Its menu beside it, not in it: what happens in the menu is no press on the row.
  return h(Fragment, null, drawn, owned.menu);
});

type RowsProps = Omit<RowProps, 'job'> & { jobs: readonly Job[]; label: string; loading: number; list: RefObject<HTMLUListElement | null> };

const Rows = memo(function Rows({ jobs, label, loading, list, ...row }: RowsProps): JSX.Element {
  const { words, stops, acts } = row;

  // Every act that has stood here, Stop among them from the first: the widest of them gives the column its width.
  const stood = useMemo(() => new Set<string>(), [words, acts]);
  if (acts) for (const job of jobs) if (job.action && job.state !== 'making') stood.add(job.action);

  // ------------------------------------------------------------------ the keyboard, when what had it is gone
  const had = useRef<{ row: number; element: Element } | null>(null);
  useBrowserLayoutEffect(() => {
    const was = had.current;
    const ul = list.current;
    if (!was || !ul || was.element.isConnected) return;
    had.current = null;
    if (!focusIsIn(ul.ownerDocument, null)) return;
    const buttons = Array.from(ul.querySelectorAll<HTMLElement>('.pu-jobs__row .pu-jobs__act'));
    const rows = Array.from(ul.children);
    const at = (button: Element): number => rows.indexOf(button.closest('li')!);
    (buttons.find((button) => at(button) >= was.row) ?? buttons.at(-1))?.focus({ preventScroll: true });
  });

  // -------------------------------------------------------------------------- a change of state: said once
  const before = useRef<ReadonlyMap<string, JobState> | null>(null);
  useEffect(() => {
    const changed = jobs.filter((job) => before.current?.has(job.id) && before.current.get(job.id) !== job.state);
    before.current = new Map(jobs.map((job) => [job.id, job.state]));
    if (changed.length) {
      const said = changed.map((job) => words.jobSaid(job.title, words.jobState[job.state] ?? job.state, job.state === 'failed' ? job.why : undefined));
      announce(said.map((one, i) => (i < said.length - 1 && !/[.!?…。]$/.test(one) ? `${one}.` : one)).join(' '), list.current?.ownerDocument);
    }
  }, [jobs, words]);

  const keys = keysOf(jobs);
  return h(
    'ul',
    {
      ref: list,
      className: 'pu-jobs',
      role: 'list',
      'aria-label': label,
      'aria-busy': loading > 0 || undefined,
      onFocus: (event: ReactFocusEvent<HTMLUListElement>) => {
        const row = (event.target as Element).closest('li');
        had.current = row && event.currentTarget.contains(row) ? { row: Array.from(event.currentTarget.children).indexOf(row), element: event.target } : null;
      },
      onBlur: () => void (had.current = null),
      // The browser's own menu never shows. In a talk the turn answers, which is told by the event going on.
      onContextMenu: (event: ReactMouseEvent<HTMLUListElement>) => {
        if (!event.currentTarget.closest('.pu-talk')) event.preventDefault();
      },
    },
    loading > 0
      ? Array.from({ length: loading }, (_, i) =>
          h(
            'li',
            { key: `coming ${i}`, className: 'pu-jobs__row pu-jobs__row--coming', 'aria-hidden': true },
            h('span', { className: 'pu-jobs__sign' }, h(Skeleton, { shape: 'round', width: '12px' })),
            h('span', { className: 'pu-jobs__title' }, h(Skeleton, { width: i % 2 ? '45%' : '60%' })),
          ),
        )
      : jobs.map((job, i) => h(Row, { key: keys[i], job, ...row })),
    stops || stood.size
      ? h(
          'li',
          { key: 'widths', className: 'pu-jobs__widths', 'aria-hidden': true },
          stops ? h('span', { className: 'pu-button' }, h('span', { className: 'pu-button__icon' }), words.stop) : null,
          [...stood].map((word) => h('span', { key: word, className: 'pu-button' }, word)),
        )
      : null,
  );
});

/** Jobs that take a while, each a row with how it is, how far it has come, and a single button. */
export function JobRows(props: JobRowsProps): JSX.Element {
  const { onStop, onAction, menu, label, loading = 0 } = props;
  const words = useChatMessages();
  const told = useRef(props);
  told.current = props;

  // Told only how far they are, the rows stay as they were drawn, and it is written into them below.
  const drawn = useRef(props.jobs);
  if (!onlyProgress(drawn.current, props.jobs)) drawn.current = props.jobs;

  const list = useRef<HTMLUListElement | null>(null);
  useBrowserLayoutEffect(() => {
    const known = props.jobs.map(doneOf).filter((done) => done !== null);
    Array.from(list.current?.querySelectorAll('.pu-jobs__progress') ?? []).forEach((bar, i) => {
      const done = known[i];
      if (done === undefined) return;
      bar.setAttribute('aria-valuenow', String(Math.round(done * 100)));
      (bar.firstElementChild as HTMLElement).style.inlineSize = lengthOf(done);
    });
  });

  return h(Rows, { jobs: drawn.current, words, told, list, stops: Boolean(onStop), acts: Boolean(onAction), hasMenu: Boolean(menu), label: label || words.working, loading });
}
