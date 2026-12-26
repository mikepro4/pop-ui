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
import { pressKeys } from './button.ts';
import { isRtl, watchSize } from './float.ts';
import { useFrameMessages } from './frame-messages.ts';
import { cx, drawIcon, joinRefs, useBrowserLayoutEffect, type IconLike } from './parts.ts';
import { showWhole, useReveal, useSideScroll } from './side-scroll.ts';
import { Tooltip } from './tooltip.ts';
import { useLongPress, type LongPressAt } from './use-long-press.ts';

export type Tab<T extends string = string> = {
  id: T;
  /** One word, sentence case. */
  label: string;
  /** Needed for the icon form in a narrow panel. */
  icon?: IconLike;
  /** A number, or one already written for its reader ("1,000"). */
  count?: number | string;
  /** What the count is of, in words ("3 effects"): its tooltip and a screen reader say this and not the bare number. What is
   *  drawn stays the number. */
  countLabel?: string;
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

/** The id of a tab's button, and of its view, from the list's base id. */
export const tabId = (base: string, id: string): string => `${base}-tab-${id}`;
export const viewId = (base: string, id: string): string => `${base}-view-${id}`;

const isOff = (tab: Tab): boolean => tab.disabled !== undefined && tab.disabled !== false;

/** What is said of a tab's count: its own words where it has them, else the number; nothing where it counts nothing. */
const saidCount = (tab: Tab): string => (tab.count === undefined ? '' : tab.countLabel || String(tab.count));

/** A tab's name as a reader hears it: the word, then its count and whether it holds keys ("Effects, 3 effects"; "Motion, keyed"). */
export const saidTab = (tab: Tab, keyed: string): string => [tab.label, saidCount(tab), tab.dot === 'key' ? keyed : ''].filter(Boolean).join(', ');

/** What hangs off a tab's word at its top end: its count and its dot. */
export const tabMarks = (tab: Tab): ReactNode[] => [
  tab.count !== undefined ? h('span', { key: 'count', className: 'pu-tabs__count', 'aria-hidden': true }, tab.count) : null,
  tab.dot ? h('span', { key: 'dot', className: 'pu-tabs__dot', 'data-tone': tab.dot, 'data-pu-round': '', 'aria-hidden': true }) : null,
];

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

  /** The focused tab shown whole inside the list, clear of the fade, scrolling the list alone and never the page. */
  const reveal = (el: HTMLElement): void => {
    if (list.current) showWhole(list.current, el, '--pu-tabs-fade');
  };

  // Focus brings a tab in when the keyboard gave it; a press, once its click has landed on the tab.
  const shown = useReveal(list, '--pu-tabs-fade');

  // ⇧ with a wheel turned up or down scrolls a list that scrolls along its line (every system does not turn it sideways
  // itself), toward its end with a turn down; it never changes the view.
  useSideScroll(list, (event) => event.shiftKey && 'always', [fit.over, fit.form]);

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

  // A finger's hold on a tab shows its name. Beside the tabs there is none to show: the hold is let go by, for what is
  // round the list (a row's menu).
  const heldTab = (at: LongPressAt): string | null => at.target.closest('[role="tab"]')?.getAttribute('data-tab') ?? null;
  const { handlers: hold } = useLongPress((at) => setNamed(heldTab(at)), { accept: (at) => heldTab(at) !== null });

  const iconForm = fit.form === 'icons';
  // The one tab stop: the chosen tab, or the first that can be chosen.
  const stop = tabs.some((t) => t.id === chosen && !isOff(t)) ? chosen : firstOn;

  const drawn = tabs.map((tab) => {
    const off = isOff(tab);
    const reason = typeof tab.disabled === 'string' ? tab.disabled : undefined;
    const said = saidTab(tab, words.keyedTab);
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
        ...pressKeys,
        'aria-selected': tab.id === chosen,
        'aria-controls': viewId(base, tab.id),
        'aria-disabled': off || undefined,
        // Why it is off, heard with its name: its tooltip is for the eye alone.
        'aria-description': reason,
        'aria-label': said !== tab.label || iconForm ? said : undefined,
        'data-chosen': tab.id === chosen || undefined,
        'data-tab': tab.id,
        tabIndex: tab.id === stop ? 0 : -1,
        onClick: (event: { currentTarget: HTMLElement }) => {
          if (!off) choose(tab.id);
          shown.clicked(event.currentTarget);
        },
        onFocus: (event: { currentTarget: HTMLElement }) => shown.focused(event.currentTarget),
      },
      tab.icon !== undefined ? h('span', { className: 'pu-tabs__icon', 'aria-hidden': true }, drawIcon(tab.icon)) : null,
      h('span', { className: 'pu-tabs__word' }, tab.label),
      ...tabMarks(tab),
    );
    // Its tooltip: always in the icon form, in the word form only when it has a key (or a reason it is off).
    const tip = iconForm || tab.keys !== undefined || reason !== undefined;
    return h(Tooltip, {
      key: tab.id,
      label: reason ?? tab.label,
      ...(tab.keys && !reason ? { keys: tab.keys } : {}),
      ...(tab.count !== undefined && !reason ? { more: saidCount(tab) } : {}),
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
      onPointerDownCapture: shown.press,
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

/** The view of one tab, wherever it is drawn (a panel's body). `of` is the Tabs' id, `id` the tab's. It is a stop of ⇥,
 *  so that a view of words alone can be reached; `stop={false}` for one whose controls are the stops. */
export function TabsPanel(props: { of: string; id: string; children: ReactNode; className?: string; stop?: boolean; ref?: Ref<HTMLDivElement> }): JSX.Element {
  return h(
    'div',
    {
      ref: props.ref,
      role: 'tabpanel',
      id: viewId(props.of, props.id),
      'aria-labelledby': tabId(props.of, props.id),
      tabIndex: props.stop === false ? undefined : 0,
      className: cx('pu-tabs__view', props.className),
    },
    props.children,
  );
}

/** The tabs, and Tabs.Panel (also the named export TabsPanel: a server component reaches a client component's parts
 *  only by their own names). */
export const Tabs = Object.assign(TabsList, { Panel: TabsPanel });
