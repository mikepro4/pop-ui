'use client';
// SpringPad: a spring set by the two things a person means, how long it feels and how much it bounces, over a picture
// of what that makes: the curve read from the time model, a mark where it feels done and one where it settles, and a
// dot that runs along it in its own time. When it settles is worked out and shown; what is stored is the model's one
// spelling. With a key nearer than it settles the picture ends at the key, and a button offers to settle on it.
//
// The picture is dragged too (sideways longer, up bouncier; a finger begins sideways, since up and down is the page's),
// and every gesture, on the picture, a control or a dial, goes through one place: one in hand at a time, many inputs, one
// commit or one cancel. During a gesture the picture
// and the line under it are written by ref and the two numbers are drawn once a frame; React draws its start and its
// end. The dot is the Web Animations API's: no frame is asked of the page, and none runs while it is not in view.
//
// Nothing under the picture moves as the spring changes: each thing in the line has the room of its widest, whatever it
// says (data-room, laid out unseen), and the button to settle on the key has a line of its own, kept while there is a key.
import { createElement as h, useEffect, useId, useMemo, useRef, useState, type JSX, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type Ref } from 'react';
import { kindOf } from '../time/ease.ts';
import { springFacts } from '../time/felt.ts';
import { spellSpring } from '../time/spring.ts';
import type { Ease } from '../time/types.ts';
import { CopyIcon } from '../icons/icons.ts';
import { announce } from './announce.ts';
import { Button } from './button.ts';
import { useTouchScope } from './density.ts';
import { DialBase } from './dial.ts';
import { watchBox } from './ease-draw.ts';
import { copyText, easeLines, EASE_KEYS, EASE_KEYS_ELSEWHERE, isKeys, pasteEase } from './ease-menu.ts';
import { easeFigures, easeTitle } from './ease-words.ts';
import { IconButton } from './icon-button.ts';
import { useLanguage } from './language.ts';
import { useLessMotion, watchNear } from './live-limit.ts';
import { typedFieldAt } from './menu-host.ts';
import { useMotionMessages, writeSeconds } from './motion-messages.ts';
import { isMenuKey, placeAt, useOwnMenu } from './part-menu.ts';
import { joinRefs, ownEvents, useBrowserLayoutEffect } from './parts.ts';
import { bentBy, BOUNCE, bouncing, FEELS, feeling, feltLimits, FIRST, isSqueezed, keyOf, pictureOf, runOf, standAt, standOn, type Marks, type Stand } from './spring-draw.ts';
import { stepFactor, writeValue } from './sums.ts';
import { Tooltip } from './tooltip.ts';
import type { Commit } from './types.ts';
import { useEaseWords } from './use-ease-words.ts';
import { useLatest, usePointerDrag } from './use-pointer-drag.ts';
import { ValueRow } from './value-row.ts';
import { useWhole, type Whole, type WholeValue } from './whole-value.ts';

export type SpringPadProps = {
  /** A spring(settles, bounce). Any other easing is shown as a spring that lands where it does, and stays what it is
   *  until something is changed; that first change commits a spring. */
  ease: Ease;
  onInput?(ease: Ease, gesture: string): void;
  /** One gesture's end; see `ValueEvents.onCommit` (return `false` when you do not apply it). */
  onCommit(c: Commit<Ease>): void;
  onCancel?(from: Ease, gesture: string): void;
  /** The seconds between the keys it arrives at: the picture ends at the key, and a spring that settles later is
   *  squeezed to land on it. */
  span?: number;
  /** Its accessible name, and its commits' label. Default "Spring". */
  label?: string;
  /** true, or the reason as words. */
  disabled?: boolean | string;
  ref?: Ref<HTMLDivElement>;
};

/** Which number a control changes. */
type Which = 'felt' | 'bounce';

const STEP_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown']);
/** The longest spelling a spring has: its room is kept beside the copy button. */
const LONGEST = spellSpring({ duration: 8.8888, bounce: 0.8888 });

export function SpringPad(props: SpringPadProps): JSX.Element {
  const { disabled = false } = props;
  const words = useMotionMessages();
  const easeWords = useEaseWords();
  const reasonId = useId();
  const locale = useLanguage();
  const root = useRef<HTMLDivElement | null>(null);
  const rootRef = useMemo(() => joinRefs<HTMLDivElement | null>(root, props.ref), [props.ref]);
  const graph = useRef<HTMLDivElement | null>(null);
  const touch = useTouchScope(() => root.current);
  const [box, setBox] = useState(FIRST);
  const label = props.label ?? words.spring;
  const off = Boolean(disabled);
  const reason = typeof disabled === 'string' ? disabled : undefined;
  const key = keyOf(props.span);
  const doc = (): Document | undefined => root.current?.ownerDocument;

  const latest = useLatest({ props, words, easeWords, key, label, off });

  // ------------------------------------------------------------------------------------------- what is written
  const written = (n: number, decimals: number, precision: number): string => writeValue(n, { locale, decimals, precision });
  const seconds = (n: number): string => writeSeconds(n, locale);
  /** A spring's numbers as they are said, how long it feels as its control has it. */
  const figures = (at: Stand) => ({
    felt: written(at.felt, 2, 3),
    settles: seconds(at.spring.duration),
    bounce: written(at.spring.bounce, 0, 3),
  });
  /** The line under the picture, a fact at a time, in figures of one width: 0.36 s and 10.0 s, 4.6% and 73%. */
  const factsOf = ({ felt, spring }: Stand): readonly string[] => {
    const past = springFacts(spring.bounce).past * 100;
    const places = past < 9.95 ? 1 : 0;
    return [words.feelsFor(seconds(felt)), words.settlesIn(seconds(spring.duration)), words.goesPast(written(past, places, places))];
  };
  const nameOf = (at: Stand): string => {
    const { felt, bounce } = figures(at);
    return words.springPicture(felt, bounce);
  };
  const squeezedWords = (at: Stand): string => (key === null ? '' : words.squeezed(seconds(at.spring.duration), seconds(key)));

  // --------------------------------------------------------------------------------------------- drawing by ref
  const marks = useRef<Partial<Record<keyof Marks, SVGElement | null>>>({});
  const mark = (name: keyof Marks) => (el: SVGElement | null) => void (marks.current[name] = el);
  const line = useRef<HTMLElement | null>(null);
  const facts = useRef<(HTMLElement | null)[]>([]);
  const note = useRef<HTMLElement | null>(null);
  const spelling = useRef<HTMLElement | null>(null);
  const dot = useRef<HTMLSpanElement | null>(null);
  const running = useRef<Animation | null>(null);
  /** The dot stands at the end: while a gesture goes on, under reduced motion, while the pad is off or out of view. */
  const rest = (): void => {
    running.current?.cancel();
    running.current = null;
  };
  /** Writes an easing into the picture and the line under it: no render. */
  const paint = (next: Ease): void => {
    const at = standOn(next, key);
    const picture = pictureOf(at.spring, key, box);
    for (const [name, attributes] of Object.entries(picture.marks)) {
      const el = marks.current[name as keyof Marks];
      for (const [attribute, value] of Object.entries(attributes)) if (el?.getAttribute(attribute) !== String(value)) el?.setAttribute(attribute, String(value));
    }
    const put = (el: Element | null | undefined, text: string): void => {
      if (el && el.textContent !== text) el.textContent = text;
    };
    put(marks.current.settlesWord, picture.squeezed ? words.marks.key : words.marks.settles);
    root.current?.toggleAttribute('data-squeezed', picture.squeezed);
    graph.current?.setAttribute('aria-label', nameOf(at));
    factsOf(at).forEach((says, i) => put(facts.current[i], says));
    const spring = kindOf(next) === 'spring';
    line.current?.toggleAttribute('hidden', !spring);
    note.current?.toggleAttribute('hidden', spring);
    put(spelling.current, next);
    if (dot.current) Object.assign(dot.current.style, standAt(picture, box));
  };
  const painter = useLatest(paint);
  const rowsHear = useRef<() => void>(() => {});

  // ------------------------------------------------------------------------------------ one gesture over the whole
  const say = (at: Ease): void => {
    const { words: w, easeWords: e, key: k } = latest.current;
    const stand = standOn(at, k);
    if (kindOf(at) !== 'spring') {
      // By its kind and its numbers: the names of the library's curves would bring them all into this pad.
      announce(e.easeSaid(easeTitle(at, e, []), easeFigures(at, e)), doc());
      return;
    }
    const { felt, settles, bounce } = figures(stand);
    announce([w.springSaid(felt, settles, bounce), isSqueezed(stand.spring, k) ? squeezedWords(stand) : ''].filter(Boolean).join('. '), doc());
  };
  const { run, value: ease, reached, ended } = useWhole<Ease>({
    value: props.ease,
    events: props,
    // The first change of an easing that is not a spring says what it did.
    label: (from, next) => (kindOf(from) !== 'spring' && kindOf(next) === 'spring' ? words.becameSpring : label),
    off,
    paint: (next) => {
      rest();
      painter.current(next);
      rowsHear.current();
    },
    say,
    view: () => doc()?.defaultView,
  });

  // --------------------------------------------------------------------------------------- the picture's own drag
  const grip = useRef<{ from: Stand; x: number; y: number; dx: number; dy: number; now: Ease } | null>(null);
  const drag = usePointerDrag<HTMLDivElement>({
    disabled: off,
    touchAction: 'pan-y',
    // A press stops what still runs (a dial let go with speed): it ends there, as its own gesture.
    onPress: () => run.settle(),
    // A thumb that scrolls the page sets nothing, and keeps nothing still being typed: more down than across is the page's.
    accept: (at) => at.pointerType !== 'touch' || Math.abs(at.dy) <= Math.abs(at.dx),
    onStart: (at) => {
      const from = run.take(at.gesture);
      if (from === null) return false;
      grip.current = { from: standOn(from, latest.current.key), x: 0, y: 0, dx: 0, dy: 0, now: from };
      return true;
    },
    onMove: (at) => {
      const g = grip.current;
      if (!g) return;
      // ⌥ makes the travel and the marks ten times finer; ⇧ holds both to every tenth mark.
      const fine = stepFactor(at);
      g.x += (at.dx - g.dx) * Math.min(1, fine);
      g.y += (at.dy - g.dy) * Math.min(1, fine);
      Object.assign(g, { dx: at.dx, dy: at.dy, now: bentBy(g.from, g.x, g.y, fine) });
      run.input(g.now, at.gesture);
    },
    onEnd: (at, moved) => {
      const g = grip.current;
      grip.current = null;
      if (g && moved) run.commit(g.now, at.gesture);
    },
    onCancel: (gesture) => {
      grip.current = null;
      run.cancel(gesture);
    },
  });
  const graphRef = useMemo(
    () => (el: HTMLDivElement | null) => {
      graph.current = el;
      return drag.ref(el);
    },
    [drag.ref],
  );
  // Once the spring is in hand the page scrolls no more, wherever the finger goes: not every browser keeps to the way the
  // touch began.
  useEffect(() => {
    const el = graph.current;
    const still = (event: TouchEvent): void => {
      if (grip.current && event.cancelable) event.preventDefault();
    };
    el?.addEventListener('touchmove', still, { passive: false });
    return () => el?.removeEventListener('touchmove', still);
  }, []);
  useBrowserLayoutEffect(() => {
    const el = graph.current;
    if (!el) return;
    return watchBox(el, (w, hh) => {
      if (w > 0 && hh > 0) setBox((was) => (was.w === w && was.h === hh ? was : { w, h: hh }));
    });
  }, []);
  // After every render the picture shows what is drawn: the easing given, or what a gesture in hand has reached.
  useBrowserLayoutEffect(() => paint(reached.current ?? ease));

  // ------------------------------------------------------------------------------------------------- the dot's run
  const less = useLessMotion();
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = graph.current;
    if (!el) return;
    if (!el.ownerDocument.defaultView?.IntersectionObserver) {
      setNear(true);
      return;
    }
    return watchNear(el, 0, setNear);
  }, []);
  const busy = run.begun() !== undefined;
  const runs = near && !less && !off && !busy;
  useEffect(() => {
    const el = dot.current;
    if (!runs || !el || typeof el.animate !== 'function') return;
    const { frames, duration } = runOf(pictureOf(standOn(ease, key).spring, key, box));
    const animation = el.animate(frames, { duration, iterations: Infinity });
    // A cancelled animation's finished promise is rejected: nobody waits for it.
    animation.finished?.catch(() => undefined);
    running.current = animation;
    return rest;
  }, [runs, ease, key, box.w, box.h, ended]);

  // --------------------------------------------------------------------------------------------- the keys, the menu
  const paste = (): void => pasteEase(doc(), easeWords, (next) => void run.set(next, 'menu'));
  const lines = easeLines({ ease, words: easeWords, doc, disabled: off, set: (next) => void run.set(next, 'menu') });
  const menu = useOwnMenu(root, off ? [] : lines, 'easing', {
    name: label,
    // A hold on a number, a dial or a button is theirs; on the row the pad stands in it is the pad's. (A row takes a
    // right click on its number before the pad hears it.)
    accepts: (target, how) => {
      const control = how === 'touch' ? target.closest('.pu-value-row, .pu-dial, button') : null;
      return control === null || !root.current?.contains(control);
    },
    before: (how) => {
      if (how === 'touch') drag.cancel();
    },
    from: () => (doc()?.activeElement as HTMLElement | null) ?? root.current,
  });
  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    const target = event.target as Element;
    if (event.defaultPrevented || off || typedFieldAt(target)) return;
    if (isMenuKey(event)) {
      event.preventDefault();
      menu.show(placeAt(target), target);
    } else if (isKeys(event, EASE_KEYS.copy, doc())) {
      event.preventDefault();
      copyText(ease, doc(), easeWords.copied);
    } else if (isKeys(event, EASE_KEYS.paste, doc())) {
      event.preventDefault();
      paste();
    }
  };

  // --------------------------------------------------------------------------------------------------- drawing
  const drawn = reached.current ?? ease;
  const at = standOn(drawn, key);
  const picture = pictureOf(at.spring, key, box);
  const says = factsOf(at);
  // The widest each fact can be while a hand is on the spring: five figures where it began too short for a hundredth.
  const still = standOn(run.begun() ?? ease, key);
  const rooms = [words.feelsFor(seconds(still.felt < 0.01 ? 0.008 : 8.88)), words.settlesIn(seconds(8.88)), words.goesPast(written(8.8, 1, 1))];
  const isSpring = kindOf(drawn) === 'spring';
  /** The spring that settles on the key with the bounce there is. */
  const settled = (from: Ease, on: number): Ease => spellSpring({ duration: on, bounce: standOn(from, on).spring.bounce });
  // The button stands as it did when the gesture in hand began: it does not come and go under a hand.
  const offers = key !== null && isSqueezed(still.spring, key) && settled(still.ease, key) !== still.ease;
  const settleOnKey = (): void => {
    if (key === null || !run.set((now) => settled(now, key), 'set')) return;
    // The button goes as it is pressed: the keyboard goes to the first control, not to nothing.
    const active = doc()?.activeElement;
    if (active?.closest('.pu-springpad__settle')) root.current?.querySelector<HTMLElement>('[role="slider"]')?.focus({ preventScroll: true });
  };
  const describedBy = reason ? reasonId : undefined;

  return h(
    'div',
    {
      ref: rootRef,
      className: 'pu-springpad',
      role: 'group',
      'aria-label': label,
      'aria-describedby': describedBy,
      'data-kind': kindOf(ease),
      'data-squeezed': picture.squeezed ? '' : undefined,
      'data-disabled': off ? '' : undefined,
      ...menu.attributes,
      ...ownEvents({ ...menu.handlers, onKeyDown }),
      // While a pointer has hold of the spring, the keys that would step it are left alone.
      onKeyDownCapture: (event: ReactKeyboardEvent<HTMLElement>) => {
        if (!STEP_KEYS.has(event.key) || !run.dragged()) return;
        event.preventDefault();
        event.stopPropagation();
      },
    },
    h(Tooltip, {
      label,
      more: words.dragHow,
      kind: 'label',
      disabled: off || busy,
      children: h(
        'div',
        { ref: graphRef, className: 'pu-springpad__graph', role: 'img', 'aria-label': nameOf(at), 'data-pu-cursor': off ? undefined : 'arrow' },
        h(
          'svg',
          { className: 'pu-springpad__svg', viewBox: `0 0 ${box.w} ${box.h}`, 'aria-hidden': true, focusable: 'false' },
          h('line', { ref: mark('zero'), className: 'pu-springpad__zero', ...picture.marks.zero }),
          h('line', { ref: mark('one'), className: 'pu-springpad__one', ...picture.marks.one }),
          h('line', { ref: mark('feels'), className: 'pu-springpad__feels', ...picture.marks.feels }),
          h('line', { ref: mark('settles'), className: 'pu-springpad__settles', ...picture.marks.settles }),
          h('path', { ref: mark('curve'), className: 'pu-springpad__curve', ...picture.marks.curve }),
          h('text', { ref: mark('feelsWord'), className: 'pu-springpad__word', ...picture.marks.feelsWord }, words.marks.feels),
          h('text', { ref: mark('settlesWord'), className: 'pu-springpad__word', ...picture.marks.settlesWord }, picture.squeezed ? words.marks.key : words.marks.settles),
        ),
        h('span', { ref: dot, className: 'pu-springpad__dot', style: standAt(picture, box) }),
      ),
    }),
    h(Controls, { run, reached, hears: rowsHear, ease, base: still, keyAt: key, touch, disabled, openMenu: (from) => menu.show({ ...placeAt(from), how: 'hold' }) }),
    h(
      'div',
      { className: 'pu-springpad__read' },
      // The facts, and what is said in their place while the easing is not a spring: one place, as large as the larger.
      h(
        'span',
        { className: 'pu-springpad__says' },
        h(
          'span',
          { ref: line, className: 'pu-springpad__facts', hidden: !isSpring },
          says.map((fact, i) => h('span', { key: i, ref: (el: HTMLElement | null) => void (facts.current[i] = el), className: 'pu-springpad__fact', 'data-room': rooms[i] }, fact)),
        ),
        h('span', { ref: note, className: 'pu-springpad__note', hidden: isSpring }, words.shownAsSpring),
      ),
      h(
        'span',
        { className: 'pu-springpad__stored', 'data-room': LONGEST },
        // In a line of its own, so the mono face stands on the same foot as the words beside it.
        h('span', { className: 'pu-springpad__line' }, h('code', { ref: spelling, className: 'pu-springpad__spelling' }, drawn)),
        h(IconButton, {
          className: 'pu-springpad__copy',
          icon: CopyIcon,
          label: easeWords.copyEasing,
          keys: EASE_KEYS.copy,
          otherKeys: EASE_KEYS_ELSEWHERE.copy,
          disabled: off,
          onClick: () => copyText(ease, doc(), easeWords.copied),
        }),
      ),
    ),
    key === null
      ? null
      : h(
          'div',
          { className: 'pu-springpad__key' },
          offers ? h(Button, { className: 'pu-springpad__settle', tone: 'quiet', more: squeezedWords(still), disabled: off, onClick: settleOnKey, children: words.settleOnKey }) : null,
        ),
    reason ? h('span', { id: reasonId, className: 'pu-springpad__reason' }, reason) : null,
    menu.menu,
  );
}

type ControlsProps = {
  run: Whole<Ease>;
  reached: WholeValue<Ease>['reached'];
  /** Where the pad tells the controls that a gesture has moved: they alone are drawn again, once a frame. */
  hears: { current: () => void };
  ease: Ease;
  /** What the pad stood on as the gesture in hand began: the ends of a control stay where they were while it is held. */
  base: Stand;
  keyAt: number | null;
  touch: boolean;
  disabled: boolean | string;
  /** The easing's menu, held for on a dial's name or its number: the pad's own, opened there. */
  openMenu(from: Element): void;
};

/** The two numbers: tracks in rows at a desk, dials under a finger. Each changes the spring the gesture began from. */
function Controls(props: ControlsProps): JSX.Element {
  const { run, reached, hears, base, touch, disabled, openMenu } = props;
  const words = useMotionMessages();
  const [, again] = useState(0);
  useBrowserLayoutEffect(() => {
    hears.current = () => again((n) => n + 1);
    return () => {
      hears.current = () => {};
    };
  }, [hears]);
  const box = useRef<HTMLDivElement | null>(null);
  const letGo = { felt: useRef<(() => void) | null>(null), bounce: useRef<(() => void) | null>(null) };
  const at = standOn(reached.current ?? props.ease, props.keyAt);
  const control = (which: Which): JSX.Element => {
    const { step, reset } = which === 'felt' ? FEELS : BOUNCE;
    const [min, max] = which === 'felt' ? feltLimits(base) : [BOUNCE.min, BOUNCE.max];
    const made = (from: Stand, n: number): Ease => (which === 'felt' ? feeling(from, n) : bouncing(from, n));
    const stops = (): void => letGo[which].current?.();
    const shared = {
      key: which,
      label: words[which === 'felt' ? 'feels' : 'bounce'],
      value: which === 'felt' ? at.felt : at.spring.bounce,
      min,
      max,
      step,
      resetValue: reset,
      ...(which === 'felt' ? { unit: 's' } : {}),
      disabled,
      onInput: (n: number, gesture: string): void => {
        const from = run.take(gesture, stops);
        if (from !== null) run.input(made(standOn(from, props.keyAt), n), gesture);
      },
      // The spring is held as a whole for a store that is late, not one number of it: the number follows what is given.
      onCommit: (c: Commit<number>): void => {
        const from = run.take(c.gesture, stops);
        if (from !== null) run.commit(made(standOn(from, props.keyAt), c.value), c.gesture, c.gesture.startsWith('reset:') && kindOf(from) === 'spring' ? c.label : undefined);
        return false as unknown as void;
      },
      onCancel: (_from: number, gesture: string): void => run.cancel(gesture),
    };
    const held = (): void => {
      const head = box.current?.querySelectorAll('.pu-dial__head')[which === 'felt' ? 0 : 1];
      if (head) openMenu(head);
    };
    return touch ? h(DialBase, { ...shared, letGo: letGo[which], onMenu: held }) : h(ValueRow, { ...shared, look: 'track' });
  };
  // A press on one dial stops the other's scale still running, as a press on the picture does.
  const stopOther = (event: ReactPointerEvent<HTMLElement>): void => {
    const going = event.currentTarget.querySelector('.pu-dial[data-running]');
    if (going && !going.contains(event.target as Node)) run.settle();
  };
  return h('div', { ref: box, className: 'pu-springpad__controls', 'data-form': touch ? 'dials' : 'rows', onPointerDownCapture: stopOther }, control('felt'), control('bounce'));
}
