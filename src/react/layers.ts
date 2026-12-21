'use client';
// The layer stack: every floating part that is open (a tooltip, a menu, a popover, a sheet) is one layer, the last
// opened on top. Esc reaches the top layer only, and only when nothing inside used it first (a field that put its
// value back called preventDefault); a press outside closes layers from the top down until it lands inside one, or
// reaches a modal one; under a modal layer everything else in the page is inert.
//
// Two listeners on the document while any layer is open, none at rest. Esc is heard in the document's bubble phase:
// after the parts' own handlers, before the window's, so an application's Esc on the window never hears an Esc a
// layer used.

export type LayerSpec = {
  /** Whether a node is part of this layer (its panels, a submenu, its trigger). */
  contains(node: Node): boolean;
  /** Its own element, kept out of inert when it is modal, and whose ancestors are too. */
  root(): Element | null;
  modal?: boolean;
  /** Esc reached it as the top layer. Leave it out for a layer Esc passes over (it then reaches the one below). */
  onEscape?(event: KeyboardEvent): void;
  /** A press landed outside it (and outside every layer above it). */
  onOutside?(event: PointerEvent): void;
};

type Layer = LayerSpec & { id: number };

type Stack = { layers: Layer[]; detach: (() => void) | null; inert: Map<Element, string | null> };

const stacks = new WeakMap<Document, Stack>();
let count = 0;

function stackOf(doc: Document): Stack {
  let stack = stacks.get(doc);
  if (!stack) {
    stack = { layers: [], detach: null, inert: new Map() };
    stacks.set(doc, stack);
  }
  return stack;
}

function attach(doc: Document, stack: Stack): void {
  if (stack.detach) return;
  const onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
    for (let i = stack.layers.length - 1; i >= 0; i -= 1) {
      const layer = stack.layers[i];
      if (!layer?.onEscape) {
        if (layer?.modal) return;
        continue;
      }
      event.preventDefault();
      event.stopPropagation();
      layer.onEscape(event);
      return;
    }
  };
  const onDown = (event: PointerEvent): void => {
    const target = event.target as Node | null;
    if (!target || typeof target.nodeType !== 'number') return;
    for (const layer of [...stack.layers].reverse()) {
      if (layer.contains(target)) return;
      layer.onOutside?.(event);
      if (layer.modal) return;
    }
  };
  doc.addEventListener('keydown', onKey);
  doc.addEventListener('pointerdown', onDown, true);
  stack.detach = () => {
    doc.removeEventListener('keydown', onKey);
    doc.removeEventListener('pointerdown', onDown, true);
    stack.detach = null;
  };
}

/** Makes everything in the body inert but what holds the topmost modal layer and the layers above it. */
function settleInert(doc: Document, stack: Stack): void {
  let top = -1;
  for (let i = stack.layers.length - 1; i >= 0; i -= 1)
    if (stack.layers[i]?.modal) {
      top = i;
      break;
    }
  const keep = new Set<Element>();
  if (top >= 0)
    for (const layer of stack.layers.slice(top)) {
      for (let el = layer.root(); el; el = el.parentElement) keep.add(el);
    }
  const wanted = new Set<Element>();
  if (top >= 0 && doc.body)
    for (const child of Array.from(doc.body.children)) {
      if (keep.has(child) || child.hasAttribute('data-pop-ui-announcer') || child.tagName === 'SCRIPT') continue;
      wanted.add(child);
    }
  // Undo what is no longer wanted, then make inert what is newly wanted, remembering what each element had.
  for (const [el, had] of [...stack.inert]) {
    if (wanted.has(el)) continue;
    if (had === null) el.removeAttribute('inert');
    else el.setAttribute('inert', had);
    stack.inert.delete(el);
  }
  for (const el of wanted) {
    if (stack.inert.has(el)) continue;
    stack.inert.set(el, el.getAttribute('inert'));
    el.setAttribute('inert', '');
  }
}

/** Puts a layer on top of the stack of `doc`. Returns its closing: call it when the part closes or unmounts. */
export function openLayer(doc: Document, spec: LayerSpec): () => void {
  const stack = stackOf(doc);
  count += 1;
  const layer: Layer = { ...spec, id: count };
  stack.layers.push(layer);
  attach(doc, stack);
  settleInert(doc, stack);
  let closed = false;
  return () => {
    if (closed) return;
    closed = true;
    const at = stack.layers.indexOf(layer);
    if (at >= 0) stack.layers.splice(at, 1);
    settleInert(doc, stack);
    if (stack.layers.length === 0) stack.detach?.();
  };
}

/** Whether a layer is open in `doc` (for tests and for parts that defer to an open one). */
export function layersOpen(doc: Document): number {
  return stacks.get(doc)?.layers.length ?? 0;
}

/** Whether `node` is inside any open layer of its document. */
export function inLayer(node: Node): boolean {
  const doc = node.ownerDocument;
  if (!doc) return false;
  return (stacks.get(doc)?.layers ?? []).some((layer) => layer.contains(node));
}
