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

export type ValueEvents<T> = {
  /** Every move of a gesture: draw it, show others a ghost, store nothing. */
  onInput?: (value: T, gesture: string) => void;
  /**
   * Once, when the gesture ends: one undo step, one command. Apply it when you can: at once, or late (a store that
   * answers after a tick, a frame, a round trip). Until the value you give is the commit's, while it is still the
   * commit's `from` or one of the gesture's inputs on its way back, the part draws the commit and begins its next
   * gesture from it, so that gesture's commit has the first one's end as its `from`. Anything else you give in that
   * time is a change of yours and wins. If you never apply a commit (you refuse it), the part shows it for at most
   * 400 ms after it was sent, then goes back to the value you give; a gesture begun before then begins from the
   * refused value, and its commit's `from` says so.
   */
  onCommit: (commit: Commit<T>) => void;
  /** Esc or a lost pointer in the middle of a gesture: back to `from`; nothing was committed. */
  onCancel?: (from: T, gesture: string) => void;
};

export type ValueSpec = {
  label: string;
  value: number;
  step: number;
  /** What a double-click on the name, Reset and the menu return to. Not defaultValue. */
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
   * The value to draw: the one given, or for a moment the hook's own commit while the application has not applied it
   * yet (a store that answers late). A gesture begins from it, so a second gesture begun in that moment begins where
   * the first ended. See `onCommit`.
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
