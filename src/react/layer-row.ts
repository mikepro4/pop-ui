'use client';
// One row of the layers tree: the twist, the kind's tile, the name (cut in the middle, so its end stays), its marks and
// its two actions, the lock and the eye. Square, with a straight line along its top, so that rows read as rows. It
// draws; the tree that holds it decides: a press, a key or a hold goes to the tree through the callbacks, and the row
// never changes its layer.
//
// Its eye and lock are pointer shortcuts hidden from readers and never tab stops, so no control sits inside the
// treeitem; hiding and locking are reached by the tree's keys and the row's menu, and its description says "hidden",
// "locked". Its menu joins a context-menu provider as a "layer": its own lines (the tree's), then the registry's
// `extend` lines; with none, the registry's menu answers (data-menu="layer", its name as data-menu-name).
import { createElement as h, Fragment, useEffect, useId, useRef, type CSSProperties, type HTMLAttributes, type JSX, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type ReactNode, type Ref } from 'react';
import { ChevronRightIcon, DiamondFilledIcon, EyeIcon, EyeOffIcon, LockIcon, SoloIcon, UnlockIcon } from '../icons/icons.ts';
import { findWords, middleCut, type LayerKind, type LayerNode } from './layer-tree-model.ts';
import { useLayersMessages, type LayersMessages } from './layers-messages.ts';
import { keyboardOf } from './match-keys.ts';
import type { MenuEntry } from './menu.ts';
import { placeOf, useOwnMenu } from './part-menu.ts';
import { cx, drawIcon, joinRefs, useBrowserLayoutEffect } from './parts.ts';
import { Spinner } from './spinner.ts';
import { keepsKey } from './text-keys.ts';
import { Tooltip } from './tooltip.ts';
import { useTyping } from './typing.ts';
import { useLongPress } from './use-long-press.ts';

export type LayerRowProps = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'onToggle'> & {
  node: LayerNode;
  kind: LayerKind;
  depth: number;
  /** The tree pattern's counts: the row's level (1 at the top), its group's size, its place in it. */
  level: number;
  setSize: number;
  posInSet: number;
  hasChildren?: boolean;
  open?: boolean;
  selected?: boolean;
  /** A group holding the selection: a quieter fill. */
  holdsSelected?: boolean;
  focused?: boolean;
  /** Its name is a field. Set to false, or the row taken away, while a name is being typed: what was typed is kept, as
   *  leaving the field or a press elsewhere keeps it, and onRenameEnd is told. Only Esc puts the name back. */
  renaming?: boolean;
  /** What a name emptied in the field is: put back (default), or the name "" (onRenameEnd('')). */
  emptyName?: 'cancel' | 'commit';
  lifted?: boolean;
  dropInto?: boolean;
  /** Another layer is solo: this one dimmed. */
  dimmed?: boolean;
  /** A group it stands in is hidden: drawn dimmed as a hidden row, its eye shown faint and not pressed. The eye still
   *  acts on the layer itself. */
  hiddenByGroup?: boolean;
  /** A group it stands in is locked: its lock shown faint and not pressed. */
  lockedByGroup?: boolean;
  solo?: boolean;
  /** Words of a find to mark in the name. */
  query?: string;
  /** "#2" when the name repeats among its neighbours. */
  ordinal?: number;
  nameCut?: 'middle' | 'end';
  onToggle?(all: boolean): void;
  /** The typed name, or null when put back ("" only with emptyName="commit"): at ↵, at Esc, on leaving the field, and
   *  when the field is taken away while a name is typed (`renaming` set to false, the row unmounted). `held`: a press
   *  elsewhere kept it and left the keyboard in the field (a finger's, a toolbar's), so `renaming` may stay as it is:
   *  what is typed next ends again, and with nothing more typed the field's leaving gives null. */
  onRenameEnd?(name: string | null, held?: boolean): void;
  onEye?(solo: boolean): void;
  onLock?(): void;
  /** The row's own menu lines. Left out or false: inside a context-menu provider, the registry's menu for a layer. */
  menu?: readonly MenuEntry[] | false;
  /** As its menu opens, before its lines are read: the tree chooses the row (a right click chooses first). */
  onMenu?(): void;
  /** Under a finger, a hold lifts the row (a carry may follow; a still release opens the menu). Left out, a hold opens
   *  the menu at once. */
  onLift?(): void;
  ref?: Ref<HTMLDivElement>;
};

/** The marks as a reader hears them, in their fixed order: keyed, moves, loading, failed, hidden, locked (each its own,
 *  or by its group), the tags. */
export function marksSaid(node: LayerNode, words: LayersMessages, hiddenByGroup = false, lockedByGroup = false): string {
  const m = node.marks ?? {};
  const said: string[] = [];
  if (m.keyed) said.push(words.marks.keyed);
  if (m.moves) said.push(words.marks.moves);
  if (m.loading === 'waiting') said.push(words.waiting);
  else if (m.loading !== undefined) said.push(words.loadingShare(m.loading));
  if (m.failed !== undefined) said.push(words.couldNotDraw(m.failed));
  if (node.hidden) said.push(words.marks.hidden);
  else if (hiddenByGroup) said.push(words.hiddenByGroup);
  if (node.locked) said.push(words.marks.locked);
  else if (lockedByGroup) said.push(words.lockedByGroup);
  for (const tag of m.tags ?? []) said.push(tag.count !== undefined ? `${tag.label} ${tag.count}` : tag.label);
  return said.join(', ');
}

/** The words of a find marked in a name, each at its first place. */
function marked(name: string, query: string | undefined): ReactNode {
  const words = findWords(query ?? '');
  if (!words.length) return name;
  const lowered = name.toLowerCase();
  const spans: [number, number][] = [];
  for (const w of words) {
    const at = lowered.indexOf(w);
    if (at >= 0) spans.push([at, at + w.length]);
  }
  spans.sort((a, b) => a[0] - b[0]);
  const out: ReactNode[] = [];
  let from = 0;
  spans.forEach(([a, b], i) => {
    if (a < from) return;
    if (a > from) out.push(name.slice(from, a));
    out.push(h('mark', { key: i, className: 'pu-layerrow__found' }, name.slice(a, b)));
    from = b;
  });
  if (from < name.length) out.push(name.slice(from));
  return out;
}

/** A layer's share loaded: a whole ring filling clockwise (inside the package until ProgressRing is exported). */
function Ring(props: { share: number }): JSX.Element {
  const share = Math.min(1, Math.max(0, props.share));
  return h('span', { className: 'pu-layerrow__ring', 'data-pu-round': '', 'aria-hidden': true, style: { '--pu-layerrow-share': share } as CSSProperties });
}

/** The rename field: the name in place, chosen whole; ↵, leaving or a press elsewhere keeps it, Esc puts it back, and so
 *  does an empty name unless an empty one is a name too. (Not part of the package's API: a colour of a palette and a place
 *  of the side are renamed in it too, the last under a class of its own.) */
export function RenameField(props: { name: string; label: string; empty: 'cancel' | 'commit'; className?: string; onEnd(name: string | null, held?: boolean): void }): JSX.Element {
  const input = useRef<HTMLInputElement | null>(null);
  const ended = useRef(false);
  /** Told by a press elsewhere, with nothing typed since: all that is left to tell is that the field was left. */
  const held = useRef(false);
  const end = (name: string | null): void => {
    if (ended.current) return;
    ended.current = true;
    listed.end();
    props.onEnd(held.current ? null : name);
  };
  /** The name as the field was opened with it: left so, there is nothing to keep, whatever the name has become meanwhile (an undo). */
  const opened = useRef('');
  const typed = (el: HTMLInputElement): string | null => (el.value === opened.current ? null : el.value.trim() || (props.empty === 'commit' ? '' : null));
  const keep = (el: HTMLInputElement): void => end(typed(el));
  const listed = useTyping({
    keep: () => {
      listed.end();
      held.current = true;
      props.onEnd(typed(input.current!), true);
    },
    holds: (at) => at === input.current,
  });
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    opened.current = el.value;
    el.focus({ preventScroll: true });
    el.select();
  }, []);
  // Taken away while its name is being typed (another row is renamed, the panel closes): as leaving it does, once the
  // element is really gone (React's strict mode runs this with the field still in the page).
  const keepNow = useRef(keep);
  keepNow.current = keep;
  useBrowserLayoutEffect(
    () => {
      const el = input.current;
      return () => {
        if (el && !ended.current && !held.current) queueMicrotask(() => el.isConnected || keepNow.current(el));
      };
    },
    [],
  );
  return h('input', {
    ref: input,
    className: props.className ?? 'pu-layerrow__field',
    defaultValue: props.name,
    dir: 'auto',
    'aria-label': props.label,
    spellCheck: false,
    autoComplete: 'off',
    // Still here after its end (whoever asked for the rename has not let it go): typed in again, it can end again.
    onInput: (event: { currentTarget: HTMLInputElement; nativeEvent: Event }) => {
      ended.current = held.current = false;
      listed.begin(event.currentTarget, (event.nativeEvent as InputEvent).isComposing);
    },
    onKeyDown: (event: ReactKeyboardEvent<HTMLInputElement>) => {
      const { key, currentTarget: el, nativeEvent: press } = event;
      // While a composition is open (Japanese, Chinese, Korean input), ↵ and Esc are the input method's.
      const composing = press.isComposing || event.keyCode === 229;
      const chord = press.metaKey || press.ctrlKey;
      // The tree's keys are not the field's: ↵ keeps, Esc puts back, every other key types. A chord that no text keeps (⌘ S) is
      // the application's, and goes on.
      if (composing || !chord || key === 'Enter' || key === 'Escape' || keepsKey(press, keyboardOf(el.ownerDocument))) event.stopPropagation();
      if (composing) return;
      if (key === 'Enter') {
        event.preventDefault();
        keep(el);
      } else if (key === 'Escape') {
        event.preventDefault();
        end(null);
      }
    },
    onBlur: (event: { currentTarget: HTMLInputElement }) => keep(event.currentTarget),
    onClick: (event: ReactMouseEvent) => event.stopPropagation(),
    onDoubleClick: (event: ReactMouseEvent) => event.stopPropagation(),
  });
}

export function LayerRow(props: LayerRowProps): JSX.Element {
  const {
    node,
    kind,
    depth,
    level,
    setSize,
    posInSet,
    hasChildren = false,
    open = false,
    selected = false,
    holdsSelected = false,
    focused = false,
    renaming = false,
    emptyName = 'cancel',
    lifted = false,
    dropInto = false,
    dimmed = false,
    hiddenByGroup = false,
    lockedByGroup = false,
    solo = false,
    query,
    ordinal,
    nameCut = 'middle',
    onToggle,
    onRenameEnd,
    onEye,
    onLock,
    menu,
    onMenu,
    onLift,
    ref,
    className,
    style,
    onKeyDown,
    ...rest
  } = props;
  const words = useLayersMessages();
  const self = useRef<HTMLDivElement | null>(null);
  const describedId = useId();
  const latest = useRef(props);
  latest.current = props;
  const lines = menu === undefined ? false : menu;
  const owned = useOwnMenu(self, lines, 'layer', { name: node.name, before: () => latest.current.onMenu?.() });
  const hasMenu = lines !== false && lines.length > 0;
  const hold = useLongPress((at) => owned.show(placeOf(at), at.target), {
    ...(onLift ? { onLift: () => latest.current.onLift?.() } : {}),
    // A hold is the row's when it has a menu, a provider answers for it, or it lifts the row for a carry.
    accept: () => hasMenu || owned.joined || Boolean(latest.current.onLift),
  });

  const m = node.marks ?? {};
  const said = marksSaid(node, words, hiddenByGroup, lockedByGroup);
  const cut = nameCut === 'middle' && !findWords(query ?? '').length ? middleCut(node.name) : null;
  const long = [...node.name].length > 16;
  const nameEl = renaming
    ? h(RenameField, { key: 'field', name: node.name, label: words.rename, empty: emptyName, onEnd: (name, held) => latest.current.onRenameEnd?.(name, held) })
    : h(
        'span',
        // Its own direction from its words: a Latin name reads left to right in a right-to-left page, its two halves too.
        { key: 'name', className: 'pu-layerrow__name', dir: 'auto', 'data-cut': nameCut === 'end' ? 'end' : undefined },
        cut ? [h('span', { key: 'a', className: 'pu-layerrow__head' }, cut.head), h('span', { key: 'b', className: 'pu-layerrow__tail' }, cut.tail)] : marked(node.name, query),
      );
  const name = !renaming && long ? h(Tooltip, { key: 'name', label: node.name, kind: 'label', side: 'top', children: nameEl }) : nameEl;

  const tags = (m.tags ?? []).map((tag, i) =>
    h(
      'span',
      { key: `t${i}`, className: 'pu-layerrow__tag', 'data-pu-kind-hue': tag.hue === undefined ? undefined : String(tag.hue) },
      tag.icon ? h('span', { className: 'pu-layerrow__tag-icon' }, drawIcon(tag.icon)) : null,
      tag.count !== undefined ? h('span', { className: 'pu-layerrow__count' }, tag.count) : null,
    ),
  );
  const marks = h(
    'span',
    { key: 'marks', className: 'pu-layerrow__marks', 'aria-hidden': true },
    ordinal !== undefined ? h('span', { className: 'pu-layerrow__ordinal' }, words.ordinal(ordinal)) : null,
    ...tags,
    m.keyed ? h('span', { className: 'pu-layerrow__keyed' }, h(DiamondFilledIcon, { size: 'sm' })) : null,
    m.moves && !m.keyed ? h('span', { className: 'pu-layerrow__moves', 'data-pu-round': '' }) : null,
    m.loading === 'waiting' ? h('span', { className: 'pu-layerrow__waiting' }, h(Spinner, { size: 'sm' })) : m.loading !== undefined ? h(Ring, { share: m.loading }) : null,
    m.failed !== undefined ? h(Tooltip, { label: words.couldNotDraw(m.failed), kind: 'label', children: h('span', { className: 'pu-layerrow__failed', 'data-pu-round': '' }) }) : null,
  );

  // The two actions: a press is the tree's (⌥ on the eye is solo); never a tab stop, never heard by a reader.
  const act = (which: 'lock' | 'eye', on: boolean, label: string, keys: string, icon: ReactNode, run: (event: ReactMouseEvent) => void) =>
    h(Tooltip, {
      key: which,
      label,
      keys,
      kind: 'label',
      children: h(
        'span',
        {
          className: 'pu-layerrow__act',
          'data-act': which,
          'data-on': on || undefined,
          'aria-hidden': true,
          onClick: (event: ReactMouseEvent) => {
            event.stopPropagation();
            run(event);
          },
          onDoubleClick: (event: ReactMouseEvent) => event.stopPropagation(),
        },
        icon,
      ),
    });
  const acts = h(
    'span',
    { key: 'acts', className: 'pu-layerrow__acts' },
    act('lock', Boolean(node.locked), node.locked ? words.unlockNamed(node.name) : words.lockNamed(node.name), '⇧ ⌘ L', h(node.locked ? LockIcon : UnlockIcon, { size: 'sm' }), () => latest.current.onLock?.()),
    act('eye', Boolean(node.hidden) || solo, node.hidden ? words.showNamed(node.name) : words.hideNamed(node.name), '⇧ ⌘ H', h(solo ? SoloIcon : node.hidden ? EyeOffIcon : EyeIcon, { size: 'sm' }), (event) =>
      latest.current.onEye?.(event.altKey),
    ),
  );

  const row = h(
    'div',
    {
      ...rest,
      ref: joinRefs<HTMLDivElement | null>(self, ref),
      role: 'treeitem',
      className: cx('pu-layerrow', className),
      style: { ...style, '--pu-layerrow-depth': depth } as CSSProperties,
      'aria-level': level,
      'aria-setsize': setSize,
      'aria-posinset': posInSet,
      'aria-selected': selected,
      'aria-expanded': hasChildren ? open : undefined,
      'aria-label': `${node.name}, ${words.kindLayer(kind.name)}`,
      'aria-describedby': said ? describedId : undefined,
      tabIndex: focused ? 0 : -1,
      'data-id': node.id,
      'data-layer-kind': node.kind,
      'data-pu-kind-hue': String(kind.hue),
      'data-depth': depth,
      'data-chosen': selected || undefined,
      'data-holds': holdsSelected && !selected ? '' : undefined,
      'data-hidden': node.hidden || undefined,
      'data-locked': node.locked || undefined,
      'data-hidden-by-group': (hiddenByGroup && !node.hidden) || undefined,
      'data-locked-by-group': (lockedByGroup && !node.locked) || undefined,
      'data-away': m.away || undefined,
      'data-lifted': lifted || undefined,
      'data-into': dropInto || undefined,
      'data-dimmed': dimmed || undefined,
      'data-solo': solo || undefined,
      'data-renaming': renaming || undefined,
      ...owned.attributes,
      onPointerDown: hold.handlers.onPointerDown,
      onPointerMove: hold.handlers.onPointerMove,
      onPointerUp: hold.handlers.onPointerUp,
      onPointerCancel: hold.handlers.onPointerCancel,
      onPointerLeave: hold.handlers.onPointerLeave,
      onContextMenu: (event: ReactMouseEvent<HTMLDivElement>) => {
        // Text being typed in its name is the field's.
        if (event.defaultPrevented || (event.target as Element).closest('input')) return;
        hold.handlers.onContextMenu(event);
      },
      onKeyDown: (event: ReactKeyboardEvent<HTMLDivElement>) => {
        onKeyDown?.(event);
        if (!event.defaultPrevented) owned.handlers.onKeyDown(event);
      },
    },
    h(
      'span',
      {
        key: 'twist',
        className: 'pu-layerrow__twist',
        'aria-hidden': true,
        'data-open': (hasChildren && open) || undefined,
        onClick: hasChildren
          ? (event: ReactMouseEvent) => {
              event.stopPropagation();
              latest.current.onToggle?.(event.altKey);
            }
          : undefined,
        onDoubleClick: (event: ReactMouseEvent) => event.stopPropagation(),
      },
      hasChildren ? h(ChevronRightIcon, { size: 'sm', className: 'pu-layerrow__chevron' }) : null,
    ),
    h('span', { key: 'kind', className: 'pu-layerrow__kind', 'aria-hidden': true }, drawIcon(kind.icon)),
    name,
    marks,
    acts,
    said ? h('span', { key: 'said', id: describedId, hidden: true }, said) : null,
  );
  // Its own menu (outside a provider) stands beside the row, so the menu's events never pass through the row or the tree.
  return h(Fragment, null, row, owned.menu);
}
