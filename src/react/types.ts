// The value contract's types, shared by every part of POP UI that changes something: a change is input while a
// gesture goes on, then exactly one commit when it ends, or a cancel instead of the commit.
import type { InputHTMLAttributes, KeyboardEvent, PointerEvent } from 'react';

/** One shape of commit for every component: a value, key moves, a light, a handle, a transform, an easing. */
export type Commit<T> = {
  value: T;
  /** The value when the gesture began. */
  from: T;
  /** The gesture's id, "scrub:12": its kind, a colon and a count. */
  gesture: string;
  /** What changed, in words a history can show: "Glow". */
  label: string;
};

/** The kinds of gesture a gesture id starts with. */
export type GestureKind = 'scrub' | 'drag' | 'key' | 'type' | 'reset' | 'step' | 'dial' | 'flick' | 'pad' | 'menu' | 'set' | 'rest';

/**
 * What a part tells of a value. One that stays in its place while what it edits changes (an inspector's row, and another
 * layer chosen) is given a `key` that names the thing, and not only the property, for two things may have the same number;
 * and what it tells is written to the thing it was drawn with, not to whatever is chosen by then:
 * `<ValueRow key={layer.id + ' glow'} value={layer.glow} onCommit={(c) => setGlow(layer.id, c)} … />`. An application that
 * chooses, removes or closes something by itself, or hears a press before the part does, calls `keepEdits()` first: what is
 * typed, and what a `Dial` goes on with, is kept then.
 */
export type ValueEvents<T> = {
  /**
   * Every move of a gesture: draw it, show others a ghost, store nothing. A part follows what you give it, at once:
   * if your store answers an input later than the next frame, the part draws that older value when it comes. Keep the
   * value you were last handed locally until your store answers, or leave inputs unanswered and apply the commit.
   */
  onInput?: (value: T, gesture: string) => void;
  /**
   * Once, when the gesture ends: one undo step, one command. By default a part follows what you give it, at once: if
   * your store applies a commit later than the next frame, a quick second gesture begins from the old value, and the
   * control goes back until the commit lands. Then wrap those parts in `<HoldCommits>`: inside it a part keeps its
   * commit, and begins its next gesture from it, for up to 400 ms while you give nothing new; the first different
   * value you give is drawn. An answer that leaves your value as it was (a limit you were already at, a rounding back,
   * a refusal) looks like silence to it: return `false` from `onCommit` for it, and the part goes back at once.
   *
   * Bind it to the thing that is drawn, and choose another thing at the click, as the package's lists do: chosen as the
   * pointer goes down, the next thing is drawn before what was typed for the last one is kept, and is renamed in its
   * place. A name may come for a thing that is gone: its adding was undone while the name was typed. Ignore it, or ⇧ ⌘ Z
   * cannot bring the thing back.
   */
  onCommit: (commit: Commit<T>) => void;
  /**
   * Esc, a lost pointer, or a gesture that came back where it began: put back `from`; nothing was committed. Inside
   * `<HoldCommits>`, a gesture begun from a commit you have not taken yet hands back what you gave as it began (or that
   * commit, once it has landed): never a value you have not accepted, however late the cancel.
   */
  onCancel?: (from: T, gesture: string) => void;
};

export type ValueSpec = {
  label: string;
  value: number;
  step: number;
  /** What a double-click on the name, Reset and the menu return to. Not defaultValue. NaN: there is nothing to go back to,
   *  and Reset is off. */
  resetValue: number;
  min?: number;
  max?: number;
  /** Written after the number: "px", "s", "%", "°". */
  unit?: string;
  /** Typed units turned into this value's unit: { ms: 0.001 } for a value in seconds. Added to the built-in ones. */
  units?: Readonly<Record<string, number>>;
  /** Decimals kept. Default: the step's decimals plus one. */
  precision?: number;
  format?: (value: number) => string;
};

export type PointerHandlers = {
  onPointerDown(event: PointerEvent<HTMLElement>): void;
  onPointerMove(event: PointerEvent<HTMLElement>): void;
  onPointerUp(event: PointerEvent<HTMLElement>): void;
  onPointerCancel(event: PointerEvent<HTMLElement>): void;
  onLostPointerCapture(event: PointerEvent<HTMLElement>): void;
};

export type UseValueOptions = ValueSpec &
  ValueEvents<number> & {
    disabled?: boolean;
    /** Several numbers at once, `value` one of them. A number typed, a reset or a paste sets them all, also when it is the
     *  one `value` has. */
    mixed?: boolean;
    /** Pixels of scrub for one step. Default 2. */
    pixelsPerStep?: number;
    /**
     * Called whenever a gesture shows a value without asking React to render: each move, each key step, a cancel.
     * For a part that writes the number (or a fill) to its own elements by ref, as the hook does for the field.
     */
    draw?: (value: number, written: string) => void;
  };

export type UseValue = {
  /**
   * The value to draw: the one given; inside `<HoldCommits>`, for a moment the hook's own commit while the application
   * is silent about it (a store that applies commits late). A gesture begins from it. See `onCommit`.
   */
  value: number;
  /** True from the moment a scrub passes its slop to its end; set at those two moments only. */
  scrubbing: boolean;
  /** True from the moment a track drag passes its slop to its end; set at those two moments only. */
  dragging: boolean;
  /** The number as written; empty when mixed or when the value is not a finite number. */
  shown: string;
  /** The number with its unit's name: "0.64 seconds". For aria-valuetext. messages.noValue when the value is not a finite number. */
  said: string;
  /** On a name or a letter. */
  scrubProps: PointerHandlers & { onDoubleClick(): void };
  /** On a track. */
  trackProps: PointerHandlers & {
    onDoubleClick(): void;
    onKeyDown(event: KeyboardEvent<HTMLElement>): void;
    onKeyUp(event: KeyboardEvent<HTMLElement>): void;
  };
  /** On the input of a field. */
  inputProps: InputHTMLAttributes<HTMLInputElement> & { ref: (element: HTMLInputElement | null) => void };
  /** The keys, for an element of your own; `across` makes ← → step as well, and Home and End go to the limits. */
  onKeyDown(event: KeyboardEvent<HTMLElement>, across?: boolean): void;
  /** Commits resetValue (gesture "reset"). */
  reset(): void;
  /** A commit of its own: gesture "set", or the kind given ("menu" for a line of a menu). */
  set(value: number, label?: string, kind?: GestureKind): void;
  /** Ends a live gesture as Esc does. */
  cancel(): void;
};
