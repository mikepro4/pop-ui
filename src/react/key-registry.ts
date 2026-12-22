// Every key bound in a page, by its document: who hears a press, and in what order. No React here: a hook puts what it binds on
// the list and takes it off again, and a press draws nothing.
//
// A press is heard once, after the page: a part under it that answered it has called preventDefault. What is left goes
//   1. to nobody, when it is no key: an input method's, AltGr's, or the repeat of a press that nobody here took;
//   2. to what has the keyboard, when that keeps it (key-owners.ts), and to the layer on top (heardIn in layers.ts);
//   3. to the panel that has the keyboard, the innermost first. With the keyboard on the page itself, or on what the last press
//      gave it to round the panel, to the panel that was pressed last;
//   4. to the window.
// In one place the one drawn last is asked first. The first that takes the press ends it; one that says false passes it on.
//
// What is bound is found by the names of the press (match-keys.ts) in one table, so a page with hundreds of keys looks a
// press up as a page with one does. The document has one listener of each kind, however many are bound, and none at rest.
import type { RefObject } from 'react';
import { controlKeeps, textAt, textKeeps } from './key-owners.ts';
import { heardIn, standsIn } from './layers.ts';
import { isKept, isLetter, namesAsked, namesOf, platformOf, type Platform } from './match-keys.ts';
import { controlAt } from './menu-host.ts';
import { hushedSince, isHushed, nextTurn } from './quiet-keys.ts';
import type { KeyBinding } from './use-keys.ts';

/** One spelling of a binding. */
export type Spelling = {
  /** Its binding's place in the list. */
  at: number;
  keys: string;
  /** The spelling off a Mac, where it has one of its own. */
  other?: string | undefined;
  command?: string | undefined;
};

/** What one useKeys binds. */
export type Group = {
  /** Which was drawn first: in one place the last is asked first. */
  readonly turn: number;
  /** Its bindings as they were drawn last. */
  list(): readonly KeyBinding[];
  /** The panel its keys answer in; undefined at the window. */
  place: RefObject<HTMLElement | null> | undefined;
  capture: boolean;
  /** Whether a letter, a figure or a sign answers without ⌘ or ⌃. */
  letters: boolean;
  spellings: readonly Spelling[];
};

/** A spelling on the list, by one of the names it has on this system. */
export type Bound = Spelling & { group: Group; name: string };

/** A key that is down and was taken: its repeats are its binding's, and so is the moment it comes up. */
type Hold = { bound: Bound; binding: KeyBinding; meta: boolean; over: boolean };

type Ears = {
  doc: Document;
  platform: Platform;
  groups: Map<Group, readonly Bound[]>;
  names: Map<string, readonly Bound[]>;
  /** By the key's place, or by its name where a browser says no place. */
  down: Map<string, Hold>;
  /** What the last press of a pointer landed in, and when. */
  pressed: { path: readonly Element[]; turn: number };
  /** The keyboard was moved by ⇥ since the last press of a pointer, or there has been no press yet. */
  walked: boolean;
  /** How often the window has lost the keyboard. */
  left: number;
  /** Hears keys on their way down too, while something bound asks for that; and nothing once nothing is bound. */
  tend(): void;
};

/** Written on what stands over an editor and is no place of its own: a press in it does not change where the person was. */
export const NO_PLACE = 'data-pu-no-place';
/** A held key by itself: "⌘ Hold". */
const HELD_ALONE = /^[CASM]+:$/;

const all = new WeakMap<Document, Ears>();

const isOf = (binding: KeyBinding | undefined, { keys, command }: Spelling): boolean => (command === undefined ? [binding?.keys ?? []].flat().includes(keys) : binding?.command === command);
/** The binding of a spelling, as it was drawn last: it may stand elsewhere in the list since. */
function bindingOf(bound: Bound): KeyBinding | undefined {
  const list = bound.group.list();
  return isOf(list[bound.at], bound) ? list[bound.at] : list.find((binding) => isOf(binding, bound));
}

const idOf = (event: KeyboardEvent): string => event.code || String(event.key).toLowerCase();

/** The element an event came from, inside a shadow root too; null for the page itself. */
function sourceOf(event: Event, doc: Document): Element | null {
  const node = (event.composedPath?.()[0] ?? event.target) as Element | null;
  return node?.nodeType === 1 && node !== doc.body && node !== doc.documentElement ? node : null;
}

/** An error in a handler is said where the page's errors are, and the next key is heard. */
function guarded(doc: Document, run: () => void): void {
  try {
    run();
  } catch (error) {
    const view = doc.defaultView;
    if (view?.reportError) view.reportError(error);
    else
      queueMicrotask(() => {
        throw error;
      });
  }
}

/** The end of what a press began, once: the key came up, or will not be heard to. */
function end(ears: Ears, hold: Hold): void {
  if (hold.over) return;
  hold.over = true;
  guarded(ears.doc, () => (bindingOf(hold.bound) ?? hold.binding).release?.());
}

function letGo(ears: Ears, which: (hold: Hold, id: string) => boolean): void {
  for (const [id, hold] of [...ears.down]) {
    if (!which(hold, id)) continue;
    ears.down.delete(id);
    end(ears, hold);
    if (!ears.groups.has(hold.bound.group)) ears.tend();
  }
}

type Found = Bound & { rank: number };

/** Whom a press may reach, in order. Worked out only for a press that something is bound to. */
function whoHears(ears: Ears, event: KeyboardEvent, found: readonly Found[]): readonly Bound[] {
  const { doc, platform, pressed } = ears;
  const at = sourceOf(event, doc);
  // What had the keyboard is gone with this very press (⇥ closes a menu): it has been answered.
  if (at && !at.isConnected) return [];
  const only = heardIn(doc, event.key, at);
  const text = at && textAt(at);
  const kept = text ? textKeeps(text, event, platform) : at !== null && controlKeeps(at, event, ears.walked);
  if (kept === true) return [];
  // A press gives the keyboard to the nearest thing round it that takes it (a sheet, a popover, a <main>): it is still where
  // it was pressed.
  const last = pressed.turn > hushedSince(doc) ? pressed.path : standsIn(doc.documentElement);
  const path = at && !last.includes(at) ? standsIn(at) : last;
  // ⇥ is for going from one thing to the next: what is bound to it at the window holds nobody who goes by it, whatever it
  // brought the keyboard to, and never the keyboard on a control.
  const walks = event.key === 'Tab' && (ears.walked || (at !== null && controlAt(at) !== null));

  const depthOf = (bound: Found): number => {
    if (kept === 'typing' && !bindingOf(bound)?.inFields) return -1;
    if (!bound.group.place) return only || walks || isHushed(doc, bound.keys, bound.command) ? -1 : path.length;
    const panel = bound.group.place.current;
    if (!panel || (only && !only.some((surface) => surface.contains(panel)))) return -1;
    // A panel folded away after it was pressed hears no more.
    return panel.closest('[hidden], [inert]') ? -1 : path.indexOf(panel);
  };
  return found
    .map((bound) => ({ bound, depth: depthOf(bound) }))
    .filter(({ depth }) => depth >= 0)
    .sort((a, b) => a.depth - b.depth || a.bound.rank - b.bound.rank || b.bound.group.turn - a.bound.group.turn || a.bound.at - b.bound.at)
    .map(({ bound }) => bound);
}

function hear(ears: Ears, event: KeyboardEvent, capture: boolean): void {
  if (event.defaultPrevented) return;
  const { doc, down, groups } = ears;
  const platform = platformOf(doc);
  if (platform !== ears.platform) {
    ears.platform = platform;
    for (const group of [...groups.keys()]) index(ears, group);
  }
  /** Whether it took the press. One that failed had begun to. */
  const run = (binding: KeyBinding): boolean => {
    const { key, code, altKey, ctrlKey, metaKey, shiftKey, repeat } = event;
    let took = true;
    guarded(doc, () => (took = binding.run({ key, code, altKey, ctrlKey, metaKey, shiftKey, repeat, target: sourceOf(event, doc) }) !== false));
    if (took) event.preventDefault();
    return took;
  };

  if (event.repeat) {
    const hold = down.get(idOf(event));
    if (hold?.bound.group.capture !== capture) return;
    // The press was taken: its repeats scroll nothing either.
    event.preventDefault();
    const binding = hold.over ? undefined : bindingOf(hold.bound);
    if (binding?.repeat && whoHears(ears, event, [{ ...hold.bound, rank: 0 }]).length) run(binding);
    return;
  }

  const found = namesOf(event, platform).flatMap((name, rank) => (ears.names.get(name) ?? []).filter(({ group }) => group.capture === capture).map((bound): Found => ({ ...bound, rank })));
  if (!found.length) return;
  const asked = new Set<KeyBinding>();
  for (const bound of whoHears(ears, event, found)) {
    const binding = bindingOf(bound);
    // One asked before it may have taken it off the page.
    if (!binding || asked.has(binding) || !groups.has(bound.group)) continue;
    asked.add(binding);
    const { left } = ears;
    if (!run(binding)) continue;
    const hold: Hold = { bound, binding, meta: event.metaKey, over: false };
    down.set(idOf(event), hold);
    // It went away as it ran, or gave the keyboard away (to a frame, to another window).
    if (!groups.has(bound.group) || ears.left !== left) end(ears, hold);
    return;
  }
}

function listen(doc: Document): Ears {
  const view = doc.defaultView;
  let early = false;
  /** What a new press ends: its own last one (under ⌘ a Mac never says that a key came up), and a hold of the Ctrl that
   *  Windows sends just before AltGr. */
  const begin = (event: KeyboardEvent): void => {
    if (!event.repeat) letGo(ears, (hold, id) => id === idOf(event) || (event.key === 'AltGraph' && HELD_ALONE.test(hold.bound.name)));
  };
  /** ⇥ moved the keyboard, unless something bound here took it. */
  const walk = (event: KeyboardEvent): void => {
    if (event.key === 'Tab' && !ears.down.has(idOf(event))) ears.walked = true;
  };
  const down = (event: KeyboardEvent): void => {
    if (!early) begin(event);
    hear(ears, event, false);
    walk(event);
  };
  const first = (event: KeyboardEvent): void => {
    begin(event);
    hear(ears, event, true);
  };
  // Heard on its way down, so that a part that stops it there leaves no key held.
  const up = (event: KeyboardEvent): void => {
    walk(event);
    const bare = event.key === 'Meta' && !event.metaKey;
    letGo(ears, (hold, id) => id === idOf(event) || (bare && hold.meta));
    // Nor of one that was down before ⌘ and came up under it. Down still, it has ended all the same: none is left held.
    if (bare) for (const hold of ears.down.values()) end(ears, hold);
  };
  const press = (event: Event): void => {
    ears.walked = false;
    const at = sourceOf(event, doc);
    if (!at?.closest(`[${NO_PLACE}]`)) ears.pressed = { path: standsIn(at ?? doc.documentElement), turn: nextTurn() };
  };
  // A key let go in another window is not heard to come up.
  const away = (): void => {
    ears.left += 1;
    letGo(ears, () => true);
  };

  const ears: Ears = {
    doc,
    platform: platformOf(doc),
    groups: new Map(),
    names: new Map(),
    down: new Map(),
    pressed: { path: [], turn: 0 },
    walked: true,
    left: 0,
    tend: () => {
      // What is bound, and what took a press whose key is still down: gone or not, its repeats are not the browser's.
      const heard = [...ears.groups.keys(), ...[...ears.down.values()].map((hold) => hold.bound.group)];
      const asked = heard.some((group) => group.capture);
      if (asked && !early) doc.addEventListener('keydown', first, true);
      if (!asked && early) doc.removeEventListener('keydown', first, true);
      early = asked;
      if (heard.length) return;
      all.delete(doc);
      doc.removeEventListener('keydown', down);
      doc.removeEventListener('keyup', up, true);
      doc.removeEventListener('pointerdown', press, true);
      view?.removeEventListener('blur', away);
    },
  };
  all.set(doc, ears);
  doc.addEventListener('keydown', down);
  doc.addEventListener('keyup', up, true);
  doc.addEventListener('pointerdown', press, true);
  view?.addEventListener('blur', away);
  return ears;
}

function forget(ears: Ears, group: Group): void {
  for (const { name } of ears.groups.get(group) ?? []) {
    const left = ears.names.get(name)?.filter((bound) => bound.group !== group);
    if (left?.length) ears.names.set(name, left);
    else ears.names.delete(name);
  }
}

/** Puts a group's keys in the table anew, by the names they have on this system. */
function index(ears: Ears, group: Group): readonly Bound[] {
  forget(ears, group);
  const mine = group.spellings
    .filter(({ keys, other }) => !isKept(keys, ears.platform, other))
    .flatMap((spelling) => [...new Set(namesAsked(spelling.keys, ears.platform, spelling.other))].filter((name) => group.letters || !isLetter(name)).map((name): Bound => ({ ...spelling, group, name })));
  for (const bound of mine) ears.names.set(bound.name, [...(ears.names.get(bound.name) ?? []), bound]);
  ears.groups.set(group, mine);
  return mine;
}

/** Binds what a group holds now, in place of what it held. A key that is down and is bound still goes on being held, wherever
 *  its binding stands in the list; one that is no longer bound is let go. */
export function bind(doc: Document, group: Group): void {
  const ears = all.get(doc) ?? listen(doc);
  const mine = index(ears, group);
  ears.tend();
  for (const hold of ears.down.values()) {
    const { bound } = hold;
    if (bound.group === group && !mine.some(({ name, keys, command }) => name === bound.name && keys === bound.keys && command === bound.command)) end(ears, hold);
  }
}

/** Takes a group off the page. A key held by it is let go. */
export function unbind(doc: Document, group: Group): void {
  const ears = all.get(doc);
  if (!ears?.groups.has(group)) return;
  forget(ears, group);
  ears.groups.delete(group);
  for (const hold of ears.down.values()) if (hold.bound.group === group) end(ears, hold);
  ears.tend();
}

/** A sign that is typed with ⇧ is one key with the ⇧ written and without. */
const bothWays = (name: string): string[] => {
  const [, held, sign] = /^(C?A?)S?(M?:[~!@#$%^&*()_+{}|:"<>?])$/.exec(name) ?? [];
  return sign ? [`${held}${sign}`, `${held}S${sign}`] : [name];
};

/** Each key of a group with the others that one press would mean too. For the developer's check. */
export function besides(doc: Document, group: Group): { bound: Bound; others: readonly Bound[] }[] {
  const ears = all.get(doc);
  return (ears?.groups.get(group) ?? []).map((bound) => ({ bound, others: bothWays(bound.name).flatMap((name) => ears!.names.get(name) ?? []).filter((other) => other !== bound) }));
}
