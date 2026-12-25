'use client';
// One stack of open floating parts per document, the latest on top.
//
// - Esc goes to the top layer that answers it (a modal layer that does not answer it keeps it from the ones below),
//   after the parts' own key handlers (a field that put its value back called preventDefault, and nothing happens) and
//   before the window's, so an application's Esc never hears one a layer used.
// - A press is offered to the layers from the top: each one it lands outside of hears it, until one holds the press or
//   a modal one is reached. A passive layer (a tooltip) hears it too but never holds it, so a press on a control whose
//   tooltip shows still reaches the menu or the popover under it.
// - While a modal layer is open, everything in the page beside the path to it and to the layers above it is inert.
// - Its keys are its own as well. What it lets through is said once, for every such layer: `endKey` for whoever listens on
//   the page, `heardIn` for what is bound with useKeys.
//
// A part joins with useLayer while it is open. Its handlers are read when an event comes, never captured, so a part
// that re-renders with new callbacks keeps its place in the stack. The document hears two listeners while any layer
// is open, and none at rest.
import { useRef } from 'react';
import { useBrowserLayoutEffect } from './parts.ts';

export type LayerHandlers = {
  /** Whether a node belongs to this layer (its surfaces, its trigger): a press there is not outside it. */
  holds(node: Node): boolean;
  /** Its surface: kept live under a modal layer, and where focus can go when a layer above it closes. */
  surface(): HTMLElement | null;
  /** What opened it: a layer opened from inside another one stands above it, even when both open in one commit. */
  opener?(): Element | null;
  /** What it stands beside and closes without (a menu, a list). A thing that scrolls by itself keeps still under it
   *  (besideIn). */
  beside?(): Element | null | undefined;
  /** The element that takes its place on the stack as --pu-layer (default: the surface), for a part whose surface and
   *  scrim stand side by side in one element. */
  stack?(): HTMLElement | null;
  modal?: boolean;
  /** The keys are its own while it is open, though the page is not shut away (a menu, a list): what is bound under it
   *  (useKeys) hears none, as under a modal layer. */
  keys?: boolean;
  /** Never holds a press (it takes none). */
  passive?: boolean;
  /** Esc reached it as the top layer. Left out, Esc passes on to the layer below. */
  escape?(event: KeyboardEvent): void;
  /** A press landed outside it, and outside every layer above it: it closes, now or a moment later. Left out, a press
   *  outside leaves it open. */
  outside?(event: PointerEvent): void;
};

/** Written on something inside a layer's surface: Esc is that layer's at once, not a tooltip's shown over it first. */
export const ESC_BEFORE_TIPS = 'data-pu-esc-before-tips';

/** Written on something inside a layer: one Esc gives back the picture a part in it previews and closes the layer. */
export const ESC_WITH_PREVIEW = 'data-pu-esc-with-preview';

/** Written on a part that shows what is rested on in it: a layer that Esc closes with the picture has it before the tooltips. */
export const PREVIEWS = 'data-pu-previews';

const BEFORE_TIPS = `[${ESC_BEFORE_TIPS}], [${ESC_WITH_PREVIEW}] [${PREVIEWS}]`;

/** When a layer last answered Esc, on the event's own clock. */
let escaped = Number.NEGATIVE_INFINITY;
/** Whether a layer has just answered Esc: what goes back to its place after it (the keyboard, once a sheet is down). */
export const justEscaped = (now: number): boolean => now - escaped < 1000;

/** Written on what stands over every layer and belongs to none (the toasts): a press in it is outside no layer. */
export const OVER_LAYERS = 'data-pu-over-layers';

/** Keys held beside another: an application may be watching them, and they do nothing by themselves. */
const BESIDE = /^(?:Shift|Control|Alt|Meta)$/;

let turns = 0;
/** One count for what must be told apart by which came first: a layer, what is bound, a press, a quiet, a step done. */
export const nextTurn = (): number => (turns += 1);

type Entry = { read: () => LayerHandlers; /** When it opened, as nextTurn counts. */ since: number };
/** Whether it has the keyboard to itself. */
const hasKeys = ({ read }: Entry): boolean => Boolean(read().modal || read().keys);

/** What a press on a node has met on its way down the stack: whether a layer heard it as outside it (a tooltip, which any
 *  press sends away, aside), and the one that held it, if one did. */
type Way = { node: Node; heard?: boolean; held?: Entry };
const ways = new WeakMap<Event, Way>();

/**
 * Whether a press was outside a layer that stands over what asks, and landed in no other one over it: that layer is to
 * close, and the press does nothing more under it. Asked while the press goes on, by a layer as it hears the press, or
 * by what stands in a layer, given as `under`, once the layers have heard it.
 *
 * It is settled by the press: an application may close its layer a moment later. A layer that a press outside leaves
 * open (a palette beside the grid) gives no `outside`, and the press is as any other.
 */
export function pressedAway(press: Event, under?: Element | null): boolean {
  const way = ways.get(press);
  if (!way?.heard) return false;
  // Landed in its surface, that is: what opened a layer holds a press too.
  const over = way.held?.read().surface();
  return !(under && over?.contains(way.node) && !over.contains(under));
}

type Stack = {
  entries: Entry[];
  stopListening: (() => void) | null;
  /** The elements this stack made inert, each with the inert value it had before. */
  made: Map<Element, string | null>;
  /** While a modal layer is open: the body's children, watched, so one added later is made inert too. */
  bodyWatch: MutationObserver | null;
  /** Who is told when a layer opens or closes. */
  heard: Set<() => void>;
  /** Who hears the keys that a layer keeps from the page (hearKeys). */
  ears: Set<(event: KeyboardEvent) => void>;
};

const stacks = new WeakMap<Document, Stack>();

function stackFor(doc: Document): Stack {
  let stack = stacks.get(doc);
  if (!stack) {
    stack = { entries: [], stopListening: null, made: new Map(), bodyWatch: null, heard: new Set(), ears: new Set() };
    stacks.set(doc, stack);
  }
  return stack;
}

function listen(doc: Document, stack: Stack): void {
  if (stack.stopListening) return;
  const key = (event: KeyboardEvent): void => {
    // An input method's own (Safari sends the key that ends a word after the word has ended, as key 229).
    if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
    const answers = (entry: Entry): boolean => {
      const layer = entry.read();
      return Boolean(layer.escape) || layer.modal === true;
    };
    let layer = stack.entries.findLast(answers)?.read();
    // A tooltip over a surface that asks for Esc before the tooltips shown from it: both hear it, in one press.
    if (layer?.passive) {
      const under = stack.entries.findLast((entry) => !entry.read().passive && answers(entry))?.read();
      if (under?.escape && under.surface()?.querySelector(BEFORE_TIPS)) {
        for (const entry of stack.entries.filter((e) => e.read().passive)) entry.read().escape?.(event);
        layer = under;
      }
    }
    if (!layer?.escape) return;
    event.preventDefault();
    event.stopPropagation();
    escaped = event.timeStamp;
    layer.escape(event);
  };
  const press = (event: PointerEvent): void => {
    // The node pressed, inside a shadow root too (the event's target is then the root's host).
    const node = (event.composedPath?.()[0] ?? event.target) as Node | null;
    if (!node || typeof node.nodeType !== 'number') return;
    // Read the order first: a layer that closes as it hears the press leaves the stack while we walk it.
    const order = stack.entries.slice().reverse();
    const way: Way = { node };
    ways.set(event, way);
    // (The document itself, pressed by a script, stands in nothing.)
    const over = (node as Partial<Element>).closest?.(`[${OVER_LAYERS}]`);
    for (const entry of order) {
      const layer = entry.read();
      // Only the tooltips hear it: any press sends them away.
      if (over && !layer.passive) continue;
      if (!layer.passive && layer.holds(node)) {
        way.held = entry;
        break;
      }
      layer.outside?.(event);
      if (layer.outside && !layer.passive) way.heard = true;
      if (layer.modal) break;
    }
  };
  doc.addEventListener('keydown', key);
  doc.addEventListener('pointerdown', press, true);
  stack.stopListening = () => {
    doc.removeEventListener('keydown', key);
    doc.removeEventListener('pointerdown', press, true);
    stack.stopListening = null;
  };
}

/** Elements left live under a modal layer: what speaks to assistive technology and what does not draw. */
const spared = (el: Element): boolean => el.matches('[aria-live], script, style, link, template');

/**
 * Under the topmost modal layer, every element beside the paths from the body to the kept surfaces is made inert:
 * walking up from each surface, the siblings met on the way are the rest of the page at that depth.
 */
function settle(doc: Document, stack: Stack): void {
  let from = -1;
  stack.entries.forEach((entry, index) => {
    if (entry.read().modal) from = index;
  });
  const wanted = new Set<Element>();
  if (from >= 0 && doc.body) {
    const path = new Set<Element>();
    for (const entry of stack.entries.slice(from)) {
      for (let el: Element | null = entry.read().surface(); el && el !== doc.body; el = el.parentElement) path.add(el);
    }
    for (const el of path) {
      for (const sibling of Array.from(el.parentElement?.children ?? [])) {
        if (!path.has(sibling) && !spared(sibling)) wanted.add(sibling);
      }
    }
  }
  for (const [el, before] of stack.made) {
    if (wanted.has(el)) continue;
    if (before === null) el.removeAttribute('inert');
    else el.setAttribute('inert', before);
    stack.made.delete(el);
  }
  for (const el of wanted) {
    if (stack.made.has(el)) continue;
    stack.made.set(el, el.getAttribute('inert'));
    if (!el.hasAttribute('inert')) el.setAttribute('inert', '');
  }
  const Observer = doc.defaultView?.MutationObserver;
  if (from >= 0 && doc.body && Observer && !stack.bodyWatch) {
    stack.bodyWatch = new Observer(() => settle(doc, stack));
    stack.bodyWatch.observe(doc.body, { childList: true });
  } else if (from < 0 && stack.bodyWatch) {
    stack.bodyWatch.disconnect();
    stack.bodyWatch = null;
  }
}

/**
 * Every layer stands above every layer opened before it, whatever its kind: its place on the stack is written on it as
 * --pu-layer (0, 1, 2…), from which the stylesheets work out its z-index, a modal one's scrim one step under it.
 * Tooltips stand above them all by their own token.
 */
function order(stack: Stack): void {
  stack.entries.forEach((entry, index) => {
    const layer = entry.read();
    const el = layer.stack?.() ?? layer.surface();
    if (el && el.style.getPropertyValue('--pu-layer') !== String(index)) el.style.setProperty('--pu-layer', String(index));
  });
  tell(stack);
}

function tell(stack: Stack): void {
  for (const changed of stack.heard) changed();
}

/** Calls `changed` whenever a layer opens or closes in `doc`, and when an open one turns modal, or a press outside comes to
 *  close it, or either ends. Returns the way to stop. */
export function watchLayers(doc: Document, changed: () => void): () => void {
  const { heard } = stackFor(doc);
  heard.add(changed);
  return () => void heard.delete(changed);
}

/** The layers open in `doc`, the lowest first, tooltips aside: the surface of each, and its place on the stack. */
export function layersIn(doc: Document): { surface: HTMLElement; modal: boolean; at: number }[] {
  return (stacks.get(doc)?.entries ?? []).flatMap((entry, at) => {
    const layer = entry.read();
    const surface = layer.passive ? null : layer.surface();
    return surface ? [{ surface, modal: layer.modal === true, at }] : [];
  });
}

/**
 * Whether a layer is open over what `el` stands on: one above the layer that holds `el` (or above the page, when none
 * does), shut away from it (modal) or closed by a press outside it (a menu, a list, a popover). One that a press outside
 * leaves open (a palette beside a grid, a sheet that lies at the foot) stands beside the page, and covers nothing.
 */
export function coveredIn(el: Element): boolean {
  const all = (stacks.get(el.ownerDocument)?.entries ?? []).map((entry) => entry.read());
  const own = all.findLastIndex((layer) => layer.surface()?.contains(el));
  return all.slice(own + 1).some((layer) => !layer.passive && Boolean(layer.modal || layer.outside));
}

/** What a menu or a list is open beside, if that is inside `el`: it closes as that is scrolled from under it. */
export function besideIn(el: Element): Element | undefined {
  const all = (stacks.get(el.ownerDocument)?.entries ?? []).map((entry) => entry.read().beside?.());
  return all.find((at) => at && el.contains(at)) ?? undefined;
}

function join(doc: Document, entry: Entry): () => void {
  const stack = stackFor(doc);
  // A layer opened from inside one already on the stack goes above it. Layers that open in the same commit join
  // inner first (React runs a child's effects before its parent's): one whose opener lies inside this one's surface
  // was opened from it, so this one takes its place below it.
  const surface = entry.read().surface();
  const above = surface ? stack.entries.findIndex((other) => {
    const from = other.read().opener?.();
    return Boolean(from && surface.contains(from));
  }) : -1;
  stack.entries.splice(above >= 0 ? above : stack.entries.length, 0, entry);
  listen(doc, stack);
  settle(doc, stack);
  order(stack);
  return () => {
    const at = stack.entries.indexOf(entry);
    if (at < 0) return;
    stack.entries.splice(at, 1);
    settle(doc, stack);
    order(stack);
    if (!stack.entries.length) stack.stopListening?.();
  };
}

/**
 * Puts the part on its document's stack while `active` is true. The handlers are read when an event comes; the place
 * in the stack is taken when the part opens and kept until it closes or unmounts. `doc` names the document (default:
 * the surface's, else the page's).
 */
export function useLayer(active: boolean, handlers: LayerHandlers, doc?: () => Document | null | undefined): void {
  const latest = useRef(handlers);
  latest.current = handlers;
  const where = useRef(doc);
  where.current = doc;
  /** What it is to the things under it: modal, closed by a press outside, or only beside them (coveredIn). */
  const over = handlers.modal ? 2 : handlers.outside ? 1 : 0;
  const told = useRef(over);
  useBrowserLayoutEffect(() => {
    if (!active) return;
    told.current = over;
    const home = where.current?.() ?? latest.current.surface()?.ownerDocument ?? (typeof document === 'undefined' ? null : document);
    if (!home) return;
    return join(home, { read: () => latest.current, since: nextTurn() });
  }, [active]);
  // A layer that turns modal, or stops being modal, while open keeps its place; only the inert parts change. Who watches the
  // layers is told of it, and of a press outside that comes to close it or no longer does.
  useBrowserLayoutEffect(() => {
    if (!active) return;
    const home = where.current?.() ?? latest.current.surface()?.ownerDocument;
    const stack = home ? stacks.get(home) : undefined;
    if (!home || !stack) return;
    settle(home, stack);
    if (told.current !== over) tell(stack);
    told.current = over;
  }, [active, over]);
}

/**
 * What inside `surface` the focus came from: what has it, when that is inside; else what the layer it is in was opened
 * from, through however many layers stand between (a text's own menu, a list, a sheet, a popover in a popover). Walked by
 * what opened each, since each is drawn at the end of the body. Null when the focus is elsewhere.
 */
export function openedFrom(surface: Element, focused: Element): HTMLElement | null {
  const above = stacks.get(surface.ownerDocument)?.entries.map((entry) => entry.read()) ?? [];
  let at: Element | null = focused;
  while (at && !surface.contains(at)) {
    const from: Element = at;
    const i = above.findLastIndex((layer) => layer.surface()?.contains(from));
    // Each layer is passed once, so a circle of openers ends.
    at = i < 0 ? null : (above.splice(i, 1)[0]!.opener?.() ?? null);
  }
  return at as HTMLElement | null;
}

/** What opened the layer that `node` stands in, when it stands in one that says so: where focus can go once both are gone. */
export function openedBy(node: Element): Element | null {
  const layer = stacks.get(node.ownerDocument)?.entries.findLast((entry) => entry.read().surface()?.contains(node));
  return layer?.read().opener?.() ?? null;
}

/** How many layers are open in `doc` (for tests, and for a part that defers to an open one). */
export function layersOpen(doc: Document): number {
  return stacks.get(doc)?.entries.length ?? 0;
}

/** The surface of the top layer that has one: where focus can go when nothing better can take it. */
export function topSurface(doc: Document): HTMLElement | null {
  const entries = stacks.get(doc)?.entries ?? [];
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    const surface = entries[i]?.read().surface();
    if (surface?.isConnected) return surface;
  }
  return null;
}

/** Whether a layer other than the one `node` stands in is over it (a menu, a list, a dialog opened from it): its keys
 *  are then that layer's. Tooltips do not count. */
export function isCovered(node: Element): boolean {
  const top = stacks.get(node.ownerDocument)?.entries.findLast((entry) => !entry.read().passive);
  const surface = top?.read().surface();
  return Boolean(surface && !surface.contains(node));
}

/**
 * Which keys a layer that has the keyboard to itself lets through to the page that waits under it. Esc goes on, which the stack
 * gives to the layer on top; so does a key held beside others, and every release. Any other ends here, once what is bound in
 * the layer has heard it.
 *
 * Asked by each modal layer in a keydown of React's at its own edge: all that is drawn in it, and in what was opened from it, has
 * answered by then. One layer in another, the inner one's edge is the edge.
 */
export function endKey(event: { nativeEvent: KeyboardEvent; stopPropagation(): void }): void {
  const press = event.nativeEvent;
  if (press.cancelBubble || press.key === 'Escape' || BESIDE.test(press.key)) return;
  const answered = press.defaultPrevented;
  for (const hear of [...(stacks.get((press.target as Node).ownerDocument!)?.ears ?? [])]) hear(press);
  // Taken now, it is heard by nobody else: a part that draws the layer would be asked next, by React's event, which was made
  // before and does not say so.
  if (!answered && press.defaultPrevented) event.stopPropagation();
  press.stopPropagation();
}

/** Calls `hear` with every key pressed in `doc`, as a listener there does, and with those that a layer keeps from the page: whether
 *  one is for it there, heardIn says. Returns the way to stop. */
export function hearKeys(doc: Document, hear: (event: KeyboardEvent) => void): () => void {
  const { ears } = stackFor(doc);
  ears.add(hear);
  doc.addEventListener('keydown', hear);
  return () => {
    ears.delete(hear);
    doc.removeEventListener('keydown', hear);
  };
}

/**
 * Who hears a key pressed at `at`, as far as the layers go: whether what is bound in a place does or, given none, what is bound at
 * the window. A layer that has the keyboard to itself (a modal one, a menu, a list) leaves nothing to what stands under it. And
 * two keys are a layer's own, whatever is bound in it: Esc, of the one that would answer it; and ⇥, of the one it is pressed in.
 */
export function heardIn(doc: Document, { key }: Pick<KeyboardEvent, 'key'>, at: Element | null): (place?: Element) => boolean {
  const entries = stacks.get(doc)?.entries ?? [];
  const layers = entries.map(({ read }) => read());
  const from = entries.findLastIndex(hasKeys);
  const own =
    (key === 'Escape' && layers.findLast((layer) => layer.escape || layer.modal)?.escape) ||
    (key === 'Tab' && (from >= 0 || (at && layers.some((layer) => !layer.passive && layer.surface()?.contains(at)))));
  return (place) => !own && (from < 0 || (!!place && layers.slice(from).some((layer) => layer.surface()?.contains(place))));
}

/** When the layer that has the keyboard to itself opened, as nextTurn counts; 0 with none. What was done before it is under it. */
export const coveredSince = (doc: Document): number => stacks.get(doc)?.entries.findLast(hasKeys)?.since ?? 0;

/** Everything that `node` stands in, itself first, from the innermost out. A layer, drawn at the end of the body, stands in
 *  what opened it: a keyframe's popover is in the timeline. The page itself comes last. */
export function standsIn(node: Element): readonly Element[] {
  const { body, documentElement: page } = node.ownerDocument;
  const openers = new Map((stacks.get(node.ownerDocument)?.entries ?? []).map((entry) => [entry.read().surface() as Element | null, entry.read().opener?.()]));
  const path = new Set<Element>();
  const from = [node];
  for (const start of from) {
    for (let at: Element | null = start; at && at !== body && at !== page && !path.has(at); at = at.parentElement ?? ((at.getRootNode() as Partial<ShadowRoot>).host ?? null)) {
      path.add(at);
      const opener = openers.get(at);
      if (opener) from.push(opener);
    }
  }
  return [...path, body, page];
}

/** The surface of the outermost layer in what `standsIn` found: what stands on the page there, and goes as it closes. */
export function layerAmong(doc: Document, path: readonly Element[]): Element | undefined {
  const surfaces = (stacks.get(doc)?.entries ?? []).map((entry) => entry.read().surface() as Element | null);
  return path.findLast((element) => surfaces.includes(element));
}
