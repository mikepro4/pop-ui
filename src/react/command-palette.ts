'use client';
// CommandPalette: one field over the window for doing and going. A few letters find a command of the application's menus, by its
// name, its initials or its very key, or a thing the application lists (a layer, a page); ↵ runs it.
//
// It is a dialog that holds a combobox: the keyboard stays in the field, and the row in hand is what a reader hears as the arrows
// move. Nothing that comes late moves that row. Before anything runs the palette has closed and the keyboard is back where it
// was, so a command acts on what had it, as that thing's own menu does, and a dialog that it opens goes back there.
//
// What answers the words, and in what order, is in command-find.ts; asking the application's sources, in command-sources.ts.
import {
  createElement as h,
  Fragment,
  memo,
  useEffect,
  useId,
  useMemo,
  useReducer,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
  type ReactNode,
  type RefObject,
  type UIEvent as ReactUIEvent,
} from 'react';
import { createPortal, flushSync } from 'react-dom';
import { SearchIcon } from '../icons/icons.ts';
import { announce } from './announce.ts';
import { pressKeys } from './button.ts';
import { Chips, FindBeside } from './chips.ts';
import { marksBeside, marksIn, RECENT, standFar, standOn, standSections, type Part, type Run, type Standing, type Stood } from './command-find.ts';
import { useCommandMessages, type CommandMessages } from './command-messages.ts';
import { useSources, type PaletteItem, type PaletteSource } from './command-sources.ts';
import { keyboardPoint, lineOf, useMenusAbove, type MenuRegistry, type MenuTarget } from './context-menu.ts';
import { DialogBase } from './dialog.ts';
import { FIELD_COMMANDS, fieldLines, fieldWords } from './field-commands.ts';
import { revealIn, scopeAt } from './float.ts';
import { focusIsIn, hadKeyboard } from './focus.ts';
import { useFrameMessages } from './frame-messages.ts';
import { Glyph } from './glyphs.ts';
import { saidKeys } from './key-format.ts';
import { keyTiles, useKeyPlatform, usePlatform } from './key-hint.ts';
import { useKeyMessages } from './keys-messages.ts';
import { askKeys } from './match-keys.ts';
import type { MenuEntry } from './menu-lines.ts';
import { typedFieldAt } from './menu-host.ts';
import { useMessages } from './messages-provider.ts';
import { isMenuKey, menuNamed, partMenu, placeAt, useOwnMenu, type MenuPlace } from './part-menu.ts';
import { drawIcon, useBrowserLayoutEffect, warnOnce } from './parts.ts';
import { KeyTiles, Tooltip } from './tooltip.ts';
import type { Commit } from './types.ts';
import { useKeys } from './use-keys.ts';
import { useLatest } from './use-pointer-drag.ts';
import { goBack, wayBack } from './way-back.ts';

export type { PaletteItem, PaletteSource } from './command-sources.ts';

export type CommandPaletteProps = {
  open: boolean;
  onOpenChange(open: boolean): void;
  /** Its commands, run on what had the keyboard when it opened: that is made the selection first, as its own menu does (the
   *  provider's beforeOpen). Default: the ContextMenuProvider's; null for none. Every one is asked of whatever it is, so one that is
   *  for one kind of thing says by its `enabled` that it is off for the others. */
  registry?: MenuRegistry | null;
  /** Where each command lives, by id: { duplicate: 'Edit' }. */
  where?: Readonly<Record<string, string>>;
  /** The commands stand in sections by where each lives, in the order they come in, each with its chip; one whose commands are
   *  all off as the words are asked stands after the others, and none moves until they change. Those that `where` does not name stand
   *  under "Commands" as before. What was run lately then stands over them, and not in place of them. Default false. */
  sections?: boolean;
  /** What else it finds: layers, pages. */
  sources?: readonly PaletteSource[];
  /** Ids run lately, the newest first: what stands first before anything is typed. */
  recent?: readonly string[];
  /** After a row has run: keep its id in `recent`. */
  onRun?(item: PaletteItem): void;
  /** One line, always last while words are typed, that ⌘ ↵ runs from any row. Where the words go is yours to decide. */
  trailing?(words: string): PaletteItem | null;
  /** What stands in the empty field. Default messages.overlays.findBy. */
  placeholder?: string;
  /** Its name. Default messages.overlays.palette. */
  label?: string;
  /** Its own keys, bound at the window; they close it too. Default "⌘ K"; false binds none. */
  keys?: readonly string[] | false;
  /** Attributes of yours that your stylesheet starts from ({ 'data-app': '' }). It is drawn at the end of the body, where they
   *  are not in force: its window, its sheet and the line it leaves carry them too. Theme and density come along by themselves. */
  scope?: Readonly<Record<`data-${string}`, string>>;
};

type MenusAbove = ReturnType<typeof useMenusAbove>;

/** A row: the application's, or a command worked out for what had the keyboard. */
type Line = PaletteItem & {
  danger?: boolean;
  /** A command's: worked out once more, as it is run; none if it throws by then. */
  anew?(): Line | undefined;
};

/** What the arrows go through: a row, or a section that could not be searched, by its source. */
type Stop = { key: string; within?: string; line?: Line; failed?: string };
/** The row in hand, by its key, for some words, and its place; whether the person took it, by the arrows or not, and then its
 *  section and what stood down to it. */
type Taken = { asked: string; key: string; within?: string | undefined; at: number; byHand: boolean; byKeys: boolean; kept: readonly Standing<Line>[] };

const OWN_KEYS = ['⌘ K'];
const NONE: readonly never[] = [];
/** The section of the commands and the line that is always last, by ids no source has. */
const COMMANDS = ':commands';
const TRAIL = ':trail';
/** How many commands stand with the other sections. */
const MOST = 6;
/** What is found is said once typing rests this long. */
const SAY_MS = 300;
/** How long the line that says where a command lives is there (--pu-command-told). */
const TOLD_MS = 1000;
/** The room round the rows, kept round the one in hand as the list scrolls to it (--pu-command-inset). */
const INSET = 6;

/** Nothing can be offered: said once, by whatever meets it first. */
const UNREAD = 'no command is offered, for a rule of the menus threw for what has the keyboard';
/** What the application answers of a command, and none where it throws: one that was written for the kind of thing its menu is of is
 *  asked here of whatever has the keyboard, and while the page is drawn. */
function answered<T>(ask: () => T, what: () => string): T | undefined {
  try {
    return ask();
  } catch (error) {
    if (process.env.NODE_ENV !== 'production') warnOnce(`CommandPalette: ${what()}: ${error}`);
    return undefined;
  }
}

/** The registry's commands as rows, each worked out for the thing that `had` the keyboard, as its menu does. Those of a text only
 *  while one had it. */
function commandsOf(registry: MenuRegistry, had: Element, above: MenusAbove, where: CommandPaletteProps['where'], names: Readonly<Record<string, string>>): Line[] {
  const found = answered(() => (above?.registry === registry ? above.read(had) : registry.resolve(had)), () => UNREAD);
  if (!found) return [];
  const target: MenuTarget = { ...found, at: keyboardPoint(had), how: 'keyboard' };
  return [...registry.commands].flatMap(([id, command]) => {
    if (id in FIELD_COMMANDS && target.tier !== 'field') return [];
    const anew = (): Line | undefined =>
      answered(
        () => {
          const { icon, onSelect, label, ...said } = lineOf(id, command, target);
          if (typeof label !== 'string') throw new TypeError('it has no name');
          const lives = where?.[id];
          const { words } = command;
          return { ...said, label: names[id] ?? label, ...(icon ? { icon: icon as ReactElement } : {}), ...(lives ? { where: lives } : {}), ...(words ? { words } : {}), run: onSelect, anew };
        },
        () => `the command "${id}" is not offered for “${target.name || target.menu}”, for its label, enabled or checked threw`,
      );
    return anew() ?? [];
  });
}

export function CommandPalette(props: CommandPaletteProps): JSX.Element {
  const { open, onOpenChange, keys = OWN_KEYS } = props;
  const words = useCommandMessages();
  const menus = useMenusAbove();
  const label = props.label ?? words.palette;
  const home = useRef<HTMLSpanElement | null>(null);
  const panel = useRef<HTMLDivElement | null>(null);
  const field = useRef<HTMLInputElement | null>(null);
  const now = useLatest(props);

  // What has the keyboard, read while the page is still as it was. Each opening begins with an empty field.
  const drawn = useRef(false);
  const opening = useRef<{ count: number; had: Element | null }>({ count: 0, had: null });
  if (open && !drawn.current && typeof document !== 'undefined') {
    const doc = home.current?.ownerDocument ?? document;
    opening.current = { count: opening.current.count + 1, had: hadKeyboard(doc) ?? doc.body };
  }

  // What is to be run once it has closed, and never before: at once with an application that closes it as it is asked to, or as
  // it does so later. One that keeps it open has refused, and what is pressed next is another matter.
  const due = useRef<(() => void) | null>(null);
  const gone = useRef(false);
  const go = (): void => {
    const run = due.current;
    due.current = null;
    run?.();
  };
  useBrowserLayoutEffect(() => {
    drawn.current = open;
    if (!open && due.current) queueMicrotask(go);
  }, [open]);
  useBrowserLayoutEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      if (due.current) setTimeout(go, 0);
    };
  }, []);

  const [told, setTold] = useState<string | null>(null);
  const close = (): void => {
    due.current = null;
    onOpenChange(false);
  };
  const run = (line: Line, isRow: boolean): void => {
    const at = field.current!;
    const doc = at.ownerDocument;
    const way = wayBack(at);
    due.current = () => {
      if (line.anew && line.where) {
        // Said first: what the command itself has to say comes in its place.
        announce(words.livesIn(line.where), doc);
        setTold(words.livesIn(line.where));
      }
      // What had the keyboard may go with what is run.
      setTimeout(() => focusIsIn(doc, null) && goBack(doc, way), 0);
      line.run();
      if (isRow) now.current.onRun?.(line);
    };
    flushSync(() => onOpenChange(false));
    if (gone.current || !now.current.open) go();
  };

  const own = [{ keys: keys || NONE, name: label, run: () => (open ? close() : onOpenChange(true)) }];
  useKeys(own);
  // While it is open only what is bound inside it is heard.
  useKeys(own, { place: panel, enabled: open });

  const shared = { props, label, words, registry: props.registry === undefined ? (menus?.registry ?? null) : props.registry, menus, had: opening.current.had, field, isOpen: () => now.current.open, run, close, forget: () => void (due.current = null) };
  return h(
    Fragment,
    null,
    h('span', { ref: home, hidden: true, 'data-pu-command-home': '' }),
    h(DialogBase, {
      open,
      onClose: close,
      title: label,
      initialFocus: field,
      ref: panel,
      whole: { className: 'pu-command', layer: 'pu-command-layer', sheet: 'pu-command-sheet', scope: props.scope, draw: (touch) => h(Found, { key: opening.current.count, ...shared, touch }) },
    }),
    told === null ? null : h(Told, { words: told, home, scope: props.scope, onGone: () => setTold(null) }),
  );
}

/** Where the command that has just run is found without the palette: for a second, where the palette stood. */
function Told({ words, home, scope, onGone }: { words: string; home: RefObject<HTMLElement | null>; scope: CommandPaletteProps['scope']; onGone(): void }): JSX.Element {
  useEffect(() => {
    const timer = setTimeout(onGone, TOLD_MS);
    return () => clearTimeout(timer);
  }, [words]);
  return createPortal(h('div', { className: 'pu-command__told', 'aria-hidden': true, ...scope, ...scopeAt(home.current) }, h('span', { dir: 'auto' }, words)), home.current?.ownerDocument.body ?? document.body) as unknown as JSX.Element;
}

type FoundProps = {
  props: CommandPaletteProps;
  label: string;
  words: CommandMessages;
  registry: MenuRegistry | null;
  menus: MenusAbove;
  /** What had the keyboard as it opened. */
  had: Element | null;
  field: RefObject<HTMLInputElement | null>;
  touch: boolean;
  /** Whether it still is: as it goes it is drawn as it was. */
  isOpen(): boolean;
  run(line: Line, isRow: boolean): void;
  close(): void;
  /** What was to be run is not wanted any more. */
  forget(): void;
};

/** What stands in it for one opening: the field, the sections as chips, the rows. */
function Found({ props, label, words, registry, menus, had, field, touch, isOpen, run, close, forget }: FoundProps): JSX.Element {
  const { recent = NONE, trailing } = props;
  // (Often written anew at each drawing, and the same.)
  const where = useMemo(() => props.where, [JSON.stringify(props.where)]);
  const sources = props.sources ?? NONE;
  const { close: closeWord, menuOf } = useMessages();
  const texts = useFrameMessages();
  const platform = useKeyPlatform();
  const id = useId();
  const all = useRef<HTMLDivElement | null>(null);
  const list = useRef<HTMLDivElement | null>(null);
  const last = useRef<HTMLDivElement | null>(null);
  const page = (): Document => field.current!.ownerDocument;

  const [typed, setTyped] = useState('');
  const said = typed.trim();
  const { parts, ask, again } = useSources(sources, () => field.current?.ownerDocument.defaultView);
  const [round, workOutAnew] = useReducer((n: number) => n + 1, 0);
  const commands = useMemo(() => (registry && had ? commandsOf(registry, had, menus, where, fieldWords(texts)) : NONE), [registry, had, menus, where, texts, round]);
  // It opens on a thing as that thing's own menu does: who is told of it then is told now (it is made the selection), and the commands
  // are worked out after that. Not while React draws: a part may draw itself as it is told.
  const met = useRef(false);
  /** That is done, and the sources have been asked: from here on the sections keep their order. */
  const settled = useRef(false);
  useBrowserLayoutEffect(() => {
    const tell = met.current || !registry || !had ? null : answered(() => menus?.meet(had), () => UNREAD);
    met.current = true;
    queueMicrotask(() => {
      if (tell && isOpen()) {
        flushSync(tell);
        flushSync(workOutAnew);
      }
      settled.current = true;
    });
  }, []);
  /** The commands' own sections: one, or one for each place that they live in. */
  const own = useMemo((): readonly Part<Line>[] => {
    const by = new Map<string | undefined, Line[]>();
    for (const line of commands) {
      const at = props.sections ? line.where : undefined;
      by.set(at, [...(by.get(at) ?? []), line]);
    }
    return [...by].map(([at, rows]) => ({ id: at === undefined ? COMMANDS : `${COMMANDS} ${at}`, title: at ?? words.commands, rows, most: MOST, came: 0, commands: !props.sections }));
  }, [commands, props.sections, words]);
  const titles = useMemo(() => [...own.map(({ id: one, title }) => ({ id: one, title })), ...sources.map(({ id: one, title }) => ({ id: one, title }))], [own, sources]);
  /** The sections to choose from, every one first; none where there is only one. */
  const choices: readonly (string | null)[] = titles.length > 1 ? [null, ...titles.map((one) => one.id)] : NONE;
  const [chosen, setChosen] = useState<string | null>(null);
  const within = choices.includes(chosen) ? chosen : null;
  const narrowed = titles.find((one) => one.id === within)?.title;

  const asked = `${within ?? ''}\n${said}`;
  const taken = useRef<Taken>({ asked: '', key: '', at: 0, byHand: false, byKeys: false, kept: NONE });
  const byHand = taken.current.asked === asked && taken.current.byHand;
  const kept = byHand ? taken.current.kept : NONE;
  /** The sections as they were drawn last, with their rows, less what had not answered. For as long as the words are the same they
   *  stand so: a command that has come on or gone off moves none of them. */
  const drawnLast = useRef<{ asked: string; were: readonly Stood<Line>[] }>({ asked: '', were: NONE }).current;
  const stand = useMemo(() => {
    const were = settled.current && drawnLast.asked === asked ? drawnLast.were : NONE;
    return standSections<Line>([...own, ...parts], { typed: said, within, recent, title: words.recent, were });
  }, [own, parts, said, within, recent, words]);
  const handIn = byHand ? taken.current.within : undefined;
  const sections = useMemo(() => standOn(kept, stand, (one) => one === RECENT || [...own, ...parts].some((part) => part.id === one), handIn), [kept, stand, own, parts, handIn]);
  useBrowserLayoutEffect(() => {
    drawnLast.asked = asked;
    drawnLast.were = sections.flatMap(({ id: one, rows }) => {
      const part = parts.find((other) => other.id === one);
      const now = stand.find((other) => other.id === one);
      // (A row that waits, for a hand that is under it, has not come yet.)
      const of = now?.of?.filter((row) => rows.includes(row) || !now.rows.includes(row));
      return part?.came === Infinity ? [] : [{ id: one, rows: part && !part.rows ? NONE : rows, of }];
    });
  });
  const trail = said && trailing ? trailing(said) : null;
  const stops = sections.flatMap((one): Stop[] => (one.failed ? [{ key: `${one.id}\n`, within: one.id, failed: one.id }] : one.rows.map((line) => ({ key: `${one.id}\n${line.id}`, within: one.id, line }))));
  const found = stops.filter(({ line }) => line).length;
  if (trail) stops.push({ key: TRAIL, line: trail });
  const placeOf = new Map(stops.map(({ key }, i) => [key, i]));
  const coming = parts.some((part) => part.rows === null && !part.failed && (within === null || within === part.id));
  /** Whether a row has an icon since it opened: the words then stand clear of it in every row, whatever is typed. */
  const iconed = useRef(false);
  iconed.current ||= [...commands, ...stops.map(({ line }) => line)].some((line) => line?.icon !== undefined || line?.picture !== undefined);

  // The row in hand: the one the arrows or the pointer took, for as long as the words are the same; else the best there is. Kept by
  // its key, so that it is the same row when others come. One that was taken so and has gone leaves nothing in hand until the next
  // arrow, letter or pointer: ↵ never runs what has come in its place.
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  /** Where the arrows left the list. */
  const stood = useRef(0);
  const same = taken.current.asked === asked ? stops.findIndex(({ key }) => key === taken.current.key) : -1;
  const lost = byHand && same < 0;
  const best = stops.findIndex(({ key, line }) => line && !line.disabled && key !== TRAIL);
  // (With none that is on, one that is off: ↵ says why. The line that is always last is for words that nothing answers.)
  const at = same >= 0 ? same : lost ? -1 : best >= 0 || coming ? best : found || !trail ? stops.findIndex(({ line }) => line || !found) : stops.length - 1;
  const hand = stops[at];
  useBrowserLayoutEffect(() => {
    if (same >= 0) taken.current.at = at;
    else if (!lost) taken.current = { asked, key: hand?.key ?? '', at, byHand: false, byKeys: false, kept: NONE };
  });
  const take = (stop: Stop, byKeys: boolean): void => {
    const to = placeOf.get(stop.key)!;
    // What has been gone through stays as it stood: what the hand goes back over does not change under it.
    taken.current = { asked, key: stop.key, within: stop.within, at: to, byHand: true, byKeys, kept: standFar(kept, sections, stop.within, stop.line) };
    redraw();
  };
  const numbers = useRef(new Map<string, number>()).current;
  const idOf = (key: string): string => {
    if (!numbers.has(key)) numbers.set(key, numbers.size);
    return `${id}-${numbers.get(key)}`;
  };
  const stopAt = (target: Element): number => Number(target.closest('[data-at]')?.getAttribute('data-at') ?? -1);
  const drawnAt = (index: number): HTMLElement | null => list.current?.querySelector(`[data-at="${index}"]`) ?? null;

  const type = (next: string): void => {
    setTyped(next);
    ask(next.trim());
  };
  const press = (stop: Stop, byKeys = false): void => {
    const { key, line, failed } = stop;
    if (failed !== undefined) {
      // Its rows come where this line stands.
      taken.current = { ...taken.current, byHand: byHand && hand?.key !== key, kept: kept.filter((one) => one.id !== failed) };
      return again(failed);
    }
    const fresh = line!.anew ? line!.anew() : line!;
    if (!fresh) return workOutAnew();
    if (!fresh.disabled) return run(fresh, key !== TRAIL);
    if (typeof fresh.disabled === 'string') {
      announce(fresh.disabled, page());
      if (byKeys) take(stop, true);
    }
    // Turned off since the palette opened: it is shown so.
    if (!line!.disabled) workOutAnew();
  };
  /** So many rows on: from the last round to the first, unless it `stops` at the ends. */
  const step = (by: number, ends: boolean): void => {
    const { length } = stops;
    if (!length) return;
    // From the place that one that has gone had: ↓ is what stands there now.
    const from = lost ? Math.min(taken.current.at, length) - (by > 0 ? 1 : 0) : at < 0 && by < 0 ? length : at;
    const to = ends ? Math.min(Math.max(from + by, 0), length - 1) : (from + by + length) % length;
    take(stops[to]!, true);
    const row = drawnAt(to);
    const box = list.current!;
    // (The line that is always last is in sight, over the foot of the others.)
    if (row && !last.current?.contains(row)) {
      // The first of a section comes with its title.
      const title = row.previousElementSibling;
      if (title && !title.hasAttribute('data-at')) revealIn(box, title as HTMLElement);
      revealIn(box, row, INSET, last.current?.offsetHeight);
    }
    stood.current = box.scrollTop;
  };
  /** The rows in sight, less the one that is read on from. */
  const screen = (): number => {
    const pitch = drawnAt(Math.max(at, 0))?.offsetHeight;
    return pitch ? Math.max(1, Math.floor((list.current!.clientHeight - (last.current?.offsetHeight ?? 0)) / pitch) - 1) : 8;
  };
  /** Scrolled by hand, the row goes from beside what the arrows brought to it (its tooltip): that is let go of. */
  const onScroll = ({ currentTarget: box }: ReactUIEvent<HTMLElement>): void => {
    // Written to it, and not drawn anew.
    box.toggleAttribute('data-scrolled', box.scrollTop > 0);
    if (!taken.current.byKeys || box.scrollTop === stood.current) return;
    taken.current = { ...taken.current, byKeys: false };
    redraw();
  };

  const copy = (): void => void page().defaultView?.navigator.clipboard?.writeText(stops[at]?.line?.label ?? '').catch(() => undefined);
  const menu = useOwnMenu(
    list,
    [
      { id: 'run', label: words.run, keys: '↵', disabled: hand?.line ? (hand.line.disabled ?? false) : true, onSelect: () => hand && press(hand) },
      { id: 'copy-name', label: words.copyName, disabled: !hand?.line, onSelect: copy },
    ],
    'command',
    {
      name: hand?.line?.label ?? label,
      accepts: (target) => {
        const stop = stops[stopAt(target)];
        // Its lines are of the row in hand: this one, from now on.
        if (stop?.line && !(byHand && stop.key === hand?.key)) flushSync(() => take(stop, false));
        return Boolean(stop?.line);
      },
      from: () => field.current,
    },
  );
  // Outside a provider the text's own four lines are the field's to show.
  const [textMenu, setTextMenu] = useState<{ place: MenuPlace; lines: readonly MenuEntry[] } | null>(null);
  const onContextMenu = (event: ReactMouseEvent<HTMLInputElement>): void => {
    // A finger's hold in a text is the system's.
    const kind = (event.nativeEvent as MouseEvent & { pointerType?: string }).pointerType;
    if (menu.joined || kind === 'touch' || kind === 'pen') return;
    event.preventDefault();
    setTextMenu({ place: { x: event.clientX, y: event.clientY, how: 'pointer' }, lines: fieldLines(event.currentTarget, texts, () => texts.pasteByKeys(keyTiles('⌘ V', platform).join(' '))) });
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    const { nativeEvent: native, repeat } = event;
    if (event.defaultPrevented || event.target !== field.current) return;
    const is = askKeys(native, page());
    const walk = (by: 1 | -1): void => void (choices.length && !repeat && setChosen(choices[(choices.indexOf(within) + by + choices.length) % choices.length]!));
    const row = isMenuKey(event) && hand?.line ? drawnAt(at) : null;
    const nth = choices.findIndex((_, i) => is(`⌘ ${i + 1}`));
    const answer =
      is('Esc') && typed ? () => type('')
      : is('↓') ? () => step(1, repeat)
      : is('↑') ? () => step(-1, repeat)
      : is('PgDn') ? () => step(screen(), true)
      : is('PgUp') ? () => step(-screen(), true)
      : is('⇥') ? () => walk(1)
      : is('⇧ ⇥') ? () => walk(-1)
      : is('↵') ? () => void (!repeat && hand && press(hand, true))
      : is('⌘ ↵') ? () => void (!repeat && trail && press({ key: TRAIL, line: trail }, true))
      : is('⌫') && !typed && within !== null && !repeat ? () => setChosen(null)
      : nth >= 0 ? () => setChosen(choices[nth]!)
      : row ? () => (take(hand!, taken.current.byKeys), menu.show(placeAt(row), row))
      : undefined;
    if (!answer) return;
    event.preventDefault();
    event.stopPropagation();
    answer();
  };

  // Where the pointer was last seen: a row that comes under one that rests is not taken.
  const seen = useRef<{ x: number; y: number } | null>(null);
  const onPointerMove = (event: ReactPointerEvent<HTMLElement>): void => {
    // (Its menu open, the row stays the one that the menu is of.)
    if (event.pointerType === 'touch' || menu.open) return;
    const { clientX: x, clientY: y } = event;
    const moved = event.movementX !== 0 || event.movementY !== 0 || (seen.current !== null && (seen.current.x !== x || seen.current.y !== y));
    seen.current = { x, y };
    const to = moved ? stopAt(event.target as Element) : -1;
    // (The best row is in hand as it opens, and nobody has taken it: a pointer that comes onto it does.)
    if (to >= 0 && (to !== at || taken.current.byKeys || !byHand)) take(stops[to]!, false);
  };

  // At a desk the keyboard is in the field, whatever gives it to the panel round it.
  useBrowserLayoutEffect(() => {
    const surface = all.current?.closest<HTMLElement>('.pu-command');
    if (!surface) return;
    const inField = (event: FocusEvent): void => void (event.target === surface && field.current?.focus({ preventScroll: true }));
    surface.addEventListener('focusin', inField);
    return () => surface.removeEventListener('focusin', inField);
  }, []);
  // As wide as its longest row, and never narrower than it was: it does not breathe as rows come and go.
  const widest = useRef(0);
  useBrowserLayoutEffect(() => {
    const surface = all.current?.closest<HTMLElement>('.pu-command');
    if (!surface || surface.offsetWidth <= widest.current) return;
    widest.current = surface.offsetWidth;
    surface.style.setProperty('--pu-command-grown', `${widest.current}px`);
  });
  useBrowserLayoutEffect(() => {
    list.current!.scrollTop = 0;
    // Where a phone on its side leaves a strip, all of it scrolls (its stylesheet): the rows come up under the field then, and the
    // sections are over them.
    all.current!.scrollTop = said ? (list.current!.previousElementSibling as HTMLElement).offsetHeight : 0;
  }, [asked]);
  const failed = sections.filter((one) => one.failed).map((one) => words.notSearched(one.title));
  const count = found ? words.found(found) : coming || failed.length ? '' : said ? words.noneFound(said) : words.found(0);
  const news = said || narrowed ? [narrowed, count, ...failed].filter(Boolean).join(', ') : '';
  useEffect(() => {
    if (!news) return;
    const timer = setTimeout(() => isOpen() && announce(news, page()), SAY_MS);
    return () => clearTimeout(timer);
  }, [news, said]);

  // ------------------------------------------------------------------------------------------------ what is drawn
  const optionAt = (key: string): OptionProps => ({ id: idOf(key), at: placeOf.get(key)!, of: stops.length, inHand: hand?.key === key });
  const drawn = (line: Line, key: string, keys = line.keys, otherKeys = line.otherKeys, titled = false): ReactNode =>
    // (The letters are marked where they found a row. The line that is always last was not found.)
    h(Row, { key: line.id, ...optionAt(key), line, titled, keys: touch ? undefined : keys, otherKeys, typed: key === TRAIL ? '' : said, byKeys: hand?.key === key && taken.current.byKeys, touch });
  const panel = h(
    'div',
    {
      ref: all,
      className: 'pu-command__all',
      'data-icons': iconed.current || undefined,
      onKeyDownCapture: forget,
      onPointerDownCapture: forget,
      onKeyDown,
      // Whatever is pressed, the keyboard stays in the field.
      onMouseDown: (event: ReactMouseEvent) => void (typedFieldAt(event.target as Element) || event.preventDefault()),
    },
    h(
      'div',
      { className: 'pu-command__find' },
      h(SearchIcon, { size: 'md', className: 'pu-command__sign' }),
      narrowed === undefined ? null : h('span', { id: `${id}-within`, className: 'pu-command__within', 'data-density': touch ? undefined : 'compact', dir: 'auto' }, narrowed),
      h('input', {
        ref: field,
        className: 'pu-command__field',
        type: 'text',
        role: 'combobox',
        value: typed,
        placeholder: props.placeholder ?? words.findBy,
        'aria-label': label,
        'aria-describedby': narrowed === undefined ? undefined : `${id}-within`,
        'aria-expanded': stops.length > 0,
        'aria-controls': `${id}-list`,
        'aria-autocomplete': 'list',
        'aria-activedescendant': hand && idOf(hand.key),
        autoComplete: 'off',
        autoCapitalize: 'none',
        autoCorrect: 'off',
        spellCheck: false,
        enterKeyHint: 'go',
        onChange: (event: { currentTarget: HTMLInputElement }) => type(event.currentTarget.value),
        onContextMenu,
      }),
      h(
        'button',
        { type: 'button', className: 'pu-command__esc', ...pressKeys, tabIndex: -1, 'aria-label': typed ? words.clearSearch : closeWord, 'aria-keyshortcuts': touch ? undefined : 'Escape', onClick: () => (typed ? type('') : close()) },
        touch ? h(Glyph, { name: 'cross' }) : h(KeyTiles, { keys: 'Esc', className: 'pu-command__keys' }),
      ),
    ),
    choices.length
      ? h(
          'div',
          { className: 'pu-command__chips', 'data-density': touch ? undefined : 'compact' },
          h(FindBeside.Provider, {
            value: true,
            children: h(Chips<string>, {
              label: words.sections,
              scroll: true,
              options: [{ value: '', label: words.allSections }, ...titles.map((one) => ({ value: one.id, label: one.title }))],
              value: within ?? '',
              onCommit: ({ value }: Commit<string | null>) => setChosen(value || null),
            }),
          }),
        )
      : null,
    h(
      'div',
      {
        ref: list,
        id: `${id}-list`,
        className: 'pu-command__list',
        // A listbox holds an option, or says that one is to come: with neither it is none. Busy only until the first is there: a
        // reader may leave out all that a busy list holds.
        ...(stops.length || coming ? { role: 'listbox', 'aria-label': label, 'aria-busy': !stops.length || undefined } : {}),
        onScroll,
        ...menu.handlers,
        ...menu.attributes,
        onPointerMove: (event: ReactPointerEvent<HTMLElement>) => {
          menu.handlers.onPointerMove(event);
          onPointerMove(event);
        },
        onClick: (event: ReactMouseEvent) => {
          const stop = stops[stopAt(event.target as Element)];
          if (stop) press(stop);
        },
      },
      h(
        'div',
        { className: 'pu-command__rows' },
        sections.map((one) => {
          const titled = `${idOf(one.id)}-title`;
          return h(
            'div',
            { key: one.id, role: 'group', 'aria-labelledby': titled, className: 'pu-command__section' },
            h('div', { id: titled, className: 'pu-command__title', dir: 'auto' }, one.title),
            one.failed
              ? h(Failed, { key: 'failed', ...optionAt(`${one.id}\n`), words: words.notSearched(one.title), again: words.tryAgain })
              : (one.slots ?? one.rows).map((line) =>
                  one.rows.includes(line)
                    ? drawn(line, `${one.id}\n${line.id}`, line.keys, line.otherKeys, props.sections && line.where === one.title)
                    : h('div', { key: `gone ${line.id}`, className: 'pu-command__row', 'data-coming': '', 'aria-hidden': true }),
                ),
            Array.from({ length: one.coming }, (_, i) => h('div', { key: i, className: 'pu-command__row', 'data-coming': '', 'aria-hidden': true }, one.over ? null : h('span', { className: 'pu-skeleton' }))),
          );
        }),
        said && !sections.length ? h('div', { className: 'pu-command__none' }, h('span', { dir: 'auto' }, words.noneFound(said))) : null,
      ),
      trail ? h('div', { ref: last, className: 'pu-command__trail' }, drawn(trail, TRAIL, '⌘ ↵', undefined)) : null,
    ),
  );
  return h(Fragment, null, panel, menu.menu, textMenu ? partMenu(textMenu.lines, textMenu.place, menuNamed({ menuOf }, texts.text), field.current, () => setTextMenu(null)) : null);
}

type OptionProps = {
  id: string;
  /** Its place among them all, and how many there are. */
  at: number;
  of: number;
  inHand: boolean;
};

const optionOf = ({ id, at, of, inHand }: OptionProps): Record<string, unknown> => ({
  id,
  role: 'option',
  className: 'pu-command__row',
  'aria-selected': inHand,
  'aria-posinset': at + 1,
  'aria-setsize': of,
  'data-at': at,
  'data-marked': inHand || undefined,
});

/** A section whose source failed: one line, which asks it again. */
function Failed({ words, again, ...option }: OptionProps & { words: string; again: string }): JSX.Element {
  return h('div', { ...optionOf(option), 'data-failed': '' }, h('span', { className: 'pu-command__label', dir: 'auto' }, words), ' ', h('span', { className: 'pu-command__again' }, again));
}

type RowProps = OptionProps & {
  line: Line;
  /** Where it lives is the title that it stands under: not written again beside it. */
  titled: boolean | undefined;
  keys: string | undefined;
  otherKeys: string | undefined;
  typed: string;
  /** The arrows took it: why it is off is shown at once. */
  byKeys: boolean;
  touch: boolean;
};

/** A text with its runs marked. */
function marked(text: string, runs: readonly Run[]): ReactNode[] {
  const out: ReactNode[] = [];
  let at = 0;
  for (const [from, to] of runs) {
    out.push(text.slice(at, from), h('span', { key: from, className: 'pu-command__letters' }, text.slice(from, to)));
    at = to;
  }
  return [...out, text.slice(at)];
}

const Row = memo(function Row({ line, titled, keys, otherKeys, typed, byKeys, touch, ...option }: RowProps): JSX.Element {
  const { label, icon, picture, hue, disabled, danger, checked } = line;
  const where = titled ? undefined : line.where;
  const platform = usePlatform();
  const names = useKeyMessages();
  const why = typeof disabled === 'string' ? disabled : undefined;
  // A window narrower than its row cuts it: found as it is taken in hand, and then the whole of it is its tooltip.
  const box = useRef<HTMLDivElement | null>(null);
  const [cut, setCut] = useState(false);
  useBrowserLayoutEffect(() => {
    if (option.inHand && !touch) setCut([...box.current!.querySelectorAll('.pu-command__label, bdi')].some((words) => words.scrollWidth > words.clientWidth));
  }, [option.inHand, label, where, touch]);
  const tip = touch ? undefined : cut ? { label, more: [where, why].filter((words) => words !== undefined) } : why ? { label: why } : undefined;
  const named = h('span', { className: 'pu-command__label', dir: 'auto' }, ...marked(label, marksIn(label, typed)));
  const reason = why ? h('span', { id: `${option.id}-why`, className: 'pu-command__why', hidden: !touch, dir: 'auto' }, why) : null;
  const row = h(
    'div',
    {
      ref: box,
      ...optionOf(option),
      'aria-label': [label, keys && saidKeys(keys, platform, otherKeys, names), where].filter(Boolean).join(', '),
      'aria-disabled': Boolean(disabled) || undefined,
      'aria-checked': checked,
      'aria-describedby': why && `${option.id}-why`,
      'data-danger': danger || undefined,
    },
    picture !== undefined || icon !== undefined
      ? h('span', { className: 'pu-command__icon', 'data-picture': picture !== undefined || undefined, 'data-pu-kind-hue': hue === undefined ? undefined : String(hue), 'aria-hidden': true }, picture ?? drawIcon(icon))
      : null,
    // Under a finger nothing shows on rest: why it is off stands under its name.
    touch && reason ? h('span', { className: 'pu-command__text' }, named, reason) : named,
    checked ? h('span', { className: 'pu-command__tick', 'aria-hidden': true }, h(Glyph, { name: 'check' })) : null,
    where ? h('span', { className: 'pu-command__where' }, h('bdi', null, ...marked(where, typed ? marksBeside(line, typed) : NONE))) : null,
    keys ? h(KeyTiles, { keys, other: otherKeys, className: 'pu-command__keys' }) : null,
    touch ? null : reason,
  );
  return tip ? h(Tooltip, { ...tip, kind: 'label', side: 'end', fallback: 'bottom', ...(option.inHand ? (byKeys ? { open: true } : {}) : { open: false }), children: row }) : row;
});
