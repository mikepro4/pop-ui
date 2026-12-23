'use client';
// Something a press asks the application for, once: a message, a next step that is sent. From the press until the
// application has taken the thing away, another press of it asks for nothing: not a key held down, not the second of a
// double press, not a person who presses again because nothing has happened yet.
//
// The application may say that it did not do it: what it was asked with answers `false`, or gives a promise that fails.
// Then it can be asked again. A promise is waited for; where nothing is said, ten seconds are.
import { useEffect, useRef, useState } from 'react';
import { useBrowserLayoutEffect } from './parts.ts';
import { SECOND_MS } from './second-press.ts';

/** How long a thing asked for counts as asked for while it still stands there and the application says nothing (ms). */
export const SENT_MS = 10_000;

/** Hears what the application answered: `no` when it says that it did not do it, else `rest`, how long the thing may
 *  still stand there before it can be asked for again. (A promise's error stays the application's own to hear of.) */
export function heed(answer: unknown, no: () => void, rest: (ms: number) => void): void {
  if (answer === false) no();
  else if (typeof (answer as PromiseLike<unknown> | null | undefined)?.then !== 'function') rest(SENT_MS);
  else
    (answer as PromiseLike<unknown>).then(
      // (An application that takes the thing away as it answers does so a moment after this.)
      (done) => (done === false ? no() : rest(SECOND_MS)),
      (error: unknown) => {
        no();
        throw error;
      },
    );
}

export type AskOnce = {
  /** Whether a thing has been asked for and still stands there: `waiting` while the promise it was answered with runs. */
  of(key: string): 'asked' | 'waiting' | undefined;
  ask(key: string, run: () => unknown): void;
};

type Asked = { waiting: boolean; timer: ReturnType<typeof setTimeout> | undefined };

/** For a few things that each ask for something, by their keys as they stand now: one that has gone is forgotten. */
export function useAskOnce(keys: readonly string[]): AskOnce {
  const asked = useRef(new Map<string, Asked>()).current;
  const [, redraw] = useState(0);
  const forget = (key: string): void => {
    clearTimeout(asked.get(key)?.timer);
    asked.delete(key);
  };
  useBrowserLayoutEffect(() => {
    for (const key of [...asked.keys()]) if (!keys.includes(key)) forget(key);
  }, [keys.join('\n\n')]);
  useEffect(() => () => [...asked.keys()].forEach(forget), []);
  return {
    of(key) {
      const mine = asked.get(key);
      return mine && (mine.waiting ? 'waiting' : 'asked');
    },
    ask(key, run) {
      if (asked.has(key)) return;
      const mine: Asked = { waiting: false, timer: undefined };
      asked.set(key, mine);
      const now = (): boolean => asked.get(key) === mine;
      const again = (): void => {
        if (!now()) return;
        forget(key);
        redraw((n) => n + 1);
      };
      let answer: unknown;
      try {
        answer = run();
      } catch (error) {
        forget(key);
        throw error;
      }
      mine.waiting = typeof (answer as PromiseLike<unknown> | null | undefined)?.then === 'function';
      heed(answer, again, (ms) => {
        if (!now()) return;
        mine.waiting = false;
        mine.timer = setTimeout(again, ms);
        redraw((n) => n + 1);
      });
      if (mine.waiting) redraw((n) => n + 1);
    },
  };
}
