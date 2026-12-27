'use client';
// Inspector: the housing for what is chosen. Tabs in its head, a line that names the subject with its search and its ⋯
// menu, one line of status, then the consumer's own sections of rows. It is the same housing for one thing, several and
// nothing chosen: the same tabs in the same places, one that does not apply dimmed where it stands. It knows nothing of
// what it holds: the consumer draws each view, and the results of a search.
//
// It is a Panel (docked, folded, a sheet under a finger) whose head is Tabs and whose search is a TextField. What it
// adds is what lies between them: the search opened and closed with the keyboard given back, its count said once the
// typing rests, and each view's place in its scroll kept while another is shown.
import {
  createElement as h,
  Fragment,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { flushSync } from 'react-dom';
import { CloseIcon, MoreIcon, SearchIcon } from '../icons/icons.ts';
import { announce } from './announce.ts';
import { Button } from './button.ts';
import { HOLD_MOST } from './commit-hold.ts';
import { isComposed } from './composed.ts';
import { cutName } from './cut-name.ts';
import { PANEL_MENU } from './dock-slot.ts';
import { FoundContext } from './found-words.ts';
import { IconButton } from './icon-button.ts';
import { useInspectorMessages, type InspectorMessages } from './inspector-messages.ts';
import { InspectorRail, type InspectorRailProps } from './inspector-rail.ts';
import { SubjectTile, subjectWords, tabsFor, type InspectorSubject } from './inspector-subject.ts';
import { askKeys } from './match-keys.ts';
import { controlAt, typedFieldAt } from './menu-host.ts';
import type { MenuEntry } from './menu.ts';
import { Panel, type PanelProps } from './panel.ts';
import { isMenuKey, placeAt, placeOf, useOwnMenu } from './part-menu.ts';
import { cx, headingOf, ownEvents, useBrowserLayoutEffect } from './parts.ts';
import { Spinner } from './spinner.ts';
import { Tabs, TabsPanel, type Tab } from './tabs.ts';
import { TextField } from './text-field.ts';
import { Tooltip } from './tooltip.ts';
import { useLongPress } from './use-long-press.ts';

export { InspectorRail };
export type { InspectorRailProps, InspectorSubject };

export type InspectorSearch = {
  query: string;
  onQuery(query: string): void;
  /** How many values matched, of how many: said and shown. */
  found?: number;
  total?: number;
};

/** The subject loading (what loads, "Loading its picture", and how far, 0 to 1), or why it could not. */
export type InspectorStatus = { loading: string; share?: number } | { failed: string; onRetry?(): void; onReplace?(): void };

export type InspectorProps<T extends string = string> = {
  subject: InspectorSubject;
  /** One set in one order, whatever the subject. */
  tabs: readonly Tab<T>[];
  tab: T;
  /** A view changed: not a commit. */
  onTab(tab: NoInfer<T>): void;
  /** true, or why the tab does not apply to the subject: dimmed in place, never removed. Show a tab that applies. */
  applies?(tab: T): true | string;
  /** Find a value (/): the field in the subject's line; children are then the results, under Inspector.Found heads. */
  search?: InspectorSearch;
  /** The subject's ⋯ menu; inside a context-menu provider the registry's `extend` lines for a `subject` follow it. */
  menu?: readonly MenuEntry[];
  /** One line under the subject while it loads or after it failed: its words, or a line of your own. */
  status?: InspectorStatus | ReactNode;
  /** Several chosen: their align bar, first in the body. Not drawn for one thing or none. */
  arrange?: ReactNode;
  /** More head actions after the tabs. */
  actions?: ReactNode;
  /** The tab's sections of rows, or the search's results. */
  children: ReactNode;
  /** Default messages.inspector.inspector. */
  label?: string;
  /** The panel's id. Give one to dock it in a PanelGroup. */
  id?: string;
  /** The panel's own ground menu. */
  panelMenu?: PanelProps['menu'];
} & Pick<PanelProps, 'dock' | 'sheet' | 'foot' | 'className' | 'ref'>;

/** How long the typing rests before the count of what was found is said. */
export const SAY_AFTER = 700;

/** Whether a status is POP UI's to draw, or a line of the consumer's own. */
const isStatus = (status: InspectorProps['status']): status is InspectorStatus => typeof status === 'object' && status !== null && ('loading' in status || 'failed' in status);

export function InspectorHousing<T extends string = string>(props: InspectorProps<T>): JSX.Element {
  const { subject, tab, search, menu, arrange, children } = props;
  const words = useInspectorMessages();
  const made = `pu-inspector${useId().replace(/:/g, '')}`;
  const id = props.id ?? made;
  const label = props.label ?? words.inspector;
  const tabs = tabsFor(props.tabs, props.applies);

  const find = useFind(search, words);
  const { finding } = find;
  const { view, keep: keepScroll } = useScrollOf(finding ? null : tab, search?.query ?? '');

  const choose = (next: T): void => {
    keepScroll();
    // A view asked for is shown: a search that covers every view ends, and the keyboard stays on the tab.
    if (finding) find.close(null);
    props.onTab(next);
  };
  // The chosen tab pressed again while the results cover its view: Tabs has no change to tell of, so it is heard here.
  const head = useRef<HTMLDivElement | null>(null);
  const close = useRef(find.close);
  close.current = find.close;
  useEffect(() => {
    const list = head.current;
    if (!finding || !list) return;
    const heard = (event: Event): void => {
      if ((event.target as Element).closest('[role="tab"][aria-selected="true"]')) close.current(null);
    };
    list.addEventListener('click', heard);
    return () => list.removeEventListener('click', heard);
  });

  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    // In a text (a name, a number's sum) it is a character.
    if (!search || event.defaultPrevented || typedFieldAt(event.target as Element)) return;
    if (!askKeys(event.nativeEvent, event.currentTarget.ownerDocument)('/')) return;
    event.preventDefault();
    event.stopPropagation();
    find.slash.current = true;
    find.open(event.target as HTMLElement);
  };

  const query = finding ? (search?.query ?? '') : '';
  const counted = query.trim() !== '' && search?.found !== undefined;
  const none = counted && search?.found === 0;
  return h(Panel, {
    id,
    label,
    className: cx('pu-inspector', props.className),
    'data-subject': subject.kind,
    'data-finding': finding ? '' : undefined,
    flush: true,
    onKeyDown,
    head: h(Tabs<T>, { ref: head, id: `${id}-tabs`, label: words.viewsOf(label), value: tab, tabs, onSelect: choose }),
    ...(props.actions ? { actions: props.actions } : {}),
    ...(props.foot ? { foot: props.foot } : {}),
    ...(props.panelMenu !== undefined ? { menu: props.panelMenu } : {}),
    ...(props.dock ? { dock: props.dock } : {}),
    ...(props.sheet !== undefined ? { sheet: props.sheet } : {}),
    ...(props.ref ? { ref: props.ref } : {}),
    under: h(
      Fragment,
      null,
      h(SubjectLine, { subject, words, find: search ? find : null, query: search?.query ?? '', menu }),
      isStatus(props.status) ? h(StatusLine, { status: props.status, words }) : props.status ? h('div', { className: 'pu-inspector__status' }, props.status) : null,
    ),
    // One element whatever is shown, and the children always in one place of it, so what the consumer keeps stays.
    children: h(TabsPanel, {
      ref: view,
      of: `${id}-tabs`,
      id: tab,
      stop: false,
      className: 'pu-inspector__view',
      children: h(
        Fragment,
        null,
        counted ? h('p', { className: 'pu-inspector__count', 'data-none': none || undefined }, h('span', { dir: 'auto' }, none ? words.noValue(query.trim()) : words.valuesFound(search!.found!, search!.total))) : null,
        !finding && subject.kind === 'several' && arrange ? h('div', { className: 'pu-inspector__arrange' }, arrange) : null,
        children,
      ),
    }),
  });
}

// ------------------------------------------------------------------------------------------------------- the search

type Find = {
  finding: boolean;
  field: { current: HTMLInputElement | null };
  button: { current: HTMLButtonElement | null };
  /** The / that opened it is still held: its repeats are that one press, and no letters of the query. */
  slash: { current: boolean };
  /** Opens the field with the keyboard in it. `from`: what had the keyboard, which gets it back. */
  open(from: HTMLElement): void;
  /** Clears and closes. The keyboard goes to what opened it ('opener'), to the search's button, or stays (null). */
  close(to: 'opener' | 'button' | null): void;
  tell(query: string): void;
};

/** How much longer than it should a letter that lands after the search was closed may stand (ms), before it is taken for a
 *  query of the page's own: as long as HoldCommits waits. */
export const LATE_MOST = HOLD_MOST;
/** The longest a letter is taken to be on its way (ms): one sent before that and not answered never landed (a store that
 *  answers only the last), however long the search then stayed open. */
export const WAY_MOST = 1000;
const NOTHING_LATE: { stood: string; late: ReadonlyMap<string, number> } = { stood: '', late: new Map() };

/**
 * The search's field, open or not, over the consumer's own query. A query given from outside opens it. Closing sends an
 * empty query. A store may answer that as late as it likes: the query that stood does not open the search again, and a
 * letter sent before it, which lands after, does only if it is still there when the empty one should long have landed (and
 * if that lands after all, the search closes again, unless someone has taken it up meanwhile).
 */
function useFind(search: InspectorSearch | undefined, words: InspectorMessages): Find {
  const query = search?.query ?? '';
  const [opened, setOpened] = useState(query !== '');
  const [seen, setSeen] = useState(query);
  const field = useRef<HTMLInputElement | null>(null);
  const button = useRef<HTMLButtonElement | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const slash = useRef(false);
  /** What was sent and has not been answered, and when. */
  const sent = useRef<{ query: string; at: number }[]>([]);
  // Closed by Esc: the query that stood then, whose clearing may be long in coming; and the letters that may still land,
  // each with how long before the clearing it was sent, which is how long it will stand.
  const [cleared, setCleared] = useState<{ stood: string; late: ReadonlyMap<string, number> }>(NOTHING_LATE);
  /** Opened by itself, on a letter taken for a query of the page's own, and nothing typed in it since. */
  const guessed = useRef(false);
  if (query !== seen) {
    setSeen(query);
    if (query === '') setCleared(NOTHING_LATE);
    else if (!opened && !cleared.late.has(query)) setOpened(true);
  }
  // Answered: that one and those sent before it are settled. An answer to none of them is the page's own query.
  useBrowserLayoutEffect(() => {
    sent.current = sent.current.slice(sent.current.findIndex((s) => s.query === query) + 1 || sent.current.length);
  }, [query]);
  useEffect(() => {
    const stands = cleared.late.get(query);
    if (opened || stands === undefined || query === cleared.stood) return;
    const timer = setTimeout(() => {
      guessed.current = true;
      setOpened(true);
    }, stands + LATE_MOST);
    return () => clearTimeout(timer);
  }, [opened, query, cleared]);
  // It was a letter on its way after all: the empty query lands on it. Someone with the keyboard in the field keeps it.
  useBrowserLayoutEffect(() => {
    if (!guessed.current || cleared.late.has(query)) return;
    guessed.current = false;
    if (query === '' && field.current?.ownerDocument.activeElement !== field.current) setOpened(false);
  }, [query, cleared]);
  const finding = search !== undefined && opened;
  const latest = useRef(search);
  latest.current = search;

  // Each change of the field is told, whatever was told last: the page may have changed the query since.
  const tell = (next: string): void => {
    guessed.current = false;
    sent.current.push({ query: next, at: performance.now() });
    latest.current?.onQuery(next);
  };
  const close = (to: 'opener' | 'button' | null): void => {
    // Drawn at once, so that what takes the keyboard back is there, and is given it by this same key.
    flushSync(() => {
      setOpened(false);
      const now = performance.now();
      const late = new Map<string, number>();
      for (const one of sent.current) if (one.query !== '' && !late.has(one.query)) late.set(one.query, Math.min(now - one.at, WAY_MOST));
      setCleared({ stood: query, late });
      if ((sent.current.at(-1)?.query ?? query) !== '') tell('');
    });
    const back = to === 'opener' ? opener.current : null;
    opener.current = null;
    if (to === null) return;
    if (back?.isConnected) {
      back.focus({ preventScroll: true });
      if (back.ownerDocument.activeElement === back) return;
    }
    button.current?.focus({ preventScroll: true });
  };
  const open = (from: HTMLElement): void => {
    if (!finding) {
      opener.current = from;
      flushSync(() => setOpened(true));
    }
    field.current?.focus({ preventScroll: true });
    field.current?.select();
  };

  // How many were found: said once, when the typing has rested.
  const found = search?.found;
  const total = search?.total;
  const typed = finding ? query.trim() : '';
  const said = typed === '' || found === undefined ? '' : found === 0 ? words.noValue(typed) : words.valuesFound(found, total);
  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => announce(said, field.current?.ownerDocument), SAY_AFTER);
    return () => clearTimeout(timer);
  }, [said, typed]);

  return { finding, field, button, slash, open, close, tell };
}

// -------------------------------------------------------------------------------------------------- the subject's line

function SubjectLine(props: { subject: InspectorSubject; words: InspectorMessages; find: Find | null; query: string; menu: readonly MenuEntry[] | undefined }): JSX.Element {
  const { subject, words, find, menu } = props;
  const line = useRef<HTMLDivElement | null>(null);
  const more = useRef<HTMLButtonElement | null>(null);
  const { name, said } = subjectWords(subject, words);
  const lines = menu ?? [];
  const hasMenu = lines.length > 0;
  // Its name is cut: found as the pointer comes to it, and then the whole of it is its tooltip.
  const [cut, setCut] = useState(false);
  const look = (event: { currentTarget: HTMLElement }): void => setCut(Array.from(event.currentTarget.querySelectorAll('span')).some((el) => el.scrollWidth > el.clientWidth));

  const owned = useOwnMenu(line, lines, 'subject', { name, from: () => more.current, accepts: (target, how) => how !== 'hold' || !controlAt(target) });
  // A right click on the line, or a finger or a pen held still on it (not on its buttons, nor in its field).
  const hold = useLongPress((at) => owned.show(placeOf(at), at.target), { accept: (at) => hasMenu && !controlAt(at.target), yieldInside: true });
  // A press on the ⋯ of an open menu closes it (the press outside does), and does not open it again.
  const shutAt = useRef(-1);
  useBrowserLayoutEffect(() => {
    if (!owned.open) return;
    return () => {
      shutAt.current = performance.now();
    };
  }, [owned.open]);
  const closes = useRef(false);

  const finding = Boolean(find?.finding);
  return h(
    Fragment,
    null,
    h(
      'div',
      {
        ref: line,
        className: 'pu-inspector__subject',
        ...owned.attributes,
        // Its own alone: the field's text has a menu that floats out of it, whose presses React passes up through here.
        ...ownEvents({
          onPointerDown: hold.handlers.onPointerDown,
          onPointerMove: hold.handlers.onPointerMove,
          onPointerUp: hold.handlers.onPointerUp,
          onPointerCancel: hold.handlers.onPointerCancel,
          onPointerLeave: hold.handlers.onPointerLeave,
          onContextMenu: (event: ReactMouseEvent<HTMLElement>) => {
            if (event.defaultPrevented || !hasMenu || typedFieldAt(event.target as Element)) return;
            hold.handlers.onContextMenu(event);
          },
          onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
            // From its buttons (a provider answers by itself); the field's menu is the text's.
            if (event.defaultPrevented || owned.joined || !hasMenu || !isMenuKey(event) || typedFieldAt(event.target as Element)) return;
            event.preventDefault();
            owned.show(placeAt(more.current ?? event.currentTarget), more.current);
          },
        }),
      },
      finding && find
        ? h(FindField, { find, query: props.query, words })
        : h(
            Fragment,
            null,
            h(SubjectTile, { subject }),
            h(Tooltip, {
              label: name,
              ...(subject.what ? { more: subject.what } : {}),
              kind: 'label',
              side: 'bottom',
              align: 'start',
              ...(cut ? {} : { open: false }),
              children: h(
                'div',
                { ...headingOf(2), className: 'pu-inspector__name', 'aria-label': said, onPointerEnter: look },
                h('b', { className: 'pu-inspector__word', dir: 'auto' }, cutName(name)),
                subject.what ? h('span', { className: 'pu-inspector__what', dir: 'auto' }, subject.what) : null,
              ),
            }),
          ),
      find || hasMenu
        ? h(
            'div',
            { className: 'pu-inspector__acts' },
            // One button for both, on one spot: a second press there undoes the first.
            find
              ? h(IconButton, {
                  ref: find.button,
                  icon: finding ? CloseIcon : SearchIcon,
                  label: finding ? words.stopFinding : words.find,
                  keys: finding ? 'Esc' : '/',
                  side: 'bottom',
                  onClick: (event: ReactMouseEvent<HTMLButtonElement>) => (finding ? find.close('button') : find.open(event.currentTarget)),
                })
              : null,
            hasMenu
              ? h(IconButton, {
                  ref: more,
                  icon: MoreIcon,
                  label: words.more(name),
                  side: 'bottom',
                  'aria-haspopup': 'menu',
                  'aria-expanded': owned.open,
                  onPointerDown: (event: ReactPointerEvent) => {
                    closes.current = owned.open || shutAt.current >= event.timeStamp;
                  },
                  onClick: (event: ReactMouseEvent<HTMLButtonElement>) => {
                    const closed = closes.current && event.detail !== 0;
                    closes.current = false;
                    if (!closed) owned.show({ ...placeAt(event.currentTarget), how: event.detail === 0 ? 'keyboard' : 'pointer' }, line.current);
                  },
                })
              : null,
          )
        : null,
    ),
    // Beside the line, so that the menu's events never pass through it.
    owned.menu,
  );
}

/** The search's field: a TextField whose every change is the query, and whose Esc ends the search. */
function FindField(props: { find: Find; query: string; words: InspectorMessages }): JSX.Element {
  const { find, query, words } = props;
  return h(
    'div',
    {
      className: 'pu-inspector__find',
      // Before the field's own Esc, which would put back the text typed before it.
      onKeyDownCapture: (event: ReactKeyboardEvent<HTMLElement>) => {
        if (event.key === '/' && event.repeat && find.slash.current) event.preventDefault();
        else find.slash.current = false;
        if (event.key !== 'Escape' || !event.currentTarget.contains(event.target as Node)) return;
        // Prevented either way: a browser empties a search field at Esc, also at the one that ends an input method's
        // word, which is that word's alone.
        event.preventDefault();
        if (isComposed(event.nativeEvent)) return;
        event.stopPropagation();
        find.close('opener');
      },
    },
    h(TextField, {
      ref: find.field,
      type: 'search',
      label: words.find,
      placeholder: words.find,
      icon: SearchIcon,
      value: query,
      autoComplete: 'off',
      spellCheck: false,
      onInput: find.tell,
      // Its last input was the same text: there is nothing more to tell.
      onCommit: () => undefined,
    }),
  );
}

// ------------------------------------------------------------------------------------------------------- the status

function StatusLine(props: { status: InspectorStatus; words: InspectorMessages }): JSX.Element {
  const { status, words } = props;
  const line = useRef<HTMLDivElement | null>(null);
  const failed = 'failed' in status;
  const said = failed ? words.couldNotLoad(status.failed) : words.coming(status.loading);
  // Said as it appears and as its words change; not at each step of its share.
  useEffect(() => announce(said, line.current?.ownerDocument), [said]);
  // The reason whole, on as many lines as it takes, and what can be done after it where there is room, else under it.
  if (failed)
    return h(
      'div',
      { ref: line, className: 'pu-inspector__status', 'data-failed': '' },
      h('span', { className: 'pu-inspector__why' }, h('i', { className: 'pu-inspector__dot', 'data-pu-round': '', 'aria-hidden': true }), h('span', { className: 'pu-inspector__words', dir: 'auto' }, said)),
      status.onRetry || status.onReplace
        ? h(
            'span',
            { className: 'pu-inspector__ways' },
            status.onRetry ? h(Button, { tone: 'quiet', onClick: () => status.onRetry?.(), children: words.tryAgain }) : null,
            status.onReplace ? h(Button, { onClick: () => status.onReplace?.(), children: words.replace }) : null,
          )
        : null,
    );
  return h(
    'div',
    { ref: line, className: 'pu-inspector__status' },
    status.share === undefined
      ? h(Spinner, { size: 'sm' })
      : h('i', { className: 'pu-inspector__ring', 'data-pu-round': '', 'aria-hidden': true, style: { '--pu-inspector-share': Math.min(1, Math.max(0, status.share)) } as Record<string, number> }),
    h('span', { className: 'pu-inspector__words', dir: 'auto' }, said),
    status.share === undefined ? null : h('span', { className: 'pu-inspector__share' }, words.share(status.share)),
  );
}

// ------------------------------------------------------------------------------------------------- each view's scroll

/**
 * Keeps each view's place in the panel's scroll: read as it scrolls, put back when the view is shown again. `shown` is
 * the view's name, null while the results of a search are; a new query begins at their top. Rows that come later than
 * their view (a store that answers late) get the place once there is room for it, unless the person has scrolled since.
 * Gives the view's ref (the panel may change its form without this drawing again, and what scrolls it with it), and a way
 * to read the place now, as a view is left.
 */
function useScrollOf(shown: string | null, query: string): { view(el: HTMLElement | null): void; keep(): void } {
  const places = useRef(new Map<string, number>()).current;
  const now = useRef(shown);
  const wanted = useRef<number | null>(null);
  /** What scrolls the view now: the panel's body, or its sheet's once the panel has taken that form. */
  const box = useRef<HTMLElement | null>(null);
  const read = useCallback((): void => {
    if (box.current && now.current !== null && wanted.current === null) places.set(now.current, box.current.scrollTop);
  }, [places]);
  const given = useCallback((): void => {
    wanted.current = null;
  }, []);
  const listen = useCallback(
    (el: HTMLElement | null): void => {
      const was = box.current;
      if (was === el) return;
      box.current = el;
      was?.removeEventListener('scroll', read);
      el?.addEventListener('scroll', read, { passive: true });
      for (const own of ['wheel', 'pointerdown', 'keydown']) {
        was?.removeEventListener(own, given);
        el?.addEventListener(own, given, { passive: true });
      }
    },
    [read, given],
  );
  // Another view, or the results of another query, from their top.
  useBrowserLayoutEffect(() => {
    if (now.current !== shown) wanted.current = shown === null ? 0 : (places.get(shown) ?? 0);
    else if (shown === null) wanted.current = 0;
    now.current = shown;
  }, [shown, query]);
  // After every drawing, until the place asked for can be had.
  useBrowserLayoutEffect(() => {
    const el = box.current;
    const to = wanted.current;
    if (!el || to === null) return;
    if (Math.abs(el.scrollTop - to) > 0.5) el.scrollTop = to;
    if (el.scrollTop >= to - 1) wanted.current = null;
  });
  const view = useCallback((el: HTMLElement | null): void => listen(el?.closest<HTMLElement>('.pu-panel__body, .pu-sheet__body') ?? null), [listen]);
  return { view, keep: read };
}

// -------------------------------------------------------------------------------------------------------- the results

export type InspectorFoundProps = {
  /** Where they are: "Design · Colour". */
  where: string;
  /** The words that were looked for: each is shown in ink 1 where it stands in a row's name, the rest of that name in ink 3.
   *  A name that holds none of them (it was found by another word) looks as it does anywhere. */
  found?: readonly string[];
  children: ReactNode;
  ref?: Ref<HTMLDivElement>;
};

/** The results of one place of the inspector, under its head: "Design · Colour". */
export function InspectorFound(props: InspectorFoundProps): JSX.Element {
  const id = useId();
  return h(
    'div',
    { ref: props.ref, role: 'group', 'aria-labelledby': id, className: 'pu-inspector__found' },
    h('div', { ...headingOf(3), id, className: 'pu-inspector__where' }, h('span', { dir: 'auto' }, props.where)),
    h('div', { className: 'pu-inspector__rows' }, h(FoundContext.Provider, { value: props.found ?? NOTHING }, props.children)),
  );
}

const NOTHING: readonly string[] = [];

/** The housing, its rail and a search's results (each also a named export: a server component reaches a client
 *  component's parts only by their own names). */
export const Inspector: (<T extends string = string>(props: InspectorProps<T>) => JSX.Element) & {
  Rail: <T extends string = string>(props: InspectorRailProps<T>) => JSX.Element;
  Found: (props: InspectorFoundProps) => JSX.Element;
} = Object.assign(InspectorHousing, { Rail: InspectorRail, Found: InspectorFound, [PANEL_MENU]: 'panelMenu' });
