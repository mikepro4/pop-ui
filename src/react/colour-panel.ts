'use client';
// What stands in a ColourPicker, in its popover, its sheet or in place: the named colours, then those in use and the
// recent; the field of strength and light with its hue strip (HSV, where every point is a colour a screen shows); the
// opacity; the code; the exact numbers in OKLCH, or under a finger three Dials whose scales are drawn in the colours
// they lead to.
//
// One gesture at a time runs here (`Run`), whatever it is made with: a drag, a held key, a number, a dial. Its moves are
// inputs, drawn outside React (the puck, the thumbs, the code, the numbers), and it ends in one commit, or in one
// cancel when it came back where it began, at Esc, and when the picker goes away.
import {
  createElement as h,
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent,
  type FocusEvent as ReactFocusEvent,
  type HTMLAttributes,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { parseColour, toHex, toOklch } from '../colour/colour.ts';
import { EyedropperIcon } from '../icons/icons.ts';
import { announce } from './announce.ts';
import type { Choice } from './choice.ts';
import { atHsv, atLch, atOpacity, atShare, readingIn, readingOf, readingTyped, scaleOf, type Reading } from './colour-reading.ts';
import { useColourMessages, type ColourMessages } from './colour-messages.ts';
import { DialBase } from './dial.ts';
import { nextGesture } from './gesture.ts';
import { IconButton } from './icon-button.ts';
import { keySteps } from './key-steps.ts';
import { keyboardOf, matchKeys } from './match-keys.ts';
import { typedFieldAt } from './menu-host.ts';
import { overIt } from './over-menu.ts';
import { followed, resolveColour, usePaletteGroups, type LinkedColour, type PaletteColour } from './palette-context.ts';
import { joinRefs, ownEvents, useBrowserLayoutEffect, warnOnce } from './parts.ts';
import { RowContext } from './row-context.ts';
import { useScreenPick, type PickFromScreen } from './screen-pick.ts';
import { goRound, stepFactor, writeValue } from './sums.ts';
import { Swatch } from './swatch.ts';
import { TextField } from './text-field.ts';
import type { Commit } from './types.ts';
import { useLatest, usePointerDrag, type DragAt } from './use-pointer-drag.ts';
import { Value } from './value.ts';

export type ColourPanelProps = {
  choice: Choice<LinkedColour>;
  onInput?: ((value: LinkedColour, gesture: string) => void) | undefined;
  onCancel?: ((from: LinkedColour, gesture: string) => void) | undefined;
  palette: readonly PaletteColour[];
  used: readonly string[];
  recent: readonly string[];
  alpha: boolean;
  mixed: boolean;
  touch: boolean;
  pickFromScreen: PickFromScreen | undefined;
  /** Its name when it stands in place; in a popover the dialog has it. */
  named?: string | undefined;
  /** What was committed, for the recent colours. */
  onKept(hex: string): void;
  field: RefObject<HTMLDivElement | null>;
  root: RefObject<HTMLDivElement | null>;
};

/** How long the words about a colour brought in stand (ms). */
export const BROUGHT_MS = 2000;
/** How far above the finger the loupe stands, and so near the field's top that it stands beside it instead. */
const LOUPE_AWAY = 84;
const LOUPE_ROOM = 108;

/** The keyboard comes to the whole of a field, as to a number's: by ⇥, and by a press that chooses no part of it. Back from
 *  a menu that stood over it, or from another window, it finds the field as it was left. */
function useWhole(): HTMLAttributes<HTMLElement> {
  const [come] = useState(() => {
    let [pressed, left] = [false, false];
    /** The field of an event that is its own. (A menu over it is drawn elsewhere on the page, and its events come through here too.) */
    const own = ({ currentTarget, target }: { currentTarget: HTMLElement; target: EventTarget }): HTMLInputElement | null =>
      currentTarget.contains(target as Node) && (target as HTMLElement).localName === 'input' ? (target as HTMLInputElement) : null;
    return {
      onPointerDown(event: ReactPointerEvent<HTMLElement>): void {
        const field = own(event);
        pressed = field !== null && field !== field.ownerDocument.activeElement;
      },
      onFocus(event: ReactFocusEvent<HTMLElement>): void {
        const field = own(event);
        if (!field) return;
        if (!left) field.select();
        left = false;
      },
      onBlur(event: ReactFocusEvent<HTMLElement>): void {
        const field = own(event);
        if (field) left = field.ownerDocument.activeElement === field || overIt(event.relatedTarget as Element | null, field);
      },
      onClick(event: ReactMouseEvent<HTMLElement>): void {
        const field = own(event);
        if (field && pressed && field === field.ownerDocument.activeElement && field.selectionStart === field.selectionEnd) field.select();
        pressed = false;
      },
    };
  });
  return come;
}

const SCALES = ['hue', 'strength', 'light'] as const;
/** The whole round of hues along its dial, 8 px a degree, as an Angle's. */
const HUE_SPAN = 2880;
const roundHue = (at: number): number => goRound(at, 0, 360);

const share = (n: number): number => Math.min(1, Math.max(0, n));
const percent = (n: number): string => `${Math.round(n * 100)}%`;
const rounded = (n: number, digits: number): number => Number(n.toFixed(digits));
/** A code as it is read: in capitals. */
export const codeOf = (hex: string): string => hex.toUpperCase();

/** Whether two colours are seen as one: by their opacity too only where it is kept. */
export const sameSeen = (a: string, b: string, alpha: boolean): boolean => (alpha ? a === b : a.slice(0, 7) === b.slice(0, 7));

/** Says a colour once it is changed, by its code, its name and its description. */
export function sayColour(hex: string, name: string | null, words: ColourMessages, where: Document | undefined, more = ''): void {
  const [l, c, hue] = toOklch(parseColour(hex)!);
  announce(words.said(codeOf(hex), name, words.describe(l, c, hue)) + (more ? `. ${more}` : ''), where);
}

// ------------------------------------------------------------------------------------------------ the gesture

/** The value as it is given, its reading, and whether it could be read. */
type Standing = { given: LinkedColour; reading: Reading; known: boolean };

type Live = {
  gesture: string;
  from: LinkedColour;
  back: () => LinkedColour;
  base: Reading;
  now: Reading;
  /** The colour drawn as it began (null when none could be read, or several differ: any colour is then a change), and the
   *  last one the application was told. */
  began: string | null;
  told: string | null;
  brought: boolean;
  /** Where the colour stood as it began. */
  stood: Standing;
  /** Lets go of what makes it (a dial's scale still running, a finger on it), when another gesture ends it. */
  letGo: (() => void) | undefined;
};

type Run = {
  /** What the gesture began from; begins it if it is new, and ends the one in hand first. */
  base(gesture: string, letGo?: () => void): Reading;
  now(): Reading;
  /** An input. `brought`: it was asked for past what a screen shows. */
  tell(next: Reading, gesture: string, brought?: boolean): void;
  /** Its end, at `last` when given: one commit, or a cancel when it came back. False when nothing was committed. */
  end(gesture: string, last?: Reading, brought?: boolean): unknown;
  drop(gesture: string): void;
  /** Ends whatever is in hand, as its own gesture. */
  settle(): void;
  /** The pointer has hold of the colour. */
  dragged(): boolean;
};

// ------------------------------------------------------------------------------------------------ the field, a strip

type SlideProps = {
  className: string;
  label: string;
  /** The value a reader counts: now, and the most. */
  now: number;
  most: number;
  said: string;
  run: Run;
  /** The reading at a place of it, in shares from its start and its top. */
  at(x: number, y: number, base: Reading): Reading;
  /** The reading a key gives (`by` 1, 10 or 0.1); null when the key is not its. */
  step(key: string, by: number, now: Reading): Reading | null;
  touch: boolean;
  loupe?: boolean;
  slideRef?: RefObject<HTMLDivElement | null>;
};

/** A plane or a rail a colour is moved on: pressed or dragged anywhere, stepped by the keys. */
function Slide(props: SlideProps): JSX.Element {
  const { className, label, now, most, said, loupe = false } = props;
  const latest = useLatest(props);
  const own = useRef<HTMLDivElement | null>(null);
  const area = useRef<HTMLSpanElement | null>(null);
  const glass = useRef<HTMLSpanElement | null>(null);

  /** Its own drag is on: the keys are left alone until it ends. */
  const dragging = useRef(false);

  const steps = useMemo(
    () =>
      keySteps<Reading>(() => ({
        input: (next, gesture) => latest.current.run.tell(next, gesture),
        commit: (c: Commit<Reading>) => latest.current.run.end(c.gesture),
        cancel: (_, gesture) => latest.current.run.drop(gesture),
        label: () => '',
        // Whether it came back is the run's to say, by the colour written.
        same: () => false,
      })),
    [],
  );

  const look = (at: DragAt | null, hex = ''): void => {
    const el = glass.current;
    const field = own.current;
    if (!el || !field) return;
    el.hidden = at === null;
    if (!at) return;
    // Over the finger; near the field's top, beside it, on the side with room. Never past the field's ends.
    const beside = at.y < LOUPE_ROOM;
    const half = el.offsetWidth / 2;
    const hold = (x: number): number => Math.min(field.offsetWidth - half, Math.max(half, x));
    const x = beside ? hold(at.x + (at.x > field.offsetWidth / 2 ? -LOUPE_AWAY : LOUPE_AWAY)) : hold(at.x);
    el.style.left = `${Math.round(x)}px`;
    el.style.top = `${Math.round(beside ? Math.max(el.offsetHeight / 2, at.y) : at.y - LOUPE_AWAY)}px`;
    el.setAttribute('data-at', beside ? 'beside' : 'above');
    el.style.setProperty('--pu-colourpicker-glass', hex);
    el.lastChild!.textContent = codeOf(hex.slice(0, 7));
  };

  const drag = usePointerDrag<HTMLDivElement>({
    fromPress: true,
    onStart: (at) => {
      dragging.current = true;
      steps.leave();
      latest.current.run.base(at.gesture);
    },
    onMove: (at) => {
      const { run, at: place, loupe: glassy } = latest.current;
      const room = area.current;
      if (!room) return;
      const next = place(share((at.x - room.offsetLeft) / (room.offsetWidth || 1)), share((at.y - room.offsetTop) / (room.offsetHeight || 1)), run.base(at.gesture));
      run.tell(next, at.gesture);
      if (glassy && at.pointerType === 'touch') look(at, next.hex);
    },
    onEnd: (at) => {
      dragging.current = false;
      look(null);
      latest.current.run.end(at.gesture);
    },
    onCancel: (gesture) => {
      dragging.current = false;
      look(null);
      latest.current.run.drop(gesture);
    },
  });
  const ref = useMemo(() => joinRefs<HTMLDivElement | null>(own, drag.ref, props.slideRef), [drag.ref, props.slideRef]);
  useEffect(() => () => void steps.cancel(), []);

  return h(
    'div',
    {
      ref,
      className: `pu-colourpicker__slide ${className}`,
      role: 'slider',
      tabIndex: 0,
      'aria-label': label,
      'aria-valuemin': 0,
      'aria-valuemax': most,
      'aria-valuenow': now,
      'aria-valuetext': said,
      'data-pu-focus': 'outside',
      'data-pu-no-drag': '',
      onKeyDown: (event: ReactKeyboardEvent<HTMLDivElement>) => {
        steps.heed(event);
        if (event.key === 'Escape') {
          if (!steps.cancel()) return;
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        if (event.metaKey || event.ctrlKey) return;
        const { run, step } = latest.current;
        const by = stepFactor(event);
        if (step(event.key, by, run.now()) === null) return;
        event.preventDefault();
        event.stopPropagation();
        if (dragging.current) return;
        steps.step(event.key, run.now(), (from) => step(event.key, by, from) ?? from, event.repeat);
      },
      onKeyUp: (event: ReactKeyboardEvent<HTMLDivElement>) => {
        steps.heed(event);
        steps.release(event.key);
      },
      onBlur: () => steps.leave(),
    },
    h('span', { ref: area, className: 'pu-colourpicker__area' }, h('span', { className: 'pu-colourpicker__puck' })),
    loupe
      ? h('span', { ref: glass, className: 'pu-colourpicker__loupe', 'aria-hidden': true, hidden: true }, h('span', { className: 'pu-colourpicker__glass' }), h('span', null, ''))
      : null,
  );
}

/** A step of a number that a key asks for, held to its range; null for a key that is none of its. */
function stepped(key: string, now: number, by: number, most: number): number | null {
  const to = key === 'ArrowRight' || key === 'ArrowUp' ? now + by : key === 'ArrowLeft' || key === 'ArrowDown' ? now - by : key === 'Home' ? 0 : key === 'End' ? most : null;
  // Without the dust of a binary fraction, so ten steps of a tenth are one.
  return to === null ? null : rounded(Math.min(most, Math.max(0, to)), 6);
}

// ------------------------------------------------------------------------------------------------ the panel

/** What the stylesheet draws the picker from: its places and its two colours. */
const placesOf = (at: Reading): Record<string, string> => ({
  '--pu-colourpicker-x': String(rounded(at.hsv[1], 5)),
  '--pu-colourpicker-y': String(rounded(1 - at.hsv[2], 5)),
  '--pu-colourpicker-h': String(rounded(at.hsv[0] / 360, 5)),
  '--pu-colourpicker-a': String(rounded(at.a, 5)),
  '--pu-colourpicker-hue': readingHue(at.hsv[0]),
  '--pu-colourpicker-whole': at.hex.slice(0, 7),
});
const readingHue = (hue: number): string => `hsl(${rounded(hue, 3)} 100% 50%)`;
const scaleVar = (which: string): string => `--pu-colourpicker-${which}-scale`;

/** The colours of a list that can be read, each once. */
function distinct(colours: readonly string[]): string[] {
  const hexes = colours.map((text) => readingIn(text)?.hex).filter((hex): hex is string => hex !== undefined);
  return [...new Set(hexes)];
}

export function ColourPanel(props: ColourPanelProps): JSX.Element {
  const { choice, palette, alpha, mixed, touch, root } = props;
  const words = useColourMessages();
  const given = choice.value;
  const shown = resolveColour(given, palette);
  const known = parseColour(shown) !== null;
  const name = mixed ? null : (followed(given, palette)?.name ?? null);
  const kept = useRef<Reading | null>(null);
  const live = useRef<Live | null>(null);
  // What each dial lets go of when another gesture takes the colour from it.
  const [dialled] = useState(() => SCALES.map(() => ({ current: null as (() => void) | null })));
  // Where a gesture ended since the last drawing (its commit, taken; or, given up, where it began): what is begun
  // before the next drawing begins there.
  const reached = useRef<Standing | null>(null);
  reached.current = null;
  const reading = readingOf(shown, kept.current);
  const [, redraw] = useState(0);
  // As it opened: the colour before, and the colours in use and the recent, which do not change under the pointer.
  const [opened] = useState(() => ({ colour: shown, reading, used: distinct(props.used), recent: distinct(props.recent) }));
  // A text typed as the code that is not a colour: shown with its reason until another colour or another text comes.
  const [wrong, setWrong] = useState<string | null>(null);
  const [brought, setBrought] = useState(false);
  const broughtTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const whole = useWhole();
  const latest = useRef({ props, words, given, reading, known });
  latest.current = { props, words, given, reading, known };
  const home = (): Document | undefined => root.current?.ownerDocument;
  /** The colour as it stands: the one given, or the one just committed or gone back to. */
  const standing = (): Standing => reached.current ?? latest.current;
  /** One commit, remembered as where the colour stands unless the application refused it. */
  const commit = (value: LinkedColour, from: LinkedColour, gesture: string, at: Reading, label?: string): unknown => {
    const answer = latest.current.props.choice.commit(value, from, gesture, label);
    if (answer === false) return false;
    reached.current = { given: value, reading: at, known: true };
    latest.current.props.onKept(value.value);
    return answer;
  };

  const showBrought = (): void => {
    clearTimeout(broughtTimer.current);
    setBrought(true);
    broughtTimer.current = setTimeout(() => setBrought(false), BROUGHT_MS);
  };

  const run = useMemo<Run>(() => {
    // The gestures ended last. What still speaks of one of them (a finger still down, a scale still running) is not
    // heard: each has had its one end.
    let over: string[] = [];
    const close = (gesture: string): void => {
      over = [...over.slice(-15), gesture];
      live.current = null;
      redraw((n) => n + 1);
    };
    /** The gesture in hand, begun if it is new; null for one that has ended. */
    const begin = (gesture: string, letGo?: () => void): Live | null => {
      const now = live.current;
      if (now?.gesture === gesture) return now;
      if (over.includes(gesture)) return null;
      own.settle();
      const { props: p } = latest.current;
      const stood = standing();
      const { given: from, reading: at, known: readable } = stood;
      const base = p.alpha || at.a === 1 ? at : atOpacity(1, at);
      const next: Live = { gesture, from, back: p.choice.hold.start(from), base, now: base, began: p.mixed || !readable ? null : base.hex, told: null, brought: false, stood, letGo };
      live.current = next;
      return next;
    };
    const own: Run = {
      base: (gesture, letGo) => begin(gesture, letGo)?.base ?? own.now(),
      now: () => live.current?.now ?? standing().reading,
      dragged: () => /^(drag|scrub):/.test(live.current?.gesture ?? ''),
      settle() {
        const now = live.current;
        if (!now) return;
        own.end(now.gesture);
        now.letGo?.();
      },
      tell(next, gesture, past = false) {
        const now = begin(gesture);
        if (!now) return;
        now.now = next;
        now.brought = past;
        paint(next);
        if (past) showBrought();
        if (next.hex === (now.told ?? now.began)) return;
        now.told = next.hex;
        latest.current.props.onInput?.({ value: next.hex }, gesture);
      },
      end(gesture, last, past = false) {
        const now = last ? begin(gesture) : live.current;
        if (!now || now.gesture !== gesture) return false;
        if (last) Object.assign(now, { now: last, brought: past });
        close(gesture);
        const { props: p, words: w } = latest.current;
        const { hex } = now.now;
        kept.current = now.now;
        if (hex === now.began || (now.told === null && !last)) {
          if (now.brought) showBrought();
          reached.current = { ...now.stood, reading: now.now };
          if (now.told !== null) p.onCancel?.(now.back(), gesture);
          return false;
        }
        const answer = commit({ value: hex }, now.from, gesture, now.now);
        // One the application refused is neither kept nor told of.
        if (answer === false) {
          kept.current = now.base;
          reached.current = now.stood;
          return false;
        }
        if (now.brought) showBrought();
        sayColour(hex, null, w, home(), now.brought ? w.broughtIn : '');
        return answer;
      },
      drop(gesture) {
        const now = live.current;
        if (!now || now.gesture !== gesture) return;
        close(gesture);
        kept.current = now.base;
        reached.current = now.stood;
        if (now.told !== null) latest.current.props.onCancel?.(now.back(), gesture);
      },
    };
    return own;
  }, []);

  // Going away in the middle of a gesture is its cancel.
  useEffect(
    () => () => {
      if (live.current) run.drop(live.current.gesture);
      clearTimeout(broughtTimer.current);
    },
    [],
  );

  /** A named colour (`link`), one in use or one picked: one commit at once. The same colour with no link is nothing. */
  const choose = (at: Reading, link?: PaletteColour): void => {
    run.settle();
    const { given: from, reading: was, known: readable } = standing();
    const value: LinkedColour = link ? { value: at.hex, link: link.id } : { value: alpha ? at.hex : at.hex.slice(0, 7) };
    if (!mixed && readable && sameSeen(value.value, was.hex, alpha || !!link) && (!link || link.id === from.link)) return;
    setWrong(null);
    if (commit(value, from, nextGesture('set'), at, link && words.link(link.name)) !== false) sayColour(value.value, link?.name ?? null, words, home());
  };
  const screen = useScreenPick(props.pickFromScreen, root, (text) => {
    const read = readingIn(text);
    if (read) choose(read);
  });

  // ---------------------------------------------------------------------------------------------- drawing by hand
  const locale = (): string => home()?.documentElement.lang || 'en';
  const code = (at: Reading): string => codeOf(alpha ? at.hex : at.hex.slice(0, 7));
  const fieldSaid = (at: Reading): string => `${words.strength} ${percent(at.hsv[1])}, ${words.light} ${percent(at.hsv[2])}, ${code(at)}`;

  /** Writes a reading to the elements: no render. The number or the dial in hand writes itself. */
  function paint(at: Reading): void {
    const el = root.current;
    if (!el) return;
    for (const [prop, value] of Object.entries(placesOf(at))) el.style.setProperty(prop, value);
    const say = (selector: string, now: number, text: string): void => {
      const slider = el.querySelector(selector);
      slider?.setAttribute('aria-valuenow', String(now));
      slider?.setAttribute('aria-valuetext', text);
    };
    say('.pu-colourpicker__field', Math.round(at.hsv[1] * 100), fieldSaid(at));
    say('.pu-colourpicker__hues', Math.round(at.hsv[0]), `${Math.round(at.hsv[0])}°`);
    say('.pu-colourpicker__clear', Math.round(at.a * 100), percent(at.a));
    const now = el.querySelector<HTMLElement>('.pu-colourpicker__now > .pu-swatch');
    const shape = now?.firstElementChild as HTMLElement | null | undefined;
    if (now && shape && !latest.current.props.mixed && (live.current || latest.current.known)) {
      shape.style.setProperty('--pu-swatch-colour', at.hex);
      shape.style.setProperty('--pu-swatch-whole', at.hex.slice(0, 7));
      now.toggleAttribute('data-clear', at.a < 1);
    }
    const doc = el.ownerDocument;
    const write = (input: HTMLInputElement | null | undefined, text: string): void => {
      if (input && input !== doc.activeElement && input.value !== text) input.value = text;
    };
    if (live.current) write(el.querySelector<HTMLInputElement>('.pu-colourpicker__code input'), code(at));
    if (live.current) {
      const inputs = el.querySelectorAll<HTMLInputElement>('.pu-colourpicker__numbers .pu-value__input');
      numbersOf(at).forEach((n, i) => write(inputs[i], writeValue(n.value, { locale: locale(), decimals: n.decimals, precision: n.precision })));
    }
    if (touch) for (const which of SCALES) el.style.setProperty(scaleVar(which), scaleOf(which, at));
  }
  // After every render what a gesture wrote is drawn again: the gesture's own colour while one runs, else the one given.
  useBrowserLayoutEffect(() => paint(live.current?.now ?? reading));
  useEffect(() => setWrong(null), [reading.hex]);

  // ---------------------------------------------------------------------------------------------- the named colours
  const nameless = palette.filter((colour) => !readingIn(colour.value));
  try {
    if (process.env.NODE_ENV !== 'production' && nameless.length) warnOnce(`ColourPicker leaves out the named colour "${nameless[0]!.name}": "${nameless[0]!.value}" is not one it reads (hex, rgb(), hsl(), oklab() or oklch()).`);
  } catch {
    // A page with no bundler has no `process`: not developing.
  }
  // Under the provider's groups, in their order and by their names, after what is in none; else as the colours name them.
  const told = usePaletteGroups();
  const groups = new Map<string, PaletteColour[]>(told.length ? [words.palette, ...told.map((one) => one.id)].map((id) => [id, []]) : []);
  for (const colour of palette) if (!nameless.includes(colour)) groups.set(colour.group || words.palette, [...(groups.get(colour.group || words.palette) ?? []), colour]);
  const group = (title: string, swatches: ReactNode[], key = title): ReactNode =>
    swatches.length
      ? h(
          'div',
          { key, className: 'pu-colourpicker__group' },
          h('span', { className: 'pu-colourpicker__title', 'aria-hidden': true }, title),
          h('div', { className: 'pu-colourpicker__swatches', role: 'radiogroup', 'aria-label': title }, swatches),
        )
      : null;
  const plain = (hex: string): ReactNode =>
    h(Swatch, { key: hex, kind: 'radio', shape: 'circle', value: hex, label: codeOf(hex), chosen: !mixed && !name && hex === reading.hex, onPress: () => choose(readingIn(hex)!) });
  const swatches = [
    ...[...groups].map(([id, colours]) =>
      group(
        told.find((one) => one.id === id)?.name ?? id,
        colours.map((colour) => {
          const follows = !mixed && given.link === colour.id;
          return h(Swatch, {
            key: colour.id,
            kind: 'radio',
            shape: 'circle',
            value: colour.value,
            label: colour.name,
            linked: follows,
            chosen: follows,
            onPress: () => choose(readingIn(colour.value)!, colour),
          });
        }),
        id,
      ),
    ),
    group(words.inUse, opened.used.map(plain)),
    group(words.recent, opened.recent.map(plain)),
  ].filter(Boolean);

  // ---------------------------------------------------------------------------------------------- the numbers
  type Number_ = { key: string; label: string; prefix: string; value: number; step: number; most: number; unit?: string; decimals: number; precision: number; at(n: number, base: Reading): { reading: Reading; brought: boolean } };
  function numbersOf(at: Reading): Number_[] {
    const [l, c, hue] = at.lch;
    const lch = (key: string, label: string, prefix: string, value: number, step: number, most: number, precision: number, change: (n: number, base: Reading) => Reading['lch'], unit?: string): Number_ => ({
      key,
      label,
      prefix,
      value: rounded(value, precision),
      step,
      most,
      ...(unit ? { unit } : {}),
      decimals: step < 1 ? 2 : 0,
      precision,
      at: (n, base) => atLch(change(n, base), base.a, base),
    });
    return [
      lch('l', words.lightness, 'L', l * 100, 1, 100, 1, (n, base) => [n / 100, base.lch[1], base.lch[2]], '%'),
      lch('c', words.chroma, 'C', c, 0.01, 0.4, 3, (n, base) => [base.lch[0], n, base.lch[2]]),
      lch('h', words.hue, 'H', hue, 1, 360, 1, (n, base) => [base.lch[0], base.lch[1], n], '°'),
      ...(alpha ? [{ key: 'a', label: words.opacity, prefix: 'A', value: Math.round(at.a * 100), step: 1, most: 100, unit: '%', decimals: 0, precision: 0, at: (n: number, base: Reading) => ({ reading: atOpacity(n / 100, base), brought: false }) }] : []),
    ];
  }
  const before = numbersOf(opened.reading);
  /** What a number goes back to: what it was as the panel opened. Of several colours that is the first one's own, and while
   *  that is the number shown there is nothing to go back to. */
  const backTo = (was: number, now: number): number => (mixed && now === was ? NaN : was);
  const numbers = touch
    ? null
    : h(
        'div',
        { className: 'pu-colourpicker__numbers', 'data-four': alpha || undefined },
        numbersOf(live.current?.now ?? reading).map((n, i) =>
          h(Value, {
            key: n.key,
            label: n.label,
            prefix: n.prefix,
            value: n.value,
            resetValue: backTo(before[i]!.value, n.value),
            step: n.step,
            min: 0,
            max: n.most,
            precision: n.precision,
            mixed,
            ...(n.unit ? { unit: n.unit } : {}),
            onInput: (to, gesture) => {
              const next = n.at(to, run.base(gesture));
              run.tell(next.reading, gesture, next.brought);
            },
            onCommit: (c) => {
              const next = n.at(c.value, run.base(c.gesture));
              return run.end(c.gesture, next.reading, next.brought) as void;
            },
            onCancel: (_, gesture) => run.drop(gesture),
          }),
        ),
      );

  // ---------------------------------------------------------------------------------------------- the dials
  const dialed = live.current?.now ?? reading;
  const places = (at: Reading): [number, number, number] => [at.lch[2], at.share * 100, at.lch[0] * 100];
  const dials = !touch
    ? null
    : SCALES.map((which, i) => {
        const at = (n: number, base: Reading): Reading => {
          const [hue, strength, light] = places(base).map((v, k) => (k === i ? n : v)) as [number, number, number];
          return atShare(hue, strength / 100, light / 100, base.a, base);
        };
        const value = rounded(places(dialed)[i]!, 1);
        return h(DialBase, {
          key: which,
          letGo: dialled[i]!,
          // The hue closes on itself: its scale runs on round, 8 px a degree, and so does its paint.
          ...(which === 'hue' ? { bring: roundHue, most: HUE_SPAN } : {}),
          compact: true,
          label: words[which],
          value,
          resetValue: backTo(rounded(places(opened.reading)[i]!, 1), value),
          step: 1,
          min: 0,
          max: which === 'hue' ? 360 : 100,
          unit: which === 'hue' ? '°' : '%',
          track: `var(${scaleVar(which)})${which === 'hue' ? ` calc(2400px - var(--pu-dial-x)) 0 / ${HUE_SPAN}px 100% repeat-x` : ''}`,
          mixed,
          onInput: (n: number, gesture: string) => run.tell(at(n, run.base(gesture, dialled[i]!.current ?? undefined)), gesture),
          onCommit: (c: Commit<number>) => run.end(c.gesture, at(c.value, run.base(c.gesture))) as void,
          onCancel: (_: number, gesture: string) => run.drop(gesture),
        });
      });

  // ---------------------------------------------------------------------------------------------- the code
  const written = wrong ?? (known ? code(reading) : shown);
  const codeRow = h(
    'div',
    {
      className: 'pu-colourpicker__code',
      ...whole,
      onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
        // A text that was refused, with nothing typed since: this Esc puts the code back, and closes nothing.
        if (event.key !== 'Escape' || event.defaultPrevented || wrong === null) return;
        event.preventDefault();
        event.stopPropagation();
        setWrong(null);
      },
      // A whole colour, pasted where it would make none of what is left of the code, takes the place of all of it: a double
      // press chooses the code without its #.
      onPaste: (event: ReactClipboardEvent<HTMLElement>) => {
        const input = event.target as HTMLInputElement;
        const text = event.clipboardData.getData('text/plain');
        const { value, selectionStart, selectionEnd } = input;
        if (readingIn(text) && !readingIn(value.slice(0, selectionStart!) + text + value.slice(selectionEnd!))) input.select();
      },
    },
    h(
      'span',
      { className: 'pu-colourpicker__now' },
      h(Swatch, { shape: 'circle', value: known ? reading.hex : shown, label: name ?? written, mixed, linked: name !== null }),
    ),
    !mixed && opened.colour !== shown && readingIn(opened.colour)?.hex !== reading.hex
      ? h('span', { className: 'pu-colourpicker__before' }, h(Swatch, { shape: 'circle', value: opened.colour, label: `${words.before}: ${codeOf(opened.colour)}` }))
      : null,
    h(TextField, {
      label: words.code,
      value: written,
      mixed,
      autoComplete: 'off',
      spellCheck: false,
      ...(name ? { trailing: h('span', { className: 'pu-colourpicker__name' }, name) } : {}),
      ...(wrong === null ? {} : { error: words.notAColour }),
      onInput: () => setWrong(null),
      onCommit: (c: Commit<string>) => {
        const read = readingTyped(c.value);
        if (!read) {
          setWrong(c.value);
          return false as unknown as void;
        }
        setWrong(null);
        return run.end(c.gesture, alpha ? read : atOpacity(1, read)) as void;
      },
    }),
    screen.can ? h(IconButton, { icon: EyedropperIcon, label: words.pickFromScreen, keys: 'I', onClick: screen.pick }) : null,
    h('span', { className: 'pu-colourpicker__note', 'aria-hidden': true, hidden: !brought || wrong !== null }, words.broughtIn),
  );

  // ---------------------------------------------------------------------------------------------- the whole
  const turned = (now: Reading, to: number | null): Reading | null => (to === null ? null : atHsv([to, now.hsv[1], now.hsv[2]], now.a, now));
  const field = h(Slide, {
    className: 'pu-colourpicker__field',
    label: words.strengthAndLight,
    now: Math.round(reading.hsv[1] * 100),
    most: 100,
    said: fieldSaid(reading),
    run,
    touch,
    loupe: true,
    slideRef: props.field,
    at: (x, y, base) => atHsv([base.hsv[0], x, 1 - y], base.a, base),
    step: (key, by, now) => {
      if (!/^Arrow/.test(key)) return null;
      const [hue, s, v] = now.hsv;
      const across = key === 'ArrowLeft' || key === 'ArrowRight';
      const to = stepped(key, across ? s : v, by / 100, 1)!;
      return atHsv(across ? [hue, to, v] : [hue, s, to], now.a, now);
    },
  });
  const hues = h(Slide, {
    className: 'pu-colourpicker__strip pu-colourpicker__hues',
    label: words.hue,
    now: Math.round(reading.hsv[0]),
    most: 360,
    said: `${Math.round(reading.hsv[0])}°`,
    run,
    touch,
    at: (x, _, base) => atHsv([x * 360, base.hsv[1], base.hsv[2]], base.a, base),
    step: (key, by, now) => turned(now, stepped(key, now.hsv[0], by, 360)),
  });
  const clear = alpha
    ? h(Slide, {
        className: 'pu-colourpicker__strip pu-colourpicker__clear',
        label: words.opacity,
        now: Math.round(reading.a * 100),
        most: 100,
        said: percent(reading.a),
        run,
        touch,
        at: (x, _, base) => atOpacity(x, base),
        step: (key, by, now) => {
          const to = stepped(key, now.a, by / 100, 1);
          return to === null ? null : atOpacity(to, now);
        },
      })
    : null;
  return h(
    RowContext.Provider,
    { value: null },
    h(
      'div',
      {
        ref: root,
        className: 'pu-colourpicker',
        ...(props.named ? { role: 'group', 'aria-label': props.named } : {}),
        'data-touch': touch || undefined,
        'data-linked': name !== null || undefined,
        'data-mixed': mixed || undefined,
        style: placesOf(reading),
        ...ownEvents({
          onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
            if (event.defaultPrevented || event.repeat || run.dragged() || typedFieldAt(event.target as Element) || !matchKeys(event.nativeEvent, 'I', keyboardOf(home()))) return;
            event.preventDefault();
            event.stopPropagation();
            if (screen.can) screen.pick();
            else announce(words.cannotPick, home());
          },
        }),
      },
      swatches.length ? h('div', { className: 'pu-colourpicker__named', 'data-pu-swatches': '' }, swatches) : null,
      h('div', { className: 'pu-colourpicker__slides' }, field, hues, clear),
      touch ? h(Fragment, null, h('div', { className: 'pu-colourpicker__dials' }, dials), codeRow) : h(Fragment, null, codeRow, numbers),
    ),
  );
}

