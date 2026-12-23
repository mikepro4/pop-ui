'use client';
// What can be done with the thing in hand, on a phone: a strip of filled chips that scrolls sideways, each an icon beside
// its word and as wide as its word. One that holds more tools goes down into them, with the way back in the first place.
// Where one is in the application is the tab bar's (tab-bar.ts), and the two never share a look.
//
// The way down is kept as ids, so a list of tools made anew at every drawing changes nothing. It goes back to the top, and the
// strip to its start, when `resetKey` changes; and up to the last level still there when a tool it went through is taken away.
import { createElement as h, useEffect, useRef, useState, type JSX, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type Ref, type TouchEvent as ReactTouchEvent } from 'react';
import { ArrowLeftIcon } from '../icons/icons.ts';
import { announce } from './announce.ts';
import { neverTheBrowsers } from './choice.ts';
import { isRtl, watchSize } from './float.ts';
import { useFootRow } from './foot-row.ts';
import type { KindHue } from './layer-tree-model.ts';
import { useMessages } from './messages-provider.ts';
import { byKeys, useRegistered } from './nav-place.ts';
import { cx, drawIcon, joinRefs, useBrowserLayoutEffect, type IconLike } from './parts.ts';
import { usePlacesMessages } from './places-messages.ts';
import { guardSecondPress, IN_FLIGHT_MS } from './second-press.ts';
import { markEnd, overflows, showWhole, useReveal, useSideScroll, wheelTurns } from './side-scroll.ts';
import { Tooltip } from './tooltip.ts';

export type Tool = {
  id: string;
  /** Its word, on one line. It always stands beside the icon: a phone has no tooltip. */
  label: string;
  icon: IconLike;
  /** What it does, in a few words: shown with its name under a finger held on it, and heard after it. */
  hint?: string;
  /** The tools it holds: a press goes down into them. */
  tools?: readonly Tool[];
  /** key: it keys a value, so its icon is in the key colour. danger: it takes something away; it stands last, after a line. */
  tone?: 'key' | 'danger';
  /** true, or the reason it cannot be used, shown over it as it is pressed. */
  disabled?: boolean | string;
};

export type ToolRailProps = {
  /** Names the toolbar at the top level: "Text tools". Not shown. */
  label: string;
  tools: readonly Tool[];
  /** What the tools act on, in the first place at the top level. */
  where?: { label: string; icon: IconLike; hue?: KindHue };
  /** The chosen tool: its sheet is open. Give null for none, and every tool that holds no others says whether it is on. */
  chosen?: string | null;
  /** A press on a tool, with the tools above it. A press on one that holds tools goes down into them too. */
  onPick(tool: Tool, path: readonly Tool[]): void;
  /** The thing in hand: another, and the way goes back to the top and the strip to its start. Default: the ids of the top
   *  tools; give one where tools come and go with the same thing in hand. */
  resetKey?: string;
  className?: string;
  ref?: Ref<HTMLDivElement>;
};

/** The way down from the top: the tools gone into, each with its place in its level, and how the level here was come to. */
type Way = { key: string; steps: readonly { id: string; at: number }[]; by?: 'in' | 'back' };

const holds = (tool: Tool): boolean => (tool.tools?.length ?? 0) > 0;
const isOff = (tool: Tool): boolean => tool.disabled === true || typeof tool.disabled === 'string';
/** A level as it is drawn: what takes something away stands last. */
const inOrder = (tools: readonly Tool[]): Tool[] => [...tools.filter((tool) => tool.tone !== 'danger'), ...tools.filter((tool) => tool.tone === 'danger')];

/** The mark of the way back, which is one of the row and no tool. */
const BACK = '';
const FADE = '--pu-toolrail-fade';

export function ToolRail(props: ToolRailProps): JSX.Element {
  const { label, where, chosen, onPick } = props;
  const words = usePlacesMessages();
  const { back } = useMessages();
  const root = useRef<HTMLDivElement | null>(null);
  const track = useRef<HTMLDivElement | null>(null);

  // ----------------------------------------------------------------------------------------------- the way down
  const key = props.resetKey ?? props.tools.map((tool) => tool.id).join('\n');
  const [way, setWay] = useState<Way>({ key, steps: [] });
  const { steps } = way;
  const path: Tool[] = [];
  let level = props.tools;
  for (const { id } of steps) {
    const next = level.find((tool) => tool.id === id && holds(tool));
    if (!next) break;
    path.push(next);
    level = next.tools!;
  }
  const depth = path.length;
  // Another thing in hand, or a tool on the way that is gone: said once, so that it does not lead back down if it returns.
  // (Said while drawing: React begins again with it, and nothing of this drawing is seen.)
  if (way.key !== key) setWay({ key, steps: [] });
  else if (depth < steps.length) setWay({ key, steps: steps.slice(0, depth), by: 'back' });
  const tools = inOrder(level);
  const here = path.map((tool) => tool.id).join('\n');
  const order = tools.map((tool) => tool.id).join('\n');

  const registered = useRegistered();
  // The way down as it was last drawn, for what, and how far each level above had been scrolled.
  const was = useRef<{ key: string; steps: Way['steps']; scrolled: number[] }>({ key, steps, scrolled: [] }).current;
  useBrowserLayoutEffect(() => {
    const box = track.current!;
    // Another thing in hand: its tools from the first on, wherever the strip stood for the one before; but for one that has
    // the keyboard still, which stays in sight.
    if (key !== was.key) {
      was.key = key;
      was.scrolled = [];
      box.scrollLeft = 0;
      const on = box.ownerDocument.activeElement;
      if (on && box.contains(on) && byKeys(on)) showWhole(box, on, FADE);
    }
    // Up a level: the strip is where it was left. Where the tool gone into is not there any more, neither is what had the
    // keyboard inside it: the one that stands in its place has it.
    if (depth < was.steps.length) {
      box.scrollLeft = was.scrolled[depth] ?? 0;
      const from = was.steps[depth]!;
      const now = tools.some((tool) => tool.id === from.id) ? from.id : tools[Math.min(from.at, tools.length - 1)]?.id;
      if (now !== undefined) row.want(now, { lost: true });
    }
    was.steps = steps.slice(0, depth);
  }, [here, key]);
  const row = useFootRow(root, 'data-tool', (chip) => !registered(chip, chip));

  const pick = (tool: Tool, at: number, pressed: boolean): void => {
    onPick(tool, path);
    if (!holds(tool)) return;
    was.scrolled[depth] = track.current!.scrollLeft;
    row.want(inOrder(tool.tools!)[0]!.id, { pressed });
    announce(words.toolsOf(tool.label), root.current!.ownerDocument);
    setWay({ key, steps: [...steps, { id: tool.id, at }], by: 'in' });
  };
  const goBack = (pressed: boolean): void => {
    row.want(path[depth - 1]!.id, { pressed });
    setWay({ key, steps: steps.slice(0, -1), by: 'back' });
  };

  // -------------------------------------------------------------------------------------------------- the strip
  useBrowserLayoutEffect(() => {
    const box = track.current!;
    const fit = (): void => {
      markEnd(box);
      box.toggleAttribute('data-fits', !overflows(box));
    };
    fit();
    return watchSize([box, ...box.children], () => {
      fit();
      row.settle();
    });
  }, [here, order]);
  useSideScroll(track, wheelTurns, [here]);
  // A trackpad's swipe that the strip has no room for is still the strip's: left to the browser it would be its Back.
  useEffect(() => {
    const el = root.current!;
    const heard = (event: WheelEvent): void => {
      const box = track.current!;
      if (event.ctrlKey || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      const at = Math.abs(box.scrollLeft);
      const room = event.deltaX > 0 === !isRtl(box) ? box.scrollWidth - box.clientWidth - at : at;
      if (room <= 1 || !box.contains(event.target as Node)) event.preventDefault();
    };
    el.addEventListener('wheel', heard, { passive: false });
    return () => el.removeEventListener('wheel', heard);
  }, []);

  // The chosen one is brought into view when it changes, and when the strip is shown again or given another width; never
  // under a finger that is on the strip.
  const held = useRef(false);
  const touches = (event: ReactTouchEvent<HTMLElement>): void => {
    held.current = Array.from(event.touches).some((touch) => event.currentTarget.contains(touch.target as Node));
  };
  const chosenHere = tools.some((tool) => tool.id === chosen) ? chosen : undefined;
  useBrowserLayoutEffect(() => {
    held.current = false;
  }, [here]);
  useBrowserLayoutEffect(() => {
    const box = track.current!;
    const chip = Array.from(box.children).find((one) => one.getAttribute('data-tool') === chosenHere);
    if (chosenHere === undefined || !chip) return;
    const show = (): void => {
      if (!held.current) showWhole(box, chip, FADE);
    };
    show();
    return watchSize([box], show);
  }, [here, chosenHere, key]);
  const shown = useReveal(track, FADE);

  // -------------------------------------------------------------------------------------------- what is pressed
  /** Esc went up a level: held down it goes no further, here or in what is round the rail. */
  const escaped = useRef(false);
  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    if (event.key === 'Escape') {
      if (!event.repeat) escaped.current = depth > 0;
      if (!escaped.current) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) goBack(false);
    } else row.handlers.onKeyDown(event);
  };

  const reached = [...(depth > 0 ? [BACK] : []), ...tools.filter((tool) => tool.disabled !== true).map((tool) => tool.id)];
  const stop = [row.inHand, chosen].find((id) => id != null && reached.includes(id)) ?? reached.find((id) => id !== BACK) ?? BACK;

  const chips = tools.map((tool, at) => {
    const { id } = tool;
    const off = isOff(tool);
    const reason = typeof tool.disabled === 'string' ? tool.disabled : undefined;
    const said = [reason, holds(tool) ? words.moreTools(tool.tools!.length) : undefined, tool.hint].filter(Boolean).join('. ');
    const more = reason ?? tool.hint;
    const on = chosen === id && !holds(tool);
    return h(Tooltip, {
      key: id,
      label: tool.label,
      ...(more ? { more } : {}),
      kind: 'label',
      ...(row.named === id ? { open: true } : more ? {} : { open: false }),
      children: h(
        'button',
        {
          type: 'button',
          className: 'pu-toolrail__chip',
          disabled: tool.disabled === true || undefined,
          // One that holds tools is a way to them and never on or off itself.
          'aria-pressed': chosen === undefined || holds(tool) ? undefined : on,
          'aria-disabled': reason !== undefined || undefined,
          'aria-description': said || undefined,
          'data-tool': id,
          'data-chosen': on || undefined,
          'data-tone': tool.tone,
          tabIndex: stop === id ? 0 : -1,
          onClick: (event: ReactMouseEvent) => {
            shown.clicked(event.currentTarget);
            if (off) return row.name(id);
            // Its level goes, and the second press of a double press would be one on whatever comes to this place. As soon as
            // phones count one and no later: who knows the way down goes on in one place.
            if (holds(tool)) guardSecondPress(event.nativeEvent, IN_FLIGHT_MS);
            pick(tool, at, event.detail > 0);
          },
        },
        h('span', { className: 'pu-toolrail__icon', 'aria-hidden': true }, drawIcon(tool.icon)),
        h('span', { dir: 'auto' }, tool.label),
        holds(tool) ? h('span', { className: 'pu-toolrail__more', 'aria-hidden': true, 'data-pu-round': '' }) : null,
      ),
    });
  });
  const last = tools.findIndex((tool) => tool.tone === 'danger');
  const line = h('span', { key: '\n', className: 'pu-toolrail__line', 'aria-hidden': true });

  const first =
    depth > 0
      ? h(Tooltip, {
          label: back,
          keys: 'Esc',
          kind: 'label',
          ...(row.named === BACK ? { open: true } : {}),
          children: h(
            'button',
            {
              type: 'button',
              className: 'pu-toolrail__back',
              'aria-label': back,
              'aria-keyshortcuts': 'Escape',
              'data-tool': BACK,
              tabIndex: stop === BACK ? 0 : -1,
              onClick: (event: ReactMouseEvent) => {
                // While there is a level above, Back stays in its place: pressed twice it goes up twice. At the top a tool has it.
                if (depth === 1) guardSecondPress(event.nativeEvent, IN_FLIGHT_MS);
                goBack(event.detail > 0);
              },
            },
            drawIcon(ArrowLeftIcon),
          ),
        })
      : where
        ? h('span', { className: 'pu-toolrail__where', role: 'img', 'aria-label': where.label, 'data-pu-kind-hue': where.hue }, drawIcon(where.icon))
        : null;

  return h(
    'div',
    {
      ref: joinRefs<HTMLDivElement | null>(root, props.ref),
      role: 'toolbar',
      className: cx('pu-toolrail', props.className),
      'aria-label': depth > 0 ? words.toolsOf(path[depth - 1]!.label) : label,
      'data-depth': depth,
      ...row.handlers,
      onKeyDown,
      onContextMenu: neverTheBrowsers,
    },
    first,
    first && line,
    h(
      'div',
      {
        key: here,
        ref: track,
        className: 'pu-toolrail__track',
        'data-by': way.by,
        onPointerDownCapture: shown.press,
        // Come to by a key. What a press has the keyboard given to (by the row, as levels change) is no reason to scroll.
        onFocus: (event: { target: Element }) => {
          if (byKeys(event.target)) shown.focused(event.target);
        },
        onTouchStart: touches,
        onTouchEnd: touches,
        onTouchCancel: touches,
      },
      last <= 0 ? chips : [...chips.slice(0, last), line, ...chips.slice(last)],
    ),
  );
}
