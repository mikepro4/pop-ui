'use client';
// What the parts for choosing and typing share: the value in force (given, a commit held for a late store, or the
// part's own when uncontrolled) with the one way it is committed; how a part stands in a row (its name, what the row
// says of it, whether it is off, whether it is keyed); and its caption under a finger.
import { createElement, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactElement, type RefObject } from 'react';
import { useCommitHold, type CommitHold } from './commit-hold.ts';
import { useRow, type RowAround } from './row-context.ts';
import { Tooltip } from './tooltip.ts';
import type { Commit } from './types.ts';
import type { Controlled } from './value.ts';

type ChoiceProps<T> = Controlled<T> & { label: string; onCommit(commit: Commit<T>): void };

export type Choice<T> = {
  /** What to draw and to begin a gesture from. */
  value: T;
  hold: CommitHold<T>;
  /** One commit, named by the part's label or by `label`; gives what the consumer answered. */
  commit(value: T, from: T, gesture: string, label?: string): unknown;
  /** The commit without its hold, for a gesture that keeps the hold itself (key-steps.ts); gives what the consumer
   *  answered. The part is drawn again after it, so what a browser or a gesture changed by itself is put right when
   *  the application keeps its value as it was. */
  apply(commit: { value: T; from: T; gesture: string; label?: string | undefined }): unknown;
};

/** The value in force and its commit. `home` finds the part's element (whose window counts the hold's time). */
export function useChoice<T>(props: ChoiceProps<T>, home: RefObject<Element | null>): Choice<T> {
  const [own, setOwn] = useState<T>(props.defaultValue as T);
  const [, redraw] = useState(0);
  const hold = useCommitHold<T>(() => home.current?.ownerDocument.defaultView);
  const latest = useRef(props);
  latest.current = props;
  const apply: Choice<T>['apply'] = ({ value, from, gesture, label }) => {
    const p = latest.current;
    if (p.value === undefined) setOwn(() => value);
    redraw((n) => n + 1);
    return p.onCommit({ value, from, gesture, label: label ?? p.label });
  };
  return {
    value: props.value === undefined ? own : hold.read(props.value),
    hold,
    apply,
    commit(value, from, gesture, label) {
      hold.keep({ value, from });
      const answer = apply({ value, from, gesture, label });
      hold.answer(answer);
      return answer;
    },
  };
}

export type Standing = {
  row: RowAround | null;
  /** Its own `disabled`, or its row's. */
  off: boolean;
  /** Why it is off, in words, when a reason was given. */
  reason: string | undefined;
  /** Off with no reason: the control's native disabled. With one it stays focusable, so the reason can be heard. */
  native: boolean;
  /** The name: the row's, by its element, or the part's own label. */
  named: { 'aria-labelledby'?: string; 'aria-label'?: string };
  /** The ids that describe it: what its row says, then its own. */
  describedBy(...ids: (string | false | undefined)[]): string | undefined;
  /** The value is keyed in time: the row's key state, unless it has none. */
  keyed: 'some' | 'here' | undefined;
};

/** How a part stands where it is drawn (`home` finds its element): alone, or as the control of a ValueRow.Custom. */
export function useStanding(label: string, disabled: boolean | string | undefined, home: RefObject<Element | null>): Standing {
  const row = useRow(home);
  const given = disabled || row?.disabled || false;
  const reason = typeof given === 'string' ? given : undefined;
  return {
    row,
    off: given !== false,
    reason,
    native: given === true,
    named: row ? { 'aria-labelledby': row.nameId } : { 'aria-label': label },
    describedBy: (...ids) => [row?.saidId, ...ids].filter(Boolean).join(' ') || undefined,
    keyed: row && row.keyed !== 'none' ? row.keyed : undefined,
  };
}

/**
 * A tooltip that says why a control is wrong or off, there whether it has something to say or not: a control wrapped
 * only once it has would be drawn afresh as the reason comes, and lose the focus and what is typed in it.
 */
export function whyTip(words: string | undefined, control: ReactElement, quiet = false): ReactElement {
  return createElement(Tooltip, { label: words ?? '', kind: 'label', ...(quiet || !words ? { open: false } : {}), children: control });
}

/** The reason a part is wrong or off, written under it where there is no pointer to rest (a finger). */
export function caption(words: string | undefined, id: string, wrong = false): ReactElement | null {
  return words ? createElement('span', { id, className: 'pu-field__caption', 'data-wrong': wrong || undefined }, words) : null;
}

/**
 * A right click on a part with no menu of its own is left to the row or the surface round it, whose menu opens. When
 * nothing answers it, the browser's menu still never shows: it is prevented as the event leaves the window. A finger's
 * or a pen's hold is the system's.
 */
export function neverTheBrowsers(event: ReactMouseEvent<HTMLElement>): void {
  const native = event.nativeEvent as MouseEvent & { pointerType?: string };
  if (native.pointerType === 'touch' || native.pointerType === 'pen') return;
  const view = event.currentTarget.ownerDocument.defaultView;
  if (!view) return;
  const last = (at: Event): void => {
    if (at === native) at.preventDefault();
  };
  view.addEventListener('contextmenu', last);
  setTimeout(() => view.removeEventListener('contextmenu', last), 0);
}
