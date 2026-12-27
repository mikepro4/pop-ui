'use client';
// Suggestions: the next steps that came with an answer, as a row of pills over the field. It has none to offer by itself:
// it draws what the application gives, the first of it (four, or `max`), in that order; where that is nothing, not even a
// row.
//
// - A press sends the words of a step, once (ask-once.ts): held, doubled, or pressed again while the application has yet
//   to take the step away, it is one request. "Not this" is on its menu, and on ⌫.
// - Rest on a step that has something to show (`preview`), with the pointer or from the keyboard, and the application is
//   told, and told once that it is over, however it ended. A step with nothing to show ends the one before it; the room
//   between two does not. A finger has no rest.
// - A refused step goes from where it stood and the rest move up to it; the keyboard is on the one that stands there now.
// - Under a finger the row scrolls sideways: the row is cut, never a step, and a hold on one says why it is offered.
import {
  createElement as h,
  Fragment,
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import { useAskOnce, type AskOnce } from './ask-once.ts';
import { keepPressKeys } from './button.ts';
import { useChatMessages } from './chat-messages.ts';
import { neverTheBrowsers } from './choice.ts';
import { useTouchScope } from './density.ts';
import { isRtl } from './float.ts';
import { useInPlace, type InPlace } from './in-place.ts';
import type { MenuEntry } from './menu-lines.ts';
import { useOwnMenu } from './part-menu.ts';
import { goesNoFurther, ownEvents, useBrowserLayoutEffect } from './parts.ts';
import { guardHeldKey, guardSecondPress, pressOnce } from './second-press.ts';
import { useOverflow, useReveal, useSideScroll } from './side-scroll.ts';
import { keysOf, type Suggestion } from './talk-model.ts';
import { byKeyboard, Tooltip } from './tooltip.ts';

export type SuggestionsProps = {
  /** What came with the last answer. Those after `max` are not drawn; none, and nothing is. */
  items: readonly Suggestion[];
  /** The most that are drawn. Default 4: few, and to the point. More where an answer asks to choose among as many. */
  max?: number;
  /**
   * A press: send its words. Asked once: until the step has left `items`, another press of it asks for nothing, unless
   * this answers `false` or gives a promise that fails.
   */
  onPick(item: Suggestion): void;
  /** Its menu's "Put it in the field". Left out, there is no such line. */
  onDraft?(item: Suggestion): void;
  /** "Not this", from its menu or with ⌫: take it out of `items`. Left out, none can be refused. */
  onDismiss?(item: Suggestion): void;
  /** Told of the step that is rested on, where it has a `preview`; and of null as that ends. */
  onPreview?(item: Suggestion | null): void;
  /** The row's name: who wrote them (`writtenBy` of the chat's messages). Default: "Next steps". */
  label?: string;
};

/** How long one that was refused takes to leave: --pu-duration-fast. */
const LEAVE_MS = 140;
const FADE = '--pu-suggestions-fade';
const NOWHERE = { current: null };

type Step = { key: string; item: Suggestion };

export function Suggestions(props: SuggestionsProps): JSX.Element | null {
  const row = useRef<HTMLDivElement | null>(null);
  const items = props.items.filter((item) => item.text.trim()).slice(0, props.max ?? 4);
  // (Other words under the same id are another step.)
  const keys = keysOf(items.map(({ id, text }) => ({ id: `${id}\n${text}` })));
  const steps = items.map((item, i) => ({ key: keys[i]!, item }));
  const place = useInPlace(row, keys);
  const once = useAskOnce(keys);
  const rest = useRest(steps, props.onPreview);
  return steps.length ? h('div', { className: 'pu-suggestions-place' }, h(Row, { given: props, steps, row, place, once, rest })) : null;
}

type Rest = { on(by: 'menu' | 'over' | 'hand', key: string | null): void };

/** What is rested on: the step whose menu is open, else the one under the pointer, else the one in the keyboard's hand. */
function useRest(steps: readonly Step[], onPreview: SuggestionsProps['onPreview']): Rest {
  const by = useRef<Record<'menu' | 'over' | 'hand', string | null>>({ menu: null, over: null, hand: null }).current;
  const told = useRef<string | null>(null);
  const latest = useRef({ steps, onPreview });
  latest.current = { steps, onPreview };
  const tell = (): void => {
    const key = by.menu ?? by.over ?? by.hand;
    const step = latest.current.steps.find((s) => s.key === key && s.item.preview);
    const next = step?.key ?? null;
    if (next === told.current) return;
    told.current = next;
    latest.current.onPreview?.(step?.item ?? null);
  };
  // One that has gone is rested on no longer; one that has something to show only now, shows it.
  useEffect(() => {
    for (const how of ['menu', 'over', 'hand'] as const) if (!steps.some((s) => s.key === by[how])) by[how] = null;
    tell();
  });
  useEffect(
    () => () => {
      Object.assign(by, { menu: null, over: null, hand: null });
      tell();
    },
    [],
  );
  return {
    on(how, key) {
      by[how] = key;
      tell();
    },
  };
}

type Gone = { step: Step; left: number; top: number; width: number };

/** What was refused leaves where it stood, and the others go from where they stood to where they now stand. */
function useClosing(row: RefObject<HTMLElement | null>, keys: readonly string[]): { gone: readonly Gone[]; refused(step: Step): void } {
  const [gone, setGone] = useState<readonly Gone[]>([]);
  const was = useRef<{ step: Step; at: Map<string, DOMRect> } | null>(null);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>()).current;
  const standing = (): [string, HTMLElement][] => Array.from(row.current?.querySelectorAll<HTMLElement>('[data-key]') ?? [], (el) => [el.getAttribute('data-key')!, el]);
  useEffect(() => () => timers.forEach(clearTimeout), []);
  useBrowserLayoutEffect(() => {
    const box = row.current;
    const before = was.current;
    if (!box || !before || keys.includes(before.step.key)) return;
    was.current = null;
    const others = standing().filter(([key]) => before.at.has(key));
    // Where they stand now: not where the last one to close up has brought them so far.
    for (const [, el] of others) Object.assign(el.style, { transition: 'none', translate: 'none' });
    const now = others.map(([, el]) => el.getBoundingClientRect());
    others.forEach(([key, el], i) => {
      const from = before.at.get(key)!;
      el.style.translate = `${from.left - now[i]!.left}px ${from.top - now[i]!.top}px`;
    });
    const view = box.getBoundingClientRect();
    for (const [, el] of others) Object.assign(el.style, { transition: '', translate: '' });
    const from = before.at.get(before.step.key);
    if (!from) return;
    const mine = { step: before.step, left: from.left - view.left + box.scrollLeft, top: from.top - view.top, width: from.width };
    setGone((all) => [...all, mine]);
    const timer = setTimeout(() => {
      timers.delete(timer);
      setGone((all) => all.filter((one) => one !== mine));
    }, LEAVE_MS);
    timers.add(timer);
  }, [keys.join('\n\n')]);
  return {
    gone,
    refused(step) {
      was.current = { step, at: new Map(standing().map(([key, el]) => [key, el.getBoundingClientRect()])) };
    },
  };
}

function Row(props: { given: SuggestionsProps; steps: readonly Step[]; row: RefObject<HTMLDivElement | null>; place: InPlace; once: AskOnce; rest: Rest }): JSX.Element {
  const { given, steps, row, place, once, rest } = props;
  const words = useChatMessages();
  const touch = useTouchScope(() => row.current);
  const keys = steps.map((step) => step.key);
  const closing = useClosing(row, keys);
  /** The one tab stop: the step the keyboard is on, or was on last while it is in the row. */
  const [inHand, setInHand] = useState<string | null>(null);
  const stop = keys.includes(inHand ?? '') ? inHand : keys[0];

  // Under a finger, one row that scrolls sideways.
  const all = keys.join('\n\n');
  useOverflow(row, touch, [all]);
  useSideScroll(touch ? row : NOWHERE, () => false, [touch, all]);
  const shown = useReveal(row, FADE);

  const chipAt = (target: EventTarget): HTMLElement | null => (target as Element).closest<HTMLElement>('[data-key]');
  const pick = (step: Step): void => once.ask(step.key, () => given.onPick(step.item));
  const refuse = (step: Step): void => {
    closing.refused(step);
    once.ask(step.key, () => given.onDismiss!(step.item));
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    const { key } = event;
    const chips = Array.from(row.current!.querySelectorAll<HTMLElement>('[data-key]'));
    const at = chips.findIndex((el) => el === event.target);
    if (at < 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const erase = given.onDismiss !== undefined && (key === 'Backspace' || key === 'Delete');
    if (!erase && !/^(Arrow(Left|Right)|Home|End)$/.test(key)) return;
    event.preventDefault();
    goesNoFurther(event);
    if (erase) {
      if (event.repeat) return;
      // Held, it goes on to nothing: not to the next step, nor to the words of the field that the keyboard goes back to.
      guardHeldKey(event.nativeEvent);
      refuse(steps[at]!);
      return;
    }
    const last = chips.length - 1;
    const to = key === 'Home' ? 0 : key === 'End' ? last : at + ((key === 'ArrowRight') !== isRtl(row.current) ? 1 : -1);
    // Round the ends, unless the key is held.
    const next = to >= 0 && to <= last ? to : event.repeat ? at : to < 0 ? last : 0;
    chips[next]!.focus({ preventScroll: true });
  };

  return h(
    'div',
    {
      ref: row,
      role: 'toolbar',
      'aria-label': given.label ?? words.nextSteps,
      className: 'pu-suggestions',
      'data-count': steps.length,
      'data-scroll': touch || undefined,
      ...ownEvents({
        onKeyDown,
        onPointerDownCapture: shown.press,
        onPointerOver: (event: ReactPointerEvent) => {
          const chip = event.pointerType === 'touch' ? null : chipAt(event.target);
          if (chip) rest.on('over', chip.getAttribute('data-key'));
        },
        onPointerOut: (event: ReactPointerEvent) => {
          if (!row.current!.contains(event.relatedTarget as Node | null)) rest.on('over', null);
        },
        onClick: (event: ReactMouseEvent) => {
          const chip = chipAt(event.target);
          if (chip) shown.clicked(chip);
        },
        onFocus: (event: FocusEvent<HTMLElement>) => {
          place.onFocus(event);
          const chip = chipAt(event.target);
          if (!chip) return;
          const key = chip.getAttribute('data-key');
          setInHand(key);
          shown.focused(chip);
          rest.on('hand', byKeyboard(chip) ? key : null);
        },
        onBlur: (event: FocusEvent<HTMLElement>) => {
          place.onBlur(event);
          if (row.current!.contains(event.relatedTarget)) return;
          setInHand(null);
          rest.on('hand', null);
        },
        onContextMenu: neverTheBrowsers,
      }),
    },
    steps.map((step) =>
      h(Chip, {
        key: step.key,
        step,
        stop: step.key === stop,
        asked: once.of(step.key) !== undefined,
        touch,
        onPick: () => pick(step),
        onDraft: given.onDraft && (() => given.onDraft!(step.item)),
        onRefuse: given.onDismiss && (() => refuse(step)),
        onMenu: (open) => rest.on('menu', open ? step.key : null),
      }),
    ),
    closing.gone.map(({ step, ...at }) => h('span', { key: `gone\n${step.key}`, className: 'pu-suggestions__gone', style: at, 'aria-hidden': true }, h(Words, null, step.item.text))),
  );
}

function Words({ children }: { children?: string }): JSX.Element {
  return h('span', { className: 'pu-suggestions__words', dir: 'auto' }, children);
}

type ChipProps = {
  step: Step;
  stop: boolean;
  /** It has been sent (or refused), and still stands here. */
  asked: boolean;
  touch: boolean;
  onPick(): void;
  onDraft: (() => void) | undefined;
  onRefuse: (() => void) | undefined;
  onMenu(open: boolean): void;
};

function Chip(props: ChipProps): JSX.Element {
  const { asked, touch, onPick, onDraft, onRefuse } = props;
  const { key, item } = props.step;
  const words = useChatMessages();
  const id = useId();
  const self = useRef<HTMLButtonElement | null>(null);
  const why = item.why ? words.why(item.why) : undefined;
  // Its words do not fit: found as the pointer or the keyboard comes to it.
  const [cut, setCut] = useState(false);
  const look = (): void => {
    const el = self.current?.firstElementChild;
    setCut(Boolean(el && el.scrollWidth > el.clientWidth));
  };
  const lines: readonly MenuEntry[] = [
    ...(touch && why ? [{ type: 'label', label: why } as const] : []),
    { id: 'send', label: words.sendIt, keys: '↵', disabled: asked, onSelect: onPick },
    ...(onDraft ? [{ id: 'draft', label: words.putInField, onSelect: onDraft }] : []),
    ...(onRefuse ? [{ type: 'separator' } as const, { id: 'dismiss', label: words.notThis, keys: '⌫', disabled: asked, onSelect: onRefuse }] : []),
  ];
  const own = useOwnMenu(self, lines, 'suggestion', { name: item.text, label: item.text });
  const latest = useRef(props.onMenu);
  latest.current = props.onMenu;
  useEffect(() => {
    if (!own.open) return;
    latest.current(true);
    return () => latest.current(false);
  }, [own.open]);

  const button = h(
    'button',
    {
      ...own.handlers,
      ...own.attributes,
      ref: self,
      type: 'button',
      className: 'pu-suggestions__chip',
      'data-key': key,
      'data-asked': asked || undefined,
      'data-menu-open': own.open || undefined,
      'aria-disabled': asked || undefined,
      'aria-describedby': why ? id : undefined,
      tabIndex: props.stop ? 0 : -1,
      onPointerEnter: look,
      onFocus: look,
      onKeyDownCapture: pressOnce,
      onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
        own.handlers.onKeyDown(event);
        keepPressKeys(event);
      },
      onKeyUp: keepPressKeys,
      onClick: (event: ReactMouseEvent<HTMLElement>) => {
        guardSecondPress(event.nativeEvent);
        onPick();
      },
    },
    h(Words, null, item.text),
    why ? h('span', { id, hidden: true }, why) : null,
  );
  // A whole word with nothing to add needs no tooltip.
  const tip = (cut || why !== undefined) && !own.open;
  return h(Fragment, null, h(Tooltip, { label: item.text, ...(why ? { more: why } : {}), kind: 'label', ...(tip ? {} : { open: false }), children: button }), own.menu);
}
