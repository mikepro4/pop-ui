'use client';
// Views of one place (a panel), one shown at a time: the tab pattern with automatic activation. The chosen tab is one
// step of fill with its word in the middle; a count or a dot hangs off the word at the tab's top end, out of the
// flow, so the word stays centred. When the words would come within 2 px of the end of the room the list has (a
// panel's actions stand after it), every tab takes its icon form; if even the icons do not fit, the list scrolls
// sideways with a fade at its end and the focused tab is scrolled into view. A tab is never cut off unreachable.
import {
  createElement as h,
  useEffect,
  useId,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { isRtl, watchSize } from './float.ts';
import { useFrameMessages } from './frame-messages.ts';
import { cx, drawIcon, joinRefs, useBrowserLayoutEffect, type IconLike } from './parts.ts';
import { Tooltip } from './tooltip.ts';
import { useLongPress } from './use-long-press.ts';

export type Tab<T extends string = string> = {
  id: T;
  /** One word, sentence case. */
  label: string;
  /** Needed for the icon form in a narrow panel. */
  icon?: IconLike;
  count?: number;
  /** Something new or keyed in this view: a dot of the accent or the key colour. */
  dot?: 'accent' | 'key';
  /** Shown in its tooltip: "⌥ 1". */
  keys?: string;
  /** true, or the reason, said and shown on rest. */
  disabled?: boolean | string;
};

export type TabsProps<T extends string = string> = ({ value: T; defaultValue?: undefined } | { value?: undefined; defaultValue?: T }) & {
  /** Names the tablist: "Inspector views". Not shown. */
  label: string;
  tabs: readonly Tab<T>[];
  /** A view changed: not a document change, so not a commit. */
  onChange?(id: NoInfer<T>): void;
  /** The base of the ids that join each tab to its Tabs.Panel. */
  id?: string;
  /** The icon form: 'auto' (default) when the words do not fit, always, or never. */
  icons?: 'auto' | 'always' | 'never';
  className?: string;
  ref?: Ref<HTMLDivElement>;
};

/** How near the words may come to the end of the list's room before they give way to icons. */
const FIT_MARGIN = 2;
/** How long a long press shows an icon tab's name. */
const NAME_MS = 1400;

/** Marks a scrolling list at its end (the fade then goes), in either direction. */
function edges(box: HTMLElement): void {
  const travel = box.scrollWidth - box.clientWidth;
  const at = Math.abs(box.scrollLeft);
  const end = travel <= 1 || at >= travel - 1;
  if (end !== box.hasAttribute('data-end')) box.toggleAttribute('data-end', end);
}

/** The id of a tab's button, and of its view, from the list's base id. */
export const tabId = (base: string, id: string): string => `${base}-tab-${id}`;
export const viewId = (base: string, id: string): string => `${base}-view-${id}`;

const isOff = (tab: Tab): boolean => tab.disabled !== undefined && tab.disabled !== false;

function TabsList<T extends string = string>(props: TabsProps<T>): JSX.Element {
  const { label, tabs, onChange, icons = 'auto', className } = props;
  const words = useFrameMessages();
  const made = useId();
  const base = props.id ?? `pu-tabs${made.replace(/:/g, '')}`;
  const firstOn = tabs.find((t) => !isOff(t))?.id;
  const [own, setOwn] = useState<T | undefined>(props.defaultValue ?? firstOn);
  const chosen = props.value ?? own;
  const list = useRef<HTMLDivElement | null>(null);
  const ruler = useRef<HTMLDivElement | null>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const [fit, setFit] = useState<{ form: 'words' | 'icons'; over: boolean }>({ form: icons === 'always' ? 'icons' : 'words', over: false });
  const [named, setNamed] = useState<string | null>(null);

  // The form is worked out from the list's room and the words' own width (a ruler of them, never shown), and state is
  // set only when the form or the overflow changes.
  const shape = tabs.map((t) => `${t.label}\t${t.count ?? ''}\t${t.icon ? 1 : 0}`).join('\n');
  useBrowserLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    const measure = (): void => {
      const room = el.clientWidth;
      const need = ruler.current?.scrollWidth ?? 0;
      const allIcons = tabs.every((t) => t.icon !== undefined);
      const form = icons === 'always' || (icons === 'auto' && allIcons && room > 0 && need + FIT_MARGIN > room) ? 'icons' : 'words';
      // Read after the form is drawn: the next measure sees the icons' own width.
      const over = el.scrollWidth > room + 1;
      setFit((now) => (now.form === form && now.over === over ? now : { form, over: form === now.form ? over : now.over }));
    };
    measure();
    return watchSize([el, ruler.current], measure);
  }, [shape, icons]);
  // The overflow of the form now drawn.
  useBrowserLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    const over = el.scrollWidth > el.clientWidth + 1;
    if (over !== fit.over) setFit((now) => ({ ...now, over }));
  }, [fit.form, shape]);

  useEffect(() => {
    if (!named) return;
    const timer = setTimeout(() => setNamed(null), NAME_MS);
    return () => clearTimeout(timer);
  }, [named]);

  const choose = (id: T): void => {
    if (props.value === undefined) setOwn(id);
    if (id !== chosen) onChange?.(id);
  };

  /** The focused tab shown whole inside the list, clear of the fade, scrolling the list alone and never the page;
   *  measured as drawn, so it holds in a right-to-left list and whatever margin the list stands at. */
  const reveal = (el: HTMLElement): void => {
    const box = list.current;
    if (!box || box.scrollWidth <= box.clientWidth + 1) return;
    const view = box.getBoundingClientRect();
    const tab = el.getBoundingClientRect();
    const fade = parseFloat(box.ownerDocument.defaultView?.getComputedStyle(box).getPropertyValue('--pu-tabs-fade') ?? '') || 0;
    const rtl = isRtl(box);
    // The fade stands at the end the list scrolls toward: room is kept for it there.
    const left = view.left + (rtl ? fade : 0);
    const right = view.right - (rtl ? 0 : fade);
    if (tab.left < left) box.scrollLeft -= left - tab.left;
    else if (tab.right > right) box.scrollLeft += tab.right - right;
    edges(box);
  };

  // Whether the list is scrolled to its end: the fade goes there, so the last tab is not under it. Written on the list
  // as it scrolls, outside React.
  useBrowserLayoutEffect(() => {
    const box = list.current;
    if (!box) return;
    edges(box);
    const heard = (): void => edges(box);
    // ⇧ with a wheel turned up or down scrolls a list that scrolls along its line (every system does not turn it
    // sideways itself), toward its end with a turn down; it never changes the view.
    const wheel = (event: WheelEvent): void => {
      if (!event.shiftKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX) || box.scrollWidth <= box.clientWidth + 1) return;
      event.preventDefault();
      box.scrollLeft += isRtl(box) ? -event.deltaY : event.deltaY;
    };
    box.addEventListener('scroll', heard, { passive: true });
    box.addEventListener('wheel', wheel, { passive: false });
    return () => {
      box.removeEventListener('scroll', heard);
      box.removeEventListener('wheel', wheel);
    };
  }, [fit.over, fit.form]);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const usable = tabs.filter((t) => !isOff(t));
    if (!usable.length) return;
    const at = usable.findIndex((t) => t.id === chosen);
    const forward = isRtl(event.currentTarget) ? 'ArrowLeft' : 'ArrowRight';
    const back = isRtl(event.currentTarget) ? 'ArrowRight' : 'ArrowLeft';
    let next: Tab<T> | undefined;
    if (event.key === forward) next = usable[(at + 1) % usable.length];
    else if (event.key === back) next = usable[(at - 1 + usable.length) % usable.length];
    else if (event.key === 'Home') next = usable[0];
    else if (event.key === 'End') next = usable[usable.length - 1];
    if (!next) return;
    event.preventDefault();
    const el = buttons.current.get(next.id);
    // The view is already there, so focus and view move together.
    el?.focus({ preventScroll: true });
    if (el) reveal(el);
    choose(next.id);
  };

  const { handlers: hold } = useLongPress((at) => {
    if (at.pointerType === 'mouse') return;
    const tab = (at.target as Element).closest('[role="tab"]');
    const id = tab?.getAttribute('data-tab');
    if (id) setNamed(id);
  });

  const iconForm = fit.form === 'icons';
  // The one tab stop: the chosen tab, or the first that can be chosen.
  const stop = tabs.some((t) => t.id === chosen && !isOff(t)) ? chosen : firstOn;

  const drawn = tabs.map((tab) => {
    const off = isOff(tab);
    const reason = typeof tab.disabled === 'string' ? tab.disabled : undefined;
    // Its name: the word, then its count and whether it holds keys ("Effects, 1"; "Motion, keyed").
    const said = [tab.label, tab.count !== undefined ? String(tab.count) : '', tab.dot === 'key' ? words.keyedTab : ''].filter(Boolean).join(', ');
    const button = h(
      'button',
      {
        key: tab.id,
        ref: (el: HTMLButtonElement | null) => {
          if (el) buttons.current.set(tab.id, el);
          else buttons.current.delete(tab.id);
        },
        type: 'button',
        role: 'tab',
        id: tabId(base, tab.id),
        className: 'pu-tabs__tab',
        'aria-selected': tab.id === chosen,
        'aria-controls': viewId(base, tab.id),
        'aria-disabled': off || undefined,
        'aria-label': said !== tab.label || iconForm ? said : undefined,
        'data-chosen': tab.id === chosen || undefined,
        'data-tab': tab.id,
        tabIndex: tab.id === stop ? 0 : -1,
        onClick: () => {
          if (!off) choose(tab.id);
        },
        onFocus: (event: { currentTarget: HTMLElement }) => reveal(event.currentTarget),
      },
      tab.icon !== undefined ? h('span', { className: 'pu-tabs__icon', 'aria-hidden': true }, drawIcon(tab.icon)) : null,
      h('span', { className: 'pu-tabs__word' }, tab.label),
      tab.count !== undefined ? h('span', { className: 'pu-tabs__count', 'aria-hidden': true }, tab.count) : null,
      tab.dot ? h('span', { className: 'pu-tabs__dot', 'data-tone': tab.dot, 'data-pu-round': '', 'aria-hidden': true }) : null,
    );
    // Its tooltip: always in the icon form, in the word form only when it has a key (or a reason it is off).
    const tip = iconForm || tab.keys !== undefined || reason !== undefined;
    return h(Tooltip, {
      key: tab.id,
      label: reason ?? tab.label,
      ...(tab.keys && !reason ? { keys: tab.keys } : {}),
      ...(tab.count !== undefined && !reason ? { more: String(tab.count) } : {}),
      side: 'bottom',
      kind: 'label',
      disabled: !tip && named !== tab.id,
      ...(named === tab.id ? { open: true } : {}),
      children: button,
    });
  });

  return h(
    'div',
    {
      ref: joinRefs<HTMLDivElement | null>(list, props.ref),
      role: 'tablist',
      'aria-label': label,
      'aria-orientation': 'horizontal',
      className: cx('pu-tabs', className),
      'data-form': fit.form,
      'data-over': fit.over || undefined,
      onKeyDown,
      onPointerDown: hold.onPointerDown,
      onPointerMove: hold.onPointerMove,
      onPointerUp: hold.onPointerUp,
      onPointerCancel: hold.onPointerCancel,
      onPointerLeave: hold.onPointerLeave,
    },
    ...drawn,
    // The words' own width, never shown: what the list would need in the word form.
    h(
      'div',
      { ref: ruler, className: 'pu-tabs__ruler', 'aria-hidden': true },
      tabs.map((tab) => h('span', { key: tab.id, className: 'pu-tabs__tab' }, h('span', { className: 'pu-tabs__word' }, tab.label))),
    ),
  );
}

/** The view of one tab, wherever it is drawn (a panel's body). `of` is the Tabs' id, `id` the tab's. */
export function TabsPanel(props: { of: string; id: string; children: ReactNode; className?: string }): JSX.Element {
  return h(
    'div',
    {
      role: 'tabpanel',
      id: viewId(props.of, props.id),
      'aria-labelledby': tabId(props.of, props.id),
      tabIndex: 0,
      className: cx('pu-tabs__view', props.className),
    },
    props.children,
  );
}

/** The tabs, and Tabs.Panel (also the named export TabsPanel: a server component reaches a client component's parts
 *  only by their own names). */
export const Tabs = Object.assign(TabsList, { Panel: TabsPanel });
