// The layers tree as data, with no React: its rows as drawn (open groups, a find's matches), where each layer stands,
// a move worked out before it is sent, and a long name cut in the middle. Layers and LayersRail draw from these.
import type { ReactElement } from 'react';
import type { IconComponent } from '../icons/icon.ts';
import type { KindSlot } from '../styles/kinds.ts';

/** A kind's hue: one of the foundations' slots, as its attribute value or as a number (as the timeline takes it). */
export type KindHue = KindSlot | 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** A kind of thing, the consumer's: "Text" with its icon and one of the seven hues. */
export type LayerKind = { name: string; icon: IconComponent | ReactElement; hue: KindHue };

/** A mark of the consumer's at a row's end: an icon and a count in a hue ("2" effects). */
export type LayerTag = { label: string; icon?: IconComponent | ReactElement; count?: number; hue?: KindHue };

export type LayerMarks = {
  /** Keys in time: the key diamond. */
  keyed?: boolean;
  /** Moves without keys (an entrance, a loop): a small ring. */
  moves?: boolean;
  /** Loading: a share from 0 to 1, or waiting. */
  loading?: number | 'waiting';
  /** It could not be drawn: the reason. */
  failed?: string;
  /** Not seen at the playhead: the name in italics and ink 3. */
  away?: boolean;
  tags?: readonly LayerTag[];
};

export type LayerNode = {
  id: string;
  /** A key of kinds. */
  kind: string;
  /** Its own icon, in the place of its kind's: a star for a shape that is a star. */
  icon?: IconComponent | ReactElement;
  name: string;
  children?: readonly LayerNode[];
  hidden?: boolean;
  locked?: boolean;
  marks?: LayerMarks;
};

/** A layer's switch (hidden, locked) as one act left it, or found it: a commit of hide or lock carries a list of these. */
export type LayerFlag = { id: string; on: boolean };

/**
 * One act on the switch of several layers (⇧ ⌘ H on the chosen rows, the eye on one): every one turned on, unless every
 * one is on already, then every one off. The value and the `from` list every layer in the same order, each with its own
 * state after and before (a layer that was already so is listed too), so one undo puts each back as it was.
 */
export function flagged(ids: readonly string[], now: (id: string) => boolean): { value: LayerFlag[]; from: LayerFlag[]; on: boolean } {
  const on = !ids.every(now);
  return { value: ids.map((id) => ({ id, on })), from: ids.map((id) => ({ id, on: now(id) })), on };
}

/** Where a layer stands: its group (null at the top) and its place among the group's children. */
export type LayerPlace = { id: string; parent: string | null; index: number };

/** A row as the tree draws it. */
export type TreeRow = {
  node: LayerNode;
  depth: number;
  parent: string | null;
  /** The tree pattern's counts: level from 1, the group's size, the place in it from 1 (of the whole group, shown or not). */
  level: number;
  setSize: number;
  posInSet: number;
  hasChildren: boolean;
  open: boolean;
  /** Its place among neighbours of the same name, when the name repeats. */
  ordinal?: number;
  /** A group it stands in, at any depth, is hidden or locked: so is what it holds, whatever its own switch says. */
  hiddenAbove?: boolean;
  lockedAbove?: boolean;
};

/** Where each layer is: its node, its group and its place there. */
export type TreeIndex = Map<string, { node: LayerNode; parent: string | null; index: number; depth: number }>;

export function indexTree(nodes: readonly LayerNode[]): TreeIndex {
  const out: TreeIndex = new Map();
  const visit = (list: readonly LayerNode[], parent: string | null, depth: number): void => {
    list.forEach((node, index) => {
      out.set(node.id, { node, parent, index, depth });
      if (node.children) visit(node.children, node.id, depth + 1);
    });
  };
  visit(nodes, null, 0);
  return out;
}

/** Every layer, groups and what they hold. */
export function countLayers(nodes: readonly LayerNode[]): number {
  let n = 0;
  for (const node of nodes) n += 1 + (node.children ? countLayers(node.children) : 0);
  return n;
}

/** The groups that hold any of `ids`, at any depth. */
export function groupsHolding(index: TreeIndex, ids: Iterable<string>): Set<string> {
  const out = new Set<string>();
  for (const id of ids) {
    for (let at = index.get(id)?.parent ?? null; at !== null && !out.has(at); at = index.get(at)?.parent ?? null) out.add(at);
  }
  return out;
}

/** Every group of the tree (a node with children), in order. */
export function allGroups(nodes: readonly LayerNode[]): string[] {
  const out: string[] = [];
  const visit = (list: readonly LayerNode[]): void => {
    for (const node of list) {
      if (node.children?.length) {
        out.push(node.id);
        visit(node.children);
      }
    }
  };
  visit(nodes);
  return out;
}

/** The words of a find, lowered: a name is kept when it holds every one of them. */
export function findWords(query: string): string[] {
  return query.toLowerCase().split(/\s+/).filter(Boolean);
}

export function nameHolds(name: string, words: readonly string[]): boolean {
  const lowered = name.toLowerCase();
  return words.every((w) => lowered.includes(w));
}

/**
 * The rows drawn: a group's children follow it when it is open. With `keep` (a find), only the layers kept and the
 * groups on their way, every such group open.
 */
export function flattenTree(nodes: readonly LayerNode[], isOpen: (id: string) => boolean, keep?: ReadonlySet<string>): TreeRow[] {
  const rows: TreeRow[] = [];
  const visit = (list: readonly LayerNode[], parent: string | null, depth: number, hidden: boolean, locked: boolean): void => {
    const seen = new Map<string, number>();
    const twice = new Set<string>();
    for (const node of list) {
      const n = (seen.get(node.name) ?? 0) + 1;
      seen.set(node.name, n);
      if (n > 1) twice.add(node.name);
    }
    seen.clear();
    list.forEach((node, i) => {
      const ordinal = (seen.get(node.name) ?? 0) + 1;
      seen.set(node.name, ordinal);
      if (keep && !keep.has(node.id)) return;
      const hasChildren = Boolean(node.children?.length);
      const open = hasChildren && (keep ? true : isOpen(node.id));
      const row: TreeRow = { node, depth, parent, level: depth + 1, setSize: list.length, posInSet: i + 1, hasChildren, open };
      if (twice.has(node.name)) row.ordinal = ordinal;
      if (hidden) row.hiddenAbove = true;
      if (locked) row.lockedAbove = true;
      rows.push(row);
      if (open) visit(node.children!, node.id, depth + 1, hidden || Boolean(node.hidden), locked || Boolean(node.locked));
    });
  };
  visit(nodes, null, 0, false, false);
  return rows;
}

/** What a find keeps: each layer whose name holds the words and is of a kind asked for, and the groups on its way. */
export function findKeep(nodes: readonly LayerNode[], words: readonly string[], kinds: ReadonlySet<string>): { keep: Set<string>; hits: string[] } {
  const keep = new Set<string>();
  const hits: string[] = [];
  const visit = (list: readonly LayerNode[], way: readonly string[]): void => {
    for (const node of list) {
      if (nameHolds(node.name, words) && (kinds.size === 0 || kinds.has(node.kind))) {
        hits.push(node.id);
        keep.add(node.id);
        for (const id of way) keep.add(id);
      }
      if (node.children) visit(node.children, [...way, node.id]);
    }
  };
  visit(nodes, []);
  return { keep, hits };
}

/** Where each of `ids` stands now, in the order given. */
export function placesOf(index: TreeIndex, ids: readonly string[]): LayerPlace[] {
  const out: LayerPlace[] = [];
  for (const id of ids) {
    const at = index.get(id);
    if (at) out.push({ id, parent: at.parent, index: at.index });
  }
  return out;
}

/** Where a layer stands, by what stands round it: its group and its neighbours there. The same place in two trees reads
 *  the same; a layer put in or taken out above it, which moves its index alone, does not read as a move. */
export function standing(nodes: readonly LayerNode[], id: string): string {
  const index = indexTree(nodes);
  const at = index.get(id);
  if (!at) return '';
  const among = at.parent === null ? nodes : index.get(at.parent)!.node.children!;
  return JSON.stringify([at.parent, among[at.index - 1]?.id ?? null, among[at.index + 1]?.id ?? null]);
}

/** `ids` in the order they stand in the tree, top to bottom, leaving out any held inside another of them. */
export function inTreeOrder(nodes: readonly LayerNode[], ids: Iterable<string>): string[] {
  const wanted = new Set(ids);
  const out: string[] = [];
  const visit = (list: readonly LayerNode[]): void => {
    for (const node of list) {
      if (wanted.has(node.id)) out.push(node.id);
      else if (node.children) visit(node.children);
    }
  };
  visit(nodes);
  return out;
}

export type DropAt = { target: string; where: 'before' | 'after' | 'into' };

/** Whether `id` is `of` or inside it. */
export function within(index: TreeIndex, id: string, of: ReadonlySet<string>): boolean {
  for (let at: string | null = id; at !== null; at = index.get(at)?.parent ?? null) if (of.has(at)) return true;
  return false;
}

/**
 * The tree after `ids` are taken out and put before, after or into `target` (at the start of a group), or null when
 * the drop is refused: a layer into itself or its own children.
 */
export function moveLayers(nodes: readonly LayerNode[], ids: readonly string[], drop: DropAt): LayerNode[] | null {
  const index = indexTree(nodes);
  const moving = new Set(inTreeOrder(nodes, ids));
  if (moving.size === 0 || !index.has(drop.target) || within(index, drop.target, moving)) return null;
  const taken: LayerNode[] = [];
  const strip = (list: readonly LayerNode[]): LayerNode[] => {
    const out: LayerNode[] = [];
    for (const node of list) {
      if (moving.has(node.id)) taken.push(node);
      else out.push(node.children ? { ...node, children: strip(node.children) } : node);
    }
    return out;
  };
  const rest = strip(nodes);
  const put = (list: readonly LayerNode[]): LayerNode[] => {
    const out: LayerNode[] = [];
    for (const node of list) {
      if (node.id !== drop.target) {
        out.push(node.children ? { ...node, children: put(node.children) } : node);
        continue;
      }
      if (drop.where === 'into') out.push({ ...node, children: [...taken, ...(node.children ?? [])] });
      else if (drop.where === 'before') out.push(...taken, node);
      else out.push(node, ...taken);
    }
    return out;
  };
  return put(rest);
}

/**
 * The tree after the chosen layers move one place up (-1) or down (+1), as it is drawn; null when none can move. Each
 * run of chosen neighbours moves as one block, past the one layer beside it: a layer or a folded group is stepped over
 * whole, an open group is entered at the end it is met by (going down as its first children, going up as its last),
 * one that has been emptied and is still open too;
 * with nothing beside it in its group, the block leaves the group, to just after it or just before it. At the end of
 * the top level a block stays.
 */
export function stepLayers(nodes: readonly LayerNode[], ids: readonly string[], by: -1 | 1, isOpen: (id: string) => boolean): LayerNode[] | null {
  const chosen = new Set(inTreeOrder(nodes, ids));
  // The run furthest from the end the move goes to first: it meets the group beside it as it was drawn, with what a
  // run inside is about to take out of it.
  const runs: string[][] = [];
  const collect = (list: readonly LayerNode[]): void => {
    let run: string[] | null = null;
    for (const node of list) {
      if (chosen.has(node.id)) {
        if (!run) runs.push((run = []));
        run.push(node.id);
        continue;
      }
      run = null;
      if (node.children) collect(node.children);
    }
  };
  collect(nodes);
  if (by < 0) runs.reverse();
  let now: readonly LayerNode[] = nodes;
  for (const run of runs) {
    const index = indexTree(now);
    const edge = index.get(by > 0 ? run[run.length - 1]! : run[0]!)!;
    const siblings = edge.parent === null ? now : index.get(edge.parent)!.node.children!;
    const beside = siblings[edge.index + by];
    const inside = beside?.children && isOpen(beside.id) ? beside.children : null;
    const last = inside?.[inside.length - 1];
    const drop: DropAt | null = inside
      ? by > 0 || !last
        ? { target: beside!.id, where: 'into' }
        : { target: last.id, where: 'after' }
      : beside
        ? { target: beside.id, where: by > 0 ? 'after' : 'before' }
        : edge.parent !== null
          ? { target: edge.parent, where: by > 0 ? 'after' : 'before' }
          : null;
    now = (drop && moveLayers(now, run, drop)) ?? now;
  }
  return now === nodes ? null : [...now];
}

/**
 * A long name cut in the middle: past 16 letters the end keeps 11 (or from the start of a word near there, so a
 * number or a year stays whole), and the start gives way. Null when the name is short enough to stand whole.
 */
export function middleCut(name: string): { head: string; tail: string } | null {
  const letters = [...name];
  if (letters.length <= 16) return null;
  let keep = 11;
  // A word that starts within three letters of that cut: the tail begins with it.
  for (let reach = 0; reach <= 3; reach += 1) {
    const longer = letters.length - keep - reach;
    const shorter = letters.length - keep + reach;
    if (letters[longer - 1] === ' ') {
      keep += reach;
      break;
    }
    if (reach > 0 && letters[shorter - 1] === ' ' && keep - reach >= 6) {
      keep -= reach;
      break;
    }
  }
  return { head: letters.slice(0, letters.length - keep).join(''), tail: letters.slice(letters.length - keep).join('') };
}
