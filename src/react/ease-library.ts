'use client';
// EaseLibrary: the 58 standard easings in their 8 groups, a field to find one, the starred and the recent, and a shelf
// for the consumer's own curves. Resting on one (or reaching it by the keys) wears it: onPreview; leaving the library
// puts back what was (onPreview(null)); a press keeps it (onPick). Copy any of them as CSS from its menu. Three
// layouts: docked beside a curve (rows), a sheet of tiles (a tap shows, a second tap or Keep keeps), and a strip of
// quick picks. The rows are options of one listbox reached from the find field (aria-activedescendant), so typing
// narrows the list while the arrows move through it.
import {
  createElement as h,
  Fragment,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FocusEvent as ReactFocusEvent,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
  type Ref,
} from 'react';
import { easeAt } from '../time/ease.ts';
import { toCSS } from '../time/css.ts';
import { EASE_GROUPS, PRESETS } from '../time/presets.ts';
import type { Ease, EaseGroup, EasePreset } from '../time/types.ts';
import { announce } from './announce.ts';
import { pressKeys } from './button.ts';
import { isComposed } from './composed.ts';
import { useTouchScope } from './density.ts';
import { lessMotion } from './ease-draw.ts';
import { EaseGlyph } from './ease-glyph.ts';
import { copyText } from './ease-menu.ts';
import { finds, easeTitle, easeFigures, presetName } from './ease-words.ts';
import { StarFilledIcon, StarIcon } from '../icons/icons.ts';
import { IconButton } from './icon-button.ts';
import type { MenuEntry } from './menu.ts';
import { neverTheBrowsers, typedFieldAt } from './menu-host.ts';
import { useEaseWords } from './use-ease-words.ts';
import { useMessages } from './messages-provider.ts';
import { overIt, useUnderMenu } from './over-menu.ts';
import { cx, joinRefs, ownEvents, useBrowserLayoutEffect } from './parts.ts';
import { Popover } from './popover.ts';
import { Tooltip } from './tooltip.ts';
import { useTyping } from './typing.ts';
import { useLongPress } from './use-long-press.ts';
import { isMenuKey, menuNamed, partMenu, placeAt, placeOf, useMenuPlace, type MenuPlace } from './value.ts';

export type OwnEase = { name: string; ease: Ease };

/** Which easings there are to choose, in the library and in a part that has one in it. */
export type EaseChoices = {
  /** Easings of your own, with their names: your data, on the library's shelf for them, and called so wherever one is in
   *  hand. */
  own?: readonly OwnEase[];
  /** Whether an easing may be chosen here. One that may not is nowhere to be chosen: it is on no shelf and among no quick
   *  picks, the menu has no line that sets it, and it cannot be pasted. A curve a hand makes is told as ever, for
   *  `onCommit` to refuse. One tried on as it stops being allowed is put back. */
  allows?(ease: Ease): boolean;
};

export type EaseLibraryProps = EaseChoices & {
  /** The easings a team keeps, with their names: a shelf of its own before the person's own. Nothing on it is renamed or
   *  deleted here. Left out or empty, there is no such shelf. */
  house?: readonly OwnEase[];
  /** What that shelf is called: the team's name, a short one. Default "House". */
  houseName?: string;
  /** Draft, and may still change. All holds the `house` shelf and the person's `own` easings too, before the groups, and so
   *  what is typed in the find field finds them there. Left out, All is the standard ones alone. */
  ownInAll?: boolean;
  /** Draft, and may still change. In the sheet of tiles one press takes an easing, with no first press that shows it and no
   *  Keep button. (A row takes it at one press anyway.) */
  tapKeeps?: boolean;
  /** Draws its loading state (skeleton rows) until the consumer's own curves are ready; everything else keeps working. */
  loading?: boolean;
  /** The easing in hand: its row or tile is chosen. */
  value?: Ease;
  /** Resting on one: wear it (null when the pointer leaves). */
  onPreview?(ease: Ease | null): void;
  /** A press keeps it. Return `false` when you do not take it: then it is not one of the recent, and is not said. */
  onPick(ease: Ease): void;
  /** Keep the easing in hand on the own shelf, under a name typed in place. */
  onSave?(saved: OwnEase): void;
  /** Rename one of your own (its line in the row's menu is there only when this is given). */
  onRename?(saved: OwnEase, name: string): void;
  /** Delete one of your own (its line in the row's menu is there only when this is given). */
  onDelete?(saved: OwnEase): void;
  /** Preset ids. Controlled, or kept in the component from defaultStarred. */
  starred?: readonly string[];
  defaultStarred?: readonly string[];
  onStarred?(ids: string[]): void;
  /** The last easings picked, newest first; kept for this session in the component when left out. */
  recent?: readonly Ease[];
  /** What the strip leads with, before the starred and the recent, under names of its own ("Slowing"). */
  first?: readonly OwnEase[];
  /** The presets shown; default the model's 58. */
  presets?: readonly EasePreset[];
  layout?: 'dock' | 'sheet' | 'strip';
  label?: string;
  ref?: Ref<HTMLDivElement>;
};

type Shelf = 'all' | 'starred' | 'recent' | 'house' | 'yours';
const SHELVES: readonly Shelf[] = ['all', 'starred', 'recent', 'house', 'yours'];
const RECENT_KEPT = 8;
const QUICK_PICKS = 6;
const NONE: readonly OwnEase[] = [];
const CARD_MS = 1100;

/** One easing as the library lists it. */
type Item = { id: string; ease: Ease; name: string; preset?: EasePreset; own?: OwnEase };
type Section = { id: string; title: string; about?: string | undefined; items: Item[] };

/** A card that runs along its track by the easing while its tile is shown: the Web Animations API, never React. */
function Runner(props: { ease: Ease; run: boolean }): JSX.Element {
  const card = useRef<HTMLSpanElement | null>(null);
  useEffect(() => {
    const el = card.current;
    if (!props.run || !el || typeof el.animate !== 'function' || lessMotion(el)) return;
    const track = el.parentElement;
    const room = Math.max(0, (track?.offsetWidth ?? 128) - el.offsetWidth);
    const frames: Keyframe[] = [];
    for (let i = 0; i <= 40; i++) frames.push({ offset: (i / 40) * 0.8, transform: `translateX(${(easeAt(props.ease, i / 40, 1) * room).toFixed(2)}px)` });
    frames.push({ offset: 1, transform: `translateX(${room}px)` });
    const animation = el.animate(frames, { duration: CARD_MS, iterations: Infinity });
    // A cancelled animation's finished promise is rejected: nobody waits for it.
    animation.finished?.catch(() => undefined);
    return () => animation.cancel();
  }, [props.ease, props.run]);
  return h('span', { className: 'pu-easelibrary__track', 'aria-hidden': true }, h('span', { ref: card, className: 'pu-easelibrary__card' }));
}

export function EaseLibrary(props: EaseLibraryProps): JSX.Element {
  const { value, layout = 'dock', loading = false, allows, ownInAll = false, tapKeeps = false } = props;
  const may = <T extends { ease: Ease }>(list: readonly T[]): readonly T[] => (allows ? list.filter(({ ease }) => allows(ease)) : list);
  const own = may(props.own ?? NONE);
  const house = may(props.house ?? NONE);
  const messages = useMessages();
  const words = useEaseWords();
  const label = props.label ?? words.easings;
  const presets = may(props.presets ?? PRESETS);
  const id = useId();
  const root = useRef<HTMLDivElement | null>(null);
  // One ref callback for its life: React would let go of the element at every drawing, also while the strip's popover
  // looks for its find field as it opens.
  const rootRef = useMemo(() => joinRefs(root, props.ref), [props.ref]);
  const touch = useTouchScope(() => root.current);
  const find = useRef<HTMLInputElement | null>(null);
  const body = useRef<HTMLDivElement | null>(null);
  const [chosenShelf, setShelf] = useState<Shelf>('all');
  // The team's may go while it is the one that is open.
  const shelf = chosenShelf === 'house' && !house.length ? 'all' : chosenShelf;
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<EaseGroup | 'all'>('all');
  const [ownStarred, setOwnStarred] = useState<readonly string[]>(props.defaultStarred ?? []);
  const starred = props.starred ?? ownStarred;
  const [ownRecent, setOwnRecent] = useState<readonly Ease[]>([]);
  const recentAll = props.recent ?? ownRecent;
  const recent = allows ? recentAll.filter((ease) => allows(ease)) : recentAll;
  /** The option in hand: by the pointer resting on it, or by the keys (then it has the ring). */
  const [active, setActive] = useState<{ id: string; by: 'pointer' | 'keys' } | null>(null);
  /** A tile shown by a tap (sheet): a second tap on it keeps it. */
  const [shown, setShown] = useState<string | null>(null);
  const [naming, setNaming] = useState<{ what: 'keep' } | { what: 'rename'; own: OwnEase } | null>(null);
  const [name, setName] = useState('');
  const [all, setAll] = useState(false);
  const menu = useMenuPlace();
  const menuFor = useRef<{ item: Item; from: HTMLElement | null } | null>(null);
  const previewing = useRef(false);
  const told = useRef(props);
  told.current = props;

  const doc = (): Document | undefined => root.current?.ownerDocument;
  const shelfName = (s: Shelf): string => (s === 'house' ? (props.houseName ?? words.houseShelf) : words.shelves[s]);
  const groupName = (g: EaseGroup): string => words.groupNames[g] ?? EASE_GROUPS.find((x) => x.id === g)?.name ?? g;

  const sections = useMemo<Section[]>(() => {
    const hit = (item: Item, extra = ''): boolean => finds(item.name, query) || (extra !== '' && finds(extra, query));
    const ofPreset = (p: EasePreset): Item => ({ id: `p-${p.id}`, ease: p.ease, name: presetName(p, words), preset: p });
    const ofEase = (ease: Ease, i: number): Item => {
      const preset = presets.find((p) => p.ease === ease);
      return { ...(preset ? ofPreset(preset) : { ease }), id: `r-${i}`, name: easeTitle(ease, words, presets, [...own, ...house]) };
    };
    const ofHouse = (extra = ''): Section => ({ id: 'house', title: shelfName('house'), items: house.map((o, i) => ({ id: `h-${i}`, ease: o.ease, name: o.name })).filter((item) => hit(item, extra)) });
    const ofYours = (extra = ''): Section => ({ id: 'yours', title: words.shelves.yours, items: loading ? [] : own.map((o, i) => ({ id: `o-${i}`, ease: o.ease, name: o.name, own: o })).filter((item) => hit(item, extra)) });
    if (shelf === 'all') {
      // Found by their shelf's name too, as the others are by their group's.
      const kept = ownInAll && (layout !== 'sheet' || group === 'all') ? [ofHouse(shelfName('house')), ofYours(words.shelves.yours)] : [];
      const standard = EASE_GROUPS.filter((g) => layout !== 'sheet' || group === 'all' || g.id === group)
        .map((g) => ({
          id: g.id,
          title: groupName(g.id),
          about: words.groupAbout[g.id],
          items: presets.filter((p) => p.group === g.id).map(ofPreset).filter((item) => hit(item, groupName(g.id))),
        }));
      return [...kept, ...standard].filter((s) => s.items.length > 0);
    }
    if (shelf === 'starred') {
      const items = presets.filter((p) => starred.includes(p.id)).map(ofPreset).filter((item) => hit(item, item.preset ? groupName(item.preset.group) : ''));
      return [{ id: 'starred', title: words.shelves.starred, items }];
    }
    if (shelf === 'recent') return [{ id: 'recent', title: words.shelves.recent, items: recent.slice(0, RECENT_KEPT).map(ofEase).filter((item) => hit(item)) }];
    return [shelf === 'house' ? ofHouse() : ofYours()];
  }, [shelf, query, group, layout, presets, starred, recent, own, house, props.houseName, ownInAll, loading, words]);

  const flat = useMemo(() => sections.flatMap((s) => s.items), [sections]);
  // When the list changes (a letter typed, a shelf or a group chosen), a row may come to lie under a pointer that has
  // not moved: it is not worn until the pointer moves.
  const parked = useRef(false);
  const listed = flat.map((item) => item.id).join(' ');
  useBrowserLayoutEffect(() => {
    parked.current = true;
  }, [listed]);
  const optionId = (item: Item): string => `${id}-${item.id}`;
  const activeItem = active ? flat.find((item) => item.id === active.id) : undefined;

  // ------------------------------------------------------------------------------------------ wearing, keeping
  /** What is worn now: a rest on the row already worn is not a new preview. */
  const worn = useRef<Ease | null>(null);
  const preview = (ease: Ease | null): void => {
    if (ease === null && !previewing.current) return;
    if (ease !== null && previewing.current && worn.current === ease) return;
    previewing.current = ease !== null;
    worn.current = ease;
    told.current.onPreview?.(ease);
  };
  const keep = (item: Item): void => {
    // (A menu may be open on one that is allowed no more.)
    if (told.current.allows?.(item.ease) === false) return;
    previewing.current = false;
    worn.current = null;
    setShown(null);
    // One that was not taken leaves nothing: it is not one of the recent, and is not said.
    if ((told.current.onPick(item.ease) as unknown) === false) return;
    if (!told.current.recent) setOwnRecent((now) => [item.ease, ...now.filter((e) => e !== item.ease)].slice(0, RECENT_KEPT));
    announce(words.easingIs(item.name), doc());
  };
  const setStar = (preset: EasePreset, on: boolean): void => {
    const next = on ? [...starred.filter((s) => s !== preset.id), preset.id] : starred.filter((s) => s !== preset.id);
    if (!told.current.starred) setOwnStarred(next);
    told.current.onStarred?.(next);
  };
  // Leaving without keeping puts back what was, also when the library goes away while something is worn.
  useEffect(
    () => () => {
      if (previewing.current) told.current.onPreview?.(null);
    },
    [],
  );

  // ------------------------------------------------------------------------------------------ the quick picks
  const first = may(props.first ?? NONE);
  const picks: Ease[] = [];
  if (layout === 'strip') for (const e of [...first.map((o) => o.ease), ...presets.filter((p) => starred.includes(p.id)).map((p) => p.ease), ...recent]) if (!picks.includes(e) && picks.length < QUICK_PICKS) picks.push(e);
  /** The pick that has the keyboard, and the picks as they stood. */
  const focused = useRef<Ease | null>(null);
  const stood = useRef<readonly Ease[]>([]);
  /** The keyboard is being given to a pick because the one that had it went: that tries nothing on. */
  const given = useRef(false);
  // One tried on that is offered no more is put back, by its one cancel. Where it had the keyboard, the pick that stood
  // after it has it, else the one before, else the button that opens the whole library.
  useBrowserLayoutEffect(() => {
    const was = stood.current;
    stood.current = picks;
    const tried = worn.current;
    if (previewing.current && tried !== null && (layout === 'strip' ? !picks.includes(tried) : allows?.(tried) === false)) {
      setShown(null);
      setActive(null);
      preview(null);
    }
    const had = focused.current;
    if (had === null || picks.includes(had)) return;
    focused.current = null;
    // (Unless it has been put somewhere already.)
    const now = doc()?.activeElement;
    if (now && now !== doc()?.body) return;
    const at = was.indexOf(had);
    const next = [...was.slice(at + 1), ...was.slice(0, at).reverse()].find((ease) => picks.includes(ease));
    const buttons = root.current?.querySelectorAll<HTMLElement>('.pu-easelibrary__pick, .pu-easelibrary__all');
    given.current = true;
    buttons?.[next === undefined ? buttons.length - 1 : picks.indexOf(next)]?.focus({ preventScroll: true });
    given.current = false;
  });

  const reach = (item: Item | undefined, by: 'pointer' | 'keys'): void => {
    if (!item) return;
    setActive({ id: item.id, by });
    preview(item.ease);
    if (by === 'keys') {
      const el = doc()?.getElementById(optionId(item));
      el?.scrollIntoView?.({ block: 'nearest' });
    }
  };

  // ------------------------------------------------------------------------------------------ the keys
  const columns = (): number => {
    if (layout !== 'sheet') return 1;
    const tiles = body.current?.querySelectorAll<HTMLElement>('[role="option"]');
    if (!tiles || tiles.length === 0) return 1;
    const top = tiles[0]!.offsetTop;
    let n = 0;
    for (const t of tiles) if (t.offsetTop === top) n++;
    return Math.max(1, n);
  };
  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    if (naming || isComposed(event.nativeEvent)) return;
    const at = activeItem ? flat.indexOf(activeItem) : -1;
    const go = (index: number): void => {
      event.preventDefault();
      reach(flat[Math.max(0, Math.min(flat.length - 1, index))], 'keys');
    };
    if (isMenuKey(event)) {
      if (!activeItem) return;
      event.preventDefault();
      const el = doc()?.getElementById(optionId(activeItem)) ?? null;
      openMenu(activeItem, el, el ? placeAt(el) : { x: 0, y: 0, how: 'keyboard' });
      return;
    }
    const tiles = layout === 'sheet';
    if (event.key === 'ArrowDown') go(at < 0 ? 0 : at + columns());
    else if (event.key === 'ArrowUp') go(at < 0 ? flat.length - 1 : at - columns());
    else if (tiles && event.key === 'ArrowRight') go(at + 1);
    else if (tiles && event.key === 'ArrowLeft') go(at - 1);
    else if ((event.key === 'Home' || event.key === 'End') && (query === '' || event.target !== find.current)) go(event.key === 'Home' ? 0 : flat.length - 1);
    // (With ⌘ or ⌃ held it comes from a button of the library's too, and is a command's.)
    else if (event.key === 'Enter' && activeItem && !(event.target as Element).closest('button')) {
      event.preventDefault();
      keep(activeItem);
    } else if (event.key === 'Escape' && (previewing.current || active)) {
      // Put back what was; a second Esc goes on to whatever holds the library.
      event.preventDefault();
      setActive(null);
      setShown(null);
      preview(null);
    }
  };

  // ------------------------------------------------------------------------------------------ the menu
  const openMenu = (item: Item, from: HTMLElement | null, place: MenuPlace): void => {
    menuFor.current = { item, from };
    menu.open(place);
  };
  const menuLines = (item: Item): MenuEntry[] => {
    const lines: MenuEntry[] = [{ id: 'use', label: words.use, onSelect: () => keep(item) }];
    if (item.preset) {
      const on = starred.includes(item.preset.id);
      const preset = item.preset;
      lines.push({ id: 'star', label: on ? words.unstar(item.name) : words.star(item.name), onSelect: () => setStar(preset, !on) });
    }
    lines.push({ id: 'css', label: words.copyAsCss, onSelect: () => copyText(toCSS(item.ease), doc(), words.copied) });
    const mine = item.own;
    if (mine && (props.onRename || props.onDelete)) {
      lines.push({ type: 'separator' });
      if (props.onRename) lines.push({ id: 'rename', label: words.renameEasing, onSelect: () => startNaming({ what: 'rename', own: mine }) });
      if (props.onDelete) lines.push({ id: 'delete', label: words.deleteEasing, danger: true, onSelect: () => told.current.onDelete?.(mine) });
    }
    return lines;
  };
  const ofItem = (target: Element): boolean => target.closest('[data-pu-item]') !== null;
  const { handlers: hold } = useLongPress(
    (at) => {
      const el = at.target.closest<HTMLElement>('[data-pu-item]');
      const item = el ? flat.find((x) => x.id === el.dataset.puItem) : undefined;
      if (item) openMenu(item, el, placeOf(at));
    },
    // An easing's menu is all it has: a hold on its head, its shelves or a group's title is let go by.
    { accept: (at) => ofItem(at.target) },
  );

  // ------------------------------------------------------------------------------------------ naming
  const startNaming = (what: { what: 'keep' } | { what: 'rename'; own: OwnEase }): void => {
    setShelf('yours');
    setName(what.what === 'rename' ? what.own.name : '');
    setNaming(what);
  };
  const nameField = useRef<HTMLInputElement | null>(null);
  useBrowserLayoutEffect(() => {
    if (naming) nameField.current?.focus();
  }, [naming]);
  // Enter ends the naming and then moves focus, whose blur must not end it twice.
  const namingNow = useRef(naming);
  namingNow.current = naming;
  // A press elsewhere ends it too, as leaving it does: a name saved once is not the same one to save again.
  const typing = useTyping({ keep: () => finishNaming(true), holds: (at) => at === nameField.current || overIt(at, nameField.current) });
  const under = useUnderMenu();
  const finishNaming = (keepIt: boolean): void => {
    const n = namingNow.current;
    if (!n) return;
    namingNow.current = null;
    typing.end();
    setNaming(null);
    const typed = name.trim();
    if (keepIt && n && typed) {
      if (n.what === 'keep' && value !== undefined) told.current.onSave?.({ name: typed, ease: value });
      if (n.what === 'rename') told.current.onRename?.(n.own, typed);
    }
    find.current?.focus();
  };
  const finishNow = useRef(finishNaming);
  finishNow.current = finishNaming;

  // ------------------------------------------------------------------------------------------ drawing
  const chosen = (item: Item): boolean => value !== undefined && item.ease === value;
  const option = (item: Item, at: number, of: number, section: Section): ReactElement => {
    const isActive = active?.id === item.id;
    const tile = layout === 'sheet';
    // A tile's star is in its menu (a long press): on the tile it would stand on the curve's end.
    const star = item.preset && !tile
      ? h(IconButton, {
          className: 'pu-easelibrary__star',
          icon: starred.includes(item.preset.id) ? StarFilledIcon : StarIcon,
          label: starred.includes(item.preset.id) ? words.unstar(item.name) : words.star(item.name),
          pressed: starred.includes(item.preset.id),
          tabIndex: -1,
          onPointerDown: (event) => event.stopPropagation(),
          onClick: (event) => {
            event.stopPropagation();
            setStar(item.preset!, !starred.includes(item.preset!.id));
          },
        } as Parameters<typeof IconButton>[0])
      : null;
    return h(
      'div',
      {
        key: item.id,
        id: optionId(item),
        role: 'option',
        className: tile ? 'pu-easelibrary__tile' : 'pu-easelibrary__option',
        'aria-selected': chosen(item),
        'aria-label': words.inGroup(item.name, section.title, at + 1, of),
        'data-pu-item': item.id,
        'data-chosen': chosen(item) ? '' : undefined,
        'data-active': isActive ? active!.by : undefined,
        'data-shown': shown === item.id ? '' : undefined,
        onPointerEnter: (event: ReactPointerEvent) => {
          if ((event.pointerType === 'mouse' || event.pointerType === 'pen') && !parked.current) reach(item, 'pointer');
        },
        onClick: () => {
          if (tile && !tapKeeps && shown !== item.id) {
            setShown(item.id);
            setActive({ id: item.id, by: 'pointer' });
            preview(item.ease);
            return;
          }
          keep(item);
        },
      },
      h(EaseGlyph, { ease: item.ease, run: isActive || shown === item.id }),
      tile ? h(Runner, { ease: item.ease, run: shown === item.id || (isActive && active!.by === 'pointer') }) : null,
      h('span', { className: 'pu-easelibrary__name' }, item.name),
      tile ? h('span', { className: 'pu-easelibrary__numbers' }, easeFigures(item.ease, words)) : null,
      star,
    );
  };

  const empty = (text: string): ReactElement => h('p', { className: 'pu-easelibrary__empty' }, text);
  const list = (): ReactElement => {
    const noneFound = query.trim() !== '' && flat.length === 0;
    const content: ReactElement[] = [];
    if (shelf === 'yours' && loading) {
      for (let i = 0; i < 3; i++) content.push(h('div', { key: `wait${i}`, className: 'pu-easelibrary__waiting', 'aria-hidden': true }, h('span', { className: 'pu-skeleton' })));
    } else if (noneFound) content.push(h(Fragment, { key: 'none' }, empty(words.noEasing)));
    else if (flat.length === 0) content.push(h(Fragment, { key: 'none' }, empty(shelf === 'starred' ? words.noneStarred : shelf === 'recent' ? words.noneRecent : words.noneYours)));
    for (const section of sections) {
      if (section.items.length === 0) continue;
      const titleId = `${id}-g-${section.id}`;
      const title = h('div', { id: titleId, className: 'pu-easelibrary__title' }, h('span', null, section.title), h('span', { className: 'pu-easelibrary__count' }, String(section.items.length)));
      content.push(
        h(
          'div',
          { key: section.id, role: 'group', 'aria-labelledby': titleId, className: 'pu-easelibrary__group' },
          section.about ? h(Tooltip, { label: section.title, more: section.about, children: title }) : title,
          h('div', { className: 'pu-easelibrary__items' }, section.items.map((item, i) => option(item, i, section.items.length, section))),
        ),
      );
    }
    return h(
      'div',
      { ref: body, className: 'pu-easelibrary__body', onPointerLeave: () => layout !== 'sheet' && setActive(null) },
      h('div', { id: `${id}-list`, role: 'listbox', 'aria-label': label, className: 'pu-easelibrary__list', ...(loading && shelf === 'yours' ? { 'aria-busy': true } : {}) }, content),
      shelf === 'yours' && props.onSave && value !== undefined && !naming
        ? h('button', { type: 'button', className: 'pu-easelibrary__keep-as', ...pressKeys, onClick: () => startNaming({ what: 'keep' }) }, words.keepAs)
        : null,
      naming
        ? h('input', {
            ref: nameField,
            className: 'pu-easelibrary__naming',
            'aria-label': words.easeName,
            value: name,
            onChange: (event: ChangeEvent<HTMLInputElement>) => {
              setName(event.target.value);
              typing.begin(event.target, (event.nativeEvent as InputEvent).isComposing);
            },
            onKeyDown: (event: ReactKeyboardEvent<HTMLInputElement>) => {
              if (isComposed(event.nativeEvent)) return;
              if (event.key === 'Enter') {
                event.preventDefault();
                finishNaming(true);
              } else if (event.key === 'Escape') {
                event.preventDefault();
                finishNaming(false);
              }
            },
            onBlur: (event: ReactFocusEvent<HTMLInputElement>) => naming && under.leave(event.currentTarget, event.relatedTarget as Element | null, () => finishNow.current(true)),
          })
        : null,
    );
  };

  const findField = h('input', {
    ref: find,
    className: 'pu-easelibrary__find',
    type: 'search',
    role: 'combobox',
    'aria-label': words.findEasing,
    'aria-expanded': true,
    'aria-controls': `${id}-list`,
    'aria-autocomplete': 'list',
    'aria-activedescendant': activeItem ? optionId(activeItem) : undefined,
    placeholder: words.findEasing,
    value: query,
    autoComplete: 'off',
    spellCheck: false,
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      setQuery(event.target.value);
      setActive(null);
    },
    onKeyDown,
  });
  const shelves = h(
    'div',
    { className: 'pu-easelibrary__shelves', role: 'group', 'aria-label': label },
    SHELVES.filter((s) => s !== 'house' || house.length > 0).map((s) =>
      h(
        'button',
        {
          key: s,
          type: 'button',
          className: 'pu-easelibrary__shelf',
          ...pressKeys,
          'aria-pressed': shelf === s,
          onClick: () => {
            setShelf(s);
            setActive(null);
          },
        },
        shelfName(s),
      ),
    ),
  );

  const rootProps = {
    ref: rootRef,
    'data-layout': layout,
    'data-shelf': shelf,
    onPointerLeave: (event: ReactPointerEvent) => {
      if (event.pointerType !== 'touch') preview(null);
    },
    // The first move after the list changed: the row under the pointer is worn now. Later moves do nothing here.
    onPointerMove: (event: ReactPointerEvent) => {
      if (!parked.current || event.pointerType === 'touch') return;
      parked.current = false;
      const el = (event.target as Element).closest?.('[data-pu-item]') as HTMLElement | null;
      const item = el ? flat.find((x) => x.id === el.dataset.puItem) : undefined;
      if (item && layout !== 'sheet') reach(item, 'pointer');
    },
  };

  if (layout === 'strip') {
    // The keyboard leaving the strip leaves the library, as the pointer does: what was is put back.
    const onBlur = (event: ReactFocusEvent<HTMLElement>): void => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) preview(null);
    };
    return h(
      Fragment,
      null,
      h(
        'div',
        { ...rootProps, ...ownEvents({ onPointerLeave: rootProps.onPointerLeave, onPointerMove: rootProps.onPointerMove, onBlur }), className: 'pu-easelibrary', role: 'toolbar', 'aria-label': label },
        picks.map((ease) => {
          const n = first.find((o) => o.ease === ease)?.name ?? easeTitle(ease, words, presets, [...own, ...house]);
          return h(
            Tooltip,
            { key: ease, label: n, kind: 'label', children: h(
              'button',
              {
                type: 'button',
                className: 'pu-easelibrary__pick',
                ...pressKeys,
                'aria-label': n,
                'aria-pressed': value === ease,
                'data-chosen': value === ease ? '' : undefined,
                // A finger that lands on one may be scrolling the page: its tap wears it, and keeps it.
                onPointerEnter: (event: ReactPointerEvent) => event.pointerType !== 'touch' && preview(ease),
                onFocus: () => {
                  focused.current = ease;
                  if (!given.current) preview(ease);
                },
                onBlur: () => {
                  focused.current = null;
                },
                onClick: () => keep({ id: ease, ease, name: n }),
              },
              h(EaseGlyph, { ease, run: false }),
            ) },
          );
        }),
        h(Popover, {
          label,
          open: all,
          onOpenChange: (open: boolean) => {
            setAll(open);
            if (!open) preview(null);
          },
          // Under a finger the field would raise the keyboard over the list: it is one tap away.
          initialFocus: touch ? 'first' : { get current() { return root.current?.ownerDocument.querySelector<HTMLElement>(`[data-pu-library-of="${id}"] .pu-easelibrary__find`) ?? null; } },
          trigger: h('button', { type: 'button', className: 'pu-easelibrary__all', ...pressKeys }, words.allEasings(presets.length + (ownInAll ? own.length + house.length : 0))),
          children: h('div', { 'data-pu-library-of': id }, h(EaseLibrary, { ...withoutRef(props), layout: 'dock' })),
        }),
      ),
    );
  }

  const head =
    layout === 'sheet'
      ? h(
          'div',
          { className: 'pu-easelibrary__head' },
          // The groups first: a sheet puts focus on its first control, and a find field there would raise a phone's
          // keyboard over the tiles.
          h(
            'div',
            { className: 'pu-easelibrary__chips', role: 'group', 'aria-label': words.shelves.all },
            (['all', ...EASE_GROUPS.map((g) => g.id)] as const).map((g) =>
              h(
                'button',
                {
                  key: g,
                  type: 'button',
                  className: 'pu-easelibrary__chip',
                  ...pressKeys,
                  'aria-pressed': shelf === 'all' && group === g,
                  onClick: () => {
                    setShelf('all');
                    setGroup(g);
                  },
                },
                g === 'all' ? words.shelves.all : groupName(g),
              ),
            ),
            house.length ? h('button', { type: 'button', className: 'pu-easelibrary__chip', ...pressKeys, 'aria-pressed': shelf === 'house', onClick: () => setShelf('house') }, shelfName('house')) : null,
            own.length || shelf === 'yours' ? h('button', { type: 'button', className: 'pu-easelibrary__chip', ...pressKeys, 'aria-pressed': shelf === 'yours', onClick: () => setShelf('yours') }, words.shelves.yours) : null,
          ),
          findField,
          tapKeeps ? null : h(
            'button',
            {
              type: 'button',
              className: 'pu-easelibrary__keep',
              ...pressKeys,
              disabled: shown === null,
              onClick: () => {
                const item = flat.find((x) => x.id === shown);
                if (item) keep(item);
              },
            },
            words.keep,
          ),
        )
      : h('div', { className: 'pu-easelibrary__head' }, findField, shelves);

  return h(
    Fragment,
    null,
    h(
      'div',
      {
        // Only its own: what its menu or its strip's popover (drawn elsewhere) hears is not the library's.
        ...ownEvents({
          ...hold,
          // So is a right click; one in a field of its own is the field's.
          onContextMenu: (event: ReactMouseEvent<HTMLDivElement>) => {
            const at = event.target as Element;
            if (ofItem(at)) hold.onContextMenu(event);
            else if (!typedFieldAt(at)) neverTheBrowsers(event);
          },
          onPointerLeave: (event: ReactPointerEvent<HTMLDivElement>) => {
            hold.onPointerLeave(event);
            rootProps.onPointerLeave(event);
          },
          onPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => {
            hold.onPointerMove(event);
            rootProps.onPointerMove(event);
          },
          onKeyDown: (event: ReactKeyboardEvent<HTMLDivElement>) => event.target !== find.current && !naming && onKeyDown(event),
        }),
        ref: rootProps.ref,
        'data-layout': layout,
        'data-shelf': shelf,
        className: cx('pu-easelibrary'),
      },
      head,
      list(),
    ),
    menu.place && menuFor.current ? partMenu(menuLines(menuFor.current.item), menu.place, menuNamed(messages, menuFor.current.item.name), menuFor.current.from, menu.close) : null,
  );
}

function withoutRef(props: EaseLibraryProps): EaseLibraryProps {
  const { ref: _ref, ...rest } = props;
  return rest;
}

/** Opens the whole library of the strip inside `within`, as a press on its last button does: for whatever has a key for it. */
export function openAll(within: Element | null | undefined): boolean {
  const button = within?.querySelector<HTMLElement>('.pu-easelibrary[data-layout="strip"] .pu-easelibrary__all[aria-expanded="false"]');
  button?.click();
  return Boolean(button);
}

/** Puts the keyboard in a library's find field: for whatever opens one (a row's popover, the editor's E). */
export function focusFind(within: Element | null | undefined): boolean {
  const field = within?.querySelector<HTMLInputElement>('.pu-easelibrary__find');
  if (!field) return false;
  field.focus({ preventScroll: true });
  return field.ownerDocument.activeElement === field;
}
