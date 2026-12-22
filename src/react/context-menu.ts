'use client';
// The context menu and its registry. A consumer writes its commands and menus once (defineMenus), with rules that say
// which menu a thing gets; one provider near the root hears every right click, ⇧ F10, the Menu key and a long press
// inside its scope, works out the menu of what was under it (a part's own lines, else a thing's, else its surface's,
// else the window's; text being typed gets the field's first), and draws it with Menu. Never the browser's.
//
// The registry is data and functions only: it holds no state and draws nothing. POP UI ships no commands but the four
// a field needs (cut, copy, paste, select all).
//
// A part with lines of its own joins through useOwnMenu: inside a provider its lines are the own tier, and the
// registry's `extend` lines for its kind follow them; outside one, the part draws its own Menu, as the parts of 0.1 do.
import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type JSX,
  type ReactNode,
  type RefObject,
} from 'react';
import { announce } from './announce.ts';
import { useFrameMessages, type FrameMessages } from './frame-messages.ts';
import { forgetAnswer, isDragging, swallowNextClick, wasAnswered } from './hold.ts';
import { keyTiles, useKeyPlatform } from './key-hint.ts';
import { Menu, type MenuEntry, type MenuItem } from './menu.ts';
import { useMessages } from './messages-provider.ts';
import { controlAt, MenuHostContext, onWords, typedFieldAt, type HostEntry, type MenuHost, type MenuHow } from './menu-host.ts';
import { isRtl } from './float.ts';
import { drawIcon, type IconLike } from './parts.ts';
import { isMenuKey, nameOf } from './part-menu.ts';
export { useOwnMenu, type OwnMenu, type OwnMenuOptions } from './part-menu.ts';

/** What a right click, ⇧ F10 or a long press landed on, as the registry read it. */
export type MenuTarget = {
  /** The element the menu is for: the deepest match. */
  element: Element;
  menu: string;
  /** own: a part's own lines; thing: a rule or data-menu; surface; window; field: text being typed. */
  tier: 'own' | 'thing' | 'surface' | 'window' | 'field';
  /** The thing's name, for the caption and the commands. */
  name: string;
  /** How many things it stands for (3 layers chosen). */
  count: number;
  at: { x: number; y: number };
  how: 'pointer' | 'keyboard' | 'touch';
};

export type Command = {
  /** A verb, sentence case: "Duplicate"; or worked out per target: "Delete 3 layers". */
  label: string | ((target: MenuTarget) => string);
  /** As the key table writes it: "⌘ D". Shown only where the key works. */
  keys?: string;
  icon?: IconLike;
  danger?: boolean;
  /** A dialog or a sheet follows: the label ends with an ellipsis. */
  more?: boolean;
  run(target: MenuTarget): void;
  /** false, or the reason, to show the line off for this target. */
  enabled?(target: MenuTarget): boolean | string;
  checked?(target: MenuTarget): boolean;
};

/** A command's id, a separator, a group's label, or a submenu (one level). */
export type MenuLine = string | { group: string } | { sub: string; label: string; icon?: IconLike };

export type MenuRule = {
  /** A CSS selector; the deepest element matching any rule wins, then the earlier rule. */
  match: string;
  menu: string;
  /** Where the name is read: '' its own text, '@attr' an attribute, a selector inside it, or a function. */
  name?: string | ((element: Element) => string);
  count?(element: Element): number;
  when?(element: Element): boolean;
};

export type MenuDefinition = {
  commands: Readonly<Record<string, Command>>;
  menus: Readonly<Record<string, readonly MenuLine[]>>;
  rules?: readonly MenuRule[];
  /** Matched when no rule is: a panel, a list, the picture's ground. */
  surfaces?: readonly MenuRule[];
  /** The menu where nothing else matches. Required: a right click always opens something. */
  window: string;
  /** The menu of text being typed. Default: Cut, Copy, Paste, Select all. */
  field?: string;
  /** Lines added after a part's own menu, by its kind: { value: ['lock-value'] }. */
  extend?: Readonly<Record<string, readonly MenuLine[]>>;
  /** What each menu's thing is called, for the caption ("Layer · Title") and the menu's name ("Layer menu"). */
  nouns?: Readonly<Record<string, string>>;
};

export type MenuRegistry = {
  /** The menu of an element, by the registry alone (a part's own lines are the provider's). */
  resolve(element: Element): Omit<MenuTarget, 'at' | 'how'>;
  /** The lines of a target's menu, worked out for it. */
  lines(target: MenuTarget): readonly MenuEntry[];
  /** The lines `extend` adds after a part's own, for its kind, worked out for the target. */
  extended(kind: string, target: MenuTarget): readonly MenuEntry[];
  /** What a menu's thing is called, if the definition says. */
  noun(menu: string): string | undefined;
  readonly commands: ReadonlyMap<string, Command>;
};

/** At most this many commands on one sheet. */
const MOST = 12;
/** The menu of text being typed when the registry names none. */
const FIELD_MENU: readonly MenuLine[] = ['field.cut', 'field.copy', 'field.paste', '-', 'field.select-all'];
/** The id of the built-in field menu (a definition may not use it). */
const FIELD_ID = 'pu-field';

// ------------------------------------------------------------------------------------------------- the field

export { typedFieldAt };

/** ⇧ F10 or the Menu key: where the menu stands at the element, 16 px in from its start and 4 px above its foot. */
function keyboardPoint(element: Element): { x: number; y: number } {
  const box = element.getBoundingClientRect();
  const x = isRtl(element) ? box.right - 16 : box.left + 16;
  return { x: Math.round(x), y: Math.round(Math.max(box.top, box.bottom - 4)) };
}

type Typed = HTMLInputElement | HTMLTextAreaElement;
const isTyped = (el: Element): el is Typed => el.localName === 'input' || el.localName === 'textarea';

/** The text chosen in a field (or the page's selection inside an editable element). */
function chosenText(field: HTMLElement): string {
  if (isTyped(field)) {
    try {
      return field.value.slice(field.selectionStart ?? 0, field.selectionEnd ?? 0);
    } catch {
      // A number field has no selection to read.
      return '';
    }
  }
  return field.ownerDocument.getSelection()?.toString() ?? '';
}

/** Puts `text` in place of what is chosen in a field, and tells the page (and React) the field changed. */
function replaceChosen(field: HTMLElement, text: string): void {
  if (field.closest('[inert]') || (isTyped(field) && (field.readOnly || field.disabled))) return;
  if (isTyped(field)) {
    try {
      field.setRangeText(text, field.selectionStart ?? field.value.length, field.selectionEnd ?? field.value.length, 'end');
    } catch {
      // A number field: no range to set; the whole value is replaced.
      field.value = text;
    }
  } else {
    const selection = field.ownerDocument.getSelection();
    const range = selection && selection.rangeCount ? selection.getRangeAt(0) : null;
    if (!range || !field.contains(range.commonAncestorContainer)) return;
    range.deleteContents();
    const node = field.ownerDocument.createTextNode(text);
    range.insertNode(node);
    range.setStartAfter(node);
    range.collapse(true);
    selection?.removeAllRanges();
    selection?.addRange(range);
  }
  field.dispatchEvent(new (field.ownerDocument.defaultView!.Event)('input', { bubbles: true }));
}

function clipboardOf(element: Element): Clipboard | undefined {
  return element.ownerDocument.defaultView?.navigator?.clipboard;
}

function fieldElement(target: MenuTarget): HTMLElement | null {
  return typedFieldAt(target.element);
}

/** Always defined, usable in any menu: field.cut, field.copy, field.paste, field.select-all. */
export const FIELD_COMMANDS: Readonly<Record<string, Command>> = {
  'field.cut': {
    label: 'Cut',
    keys: '⌘ X',
    enabled: (t) => {
      const field = fieldElement(t);
      return Boolean(field && chosenText(field) && !(isTyped(field) && (field.readOnly || field.type === 'password')));
    },
    run: (t) => {
      const field = fieldElement(t);
      if (!field) return;
      const text = chosenText(field);
      void clipboardOf(field)?.writeText(text).then(
        () => replaceChosen(field, ''),
        () => undefined,
      );
    },
  },
  'field.copy': {
    label: 'Copy',
    keys: '⌘ C',
    enabled: (t) => {
      const field = fieldElement(t);
      return Boolean(field && chosenText(field) && !(isTyped(field) && field.type === 'password'));
    },
    run: (t) => {
      const field = fieldElement(t);
      if (field) void clipboardOf(field)?.writeText(chosenText(field)).catch(() => undefined);
    },
  },
  'field.paste': {
    label: 'Paste',
    keys: '⌘ V',
    enabled: (t) => {
      const field = fieldElement(t);
      return Boolean(field && !(isTyped(field) && field.readOnly));
    },
    run: (t) => {
      const field = fieldElement(t);
      if (!field) return;
      const refused = (): void => announce(refusedWords.get(field.ownerDocument)?.() ?? 'Paste with the keys', field.ownerDocument);
      const reading = clipboardOf(field)?.readText?.();
      if (!reading) {
        refused();
        return;
      }
      reading.then((text) => replaceChosen(field, text), refused);
    },
  },
  'field.select-all': {
    label: 'Select all',
    keys: '⌘ A',
    run: (t) => {
      const field = fieldElement(t);
      if (!field) return;
      if (isTyped(field)) field.select();
      else field.ownerDocument.getSelection()?.selectAllChildren(field);
    },
  },
};

/** What Paste says when the browser keeps the clipboard, by document: given by the provider from the words in force. */
const refusedWords = new WeakMap<Document, () => string>();

// ---------------------------------------------------------------------------------------------- the registry

const isSeparator = (line: MenuLine): boolean => line === '-';
const isSub = (line: MenuLine): line is { sub: string; label: string; icon?: IconLike } => typeof line === 'object' && 'sub' in line;
const isGroup = (line: MenuLine): line is { group: string } => typeof line === 'object' && 'group' in line;

/** A selector, '@attribute', '' or a function: the name read from an element. */
function nameFrom(element: Element, how: MenuRule['name']): string {
  if (typeof how === 'function') return how(element);
  if (how === undefined) return element.getAttribute('data-menu-name') ?? '';
  if (how === '') return (element.textContent ?? '').trim();
  if (how.startsWith('@')) return element.getAttribute(how.slice(1)) ?? '';
  return (element.querySelector(how)?.textContent ?? '').trim();
}

/** Drops separators that lead, trail or double, and a group label with nothing under it. */
function tidy(entries: MenuEntry[]): MenuEntry[] {
  const out: MenuEntry[] = [];
  for (const entry of entries) {
    const last = out[out.length - 1];
    const sep = 'type' in entry && entry.type === 'separator';
    if (sep && (!last || ('type' in last && last.type === 'separator'))) continue;
    if (sep && last && 'type' in last && last.type === 'label') out.pop();
    out.push(entry);
  }
  while (out.length) {
    const last = out[out.length - 1]!;
    if ('type' in last) out.pop();
    else break;
  }
  return out;
}

/**
 * The registry: its commands, menus, rules and surfaces checked once. Throws when a menu names an unknown command, a
 * sub names no menu, a submenu holds a submenu, a sheet holds more than twelve commands, or two lines of one sheet
 * share a label or keys. Keys shared by commands of different menus are allowed.
 */
export function defineMenus(definition: MenuDefinition): MenuRegistry {
  const commands = new Map<string, Command>(Object.entries(FIELD_COMMANDS));
  for (const [id, command] of Object.entries(definition.commands)) commands.set(id, command);
  const menus = new Map<string, readonly MenuLine[]>(Object.entries(definition.menus));
  if (menus.has(FIELD_ID)) throw new Error(`POP UI: defineMenus: "${FIELD_ID}" is the built-in field menu's name.`);
  menus.set(FIELD_ID, FIELD_MENU);

  const subs = new Set<string>();
  for (const lines of menus.values()) for (const line of lines) if (isSub(line)) subs.add(line.sub);

  const check = (id: string, lines: readonly MenuLine[], asSub: boolean): void => {
    let count = 0;
    const labels = new Map<string, string>();
    const keys = new Map<string, string>();
    const seen = (map: Map<string, string>, value: string | undefined, what: string, line: string): void => {
      if (!value) return;
      const had = map.get(value);
      if (had !== undefined) throw new Error(`POP UI: defineMenus: menu "${id}" has two lines with the ${what} "${value}" (${had} and ${line}).`);
      map.set(value, line);
    };
    for (const line of lines) {
      if (isSeparator(line) || isGroup(line)) continue;
      if (isSub(line)) {
        if (asSub) throw new Error(`POP UI: defineMenus: menu "${id}" is a submenu and holds a submenu ("${line.sub}"): one level only.`);
        if (!menus.has(line.sub)) throw new Error(`POP UI: defineMenus: menu "${id}" opens a submenu "${line.sub}" that is not defined.`);
        seen(labels, line.label, 'label', line.sub);
        continue;
      }
      const command = commands.get(line);
      if (!command) throw new Error(`POP UI: defineMenus: menu "${id}" names a command "${line}" that is not defined.`);
      count += 1;
      if (typeof command.label === 'string') seen(labels, command.label, 'label', line);
      seen(keys, command.keys, 'keys', line);
    }
    if (count > MOST) throw new Error(`POP UI: defineMenus: menu "${id}" holds ${count} commands; at most ${MOST} on one sheet.`);
  };
  for (const [id, lines] of menus) check(id, lines, subs.has(id));
  for (const [kind, lines] of Object.entries(definition.extend ?? {})) check(`extend.${kind}`, lines, false);
  if (!menus.has(definition.window)) throw new Error(`POP UI: defineMenus: the window's menu "${definition.window}" is not defined.`);
  if (definition.field !== undefined && !menus.has(definition.field)) throw new Error(`POP UI: defineMenus: the field's menu "${definition.field}" is not defined.`);
  for (const rule of [...(definition.rules ?? []), ...(definition.surfaces ?? [])])
    if (!menus.has(rule.menu)) throw new Error(`POP UI: defineMenus: a rule for "${rule.match}" names a menu "${rule.menu}" that is not defined.`);

  const entriesOf = (lines: readonly MenuLine[], target: MenuTarget, prefix: string): MenuEntry[] => {
    const out: MenuEntry[] = [];
    for (const line of lines) {
      if (isSeparator(line)) out.push({ type: 'separator' });
      else if (isGroup(line)) out.push({ type: 'label', label: line.group });
      else if (isSub(line)) {
        const items = tidy(entriesOf(menus.get(line.sub) ?? [], target, `${prefix}${line.sub}/`));
        const sub: MenuItem = { id: `${prefix}${line.sub}`, label: line.label, items };
        if (line.icon !== undefined) sub.icon = drawIcon(line.icon);
        out.push(sub);
      } else {
        const command = commands.get(line);
        if (!command) continue;
        let label = typeof command.label === 'function' ? command.label(target) : command.label;
        if (command.more && !label.endsWith('…')) label += '…';
        const on = command.enabled ? command.enabled(target) : true;
        const item: MenuItem = { id: line, label, onSelect: () => command.run(target) };
        if (command.keys) item.keys = command.keys;
        if (command.icon !== undefined) item.icon = drawIcon(command.icon);
        if (command.danger) item.danger = true;
        if (on !== true) item.disabled = typeof on === 'string' ? on : true;
        if (command.checked) item.checked = command.checked(target);
        out.push(item);
      }
    }
    return out;
  };

  /** The deepest element from `from` up that one of `rules` matches (the earlier rule on a tie), or data-menu. */
  const deepest = (from: Element, rules: readonly MenuRule[], withAttribute: boolean): { element: Element; menu: string; rule?: MenuRule } | null => {
    for (let el: Element | null = from; el; el = el.parentElement) {
      const named = withAttribute ? el.getAttribute('data-menu') : null;
      if (named && menus.has(named)) return { element: el, menu: named };
      for (const rule of rules) {
        try {
          if (el.matches(rule.match) && (!rule.when || rule.when(el))) return { element: el, menu: rule.menu, rule };
        } catch {
          // A selector this browser cannot read matches nothing.
        }
      }
    }
    return null;
  };

  return {
    commands,
    noun: (menu) => definition.nouns?.[menu],
    resolve(element) {
      const field = typedFieldAt(element);
      if (field) return { element: field, menu: definition.field ?? FIELD_ID, tier: 'field', name: '', count: 1 };
      const thing = deepest(element, definition.rules ?? [], true);
      if (thing) {
        return {
          element: thing.element,
          menu: thing.menu,
          tier: 'thing',
          name: nameFrom(thing.element, thing.rule?.name),
          count: thing.rule?.count?.(thing.element) ?? 1,
        };
      }
      const surface = deepest(element, definition.surfaces ?? [], false);
      if (surface) return { element: surface.element, menu: surface.menu, tier: 'surface', name: nameFrom(surface.element, surface.rule?.name), count: 1 };
      const root = element.ownerDocument.documentElement;
      return { element: root, menu: definition.window, tier: 'window', name: '', count: 1 };
    },
    lines(target) {
      const own = entriesOf(menus.get(target.menu) ?? [], target, '');
      if (target.tier === 'field') {
        // Then the field's own lines: the menu its data-menu names, or what extend gives a field.
        const named = target.element.getAttribute('data-menu');
        const more = named && menus.has(named) ? menus.get(named)! : (definition.extend?.field ?? []);
        if (more.length) return tidy([...own, { type: 'separator' }, ...entriesOf(more, target, '')]);
      }
      return tidy(own);
    },
    extended(kind, target) {
      return tidy(entriesOf(definition.extend?.[kind] ?? [], target, ''));
    },
  };
}

// ---------------------------------------------------------------------------------------------- the provider

type Opened = { key: number; target: MenuTarget; lines: readonly MenuEntry[]; label: string; from: Element };

type Provider = MenuHost & {
  registry: MenuRegistry;
  close(): void;
};

const ProviderContext = createContext<Provider | null>(null);

/** A contextmenu this soon after the keyboard opened a menu, or after a hold did, is the same request. */
const SWALLOW_MS = 400;
const HOLD_MS = 450;
const HOLD_SLOP = 8;
/** The scrim of an open sheet (a sheet of lines, a modal sheet). */
const SCRIM = '.pu-sheet__scrim';

export type ContextMenuProviderProps = {
  registry: MenuRegistry;
  /** Before the lines are worked out: make the thing the selection unless it is already in it. */
  beforeOpen?(target: MenuTarget): void;
  /** Where the provider answers; outside it the right click is left alone. Default: the whole document. */
  scope?: RefObject<HTMLElement | null>;
  /** The application's name: the window's menu is called after it ("Spring launch menu"). Default: the frame's word. */
  label?: string;
  children: ReactNode;
};

/** The registry's menus, opened by a right click, ⇧ F10, the Menu key or a long press anywhere inside the scope. */
export function ContextMenuProvider(props: ContextMenuProviderProps): JSX.Element {
  const { registry, scope, children } = props;
  const words = useFrameMessages();
  const menuWords = useMessages();
  const platform = useKeyPlatform();
  const [opened, setOpened] = useState<Opened | null>(null);
  const own = useRef(new Map<Element, HostEntry>()).current;
  const latest = useRef({ props, words, menuWords });
  latest.current = { props, words, menuWords };
  const count = useRef(0);
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const doc = scope?.current?.ownerDocument ?? document;
    refusedWords.set(doc, () => latest.current.words.pasteByKeys(keyTiles('⌘ V', platform).join(' ')));
    return () => {
      refusedWords.delete(doc);
    };
  }, [scope, platform]);

  const resolve = useCallback(
    (element: Element, how: MenuHow): Omit<MenuTarget, 'at' | 'how'> | null => {
      const field = typedFieldAt(element);
      let found = registry.resolve(element);
      if (field) return found;
      // A part's own lines win over a thing at its depth or above it; a thing inside the part wins. A part that does
      // not take this press (a panel off its ground under a finger) is passed over for what is round it, whether it
      // has lines of its own or names its kind (data-menu): one rule either way.
      // A finger's hold that the part does not take (on a control inside a panel, off its ground) opens nothing: a hold
      // belongs to the control or to the ground it stands on, never to what is round them.
      // Walked from the pressed element out, so that a part inside it (a value in a panel that names its kind) is met
      // before what is round it.
      for (let at: Element | null = element; at; at = at.parentElement) {
        const entry = own.get(at);
        if (at === found.element && found.tier === 'thing' && entry?.named && entry.accepts && !entry.accepts(element, how)) {
          if (how === 'touch') return null;
          const above = at.parentElement;
          if (!above) break;
          found = registry.resolve(above);
          continue;
        }
        if (!entry || entry.named) continue;
        const inside = found.tier === 'thing' && found.element !== at && at.contains(found.element);
        if (entry.accepts && !entry.accepts(element, how)) {
          if (inside) return found;
          if (how === 'touch') return null;
          continue;
        }
        if (inside) return found;
        return { element: at, menu: entry.kind ?? '', tier: 'own', name: entry.name(), count: 1 };
      }
      // A finger's hold on a control, or on words, that nothing of its own answers (no part's lines, no rule, no
      // data-menu) opens nothing, whatever surface or window stands round it: a control is pressed, words are the
      // system's to select. Only bare ground is held for the menu of where it stands. A right click is not this rule's.
      if (how === 'touch' && (found.tier === 'surface' || found.tier === 'window') && (controlAt(element) || onWords(element))) return null;
      return found;
    },
    [registry, own],
  );

  const open = useCallback(
    (element: Element, at?: { x: number; y: number }, how: MenuTarget['how'] = at ? 'pointer' : 'keyboard', placeOn?: Element) => {
      const found = resolve(element, how);
      if (!found) return;
      const place = at ?? keyboardPoint(placeOn ?? element);
      let target: MenuTarget = { ...found, at: place, how };
      const { props: now, words: w, menuWords: mw } = latest.current;
      // The part first (a hold ends the scrub under it), then the consumer (the thing becomes the selection).
      // A part that only names its kind (menu={false}) is heard too, whether its own menu answers or, where the
      // registry has none of that name, the menu of what is round it; not when a thing inside it does.
      if (target.tier === 'own') own.get(target.element)?.before?.(how);
      else if (target.tier !== 'field') {
        for (let at: Element | null = element; at; at = at === target.element ? null : at.parentElement) {
          const part = own.get(at);
          if (!part?.named || part.accepts?.(element, how) === false) continue;
          part.before?.(how);
          break;
        }
      }
      if (now.beforeOpen) {
        now.beforeOpen(target);
        // What it chose (the thing made the selection) is read again: its name and how many it stands for now.
        const again = resolve(element, how);
        if (again) target = { ...again, at: place, how };
      }
      let lines: readonly MenuEntry[];
      let from: Element = target.element;
      if (target.tier === 'own') {
        const entry = own.get(target.element);
        const mine = entry ? entry.lines() : [];
        const more = entry?.kind ? registry.extended(entry.kind, target) : [];
        lines = more.length ? [...mine, { type: 'separator' }, ...more] : mine;
        from = entry?.from?.() ?? target.element;
      } else {
        lines = relabel(registry.lines(target), fieldWords(w));
        // A value's own number being typed in: the field's lines, then the value's, so typing loses none of them. The
        // value's lines run on the value, as they do when it is right-clicked at rest: the same target but for where
        // and how the menu was asked for (the field's lines alone run on the field).
        let at: Element | null = target.tier === 'field' ? target.element : null;
        while (at && !own.get(at)?.fields) at = at.parentElement;
        const entry = at ? own.get(at) : undefined;
        if (at && entry && !entry.named) {
          const part: MenuTarget = { element: at, menu: entry.kind ?? '', tier: 'own', name: entry.name(), count: 1, at: target.at, how: target.how };
          const more = entry.kind ? registry.extended(entry.kind, part) : [];
          lines = [...lines, { type: 'separator' }, ...entry.lines(), ...(more.length ? [{ type: 'separator' } as const, ...more] : [])];
        } else if (at && entry) {
          // With no lines of its own (menu={false}) it names its kind, and the registry's menu of that name follows, as
          // a right click on it at rest opens it: its caption, then its lines, for the very thing that click reads.
          const thing = registry.resolve(at);
          if (thing.element === at && thing.tier === 'thing') {
            const part: MenuTarget = { ...thing, at: target.at, how: target.how };
            const noun = registry.noun(part.menu);
            const caption = part.name ? (noun ? w.caption(noun, part.name) : part.name) : '';
            const more = registry.lines(part);
            if (more.length) lines = [...lines, { type: 'separator' }, ...(caption ? [{ type: 'label', label: caption } as const] : []), ...more];
          }
        }
      }
      const noun = registry.noun(target.menu);
      const caption = target.name ? (noun ? w.caption(noun, target.name) : target.name) : '';
      if (caption && target.tier !== 'own') lines = [{ type: 'label', label: caption }, ...lines];
      // Its name is made of words, never of a menu's id: its noun, else what the tier is (text being typed, the
      // application), else the thing's own name or the name of where it stands.
      const word =
        noun ??
        (target.tier === 'field' ? w.text : target.tier === 'window' ? (now.label ?? w.editor) : target.name || nameOf(target.element) || now.label || w.editor);
      const label = [mw.menuOf(word), noun && target.name ? target.name : ''].filter(Boolean).join(', ');
      count.current += 1;
      setOpened({ key: count.current, target, lines, label, from });
    },
    [resolve, registry, own],
  );
  const close = useCallback(() => setOpened(null), []);

  // One contextmenu, one keydown and one pointerdown listener, on the scope or the window, in the capture phase, for
  // as long as the provider is mounted; a press's move and lift are heard only while a finger is held.
  useEffect(() => {
    const home = scope?.current ?? (typeof window === 'undefined' ? null : window);
    if (!home) return;
    const view = 'document' in home ? (home as Window) : (home as HTMLElement).ownerDocument.defaultView;
    if (!view) return;
    let keyedAt = Number.NEGATIVE_INFINITY;
    let heldAt = Number.NEGATIVE_INFINITY;
    const now = (): number => view.performance?.now?.() ?? Date.now();
    const walks = new Set<() => void>();

    // Heard on the way in, so a part that stops the event on its way out cannot hide it from the provider; answered
    // at the end of its walk (where a part stopped it, or at the window), after the parts: a part that answered it
    // itself (its own menu, a line of an open menu run by a right click) has prevented its default, and is left alone.
    const onContextMenu = (event: Event): void => {
      const mouse = event as MouseEvent;
      if (now() - keyedAt < SWALLOW_MS || now() - heldAt < SWALLOW_MS * 2) {
        event.preventDefault();
        return;
      }
      const target = event.target as Element | null;
      if (!target || typeof target.closest !== 'function') return;
      // A finger's or a pen's long press in a text field is the system's (its loupe, its selection and its bar).
      const kind = (mouse as MouseEvent & { pointerType?: string }).pointerType;
      const how = kind === 'touch' || kind === 'pen' ? 'touch' : 'pointer';
      if (how === 'touch' && typedFieldAt(target)) return;
      // An open sheet's scrim stands for nothing: a press there closes the sheet, and opens no menu of what is under it.
      if (target.closest(SCRIM)) {
        event.preventDefault();
        return;
      }
      // A right click stopped at once (stopImmediatePropagation) before ours on its element is not heard: the browser's
      // own menu has opened by then and nothing can prevent it, so it is left to the browser (two menus would show).
      afterWalk(event, walks, false, () => {
        if (mouse.defaultPrevented) return;
        // A finger's that nothing answers (on a control, on words) is the system's: not prevented.
        if (how === 'touch' && !resolve(target, 'touch')) return;
        event.preventDefault();
        open(target, { x: mouse.clientX, y: mouse.clientY }, how);
      });
    };
    const onKeyDown = (event: Event): void => {
      const key = event as KeyboardEvent;
      if (!isMenuKey(key)) return;
      const at = (key.target as Element | null) ?? view.document.activeElement;
      if (!at || typeof at.closest !== 'function' || at.closest('[data-pu-menu]')) return;
      afterWalk(event, walks, true, () => {
        if (key.defaultPrevented) return;
        event.preventDefault();
        keyedAt = now();
        open(at, undefined, 'keyboard');
      });
    };

    // The long press: a finger or a pen held still. A part that answered the hold itself is left alone, and so is a
    // text field (the system's own long press, its loupe and its bar, is kept there).
    let held: { id: number; x: number; y: number; timer: ReturnType<typeof setTimeout>; stop(): void } | null = null;
    const release = (): void => {
      if (!held) return;
      clearTimeout(held.timer);
      held.stop();
      forgetAnswer(held.id);
      held = null;
    };
    const onPointerDown = (event: Event): void => {
      const down = event as PointerEvent;
      release();
      // A new press of this pointer: a hold some part answered before (a pen's id comes again) is forgotten.
      forgetAnswer(down.pointerId);
      // A press is a new request: a right click that follows it is the pointer's, not the keyboard's or the hold's.
      if (down.pointerType === 'mouse') {
        keyedAt = Number.NEGATIVE_INFINITY;
        heldAt = Number.NEGATIVE_INFINITY;
      }
      if ((down.pointerType !== 'touch' && down.pointerType !== 'pen') || down.button !== 0) return;
      const target = down.target as Element | null;
      if (!target || typeof target.closest !== 'function' || typedFieldAt(target) || target.closest('[data-pu-menu]') || target.closest(SCRIM)) return;
      // Timed from the end of the press's walk, after any part's own long press (which, answering first, is left
      // alone), even when a part stopped the press on its way out.
      afterWalk(event, walks, true, () => hold(down, target));
    };
    const hold = (down: PointerEvent, target: Element): void => {
      release();
      const move = (e: PointerEvent): void => {
        if (held && e.pointerId === held.id && Math.hypot(e.clientX - held.x, e.clientY - held.y) > HOLD_SLOP) release();
      };
      const up = (e: PointerEvent): void => {
        if (held && e.pointerId === held.id) release();
        else if (e.type === 'pointercancel') forgetAnswer(e.pointerId);
      };
      view.addEventListener('pointermove', move, true);
      view.addEventListener('pointerup', up, true);
      view.addEventListener('pointercancel', up, true);
      const id = down.pointerId;
      held = {
        id,
        x: down.clientX,
        y: down.clientY,
        timer: setTimeout(() => {
          const h = held;
          if (!h || wasAnswered(id) || isDragging(id) || !resolve(target, 'touch')) {
            release();
            return;
          }
          // The lift that follows is not a press, and the contextmenu a phone sends after the hold is the same one.
          heldAt = now();
          swallowNextClick(view, id);
          view.navigator?.vibrate?.(10);
          h.stop();
          held = null;
          open(target, { x: h.x, y: h.y }, 'touch');
        }, HOLD_MS),
        stop: () => {
          view.removeEventListener('pointermove', move, true);
          view.removeEventListener('pointerup', up, true);
          view.removeEventListener('pointercancel', up, true);
        },
      };
    };

    home.addEventListener('contextmenu', onContextMenu, true);
    home.addEventListener('keydown', onKeyDown, true);
    home.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      release();
      for (const stop of walks) stop();
      home.removeEventListener('contextmenu', onContextMenu, true);
      home.removeEventListener('keydown', onKeyDown, true);
      home.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [scope, open]);

  // The host never changes while the provider lives (a part joined to it does not draw again when any menu opens):
  // what is showing is read when asked, and heard by the one part it concerns.
  const showing = useRef<Element | null>(null);
  const watchers = useRef(new Set<() => void>()).current;
  useEffect(() => {
    showing.current = opened?.target.element ?? null;
    for (const watcher of [...watchers]) watcher();
  }, [opened, watchers]);
  const value = useMemo<Provider>(
    () => ({
      registry,
      own,
      open,
      close,
      get showing() {
        return showing.current;
      },
      subscribe: (listener: () => void) => {
        watchers.add(listener);
        return () => void watchers.delete(listener);
      },
    }),
    [registry, own, open, close, watchers],
  );

  const menu = opened
    ? createElement(Menu, {
        key: opened.key,
        items: opened.lines,
        label: opened.label,
        open: true,
        anchor: { x: opened.target.at.x, y: opened.target.at.y, from: opened.from },
        openedBy: opened.target.how === 'touch' ? 'hold' : opened.target.how,
        onOpenChange: (next: boolean) => {
          if (!next) setOpened((now) => (now?.key === opened.key ? null : now));
        },
      })
    : null;
  return createElement(MenuHostContext.Provider, { value }, createElement(ProviderContext.Provider, { value }, children, menu));
}

/**
 * Calls `then` once the event has finished its walk through the page: at the element where a listener stopped it
 * (after that listener: a stop does not silence the other listeners of the same element), or as it leaves the window.
 * Heard by a listener for each phase on every element of its path, all taken off as soon as it is heard. An event
 * stopped before ours on its element (stopImmediatePropagation) is not heard: `late` then calls `then` a task later,
 * when it can no longer be prevented (so only where nothing of the browser's follows: a press, the menu keys).
 */
function afterWalk(event: Event, walks: Set<() => void>, late: boolean, then: () => void): void {
  const path = event.composedPath();
  const top = path[path.length - 1];
  if (!top) {
    then();
    return;
  }
  const stop = (): void => {
    walks.delete(stop);
    clearTimeout(timer);
    for (const node of path) {
      node.removeEventListener(event.type, hear, true);
      node.removeEventListener(event.type, hear);
    }
  };
  const hear = (heard: Event): void => {
    if (heard !== event) return;
    // 1 is the capture phase: at the top, the walk ends only on the way out.
    if (!heard.cancelBubble && !(heard.currentTarget === top && heard.eventPhase !== 1)) return;
    stop();
    then();
  };
  for (const node of path) {
    node.addEventListener(event.type, hear, true);
    node.addEventListener(event.type, hear);
  }
  const timer = setTimeout(() => {
    stop();
    if (late) then();
  }, 0);
  walks.add(stop);
}

/** Opens and closes the provider's menu from code; `registry` is null outside a provider. */
export function useContextMenu(): { open(element: Element, at?: { x: number; y: number }): void; close(): void; registry: MenuRegistry | null } {
  const provider = useContext(ProviderContext);
  return useMemo(
    () => ({
      open: (element: Element, at?: { x: number; y: number }) => provider?.open(element, at, at ? 'pointer' : 'keyboard'),
      close: () => provider?.close(),
      registry: provider?.registry ?? null,
    }),
    [provider],
  );
}

/** Whether a provider is above: a part that would answer a press itself defers to it. */
export function useMenuProvider(): boolean {
  return useContext(ProviderContext) !== null;
}

/** The field's four lines in the words in force. */
function fieldWords(words: FrameMessages): Readonly<Record<string, string>> {
  return { 'field.cut': words.cut, 'field.copy': words.copy, 'field.paste': words.paste, 'field.select-all': words.selectAll };
}

/** Lines whose id has words of its own (the field's) take them. */
function relabel(lines: readonly MenuEntry[], words: Readonly<Record<string, string>>): readonly MenuEntry[] {
  return lines.map((entry) => ('type' in entry || !(entry.id in words) ? entry : { ...entry, label: words[entry.id]! }));
}
