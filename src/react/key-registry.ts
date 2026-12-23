// Every key bound in a page, by its document: who hears a press, and in what order. No React here: a hook puts what it binds on
// the list and takes it off again, and a press draws nothing.
//
// A press is heard once, after the page: a part under it that answered it has called preventDefault. What is left goes
//   1. to nobody, when it is no key: an input method's, a letter of AltGr's, or the repeat of a press that nobody here took;
//   2. to what has the keyboard, when that keeps it (key-owners.ts), and to the layer on top (heardIn in layers.ts);
//   3. to the panel that has the keyboard, the innermost first. With the keyboard on the page itself, or on what the last press
//      gave it to round the panel, to the panel that was pressed last. A press in what stood over the page and has closed is
//      forgotten: who was in the timeline before a dialog is in it after;
//   4. to the window.
// In one place the one drawn last is asked first. The first that takes the press ends it; one that says false passes it on.
// What is typed in a field and not kept yet is kept, and drawn, before the first of them is asked, as by a press of the pointer
// (typing.ts): what runs reads it.
//
// What is bound is found by the names of the press (match-keys.ts) in one table, so a page with hundreds of keys looks a
// press up as a page with one does. The document has one listener of each kind, however many are bound, and none at rest.
import type { RefObject } from 'react';
import { controlKeeps, textAt, textKeeps } from './key-owners.ts';
import { heardIn, layerAmong, standsIn } from './layers.ts';
import { isKept, isLetter, keyboardOf, namesAsked, namesOf, type Platform } from './match-keys.ts';
import { controlAt } from './menu-host.ts';
import { hushedSince, isHushed, nextTurn } from './quiet-keys.ts';
import { keepAllTyped } from './typing.ts';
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
  /** Whether it is on as a whole. */
  on: boolean;
  capture: boolean;
  /** Whether a letter, a figure or a sign answers without ⌘ or ⌃. */
  letters: boolean;
  spellings: readonly Spelling[];
};

/** A spelling on the list, by one of the names it has on this system. */
export type Bound = Spelling & { group: Group; name: string };

/** A key that is down and was taken: its repeats are its binding's, and so is the moment it comes up. */
type Hold = { bound: Bound; binding: KeyBinding; meta: boolean; over: boolean };

/** A press of a pointer. */
type Press = {
  /** What it landed in, from the innermost out. */
  path: readonly Element[];
  turn: number;
  /** What it is a press in for as long as it stands: a layer over the page, or what was pressed itself. */
  within: Element;
};

type Ears = {
  doc: Document;
  platform: Platform;
  groups: Map<Group, readonly Bound[]>;
  names: Map<string, readonly Bound[]>;
  /** By the key's place, or by its name where a browser says no place. */
  down: Map<string, Hold>;
  /** The last press on the page itself, then the last in each thing that stands over it: a layer, or a surface that has the
   *  keys to itself (useQuietKeys). */
  presses: readonly Press[];
  /** What may be the Ctrl of an AltGr, not heard yet. */
  waiting: (() => void)[];
  timer: ReturnType<typeof setTimeout> | undefined;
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
/** Windows sends the left Ctrl just before AltGr's own press. So off a Mac that key by itself is heard this much later, or with
 *  whatever comes sooner: another key, a press of the pointer, its own way up. With AltGr it never is. */
const ALTGR_MS = 50;

const all = new WeakMap<Document, Ears>();

const isOf = (binding: KeyBinding | undefined, { keys, command }: Spelling): boolean => (command === undefined ? [binding?.keys ?? []].flat().includes(keys) : binding?.command === command);
/** The binding of a spelling, as it was drawn last: it may stand elsewhere in the list since. */
function bindingOf(bound: Bound): KeyBinding | undefined {
  const list = bound.group.list();
  return isOf(list[bound.at], bound) ? list[bound.at] : list.find((binding) => isOf(binding, bound));
}

/** Whether its command is on, as it was drawn last. */
const isOn = (bound: Bound): boolean => bound.group.on && bindingOf(bound)?.enabled !== false;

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

/** What waited is heard now, or, when AltGr has come, never. */
function settle(ears: Ears, heard = true): void {
  clearTimeout(ears.timer);
  ears.timer = undefined;
  for (const hearNow of ears.waiting.splice(0)) if (heard) hearNow();
}

const isThere = (element: Element): boolean => element.isConnected;
/** Still there, and not folded away. */
const stands = (element: Element): boolean => element.isConnected && !element.closest('[hidden], [inert]');

/** Whether a press still says where the person is: what it was in stands, or a panel with keys that it was in too. */
const counts = ({ groups }: Ears, { path, within }: Press, still = stands): boolean => still(within) || [...groups.keys()].some(({ place }) => !!place?.current && path.includes(place.current) && still(place.current));

/** What the person pressed last, from the innermost out. A press before the keys went quiet is under the surface that has them. */
function lastPressed(ears: Ears): readonly Element[] {
  const last = ears.presses.findLast((press) => counts(ears, press));
  return last && last.turn > hushedSince(ears.doc) ? last.path : standsIn(ears.doc.documentElement);
}

type Found = Bound & { rank: number };

/** Whom a press may reach, in order. Worked out only for a press that something is bound to. */
function whoHears(ears: Ears, event: KeyboardEvent, found: readonly Found[]): readonly Bound[] {
  const { doc, platform } = ears;
  const at = sourceOf(event, doc);
  // What had the keyboard is gone with this very press (⇥ closes a menu): it has been answered.
  if (at && !at.isConnected) return [];
  const only = heardIn(doc, event.key, at);
  const text = at && textAt(at);
  const kept = text ? textKeeps(text, event, platform) : at !== null && controlKeeps(at, event, ears.walked);
  if (kept === true) return [];
  // A press gives the keyboard to the nearest thing round it that takes it (a sheet, a popover, a <main>): it is still where
  // it was pressed.
  const last = lastPressed(ears);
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
    return stands(panel) ? path.indexOf(panel) : -1;
  };
  return found
    .map((bound) => ({ bound, depth: depthOf(bound) }))
    .filter(({ depth }) => depth >= 0)
    .sort((a, b) => a.depth - b.depth || a.bound.rank - b.bound.rank || b.bound.group.turn - a.bound.group.turn || a.bound.at - b.bound.at)
    .map(({ bound }) => bound);
}

/** `late`: it has waited for AltGr, and none came. */
function hear(ears: Ears, event: KeyboardEvent, capture: boolean, late = false): void {
  if (event.defaultPrevented) return;
  const { doc, down, groups } = ears;
  const platform = keyboardOf(doc);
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
  if (platform !== 'mac' && event.code === 'ControlLeft' && !late) {
    ears.waiting.push(() => hear(ears, event, capture, true));
    ears.timer ??= setTimeout(() => settle(ears), ALTGR_MS);
    return;
  }
  const asked = new Set<KeyBinding>();
  const hearing = whoHears(ears, event, found);
  // Esc, heard before the text has it, is to put back what was typed; and a key by itself (⌘) may be the first of the text's ⌘ Z.
  if (hearing.length && event.key !== 'Escape' && !HELD_ALONE.test(hearing[0]!.name)) guarded(doc, () => keepAllTyped(doc));
  for (const bound of hearing) {
    const binding = bindingOf(bound);
    // What was kept, or one asked before it, may have turned it on or off, or taken it off the page.
    if (!binding || !isOn(bound) || asked.has(binding) || !groups.has(bound.group)) continue;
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
  /** What a new press ends: its own last one (under ⌘ a Mac never says that a key came up); and AltGr the Ctrl that Windows
   *  sends before it, heard by now on a slow machine. */
  const begin = (event: KeyboardEvent): void => {
    settle(ears, event.key !== 'AltGraph');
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
    settle(ears);
    walk(event);
    const bare = event.key === 'Meta' && !event.metaKey;
    letGo(ears, (hold, id) => id === idOf(event) || (bare && hold.meta));
    // Nor of one that was down before ⌘ and came up under it. Down still, it has ended all the same: none is left held.
    if (bare) for (const hold of ears.down.values()) end(ears, hold);
  };
  const press = (event: Event): void => {
    settle(ears);
    ears.walked = false;
    const at = sourceOf(event, doc);
    if (at?.closest(`[${NO_PLACE}]`)) return;
    const path = standsIn(at ?? doc.documentElement);
    const layer = layerAmong(doc, path);
    const since = hushedSince(doc);
    // On the page it is the only one. Over it those before it are kept, the last in each layer and the last before the keys went
    // quiet: they count again as this one goes. (What is inert under a modal layer will be live again.)
    const before = ears.presses.filter((one) => counts(ears, one, isThere) && (layer ? one.within !== layer : one.turn < since));
    ears.presses = [...before, { path, within: layer ?? path[0]!, turn: nextTurn() }];
  };
  // A key let go in another window is not heard to come up.
  const away = (): void => {
    settle(ears, false);
    ears.left += 1;
    letGo(ears, () => true);
  };

  const ears: Ears = {
    doc,
    platform: keyboardOf(doc),
    groups: new Map(),
    names: new Map(),
    down: new Map(),
    presses: [],
    waiting: [],
    timer: undefined,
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
    if (bound.group === group && !(isOn(bound) && mine.some(({ name, keys, command }) => name === bound.name && keys === bound.keys && command === bound.command))) end(ears, hold);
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

/** Each key of a group with the others that one press would mean too, by the names that `alike` says a name goes with. For the
 *  developer's check. */
export function besides(doc: Document, group: Group, alike: (name: string) => readonly string[]): { bound: Bound; others: readonly Bound[] }[] {
  const ears = all.get(doc);
  return (ears?.groups.get(group) ?? []).filter(isOn).map((bound) => ({ bound, others: alike(bound.name).flatMap((name) => ears!.names.get(name) ?? []).filter((other) => other !== bound && isOn(other)) }));
}
