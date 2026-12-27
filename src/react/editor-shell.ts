'use client';
// The window of an editor: a bar across the top, a panel at each side, the picture in the middle, a dock at the foot,
// and a layer over everything; any region can be left out. It folds its panels by its own room (not the window's),
// keeps a person's folds and widths until the room crosses into another state, and takes the phone's form under
// 640 px of its own width (or under 500 px tall under a finger).
//
// The panels are laid in a row PanelGroup (start, picture, end) inside a column PanelGroup (that row, then the dock),
// so their edges, rails and folding are the group's. The shell measures its own box to choose its form: the desk;
// the bar form, when not even every rail leaves the picture its least (the start panel then opens over the picture
// from a button of the consumer's bar); the phone. The picture stays mounted whatever the form.
import {
  createContext,
  createElement as h,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type JSX,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react';
import { flushSync } from 'react-dom';
import { announce } from './announce.ts';
import { askedLayoutOf, askedOf, useAsked } from './asked.ts';
import { densityAt } from './density.ts';
import { boundsOf, lastStep, PHONE_UNDER, stepFor, type RoomOf } from './dock-room.ts';
import { DockRegisterContext, DockSlotContext, ShellFormContext, type DockInfo, type DockSlot } from './dock-slot.ts';
import { focusables, leaveFocus, rememberOpener, returnFocus } from './focus.ts';
import { useFrameMessages } from './frame-messages.ts';
import { IconButton } from './icon-button.ts';
import { useLayer } from './layers.ts';
import { keyboardOf, matchKeys } from './match-keys.ts';
import { dockHint, GroupLinkContext, PanelGroup, type GroupLink, type LayoutWhy, type PanelLayout } from './panel-group.ts';
import type { PanelDock } from './panel.ts';
import { cx, joinRefs, useBrowserLayoutEffect, warnOnce } from './parts.ts';
import { PanelLeftIcon } from '../icons/icons.ts';

/** The phone's editor: what each strip holds. */
export type ShellPhone = {
  bar: ReactNode;
  /** The play strip, 52 px. */
  strip?: ReactNode;
  /** The tool rail, 64 px. */
  rail?: ReactNode;
  /** The tab bar, 49 px over the home strip. */
  tabs: ReactNode;
  /** The open sheet, if any. */
  sheet?: ReactNode;
};

export type ShellForm = 'desk' | 'bar' | 'phone';

/** The shell's keys, as the key table writes them. */
export type ShellKeys = Partial<Record<'start' | 'end' | 'bottom' | 'bare' | 'areas', string>>;

export type EditorShellProps = {
  /** The bar across the top. */
  bar?: ReactNode;
  /** A Panel docked at the start side (the layers); null leaves the region out. */
  start?: ReactNode | null;
  /** A Panel docked at the end side (the inspector, or a chat). */
  end?: ReactNode | null;
  /** A Panel docked at the foot (the timeline), resized by its top edge. */
  bottom?: ReactNode | null;
  /** The picture: what takes the rest. */
  children: ReactNode;
  /** Laid over everything. */
  over?: ReactNode;
  /** Its form under 640 px; false keeps the desk's shell at any width. Left out: the bar and the picture alone. */
  phone?: ShellPhone | false;
  /** Sizes and folds of every docked panel, by id. */
  layout?: PanelLayout;
  defaultLayout?: PanelLayout;
  onLayout?(layout: PanelLayout, why: LayoutWhy): void;
  /** Fold by its own room. Default true. */
  autoFold?: boolean;
  /** Only the picture. */
  bare?: boolean;
  onBare?(bare: boolean): void;
  /** Remember a person's widths and folds on this device under this name. */
  storageKey?: string;
  /** Bind the shell's keys (⌥ ⌘ 1, ⌥ ⌘ 2, ⌥ ⌘ 3, ⌘ ., F6). Default true; or the consumer's own spelling of each. */
  keys?: boolean | ShellKeys;
  label?: string;
  className?: string;
  ref?: Ref<HTMLDivElement>;
};

type ShellApi = {
  form: ShellForm;
  picture: RefObject<HTMLElement | null>;
  /** Whether a panel is folded: as it is drawn, while your component renders; in a press, as it was asked for last. So
   *  `fold(id, !folded(id))` turns it over at every press, as quickly as they come. Your component is the one that calls
   *  `useEditorShell`: a button of your bar that is a component of its own calls it itself. */
  folded(id: string): boolean;
  fold(id: string, folded: boolean): void;
  bare: boolean;
};

/** `asked`: whether a panel was asked to be folded last. */
const ShellContext = createContext<{ api: ShellApi; asked(id: string): boolean } | null>(null);

/** Inside the shell: its form, its picture's element (a Sheet's drive), and its folds. */
export function useEditorShell(): ShellApi {
  const shell = useContext(ShellContext);
  const drawing = useRef(true);
  drawing.current = true;
  const drawn = (): void => void (drawing.current = false);
  useBrowserLayoutEffect(drawn);
  // No effect follows a drawing that React throws away, nor one in which it finds nothing new.
  queueMicrotask(drawn);
  return useMemo(() => {
    if (!shell) return { form: 'desk', picture: { current: null }, folded: () => false, fold: () => {}, bare: false };
    return { ...shell.api, folded: (id) => (drawing.current ? shell.api.folded(id) : shell.asked(id)) };
  }, [shell]);
}

const DEFAULT_KEYS: Required<ShellKeys> = { start: '⌥ ⌘ 1', end: '⌥ ⌘ 2', bottom: '⌥ ⌘ 3', bare: '⌘ .', areas: 'F6' };
export { PHONE_UNDER };
const PHONE_SHORT = 500;
/** The picture's least along a row, its air included. */
const LEAST_ROW = 560;
/** How long what one group told goes on being told with the other's while the application has not answered it (ms). Longer
 *  than a press waits: left out while it is on its way, the first group's change would be undone by the other's. */
const ANSWER_MOST = 2000;

/** A region's dock, flattened for the shell: the panel's numbers, its id and its name in words. */
type ShellDock = PanelDock & { id: string; title: string };
const flatDock = (info: DockInfo | null): ShellDock | null => (info ? { ...info.dock, id: info.id, title: info.title } : null);

/** A number read from the page: what it says, even 0; `fallback` only when it says nothing. */
function pixels(text: string | undefined, fallback: number): number {
  const n = parseFloat(text ?? '');
  return Number.isFinite(n) ? n : fallback;
}

function inField(target: EventTarget | null): boolean {
  const el = target as Element | null;
  if (!el || typeof el.closest !== 'function') return false;
  return Boolean(el.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])'));
}

type Room = { form: ShellForm; tight: boolean; turned: boolean };

export function EditorShell(props: EditorShellProps): JSX.Element {
  const { bar, start, end, bottom, children, over, phone, layout, defaultLayout, onLayout, autoFold: auto = true, storageKey, keys = true, label, className } = props;
  const words = useFrameMessages();
  const root = useRef<HTMLDivElement | null>(null);
  const picture = useRef<HTMLDivElement | null>(null);
  const barSlot = useRef<HTMLDivElement | null>(null);
  const float = useRef<HTMLDivElement | null>(null);
  const [room, setRoom] = useState<Room>({ form: 'desk', tight: false, turned: false });
  const roomRef = useRef(room);
  const [ownBare, setOwnBare] = useState(false);
  const bare = props.bare ?? ownBare;
  const [barOpen, setBarOpen] = useState(false);
  const [shapes, setShapes] = useState<PanelLayout>({});

  // The panels of the regions: what the groups report (a wrapped Panel once it has registered), else what the region's
  // element says by its props (a Panel, a PanelGroup.Dock) for the first paint and a server. The start panel is
  // remembered while it stands over the picture in the bar form, where the row does not hold it.
  const [reported, setReported] = useState<{ row: readonly DockInfo[]; column: readonly DockInfo[] }>({ row: [], column: [] });
  const knownStart = useRef<DockInfo | null>(null);
  const rowStart = reported.row.find((d) => d.dock.side === 'start') ?? null;
  if (rowStart) knownStart.current = rowStart;
  if (start === null || start === undefined) knownStart.current = null;
  const startDock = flatDock(start === null || start === undefined ? null : (rowStart ?? knownStart.current ?? dockHint(start)));
  const endDock = flatDock(end === null || end === undefined ? null : (reported.row.find((d) => d.dock.side === 'end') ?? dockHint(end)));
  const bottomDock = flatDock(bottom === null || bottom === undefined ? null : (reported.column.find((d) => d.dock.side === 'end') ?? dockHint(bottom)));
  // Two panels docked at one side (a region's panel docked at the other's side): said in development, by name.
  useEffect(() => {
    for (const [list, sides] of [[reported.row, ['start', 'end']], [reported.column, ['end']]] as const) {
      for (const side of sides) {
        const claim = list.filter((d) => d.dock.side === side);
        // The mode read at the call (see developing()), so a production bundle leaves the sentence out.
        try {
          if (claim.length > 1 && process.env.NODE_ENV !== 'production')
            warnOnce(
              `EditorShell: the panels "${claim[0]!.id}" and "${claim[1]!.id}" both dock at the ${list === reported.column ? 'foot' : side} side. The shell's keys, its fold table and its bar form know only "${claim[0]!.id}": dock each region's panel at its own side.`,
            );
        } catch {}
      }
    }
  }, [reported]);
  const spelled: Required<ShellKeys> = { ...DEFAULT_KEYS, ...(typeof keys === 'object' ? keys : {}) };
  const bound = keys !== false;

  // Its own box, measured as laid out; state only when the form, the foot's fold by width or the turn changes.
  const rowRoom = useRef<RoomOf>({ docks: [], gap: 8, least: LEAST_ROW, rail: 40 });
  rowRoom.current = {
    docks: [startDock, endDock].filter((d): d is NonNullable<typeof d> => d !== null).map((d) => ({ id: d.id, min: d.min, max: d.max, rest: d.rest })),
    gap: 8,
    least: LEAST_ROW,
    rail: 40,
  };
  const phoneAllowed = phone !== false;
  const hasStart = startDock !== null;
  const regionStart = start !== null && start !== undefined;
  useBrowserLayoutEffect(() => {
    const el = root.current;
    if (!el || !auto) {
      if (roomRef.current.form !== 'desk' || roomRef.current.tight || roomRef.current.turned) {
        roomRef.current = { form: 'desk', tight: false, turned: false };
        setRoom(roomRef.current);
      }
      return;
    }
    const measure = (): void => {
      if (el.hasAttribute('data-dragging')) return;
      const w = el.offsetWidth;
      const tall = el.offsetHeight;
      if (!w) return;
      const view = el.ownerDocument.defaultView;
      const coarse = view?.matchMedia?.('(pointer: coarse)').matches === true;
      const style = view?.getComputedStyle?.(el);
      const pad = pixels(style?.paddingLeft, 8) + pixels(style?.paddingRight, 8);
      const rail = densityAt(el) === 'touch' ? 52 : 40;
      const rowLength = w - pad;
      const r = { ...rowRoom.current, rail };
      const step = stepFor(r, rowLength);
      const last = lastStep(r);
      const asPhone = phoneAllowed && (w < PHONE_UNDER || (coarse && tall > 0 && tall < PHONE_SHORT));
      const form: ShellForm = asPhone ? 'phone' : hasStart && step > last ? 'bar' : 'desk';
      const tight = r.docks.length > 0 && step >= last;
      const turned = asPhone && w > tall;
      // State only when it changes (a same-value update can still render once).
      const now = roomRef.current;
      if (now.form === form && now.tight === tight && now.turned === turned) return;
      roomRef.current = { form, tight, turned };
      setRoom(roomRef.current);
    };
    measure();
    // A change of form is drawn in the frame whose size made it: settled inside the observer's report, before that frame
    // is painted. Its border box is watched, which its form does not change (the phone's form drops the padding, which
    // would change its content box inside that report and leave the change undelivered: an error event on the window).
    const Observer = el.ownerDocument.defaultView?.ResizeObserver;
    if (!Observer) return;
    const observer = new Observer(() => flushSync(measure));
    observer.observe(el, { box: 'border-box' });
    return () => observer.disconnect();
  }, [auto, phoneAllowed, hasStart, rowRoom.current.docks.map((d) => `${d.id}:${d.min}:${d.rest}:${d.max}`).join(' ')]);

  const form = room.form;
  const askedBare = useAsked(bare, askedOf<boolean>);
  const setBare = useCallback(
    (next: boolean) => {
      askedBare.ask(next);
      if (props.bare === undefined) setOwnBare(next);
      props.onBare?.(next);
    },
    [props.bare, props.onBare],
  );

  // What the groups tell the shell, and what the shell tells them.
  /** What the application holds where it gives no `layout`: what it gave at first, then what it was told last. */
  const kept = useRef<PanelLayout>(defaultLayout ?? {});
  const askedLayout = useAsked<PanelLayout>(layout ?? kept.current, (given) => askedLayoutOf(given, undefined, ANSWER_MOST));
  /** The panels their own group has told of. */
  const toldOf = useRef(new Set<string>()).current;
  const latest = useRef({ onLayout });
  latest.current = { onLayout };
  const folders: GroupLink['folders'] = useRef(new Map()).current;
  const keysOf: Record<string, string> = {};
  if (bound) {
    if (startDock) keysOf[startDock.id] = spelled.start;
    if (endDock) keysOf[endDock.id] = spelled.end;
    if (bottomDock) keysOf[bottomDock.id] = spelled.bottom;
  }
  const link = useMemo<GroupLink>(
    () => ({
      tight: room.tight,
      keys: keysOf,
      folders,
      report: (direction, docks) =>
        setReported((now) => {
          const was = now[direction];
          const same = (x: DockInfo, y: DockInfo | undefined): boolean =>
            Boolean(y) && x.id === y!.id && x.title === y!.title && x.dock.side === y!.dock.side && x.dock.min === y!.dock.min && x.dock.max === y!.dock.max && x.dock.rest === y!.dock.rest;
          if (was.length === docks.length && was.every((d, i) => same(d, docks[i]))) return now;
          return { ...now, [direction]: docks };
        }),
      shapes: (next) => setShapes((now) => {
        const merged = { ...now, ...next };
        return Object.keys(merged).every((id) => now[id]?.size === merged[id]?.size && now[id]?.folded === merged[id]?.folded) && Object.keys(now).length === Object.keys(merged).length ? now : merged;
      }),
    }),
    [room.tight, JSON.stringify(keysOf), folders],
  );
  // One group tells of its own panels, and the application hears of the other's with them: as it was told of them last, or
  // as it holds them. One that it neither was told of nor holds is left out: the room alone made its shape, and given back
  // it would keep that shape when there is room again. As the shell runs short of width, so is one that it gave open: it
  // was given for more room, and the room folds it.
  const joinedLayout = useCallback((next: PanelLayout, why: LayoutWhy) => {
    const short = why === 'room' && roomRef.current.tight;
    const others = Object.entries(askedLayout.now()).filter(([id, one]) => !short || one.folded || toldOf.has(id));
    const all: PanelLayout = { ...Object.fromEntries(others), ...next };
    for (const id of Object.keys(next)) toldOf.add(id);
    askedLayout.ask(all);
    kept.current = all;
    latest.current.onLayout?.(all, why);
  }, []);

  const folded = useCallback(
    (id: string): boolean => {
      if (form === 'bar' && regionStart && (startDock?.id === id || !startDock)) return !barOpen;
      return shapes[id]?.folded ?? false;
    },
    [form, startDock?.id, regionStart, barOpen, shapes],
  );
  /** What had the keyboard before the start panel opened over the picture. */
  const opener = useRef(rememberOpener(null));
  const fold = useCallback(
    (id: string, next: boolean) => {
      if (form === 'bar' && regionStart && (startDock?.id === id || !startDock)) {
        // Before it opens: what is in it may take the keyboard as it is drawn.
        if (!next && !float.current) {
          const had = root.current?.ownerDocument.activeElement;
          opener.current = rememberOpener(had instanceof HTMLElement && had !== had.ownerDocument.body ? had : null);
        }
        setBarOpen(!next);
      } else folders.get(id)?.fold(next);
    },
    [form, startDock?.id, regionStart, folders],
  );
  const value = useMemo(() => {
    const api: ShellApi = { form, picture, folded, fold, bare };
    return { api, asked: (id: string) => folders.get(id)?.asked().folded ?? folded(id) };
  }, [form, folded, fold, bare, folders]);

  // The regions F6 walks, in order: the bar, the start panel, the picture, the end panel, the dock.
  const regions = useCallback((): HTMLElement[] => {
    const el = root.current;
    if (!el) return [];
    // Only the picture while bare; otherwise every region this shell draws (a nested shell's are its own).
    const found = Array.from(el.querySelectorAll<HTMLElement>('.pu-shell__bar, .pu-shell__float, .pu-dock, .pu-shell__picture')).filter((r) => r.closest('.pu-shell') === el);
    return el.hasAttribute('data-bare') ? found.filter((r) => r.classList.contains('pu-shell__picture')) : found;
  }, []);
  const enter = (region: HTMLElement): void => {
    const target = region.matches('.pu-dock[data-folded]')
      ? region.querySelector<HTMLElement>('.pu-dock__rail .pu-dock__toggle')
      : (focusables(region).find((f) => !f.closest('.pu-dock__rail, .pu-dock__edge')) ?? null);
    (target ?? region).focus({ preventScroll: true });
  };
  const keyed = useRef({ regions, enter, asked: value.asked, fold, setBare, form, startDock, endDock, bottomDock, spelled, words });
  keyed.current = { regions, enter, asked: value.asked, fold, setBare, form, startDock, endDock, bottomDock, spelled, words };

  // The shell's keys: one listener on the window while the shell is mounted with its keys, heard after the page (a
  // layer's Esc comes first); none while a field has focus.
  useEffect(() => {
    if (!bound) return;
    const el = root.current;
    const view = el?.ownerDocument.defaultView;
    if (!el || !view) return;
    const platform = keyboardOf(el.ownerDocument);
    const onKey = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.isComposing || inField(event.target)) return;
      const at = event.target as Node | null;
      const doc = el.ownerDocument;
      // Keys reach this shell from inside it, or from the page's body (nothing focused).
      if (at && at !== doc.body && at !== doc.documentElement && typeof at.nodeType === 'number' && !el.contains(at)) return;
      const k = keyed.current;
      const take = (): void => {
        event.preventDefault();
        event.stopPropagation();
      };
      if (askedBare.now() && event.key === 'Escape') {
        take();
        k.setBare(false);
        return;
      }
      // Each turns over what was asked for last, drawn yet or not; held, a key is one press.
      if (matchKeys(event, k.spelled.bare, platform)) {
        take();
        if (!event.repeat) k.setBare(!askedBare.now());
        return;
      }
      const forward = matchKeys(event, k.spelled.areas, platform);
      const backward = !forward && matchKeys(event, `⇧ ${k.spelled.areas}`, platform);
      if (forward || backward) {
        take();
        const list = k.regions();
        if (!list.length) return;
        const now = list.findIndex((r) => r.contains(doc.activeElement));
        const next = now < 0 ? (forward ? 0 : list.length - 1) : (now + (forward ? 1 : -1) + list.length) % list.length;
        k.enter(list[next]!);
        return;
      }
      for (const [which, dock] of [['start', k.startDock], ['end', k.endDock], ['bottom', k.bottomDock]] as const) {
        if (!dock || !matchKeys(event, k.spelled[which], platform)) continue;
        take();
        if (event.repeat) return;
        const opening = k.asked(dock.id);
        k.fold(dock.id, !opening);
        if (k.form === 'bar' && which === 'start') announce(opening ? k.words.opened(dock.title) : k.words.folded(dock.title), doc);
        // Opening puts the keyboard there, once it is drawn.
        if (opening)
          view.requestAnimationFrame(() => {
            const found = doc.getElementById(dock.id);
            const region = found && el.contains(found) ? found : null;
            // What has it there already keeps it; not what stands on a rail or an edge.
            const at = doc.activeElement;
            if (at && region?.contains(at) && !at.closest('.pu-dock__rail, .pu-dock__edge')) return;
            const first = region ? focusables(region).find((f) => !f.closest('.pu-dock__rail, .pu-dock__edge')) : null;
            (first ?? region)?.focus({ preventScroll: true });
          });
        return;
      }
    };
    view.addEventListener('keydown', onKey);
    return () => view.removeEventListener('keydown', onKey);
  }, [bound]);

  // Only the picture: focus left in a region that goes is put on the picture.
  useBrowserLayoutEffect(() => {
    const el = root.current;
    const doc = el?.ownerDocument;
    if (!bare || !el || !doc) return;
    const at = doc.activeElement;
    if (at && el.contains(at) && !picture.current?.contains(at)) picture.current?.focus({ preventScroll: true });
  }, [bare]);

  // The bar form: the start panel over the picture's start side, opened from the consumer's bar. A layer of its own:
  // Esc and a press outside it (not on the bar, whose button toggles it) close it, and focus goes back.
  const floatOpen = form === 'bar' && barOpen && regionStart;
  const learnStart = useCallback((info: DockInfo | null) => {
    if (info) setReported((now) => ({ ...now, row: [...now.row.filter((d) => d.dock.side !== 'start'), info] }));
  }, []);
  useBrowserLayoutEffect(() => {
    if (!floatOpen) return;
    // A field in it that took the keyboard as it was drawn (a find) keeps it.
    const el = float.current;
    if (el && !el.contains(el.ownerDocument.activeElement)) focusables(el)[0]?.focus({ preventScroll: true });
  }, [floatOpen]);
  const closeFloat = (give: boolean): void => {
    setBarOpen(false);
    const doc = root.current?.ownerDocument;
    if (give && doc) returnFocus(doc, opener.current);
  };
  useLayer(floatOpen, {
    holds: (node) => Boolean(float.current?.contains(node) || barSlot.current?.contains(node)),
    surface: () => float.current,
    escape: () => closeFloat(true),
    // What is typed in it is left while it is still there, so it is kept.
    outside: () => {
      leaveFocus(float.current);
      closeFloat(false);
    },
  });
  useEffect(() => {
    if (form !== 'bar' && barOpen) setBarOpen(false);
  }, [form]);
  const floatSlot = useMemo<DockSlot | null>(
    () =>
      startDock
        ? {
            id: startDock.id,
            side: 'start',
            direction: 'row',
            folded: false,
            foldButton: h(
              'span',
              { className: 'pu-panel__fold' },
              h(IconButton, {
                icon: PanelLeftIcon,
                label: words.fold(startDock.title),
                ...(bound ? { keys: spelled.start } : {}),
                side: 'bottom',
                className: 'pu-dock__toggle',
                onClick: () => closeFloat(true),
              }),
            ),
          }
        : null,
    [startDock?.id, words, bound, spelled.start],
  );

  const desk = form !== 'phone';
  const phoneParts = form === 'phone' && phone ? phone : null;
  const barNode = form === 'phone' ? (phoneParts ? phoneParts.bar : bar) : bar;
  const middleKey = storageKey ? `${storageKey}:middle` : undefined;
  const footKey = storageKey ? `${storageKey}:foot` : undefined;

  const pictureRegion = h('div', { ref: picture, className: 'pu-shell__picture', role: 'region', 'aria-label': words.picture, tabIndex: -1 }, children);
  const rowGroup = h(
    PanelGroup,
    {
      direction: 'row',
      className: 'pu-shell__middle',
      autoFold: auto,
      ...(layout ? { layout } : {}),
      ...(defaultLayout ? { defaultLayout } : {}),
      onLayout: joinedLayout,
      ...(middleKey ? { storageKey: middleKey } : {}),
      children: [desk && form === 'desk' ? start : null, h(PanelGroup.Fill, { key: 'fill', children: pictureRegion }), desk ? end : null],
    },
  );
  const middle = h(
    'div',
    { className: 'pu-shell__row' },
    rowGroup,
    floatOpen
      ? h(
          'div',
          { ref: float, className: 'pu-shell__float', style: startDock ? { width: `${startDock.rest}px` } : undefined },
          // A wrapped start panel first drawn here (the page opened in the bar form) says what it is here too.
          h(DockRegisterContext.Provider, { value: startDock ? null : learnStart }, h(DockSlotContext.Provider, { value: floatSlot }, start)),
        )
      : null,
  );
  const body = h(
    PanelGroup,
    {
      direction: 'column',
      className: 'pu-shell__body',
      autoFold: auto,
      ...(layout ? { layout } : {}),
      ...(defaultLayout ? { defaultLayout } : {}),
      onLayout: joinedLayout,
      ...(footKey ? { storageKey: footKey } : {}),
      children: [h(PanelGroup.Fill, { key: 'fill', children: middle }), desk ? bottom : null],
    },
  );

  return h(
    ShellFormContext.Provider,
    { value: form },
    h(
    ShellContext.Provider,
    { value },
    h(
      GroupLinkContext.Provider,
      { value: link },
      h(
        'div',
        {
          ref: joinRefs<HTMLDivElement | null>(root, props.ref),
          className: cx('pu-shell', className),
          role: 'region',
          'aria-label': label ?? words.editor,
          'data-form': form,
          'data-bare': bare || undefined,
          'data-turned': room.turned || undefined,
          'data-sheet': phoneParts?.sheet ? '' : undefined,
        },
        barNode !== undefined && barNode !== null ? h('div', { ref: barSlot, className: 'pu-shell__bar', role: 'region', 'aria-label': words.bar }, barNode) : null,
        body,
        phoneParts?.strip ? h('div', { className: 'pu-shell__strip' }, phoneParts.strip) : null,
        phoneParts?.rail && !room.turned ? h('div', { className: 'pu-shell__rail' }, phoneParts.rail) : null,
        phoneParts ? h('div', { className: 'pu-shell__tabs' }, phoneParts.tabs) : null,
        phoneParts?.sheet ?? null,
        over !== undefined && over !== null ? h('div', { className: 'pu-shell__over' }, over) : null,
      ),
    ),
  ),
  );
}

/**
 * For the docs and the tests: the shell's widths at which its middle changes step, widest first (every panel at rest,
 * at its least, the start on its rail, both on their rails), for these panels and the shell's padding (8 px a side).
 * Under the last, the bar form; under 640 px, the phone's.
 */
export function shellBounds(start: Pick<PanelDock, 'min' | 'max' | 'rest'> | null, end: Pick<PanelDock, 'min' | 'max' | 'rest'> | null, pad = 16): number[] {
  const docks = [start ? { id: 's', ...start } : null, end ? { id: 'e', ...end } : null].filter((d): d is NonNullable<typeof d> => d !== null);
  return boundsOf({ docks, gap: 8, least: LEAST_ROW, rail: 40 }).map((need) => need + pad);
}
