// For the parts' tests only (named *.test-helper.ts, so a published build leaves it out): a part's gestures under
// every kind of consumer, with the page's own history (useHistory), and one verdict for each.
//
// The contract is "one gesture, one step of undo, back exactly to where it began", and it must hold whatever the
// application does with what a part sends. A part tested only under the consumer of its own tests can break it for
// another (the timeline did, for an application that applies inputs), so each gesture runs under each of these:
//
//   E    applies every input as it comes, and the commit            setValue(input); setValue(commit.value)
//   C    applies the commit only                                    the part draws the gesture itself
//   N    applies neither: keeps the history and nothing else      the part is never given anything new
//   E′   applies a fresh copy of each input and of the commit     for a part whose value is an object
//   E″   applies each input a tick late (as a store or a worker would), the commit at once
//
// and, for a second gesture begun before the first one's commit has come back:
//
//   L    applies inputs and the commit a tick late                  it speaks during the gesture: a part follows it
//   CL   applies the commit only, a tick late                       silent meanwhile: a part holds its commit
//
// and applications that answer a commit with something of their own (each applies at once):
//
//   T    transforms inputs and the commit by the test's `shape` (rounds, or clamps): the part draws what it gives
//   R=   refuses: applies neither, records nothing (the value stays)
//   R0   refuses by returning false from onCommit (the value stays)
//   R≠   answers the commit with the test's `shape` of it (another value)
//
// The verdict of one gesture: exactly one commit and one step of history; the end the same as under C (the reference);
// after the commit the value is the commit's; undo gives back exactly where it began, and redo exactly the end; under N,
// the commit's `from` is where it began. A cancelled gesture leaves no commit, no step, and the value where it began.
import { dom } from './dom.test-helper.ts';
import assert from 'node:assert/strict';
import { act, createElement, useRef, useState, type ReactNode } from 'react';
import { HoldCommits } from './commit-hold.ts';
import type { Commit } from './types.ts';
import { useHistory, type History } from './use-history.ts';

export type Consumer = 'E' | 'C' | 'N' | 'E′' | 'E″' | 'L' | 'CL' | 'T' | 'R=' | 'R0' | 'R≠';
/** C first: its end is the reference the others are held to. */
export const CONSUMERS: readonly Consumer[] = ['C', 'E', 'N', 'E′', 'E″'];
/** For a part whose value is a number or a string, a copy is the value itself: E′ says nothing more than E. */
export const PLAIN_CONSUMERS: readonly Consumer[] = ['C', 'E', 'N', 'E″'];

/** What a test reads of the consumer: its value, what it was sent, its history, and its clock for late ones. */
export type Probe<T> = {
  consumer: Consumer;
  start: T;
  value(): T;
  inputs: T[];
  commits: Commit<T>[];
  cancels: T[];
  /** Under N: what the history put back last (an undo or a redo). */
  applied: T | undefined;
  history(): History;
  /** Under E″, L and CL: what was sent before the last tick lands now. A tick changes nothing for the others. */
  tick(): void;
  /** The page sets a value of its own (an undo of another history, another person). */
  set(v: T): void;
  /** Under T and R≠: what the application makes of what it is given. */
  shape: (v: T) => T;
};

export function newProbe<T>(consumer: Consumer, start: T): Probe<T> {
  return {
    consumer,
    start,
    value: () => start,
    inputs: [],
    commits: [],
    cancels: [],
    applied: undefined,
    history: () => {
      throw new Error('the consumer is not mounted');
    },
    tick: () => {},
    set: () => {
      throw new Error('the consumer is not mounted');
    },
    shape: (v) => v,
  };
}

/**
 * The consumer, as a hook of the page that holds the part: its value, and the three callbacks to give the part. `copy`
 * makes a fresh copy of a value, for E′. Under E″ an input lands at the second tick after it was sent (one tick to be
 * queued, one to arrive), so a part is always answered late, and sometimes two at once.
 */
export function useConsumer<T>(probe: Probe<T>, copy: (v: T) => T = (v) => v) {
  const [value, setValue] = useState<T>(probe.start);
  const history = useHistory();
  const now = useRef(value);
  now.current = value;
  const queue = useRef<{ ready: (() => void)[]; fresh: (() => void)[] }>({ ready: [], fresh: [] });
  probe.value = () => now.current;
  probe.history = () => history;
  probe.set = (v) => setValue(v);
  probe.tick = () => {
    const q = queue.current;
    const due = q.ready;
    q.ready = q.fresh;
    q.fresh = [];
    for (const run of due) run();
  };
  const { consumer } = probe;
  const fresh = (v: T): T => (consumer === 'E′' ? copy(v) : v);
  const later = (run: () => void): void => void queue.current.fresh.push(run);
  const onInput = (v: T): void => {
    probe.inputs.push(v);
    if (consumer === 'E' || consumer === 'E′') setValue(fresh(v));
    else if (consumer === 'T') setValue(probe.shape(v));
    else if (consumer === 'E″' || consumer === 'L') later(() => setValue(v));
  };
  const onCommit = (c: Commit<T>): void | boolean => {
    probe.commits.push(c);
    if (consumer === 'N') {
      history.record(c, (v) => void (probe.applied = v));
      return;
    }
    if (consumer === 'R=') return;
    if (consumer === 'R0') return false;
    if (consumer === 'T' || consumer === 'R≠') {
      const own = { ...c, value: probe.shape(c.value) };
      history.record(own, (v) => setValue(v));
      setValue(own.value);
      return;
    }
    const land = (): void => {
      history.record(c, (v) => setValue(fresh(v)));
      setValue(fresh(c.value));
    };
    if (consumer === 'L' || consumer === 'CL') {
      later(land);
      return;
    }
    // A commit makes what was queued before it stale: it is not applied after it.
    queue.current = { ready: [], fresh: [] };
    land();
  };
  const onCancel = (from: T): void => {
    probe.cancels.push(from);
    queue.current = { ready: [], fresh: [] };
    if (consumer !== 'N' && consumer !== 'R=' && consumer !== 'R0') setValue(fresh(from));
  };
  return { value, onInput, onCommit, onCancel };
}

/** Lets every late consumer's queue run out (two ticks), inside act. */
export async function settle(probe: { tick(): void }): Promise<void> {
  await act(async () => probe.tick());
  await act(async () => probe.tick());
}

/** Plain data equal by content, numbers bit for bit (so 0.1 + 0.2 is not 0.3, and −0 is not 0). */
export function equalData(a: unknown, b: unknown): boolean {
  if (typeof a === 'number' && typeof b === 'number') return Object.is(a, b);
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = (o: object) => Object.keys(o).filter((k) => (o as Record<string, unknown>)[k] !== undefined);
  const ka = keys(a);
  if (ka.length !== keys(b).length) return false;
  return ka.every((k) => equalData((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

const show = (v: unknown): string => {
  const s = JSON.stringify(v) ?? String(v);
  return s.length > 300 ? `${s.slice(0, 300)}…` : s;
};

export type Verdict<V> = {
  /** The end it must reach: C's, or one worked out by hand. */
  reference?: V | undefined;
  /** It was cancelled: nothing committed, nothing recorded, the value where it began. */
  cancelled?: boolean;
  /** The value a person sees, when it is not the probe's value itself (a part whose commits are changes). */
  read?: () => V;
  /** Where it began, in what `read` gives. Default the probe's start. */
  start?: V;
  /** The end a commit says, in what `read` gives. Default the commit's value. */
  endOf?: (c: Commit<never>) => V;
};

/**
 * Judges one gesture that has run: the faults found, in words (none when the contract holds). Undo and redo are
 * pressed here, so call it once, at the end.
 */
export async function judge<T, V = T>(probe: Probe<T>, v: Verdict<V> = {}): Promise<string[]> {
  const faults: string[] = [];
  const read = v.read ?? ((() => probe.value()) as unknown as () => V);
  const start = v.start ?? (probe.start as unknown as V);
  const endOf = (v.endOf ?? ((c: Commit<T>) => c.value)) as (c: Commit<T>) => V;
  const steps = (): number => probe.history().steps.length;
  if (v.cancelled) {
    if (probe.commits.length) faults.push(`a cancel committed ${probe.commits.length} time(s)`);
    if (steps()) faults.push(`a cancel left ${steps()} step(s) of history`);
    if (probe.consumer !== 'N' && !equalData(read(), start)) faults.push(`after the cancel the value is ${show(read())}, it began ${show(start)}`);
    return faults;
  }
  if (probe.commits.length !== 1) faults.push(`${probe.commits.length} commits`);
  if (steps() !== 1) faults.push(`${steps()} steps of history`);
  const c = probe.commits.at(-1);
  if (!c) return faults;
  const end = endOf(c);
  if (v.reference !== undefined && !equalData(end, v.reference)) faults.push(`it ends at ${show(end)}, under C at ${show(v.reference)}`);
  if (probe.consumer === 'N') {
    await act(async () => void probe.history().undo());
    if (!equalData(probe.applied, probe.start)) faults.push(`the commit's from is ${show(probe.applied)}, it began ${show(probe.start)}`);
    return faults;
  }
  if (!equalData(read(), end)) faults.push(`after the commit the value is ${show(read())}, the commit says ${show(end)}`);
  await act(async () => void probe.history().undo());
  if (!equalData(read(), start)) faults.push(`undo gives ${show(read())}, it began ${show(start)}`);
  await act(async () => void probe.history().redo());
  if (!equalData(read(), end)) faults.push(`redo gives ${show(read())}, it ended ${show(end)}`);
  return faults;
}

/** The verdict as an assertion: says every fault at once, by the part, the gesture and the consumer. */
export function holds(faults: readonly string[], what: string): void {
  assert.ok(faults.length === 0, `${what}: ${faults.join('; ')}`);
}

/**
 * Two gestures, the second begun before the first one's commit has come back (under L). Each is one commit and one
 * step; the second begins where the first ended (not at a stale start the part still holds); two undos give back the
 * start, step by step.
 */
export async function judgeTwo<T>(probe: Probe<T>): Promise<string[]> {
  const faults: string[] = [];
  await settle(probe);
  const [a, b] = probe.commits;
  if (probe.commits.length !== 2 || !a || !b) return [`${probe.commits.length} commits, two gestures`];
  if (probe.history().steps.length !== 2) faults.push(`${probe.history().steps.length} steps of history`);
  if (!equalData(a.from, probe.start)) faults.push(`the first begins at ${show(a.from)}, not ${show(probe.start)}`);
  if (!equalData(b.from, a.value)) faults.push(`the second begins at ${show(b.from)}, the first ended at ${show(a.value)}`);
  if (!equalData(probe.value(), b.value)) faults.push(`the value is ${show(probe.value())}, the second ended at ${show(b.value)}`);
  await act(async () => void probe.history().undo());
  if (!equalData(probe.value(), a.value)) faults.push(`one undo gives ${show(probe.value())}, the first ended at ${show(a.value)}`);
  await act(async () => void probe.history().undo());
  if (!equalData(probe.value(), probe.start)) faults.push(`two undos give ${show(probe.value())}, it began ${show(probe.start)}`);
  return faults;
}

/** Sets a field's text as a person types it (React hears it). */
export async function typeInto(input: HTMLInputElement, text: string): Promise<void> {
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')!.set!;
  await act(async () => {
    setter.call(input, text);
    input.dispatchEvent(new dom.Event('input', { bubbles: true }));
  });
}

/**
 * After a gesture, the page sets a value of its own (`fresh`): the part draws it at once (`drawn()` gives what it
 * draws, matched against `expected`) and the next gesture (`next`, one that commits) begins from it.
 */
export async function pageSets<T>(probe: Probe<T>, fresh: T, drawn: () => string, expected: RegExp, next: () => Promise<void>): Promise<string[]> {
  const faults: string[] = [];
  await act(async () => probe.set(fresh));
  if (!expected.test(drawn())) faults.push(`the page set ${show(fresh)}: drawn ${drawn()}`);
  const before = probe.commits.length;
  await next();
  const c = probe.commits.at(-1);
  if (probe.commits.length !== before + 1 || !c) faults.push(`the next gesture committed ${probe.commits.length - before} time(s)`);
  else if (!equalData(c.from, fresh)) faults.push(`the next gesture begins at ${show(c.from)}, the page set ${show(fresh)}`);
  return faults;
}

/**
 * Whether the parts mounted now stand inside <HoldCommits> (the hold of a late store's commits, opt-in). Off by
 * default, as in an application: a test that wants the hold sets it, and `inHold` wraps what a mount draws.
 */
export const within = { held: false };
export function inHold(node: ReactNode): ReactNode {
  return within.held ? createElement(HoldCommits, null, node) : node;
}
