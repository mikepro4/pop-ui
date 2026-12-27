'use client';
// A question with two answers, over the page, before something that cannot be taken back: a Dialog that waits. What can
// be undone is not asked about: it is done, and a Toast offers to undo it.
//
// The verb is the application's ("Delete 3 layers"), never "OK". Where it takes something away, the quiet answer has the
// focus and ↵ presses that; else the verb has it, and ⌘ ↵ says yes from anywhere in the question.
import { createElement, Fragment, useCallback, useRef, useState, type JSX, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { Button } from './button.ts';
import { DialogBase, type DialogWays } from './dialog.ts';
import { ariaKeys, useKeyPlatform } from './key-hint.ts';
import { matchKeys } from './match-keys.ts';
import { useOverlaysMessages } from './overlays-messages.ts';
import { useBrowserLayoutEffect, warnOnce } from './parts.ts';

export type ConfirmOptions = {
  /** The question, naming what it is about: "Delete 3 layers?" */
  title: string;
  /** What becomes of it. */
  text?: ReactNode;
  /** The verb that does it: "Delete". */
  confirm: string;
  /** The answer that changes nothing. Default messages.overlays.cancel. */
  cancel?: string;
  /** It takes something away: the danger tone, and the focus on the other answer. */
  danger?: boolean;
  /** Attributes of yours that your stylesheet starts from, as a Dialog's. */
  scope?: Readonly<Record<`data-${string}`, string>>;
};

export type ConfirmProps = ConfirmOptions & {
  open: boolean;
  /** The answer: the verb (or ⌘ ↵) is true; the other button, Esc, the scrim, Back and a pull down are false. */
  onAnswer(yes: boolean): void;
  /** What was agreed to is running: the verb turns, and neither answer is taken. */
  loading?: boolean;
  /** Why it did not work, over the buttons: the question stays, to be tried again or left. */
  error?: ReactNode;
};

/** One question with two answers. To ask from code and wait for the answer: `useConfirm`. */
export function Confirm(props: ConfirmProps): JSX.Element {
  return createElement(Asking, props);
}

/** The question itself. `useConfirm` is told when it has gone, and says whether another comes in its place. */
function Asking(props: ConfirmProps & Pick<DialogWays, 'onGone' | 'next'>): JSX.Element {
  const { title, text, confirm, danger = false, open, onAnswer, loading = false, error, onGone, next = false } = props;
  const words = useOverlaysMessages();
  const platform = useKeyPlatform();
  const no = useRef<HTMLButtonElement | null>(null);
  const yes = useRef<HTMLButtonElement | null>(null);
  /** Whether it has had an answer since it opened: as the page shows it, for a render may come to nothing. */
  const answered = useRef(false);
  useBrowserLayoutEffect(() => {
    if (!open) answered.current = false;
  }, [open]);
  const cancel = props.cancel ?? words.cancel;
  // While it runs again its last error is no longer said, but keeps its room: the buttons stand still, though the
  // application has let go of it.
  const why = useRef(error);
  if (!loading) why.current = error;
  const answer = (said: boolean): void => {
    if (!open || loading) return;
    answered.current = true;
    onAnswer(said);
  };
  const onKey = (event: ReactKeyboardEvent<HTMLElement>): void => {
    const press = event.key === 'Enter' || event.key === ' ';
    // Held, a key is one press: one answer.
    if (event.repeat && press) event.preventDefault();
    else if (!danger && !event.repeat && matchKeys(event.nativeEvent, '⌘ Enter', platform)) {
      event.preventDefault();
      event.stopPropagation();
      answer(true);
    }
  };
  return createElement(DialogBase, {
    open,
    title,
    text,
    error: why.current,
    again: loading,
    role: 'alertdialog',
    width: 'narrow',
    dismissible: !loading,
    way: cancel,
    initialFocus: danger ? no : yes,
    onClose: () => answer(false),
    onKey,
    next,
    ...(onGone ? { onGone } : {}),
    ...(props.scope ? { scope: props.scope } : {}),
    foot: createElement(
      Fragment,
      null,
      createElement(Button, { ref: no, tone: 'quiet', disabled: loading ? words.working : false, onClick: () => answer(false), children: cancel }),
      createElement(Button, {
        ref: yes,
        tone: danger ? 'danger' : 'chosen',
        loading,
        'aria-keyshortcuts': danger ? undefined : ariaKeys('⌘ ↵', platform),
        // The second press of a double click is no second answer. (Of two taps the first may have come too early: a browser
        // counts it all the same.)
        onClick: (event) => {
          if (event.detail < 2 || !answered.current) answer(true);
        },
        children: confirm,
      }),
    ),
  });
}

/** One question asked, until it is answered and gone. `waited`: another one is waiting for it to go. */
type Asked = { options: ConfirmOptions; show(): void; waited(): void; answer(yes: boolean): void };

/** Every question asked in the page, the one shown first: the next waits until it has gone. */
const line: Asked[] = [];

/** Takes a question off the line; when it was the one shown, the next is. */
function leaveLine(asked: Asked): void {
  const at = line.indexOf(asked);
  if (at < 0) return;
  line.splice(at, 1);
  if (at === 0) line[0]?.show();
}

/**
 * Asks, and waits for the answer: `const [ask, question] = useConfirm()`. Draw `question` anywhere in what asks, inside
 * your providers, and `if (await ask({ title, confirm: 'Delete', danger: true })) …`. One question at a time in a page,
 * whoever asks: the next waits its turn. When what asked has gone, its answer is no.
 */
export function useConfirm(): readonly [(options: ConfirmOptions) => Promise<boolean>, ReactNode] {
  const [shown, setShown] = useState<{ asked: Asked; open: boolean; next?: boolean; key: number } | null>(null);
  /** Its questions in the line, how many it has shown, and whether it and its element are there. */
  const self = useRef({ asked: new Set<Asked>(), count: 0, drawn: false, gone: false }).current;
  const leave = useCallback(
    (one: Asked) => {
      self.asked.delete(one);
      leaveLine(one);
    },
    [self],
  );
  const drop = useCallback(() => {
    for (const one of [...self.asked]) {
      one.answer(false);
      leave(one);
    }
  }, [self, leave]);
  useBrowserLayoutEffect(() => {
    self.gone = false;
    // The questions it asked go with their element, below.
    return () => {
      self.gone = true;
    };
  }, [self]);

  const ask = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        if (self.gone) return resolve(false);
        const one: Asked = {
          options,
          answer: resolve,
          show() {
            self.count += 1;
            setShown({ asked: one, open: true, key: self.count });
            // Nobody can answer a question that is not drawn, and it would keep every other one waiting.
            setTimeout(() => {
              if (self.drawn || !self.asked.has(one)) return;
              try {
                if (process.env.NODE_ENV !== 'production') warnOnce('useConfirm: draw the second thing it returns, or its questions are never seen: each is answered no.');
              } catch {}
              one.answer(false);
              leave(one);
            }, 0);
          },
          // Asked once it was answered, before it has gone: the page stays as dim as it is until the other comes.
          waited: () => setShown((now) => now && { ...now, next: true }),
        };
        self.asked.add(one);
        line.push(one);
        if (line[0] === one) one.show();
        else line[0]?.waited();
      }),
    [self, leave],
  );

  const question = createElement(
    Question,
    { self, drop },
    shown
      ? createElement(Asking, {
          key: shown.key,
          ...shown.asked.options,
          open: shown.open,
          next: shown.next ?? false,
          onAnswer: (yes) => {
            shown.asked.answer(yes);
            // What asked goes on first, in this same turn: what it takes away is gone before focus looks for where to go,
            // and the question it asks next waits in the line.
            setTimeout(() => setShown((now) => (now?.asked === shown.asked ? { ...now, open: false, next: line.length > 1 } : now)), 0);
          },
          onGone: () => {
            setShown(null);
            leave(shown.asked);
          },
        })
      : null,
  );
  return [ask, question];
}

/** Where a hook's questions are drawn: it says whether it is there. */
function Question({ self, drop, children }: { self: { drawn: boolean }; drop(): void; children?: ReactNode }): JSX.Element {
  useBrowserLayoutEffect(() => {
    self.drawn = true;
    return () => {
      self.drawn = false;
      drop();
    };
  }, [self, drop]);
  return createElement(Fragment, null, children);
}
