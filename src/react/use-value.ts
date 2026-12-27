'use client';
// The value contract as one hook. A scrub on a name or a letter, a drag along a track, the keys, typed sums with
// units, and reset all follow one rule: while a gesture goes on, every change is input (draw it, store nothing);
// when it ends, it commits exactly once (one undo step, one command); Esc in the middle commits nothing and puts the
// value back. A gesture that ends where it began commits nothing.
//
// One gesture at a time: while a scrub or a track drag is live, key presses on the value are left alone (the drag
// owns the value until it ends or is cancelled). A drag that starts while a held key or a typed step is still live
// ends that gesture first (its one commit) and carries on from where it left the value, so neither writes over the
// other. A value that is not a finite number is never sent as input and never committed.
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { announce } from './announce.ts';
import { useCommitHold } from './commit-hold.ts';
import { isComposed } from './composed.ts';
import { registerField } from './fields.ts';
import { nextGesture } from './gesture.ts';
import { endsRun, escapedKey } from './key-steps.ts';
import { useLanguage } from './language.ts';
import { askKeys } from './match-keys.ts';
import { useMessages } from './messages-provider.ts';
import { decimalsOf, precisionOf, readTyped, settleValue, stepFactor, writeValue } from './sums.ts';
import { keepTyped as keepTypedElsewhere, useTyping } from './typing.ts';
import type { GestureKind, PointerHandlers, UseValue, UseValueOptions } from './types.ts';
import { createPointerDrag, useLatest, type DragAt, type DragEngineOptions, type PointerDrag } from './use-pointer-drag.ts';

/** What a field shows, as its placeholder, when its value is not a finite number. */
export const NO_VALUE = '–';

// A pointer gesture (scrub or track drag) or a key gesture while it goes on. `base` and `baseAt` move whenever ⇧ or
// ⌥ changes mid-gesture, so a new factor carries on from where the value is instead of jumping.
type Running = {
  gesture: string;
  from: number;
  /** What its cancel hands back (commit-hold.ts): decided as it began. */
  back: () => number;
  current: number;
  factor: number;
  base: number;
  baseAt: number;
  /** The travel at the last move, where `current` was worked out. */
  lastAt: number;
  sent: boolean;
};

/** A key gesture: the keys down in it. Arrows (and Page Up, Page Down) held together are one gesture (`joins`);
 *  Home and End are each a gesture of their own. */
type KeyRun = Running & { down: Set<string>; joins: boolean; detach: () => void };

// A typing session runs from focus to ↵, ⇥, leaving the field, a press elsewhere (typing.ts), or Esc.
type Typing = { gesture: string; entry: number; back: () => number; current: number; sent: boolean };

const STEP_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End']);
/** The keys that step from where the value is: held together, they are one gesture. */
const JOINED_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown']);

/**
 * What a part built on a value asks of it beyond its spec (Angle's turn, the two numbers of a Pair or a ValueRange):
 * the keys, the drags, the typing and the arithmetic stay these, and only what is said here differs. Inside POP UI only.
 */
export type ValueCore = {
  /** Brings a number into range before it is rounded and held inside its limits: a turn past 180° goes on from −180°. */
  bring?: (value: number) => number;
  /** Where an arrow with ⇧ goes from a value, in place of ten steps; undefined: ten steps after all. */
  leap?: (at: number, direction: 1 | -1) => number | undefined;
  /** A drag of the part's own, about a middle (turn.ts); read once, as the part is made. */
  turn?: (kit: DragKit) => PointerDrag;
  /** A track longer than this number's own limits (another number on it leaves it less): its least, and its length in units. */
  lane?: { from: number; length: number };
  /** The element a drag along the track is measured on, when it is not the one pressed. */
  laneElement?: () => HTMLElement | null;
  /** A gesture begins: ends one of another number of the same thing, and says where this one then begins. */
  before?: () => number | undefined;
  /** Another number of the same thing is being dragged: its drag owns them both, and keys here are left alone. */
  busy?: () => boolean;
};

/** What a drag of a part's own is given of the value: its beginning, its moves and its ends are the value's. */
export type DragKit = {
  /** What comes before the drag begins: what is typed anywhere but in what was pressed is kept. */
  first(pressed: Element): void;
  off(): boolean;
  step(): number;
  running(): Running | null;
  begin(at: DragAt): void;
  /** A change of ⇧ or ⌥ carries on from where the value is: `travel` in the drag's own measure. */
  rebase(run: Running, at: DragAt, travel: number): void;
  /** The value goes to `to`, rounded and held inside its limits: shown, and sent as input. */
  move(run: Running, to: number): void;
  end(): void;
  cancelled(gesture: string): void;
};

/** A value as the parts built on it hold it: what useValue gives, and what they need to join two into one. */
export type ValueInside = UseValue & {
  /** On the element of the part's own drag (`turn`); undefined for a value with none. */
  turnProps: (PointerHandlers & { onDoubleClick(event?: { currentTarget: Element }): void }) | undefined;
  /** Writes a number to the field and to what `draw` draws, outside React. */
  show(value: number): void;
  /** The number as it is written, and as a reader hears it, with its unit's name. */
  write(value: number): string;
  say(value: number): string;
  /** Ends whatever gesture is live: a held key or typing with its commit, a drag with its cancel. Says where it left the value. */
  settle(): number | undefined;
  /** A drag (a scrub, a track, a turn) is live. */
  dragged(): boolean;
};

export function useValue(options: UseValueOptions): UseValue {
  return useValueInside(options);
}

export function useValueInside(options: UseValueOptions, core: ValueCore = {}): ValueInside {
  const messages = useMessages();
  const locale = useLanguage();
  const latest = useLatest({ options, messages, locale, core });

  const [scrubbing, setScrubbing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [typed, setTyped] = useState<number | null>(null);

  const input = useRef<HTMLInputElement | null>(null);
  const pointer = useRef<Running | null>(null);
  const keyRun = useRef<KeyRun | null>(null);
  // Keys still down when Esc took their gesture back: their repeats start nothing until a key is freshly pressed.
  const [escaped] = useState(escapedKey);
  const typing = useRef<Typing | null>(null);
  const draftRef = useRef<string | null>(null);
  // Ends a held key or a typing session that has sent input, as its own commit, before a drag starts; returns the
  // value it left, or undefined when none was live. Written further down, read by the drags.
  const settleOthers = useRef<() => number | undefined>(() => undefined);
  // A commit sent and not yet applied by the application: drawn, and the next gesture begins from it (commit-hold.ts).
  const hold = useCommitHold<number>(() => input.current?.ownerDocument.defaultView);
  const value = hold.read(options.value);

  // Helpers that read the latest options, so the handlers can stay the same between renders.
  const tools = useMemo(() => {
    const now = () => latest.current.options;
    /** The value a gesture begins from: the one given, or a commit of ours the application has not applied yet. */
    const held = () => hold.read(now().value);
    const precision = () => now().precision ?? precisionOf(now().step);
    const settle = (value: number) => settleValue(latest.current.core.bring?.(value) ?? value, { min: now().min, max: now().max, precision: precision() });
    const write = (value: number) => {
      const o = now();
      return o.format ? o.format(value) : writeValue(value, { locale: latest.current.locale, decimals: decimalsOf(o.step), precision: precision() });
    };
    // The number in the field follows a gesture by its ref, so React need not render per move; `draw` lets a part
    // that writes the number itself (a track, its fill) do the same.
    const show = (value: number) => {
      const field = input.current;
      const written = Number.isFinite(value) ? write(value) : '';
      if (field && field.ownerDocument.activeElement !== field) field.value = written;
      now().draw?.(value, written);
    };
    // With several numbers shown, one set on purpose (typed, reset, pasted) is new to some of them also when it is the one
    // the value has. It is told here: to `commit` that is a gesture come back where it began. Says whether the application
    // took it; undefined when it is no such change.
    const setAll = (value: number, from: number, gesture: string, label?: string): boolean | undefined =>
      !now().mixed || value !== from ? undefined : (now().onCommit({ value, from, gesture, label: label ?? now().label }) as unknown) !== false;
    const sendInput = (run: Running | Typing, value: number) => {
      if (!Number.isFinite(value)) return;
      const first = !run.sent;
      const changed = value !== run.current;
      run.current = value;
      run.sent = true;
      if (first || changed) now().onInput?.(value, run.gesture);
    };
    /** Where the commit leaves the value: where it was, when the application answers `false`. Undefined with nothing to commit. */
    const commit = (value: number, from: number, gesture: string, label?: string): number | undefined => {
      if (!Number.isFinite(value) || value === from) return undefined;
      hold.keep({ value, from });
      const answer: unknown = now().onCommit({ value, from, gesture, label: label ?? now().label });
      hold.answer(answer);
      return answer === false ? from : value;
    };
    return { now, held, precision, settle, write, show, setAll, sendInput, commit };
  }, [latest, hold]);

  // ------------------------------------------------------------------ pointer gestures: the scrub and the track

  const drags = useMemo(() => {
    const { now, held, settle, show, sendInput, commit } = tools;
    // Before a drag begins: what is typed or stepped in this very value, or in another number of the same thing, ends
    // first, and the drag goes on from where that left it, whatever the store has made of it so far. Then what is typed
    // anywhere else is kept.
    let left: number | undefined;
    const first = (pressed: Element): void => {
      left = settleOthers.current() ?? latest.current.core.before?.();
      keepTypedElsewhere(pressed);
    };
    const begin = (at: DragAt): Running => {
      const from = left ?? held();
      return { gesture: at.gesture, from, back: hold.start(from), current: from, factor: stepFactor(at), base: from, baseAt: 0, lastAt: 0, sent: false };
    };
    const rebase = (run: Running, at: DragAt, travel: number) => {
      const factor = stepFactor(at);
      if (factor !== run.factor) {
        run.base = run.current;
        run.baseAt = run.lastAt;
        run.factor = factor;
      }
      run.lastAt = travel;
    };
    // A gesture that sent input ends in one commit, or one cancel when it came back where it began.
    const end = (run: Running) => {
      pointer.current = null;
      if (commit(run.current, run.from, run.gesture) === undefined && run.sent) now().onCancel?.(run.back(), run.gesture);
    };
    const cancelled = (gesture: string) => {
      const run = pointer.current;
      if (!run || run.gesture !== gesture) return;
      pointer.current = null;
      show(run.from);
      now().onCancel?.(run.back(), gesture);
    };

    // A hold that was answered, by its own menu or by what is round it, moves no value, and is no click on the field.
    const onLapse = (): void => {};

    // Scrub: one step per `pixelsPerStep` of travel in the element's own pixels; ⇧ ten steps, ⌥ a tenth.
    const scrubOptions = (): DragEngineOptions => ({
      units: 'px',
      disabled: !!now().disabled,
      onLapse,
      onStart: (at) => {
        pointer.current = begin(at);
        setScrubbing(true);
      },
      onMove: (at) => {
        const run = pointer.current;
        if (!run) return;
        rebase(run, at, at.dx);
        const o = now();
        const steps = Math.round((at.dx - run.baseAt) / (o.pixelsPerStep ?? 2));
        const value = settle(run.base + steps * o.step * run.factor);
        show(value);
        sendInput(run, value);
      },
      onEnd: (_at, moved) => {
        const run = pointer.current;
        if (moved && run) {
          setScrubbing(false);
          end(run);
          return;
        }
        // A press that did not travel is a click: it goes to the field, ready to type over.
        const field = input.current;
        if (field && !now().disabled) {
          field.focus();
          field.select();
        }
      },
      onCancel: (gesture) => {
        setScrubbing(false);
        cancelled(gesture);
      },
    });

    // Track: the value moves by the travel's share of the width times the range; nothing jumps to the press.
    // ⌥ makes the travel ten times finer and the grid a tenth of a step; ⇧ keeps the travel and holds the value
    // to every tenth step.
    const trackOptions = (): DragEngineOptions => ({
      units: 'share',
      axis: 'x',
      disabled: !!now().disabled,
      onLapse,
      onStart: (at) => {
        pointer.current = begin(at);
        setDragging(true);
      },
      onMove: (at) => {
        const run = pointer.current;
        if (!run) return;
        rebase(run, at, at.dx);
        const o = now();
        const { lane } = latest.current.core;
        const range = lane?.length ?? (o.min !== undefined && o.max !== undefined ? o.max - o.min : o.step * 100);
        const speed = run.factor < 1 ? run.factor : 1;
        const grid = o.step * run.factor;
        const origin = lane?.from ?? o.min ?? 0;
        const raw = run.base + (at.dx - run.baseAt) * range * speed;
        const value = settle(grid > 0 ? origin + Math.round((raw - origin) / grid) * grid : raw);
        show(value);
        sendInput(run, value);
      },
      onEnd: (_at, moved) => {
        const run = pointer.current;
        if (moved && run) {
          setDragging(false);
          end(run);
        }
      },
      onCancel: (gesture) => {
        setDragging(false);
        cancelled(gesture);
      },
    });

    const kit: DragKit = {
      first,
      off: () => !!now().disabled,
      step: () => now().step,
      running: () => pointer.current,
      begin: (at) => {
        pointer.current = begin(at);
        setDragging(true);
      },
      rebase,
      move: (run, to) => {
        const value = settle(to);
        show(value);
        sendInput(run, value);
      },
      end: () => {
        const run = pointer.current;
        if (!run) return;
        setDragging(false);
        end(run);
      },
      cancelled: (gesture) => {
        setDragging(false);
        cancelled(gesture);
      },
    };
    return {
      scrub: createPointerDrag(scrubOptions, 'scrub', first),
      track: createPointerDrag(trackOptions, 'drag', first),
      turn: latest.current.core.turn?.(kit),
    };
  }, [tools]);

  const handlersFor = useCallback(
    (drag: PointerDrag): PointerHandlers => ({
      onPointerDown: (event: ReactPointerEvent<HTMLElement>) => drag.press(event.nativeEvent, latest.current.core.laneElement?.() ?? event.currentTarget),
      onPointerMove: (event: ReactPointerEvent<HTMLElement>) => drag.move(event.nativeEvent),
      onPointerUp: (event: ReactPointerEvent<HTMLElement>) => drag.release(event.nativeEvent),
      onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => drag.abort(event.nativeEvent),
      onLostPointerCapture: (event: ReactPointerEvent<HTMLElement>) => drag.lost(event.nativeEvent),
    }),
    [],
  );

  // ------------------------------------------------------------------ one-off commits: reset and set

  // The document to speak in: the one the value is drawn in.
  const home = useCallback((element?: Element | null) => (element ?? input.current)?.ownerDocument, []);

  const resetIn = useCallback(
    (where?: Document) => {
      const { now, held, settle, setAll, commit } = tools;
      const o = now();
      if (o.disabled) return;
      const words = latest.current.messages.reset(o.label);
      const [to, from, gesture] = [settle(o.resetValue), held(), nextGesture('reset')];
      // Said where the application took it.
      if (setAll(to, from, gesture, words) ?? commit(to, from, gesture, words) === to) announce(words, where ?? home());
    },
    [tools, latest, home],
  );
  const reset = useCallback(() => resetIn(), [resetIn]);
  const onDoubleClick = useCallback((event?: { currentTarget: Element }) => resetIn(home(event?.currentTarget)), [resetIn, home]);

  const set = useCallback(
    (value: number, label?: string, kind: GestureKind = 'set') => {
      const { held, settle, setAll, commit } = tools;
      const [to, from, gesture] = [settle(value), held(), nextGesture(kind)];
      if (setAll(to, from, gesture, label) === undefined) commit(to, from, gesture, label);
    },
    [tools],
  );

  // ------------------------------------------------------------------ keys: a press, a held key's repeats, or arrows held together, is one gesture

  // Where a key moves the value from `at`, or undefined when the key is not one of the value's.
  const keyTarget = useCallback(
    (event: { key: string; shiftKey: boolean; altKey: boolean }, at: number, across: boolean): number | undefined => {
      const o = tools.now();
      const { leap } = latest.current.core;
      if (leap && event.shiftKey && (across ? /^Arrow/ : /^Arrow(Up|Down)$/).test(event.key)) {
        const to = leap(at, event.key === 'ArrowUp' || event.key === 'ArrowRight' ? 1 : -1);
        if (to !== undefined) return to;
      }
      const one = o.step * stepFactor(event);
      switch (event.key) {
        case 'ArrowUp':
          return at + one;
        case 'ArrowDown':
          return at - one;
        case 'ArrowRight':
          return across ? at + one : undefined;
        case 'ArrowLeft':
          return across ? at - one : undefined;
        case 'PageUp':
          return at + o.step * 10;
        case 'PageDown':
          return at - o.step * 10;
        case 'Home':
          return across && o.min !== undefined ? o.min : undefined;
        case 'End':
          return across && o.max !== undefined ? o.max : undefined;
        default:
          return undefined;
      }
    },
    [tools],
  );

  /** Ends the held keys' gesture, and says where that leaves the value. */
  const endKey = useCallback(
    (cancelled = false): number | undefined => {
      const run = keyRun.current;
      if (!run) return undefined;
      keyRun.current = null;
      run.detach();
      if (cancelled) {
        escaped.escaped();
        tools.show(run.from);
      }
      const left = cancelled ? undefined : tools.commit(run.current, run.from, run.gesture);
      if (left === undefined && (cancelled || run.sent)) tools.now().onCancel?.(run.back(), run.gesture);
      return left ?? run.from;
    },
    [tools, escaped],
  );
  // A key let go: the gesture ends when it was the last key down in it.
  const release = useCallback(
    (key: string) => {
      const run = keyRun.current;
      if (run?.down.delete(key) && run.down.size === 0) endKey();
    },
    [endKey],
  );

  const onKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLElement>, across = false) => {
      const o = tools.now();
      if (o.disabled || pointer.current || latest.current.core.busy?.() || event.metaKey || event.ctrlKey || !STEP_KEYS.has(event.key)) return;
      if (keyTarget(event, o.value, across) === undefined) return;
      event.preventDefault();
      if (escaped.ignores(event)) return;
      let run = keyRun.current;
      // An arrow while arrows are down joins their gesture: it steps on from the value they reached, and the gesture
      // commits once, at the last release. Home or End, or a key after them, ends the gesture in hand as its own
      // commit and begins another, as does a fresh press of a key already down in it (its release was never heard).
      const joins = JOINED_KEYS.has(event.key);
      const again = !event.repeat && !!run?.down.has(event.key);
      const other = !(joins && run?.joins) && !(event.repeat && run?.down.has(event.key));
      if (run && (again || other)) {
        endKey();
        run = null;
      }
      if (!run) {
        const view = event.currentTarget.ownerDocument.defaultView ?? window;
        const element = event.currentTarget;
        // ⌘, after which the run cannot trust its keys down (endsRun), commits it, and the keys still down then start
        // nothing until freshly pressed; so does focus leaving the element or the window.
        const stop = (): void => {
          endKey();
          escaped.escaped();
        };
        const up = (e: KeyboardEvent) => {
          if (keyRun.current && endsRun(e)) stop();
          else release(e.key);
        };
        const esc = (e: KeyboardEvent) => {
          if (!keyRun.current) return;
          if (e.key !== 'Escape') {
            if (endsRun(e)) stop();
            return;
          }
          e.preventDefault();
          e.stopImmediatePropagation();
          endKey(true);
        };
        view.addEventListener('keyup', up, true);
        view.addEventListener('keydown', esc, true);
        view.addEventListener('blur', stop);
        element.addEventListener('blur', stop);
        const from = latest.current.core.before?.() ?? tools.held();
        run = {
          down: new Set(),
          joins,
          gesture: nextGesture('key'),
          from,
          back: hold.start(from),
          current: from,
          factor: 1,
          base: from,
          baseAt: 0,
          lastAt: 0,
          sent: false,
          detach: () => {
            view.removeEventListener('keyup', up, true);
            view.removeEventListener('keydown', esc, true);
            view.removeEventListener('blur', stop);
            element.removeEventListener('blur', stop);
          },
        };
        keyRun.current = run;
      }
      run.down.add(event.key);
      const target = keyTarget(event, run.current, across);
      if (target === undefined) return;
      const value = tools.settle(target);
      tools.show(value);
      tools.sendInput(run, value);
    },
    [tools, keyTarget, endKey, escaped, release],
  );

  const cancel = useCallback(() => {
    drags.scrub.cancel();
    drags.track.cancel();
    drags.turn?.cancel();
    endKey(true);
  }, [drags, endKey]);

  // Unmounting ends everything silently: no listener is left on the window, and nothing is committed or
  // cancelled for a hook that is gone. A field may have the keyboard before this begins: in a page that a server drew,
  // and in React's StrictMode, which ends each part once as it comes and begins it again. What is typed there is heard.
  useEffect(() => {
    const field = input.current;
    if (field && field.ownerDocument.activeElement === field) beginTyping();
    return () => {
      drags.scrub.dispose();
      drags.track.dispose();
      drags.turn?.dispose();
      pointer.current = null;
      keyRun.current?.detach();
      keyRun.current = null;
      typing.current = null;
    };
  }, [drags]);

  // ------------------------------------------------------------------ typing in the field

  const setDraftText = useCallback((text: string | null) => {
    draftRef.current = text;
    setDraft(text);
  }, []);
  // Something typed or stepped here is kept by a press elsewhere too (typing.ts). Its own are the field and the well round
  // it, with its unit; the letter that scrubs it is another control.
  const listed = useTyping({
    keep: () => keepTyped(true),
    holds: (at) => {
      const field = input.current;
      return Boolean((field?.closest('.pu-value__well') ?? field)?.contains(at)) && !at.closest('.pu-value__prefix');
    },
  });

  // Keeps what was typed (or stepped by ↑ ↓) as one commit, and starts a fresh session if the field stays focused.
  const keepTyped = useCallback(
    (stay: boolean) => {
      listed.end();
      const session = typing.current;
      if (!session) return;
      const o = tools.now();
      let value = session.current;
      const text = draftRef.current;
      if (text !== null) {
        const worked = readTyped(text, { current: session.current, unit: o.unit, units: o.units, min: o.min, max: o.max });
        if (worked === null) announce(latest.current.messages.notANumber, home());
        else {
          value = tools.settle(worked);
          // Told already: below it is neither committed again nor taken back.
          if (tools.setAll(value, session.entry, session.gesture) !== undefined) session.sent = false;
        }
      }
      setDraftText(null);
      setTyped(null);
      const left = tools.commit(value, session.entry, session.gesture);
      if (left === undefined && session.sent) tools.now().onCancel?.(session.back(), session.gesture);
      const at = left ?? session.entry;
      typing.current = stay ? { gesture: nextGesture('type'), entry: at, back: hold.start(at), current: at, sent: false } : null;
    },
    [tools, latest, setDraftText, listed],
  );

  // Drops what was typed and stepped; tells the consumer to go back if it was told anything.
  const putBack = useCallback(
    (stay: boolean) => {
      listed.end();
      const session = typing.current;
      if (!session) return;
      setDraftText(null);
      setTyped(null);
      if (session.sent) tools.now().onCancel?.(session.back(), session.gesture);
      typing.current = stay ? { gesture: nextGesture('type'), entry: session.entry, back: session.back, current: session.entry, sent: false } : null;
    },
    [tools, setDraftText, listed],
  );

  const inputRef = useCallback((element: HTMLInputElement | null) => {
    input.current = element;
    // So that an undo key in this field with nothing typed or stepped goes on to the page's history.
    if (element) registerField(element, () => draftRef.current !== null || (typing.current !== null && typing.current.current !== typing.current.entry));
  }, []);

  /** The field has the keyboard: what is typed there from now on is a session, begun from the value as it is. */
  const beginTyping = useCallback((): void => {
    const value = tools.held();
    typing.current = { gesture: nextGesture('type'), entry: value, back: hold.start(value), current: value, sent: false };
  }, [tools]);

  const onFocus = useCallback(
    (event: FocusEvent<HTMLInputElement>) => {
      beginTyping();
      event.currentTarget.select();
    },
    [beginTyping],
  );

  const onBlur = useCallback(() => keepTyped(false), [keepTyped]);

  // A value changed from outside while the field has focus and nothing has been typed or stepped there yet (an undo
  // applied by the consumer's history, another person's change): the typing session starts again from it, so the
  // next ↑ steps from the value shown, not from the one the field held when it was focused.
  useEffect(() => {
    const session = typing.current;
    if (!session || session.sent || draftRef.current !== null || pointer.current || keyRun.current) return;
    if (session.entry !== value) typing.current = { ...session, entry: value, back: hold.start(value), current: value };
  }, [value, hold]);

  // Read by a drag at its start (above): a held key ends as its own commit, and so does a typing session that has
  // sent input; the drag starts from the value either left.
  settleOthers.current = () => {
    if (keyRun.current) return endKey();
    const session = typing.current;
    if (session && (session.sent || draftRef.current !== null)) {
      keepTyped(true);
      return typing.current?.entry;
    }
    return undefined;
  };

  const onChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      setDraftText(event.target.value);
      listed.begin(event.target, (event.nativeEvent as InputEvent).isComposing);
    },
    [setDraftText, listed],
  );

  const onInputKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLInputElement>) => {
      if (isComposed(event.nativeEvent)) return;
      const field = event.currentTarget;
      const o = tools.now();
      if (event.key === 'Enter') {
        event.preventDefault();
        keepTyped(true);
        queueMicrotask(() => field.select());
        return;
      }
      if (event.key === 'Tab') {
        keepTyped(false);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        putBack(false);
        field.blur();
        return;
      }
      const session = typing.current;
      if (!session) return;
      if (askKeys(event.nativeEvent, field.ownerDocument)('⌘ Z')) {
        if (draftRef.current === null && session.current === session.entry) return;
        event.preventDefault();
        event.stopPropagation();
        putBack(true);
        return;
      }
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown' && event.key !== 'PageUp' && event.key !== 'PageDown') return;
      if (o.disabled || pointer.current || latest.current.core.busy?.()) return;
      event.preventDefault();
      let at = session.current;
      if (draftRef.current !== null) {
        const worked = readTyped(draftRef.current, { current: at, unit: o.unit, units: o.units, min: o.min, max: o.max });
        if (worked !== null) at = worked;
      }
      const target = keyTarget(event, at, false);
      if (target === undefined) return;
      const value = tools.settle(target);
      setDraftText(null);
      setTyped(value);
      tools.sendInput(session, value);
      listed.begin(field);
    },
    [tools, keepTyped, putBack, keyTarget, setDraftText, listed],
  );

  // ------------------------------------------------------------------ what is shown and said

  // Written from this render's options: the handlers' `latest` is only brought up to date after the render.
  const o = options;
  const precision = o.precision ?? precisionOf(o.step);
  const shownValue = typed ?? value;
  const written = o.format ? o.format(shownValue) : writeValue(shownValue, { locale, decimals: decimalsOf(o.step), precision });
  // A value that is not a finite number is missing: nothing is written (never "NaN"), the field shows a dash, and it is
  // said as messages.noValue.
  const missing = !Number.isFinite(shownValue);
  const shown = (o.mixed && typed === null) || missing ? '' : written;
  const unitName = o.unit ? (messages.units[o.unit] ?? o.unit) : '';
  const said = o.mixed && typed === null ? messages.mixed : missing ? messages.noValue : unitName ? `${written} ${unitName}` : written;

  const onKeyUp = useCallback((event: ReactKeyboardEvent<HTMLElement>) => release(event.key), [release]);

  const scrubProps = useMemo(() => ({ ...handlersFor(drags.scrub), onDoubleClick }), [handlersFor, drags, onDoubleClick]);
  const turnProps = useMemo(() => (drags.turn ? { ...handlersFor(drags.turn), onDoubleClick } : undefined), [handlersFor, drags, onDoubleClick]);
  const write = (at: number): string => (Number.isFinite(at) ? tools.write(at) : NO_VALUE);
  const say = (at: number): string => (!Number.isFinite(at) ? messages.noValue : unitName ? `${write(at)} ${unitName}` : write(at));
  const settleAll = useCallback((): number | undefined => {
    const from = pointer.current?.from;
    if (from === undefined) return settleOthers.current();
    drags.scrub.cancel();
    drags.track.cancel();
    drags.turn?.cancel();
    return from;
  }, [drags]);
  const dragged = useCallback(() => pointer.current !== null, []);
  const trackProps = useMemo(
    () => ({
      ...handlersFor(drags.track),
      onDoubleClick,
      onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => onKeyDown(event, true),
      onKeyUp,
    }),
    [handlersFor, drags, onDoubleClick, onKeyDown, onKeyUp],
  );

  return {
    value,
    scrubbing,
    dragging,
    shown,
    said,
    scrubProps,
    trackProps,
    turnProps,
    show: tools.show,
    write,
    say,
    settle: settleAll,
    dragged,
    inputProps: {
      ref: inputRef,
      value: draft ?? shown,
      placeholder: o.mixed ? messages.mixed : missing ? NO_VALUE : undefined,
      inputMode: 'decimal',
      autoComplete: 'off',
      spellCheck: false,
      disabled: o.disabled,
      onFocus,
      onBlur,
      onChange,
      onKeyDown: onInputKeyDown,
    },
    onKeyDown,
    reset,
    set,
    cancel,
  };
}
