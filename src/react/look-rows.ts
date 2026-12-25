'use client';
// What an application says of the rows of ShadowList and LookEditor: what stands after a value and under its row, that it is
// several values at once or not one's to change, and a colour's own control. Where nothing is said a row is drawn as it is.
import { createElement as h, useMemo, useRef, type JSX, type Key, type ReactNode } from 'react';
import { announce } from './announce.ts';
import { ColourValue } from './colour-value.ts';
import { sameData } from './commit-hold.ts';
import { focusables } from './focus.ts';
import { nextGesture } from './gesture.ts';
import type { LinkedColour } from './palette-context.ts';
import { useBrowserLayoutEffect } from './parts.ts';
import type { ValueEvents } from './types.ts';
import { ValueRow } from './value-row.ts';

export type LookRowSays = {
  /** Its sentence, as any row's: on a rest on the name at a desk, under the name under a finger, and in the control's description. */
  about?: string;
  /** After the value, at the end of its line: a small button, a mark. */
  after?: ReactNode;
  /** Under the row, as wide as it: rows of your own. */
  below?: ReactNode;
  /** Several values at once. What is set is then told also where it is the value given. */
  mixed?: boolean;
  /** true, or the reason as words: this one value is not to be changed. */
  disabled?: boolean | string;
};

/** What your own colour control is given: the colour (#rrggbb, or #rrggbbaa), and where it tells what it does. */
export type LookColourRow<Row extends string = string> = Required<ValueEvents<string>> & {
  row: Row;
  label: string;
  value: string;
  /** Whether it may be less than opaque. */
  alpha: boolean;
  mixed: boolean;
  disabled: boolean | string;
};

/** Hears of each gesture once, before it is told; and whether what is being committed is of a mixed row, which is told also
 *  when it changes nothing (whole-value.ts). */
export function useRowsHeard<Row extends string>(onRow: ((row: Row, gesture: string) => void) | undefined) {
  const latest = useRef(onRow);
  latest.current = onRow;
  return useMemo(() => {
    let last = '';
    const begins = (row: Row, gesture: string): void => {
      if (gesture !== last) latest.current?.(row, gesture);
      last = gesture;
    };
    const mixed = { current: false };
    const heard = <V>(row: Row, says: LookRowSays | undefined, told: Required<ValueEvents<V>>): Required<ValueEvents<V>> => ({
      onInput: (value, gesture) => {
        begins(row, gesture);
        told.onInput(value, gesture);
      },
      onCommit: (commit) => {
        begins(row, commit.gesture);
        mixed.current = says?.mixed === true;
        const answer = told.onCommit(commit);
        mixed.current = false;
        return answer;
      },
      onCancel: told.onCancel,
    });
    return { heard, mixed };
  }, []);
}

/** A row with what is said of it. `slots`: the application says something of rows; then every one has its place for it, so
 *  that a button that comes and goes takes no control away with it. `written`: the sentence of a row that shows no name to
 *  rest on, under it, and the id by which its control is described by it. */
export const withSlots = (slots: boolean, says: LookRowSays | undefined, key: Key, row: JSX.Element, written?: { id: string; words: string }): JSX.Element =>
  slots
    ? h(
        'div',
        { key, className: 'pu-lookrow' },
        row,
        isThere(says?.after) ? h('div', { key: 'after', className: 'pu-lookrow__after' }, says!.after) : null,
        written ? h('p', { key: 'about', id: written.id, className: 'pu-lookrow__about' }, written.words) : null,
        isThere(says?.below) ? h('div', { key: 'below', className: 'pu-lookrow__below' }, says!.below) : null,
      )
    : row;

/** A row's sentence, for a part that takes it as `about`. */
export const aboutOf = (about: string | undefined): { about?: string } => (about ? { about } : {});

/** The reset of a row round a control that is no number: one commit of `home`, as the value is kept and not as it is shown, said
 *  to a reader as a number's reset is (`words`). Where that is there already there is none, unless the row is mixed. */
export const resetOf = <V>(words: string, mixed: boolean, home: V, now: V, told: Required<ValueEvents<V>>, page: () => Document | undefined): { onReset?: () => void } =>
  mixed || !sameData(home, now)
    ? {
        onReset: () => {
          if ((told.onCommit({ value: home, from: now, gesture: nextGesture('reset'), label: words }) as unknown) !== false) announce(words, page());
        },
      }
    : {};

/** What is offered of `all`, in its order: `some` of them (left out, every one), and the one the value is. */
export const offered = <T extends string>(all: readonly T[], some: readonly T[] | undefined, now: T | undefined): T[] => all.filter((one) => !some || some.includes(one) || one === now);

/** A choice of kinds goes once there is no more than one to choose. The keyboard, where it was in it, goes on to the first
 *  control at `at`. `on`: the application offers some kinds and not all; else none of them ever goes. */
export function useKeyboardStays(on: boolean, root: { readonly current: HTMLElement | null }, at: string) {
  const held = useRef<Element | null>(null);
  useBrowserLayoutEffect(() => {
    if (!held.current || held.current.isConnected) return;
    held.current = null;
    const place = root.current?.querySelector(at);
    if (place) focusables(place)[0]?.focus();
  });
  // (What is taken out of the page tells nobody that it lost the focus.)
  return on
    ? {
        onFocus: (event: { target: Element }) => void (held.current = event.target.closest('.pu-segmented') && event.target),
        onBlur: () => void (held.current = null),
      }
    : {};
}

export const isThere = (node: ReactNode): boolean => node !== undefined && node !== null && typeof node !== 'boolean';

/** A colour's row: with the application's control in it, or the picker's field. */
export function colourRow<Row extends string>(own: ((row: LookColourRow<Row>) => ReactNode) | undefined, given: LookColourRow<Row>, about?: string): JSX.Element {
  const { row, label, value, alpha, mixed, disabled, onInput, onCommit, onCancel } = given;
  const control = own?.(given);
  if (control !== undefined) return h(ValueRow.Custom, { key: row, label, ...aboutOf(about), disabled, children: control });
  return h(ColourValue, {
    key: row,
    label,
    ...aboutOf(about),
    value: { value },
    alpha,
    mixed,
    disabled,
    onInput: (next: LinkedColour, gesture: string) => onInput(next.value, gesture),
    onCommit: (c) => onCommit({ ...c, value: c.value.value, from: c.from.value }),
    onCancel: (from: LinkedColour, gesture: string) => onCancel(from.value, gesture),
  });
}
