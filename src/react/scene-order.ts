// A film's scenes put into another order: some of them, taken as one block in the order they stand in, to a place
// among the rest. Pure functions, safe on a server: a drag asks them on every move, the keys once.

/** The order with the carried scenes standing together before the `slot`-th of those left (the end: as many as are left). */
export function insertBlock(ids: readonly string[], carried: ReadonlySet<string>, slot: number): string[] {
  const left = ids.filter((id) => !carried.has(id));
  const block = ids.filter((id) => carried.has(id));
  const at = Math.min(left.length, Math.max(0, slot));
  return [...left.slice(0, at), ...block, ...left.slice(at)];
}

/** Where a block would stand among scenes of these widths: the start nearest to `x`, both in px from the strip's own. */
export function nearestSlot(widths: readonly number[], x: number): number {
  let start = 0;
  let slot = 0;
  for (const [i, w] of widths.entries()) {
    // Past the middle of a scene the place after it is the nearer.
    if (x <= start + w / 2) return slot;
    start += w;
    slot = i + 1;
  }
  return slot;
}

/**
 * The carried scenes one place earlier (−1) or later (1), gathered at the one that leads: null where there is none.
 * Scenes that stand apart come together beside the scene they pass.
 */
export function stepBlock(ids: readonly string[], carried: ReadonlySet<string>, by: -1 | 1): string[] | null {
  const own = ids.flatMap((id, i) => (carried.has(id) ? [i] : []));
  if (!own.length || own.length === ids.length) return null;
  const lead = by < 0 ? own[0]! : own[own.length - 1]!;
  // Those left standing before the one that leads.
  const before = by < 0 ? lead : lead - (own.length - 1);
  const slot = before + by;
  return slot < 0 || slot > ids.length - own.length ? null : insertBlock(ids, carried, slot);
}

/** Where each scene stands while a block is carried: how far from its own place, in px, by its place in the film. */
export function carriedShifts(places: { x: readonly number[]; w: readonly number[] }, carried: readonly number[], blockAt: number, slot: number): Map<number, number> {
  const shifts = new Map<number, number>();
  const block = new Set(carried);
  let own = blockAt;
  for (const i of carried) {
    shifts.set(i, own - (places.x[i] ?? 0));
    own += places.w[i] ?? 0;
  }
  const wide = own - blockAt;
  let start = 0;
  let k = 0;
  for (let i = 0; i < places.x.length; i += 1) {
    if (block.has(i)) continue;
    const at = start + (k >= slot ? wide : 0);
    if (at !== places.x[i]) shifts.set(i, at - places.x[i]!);
    start += places.w[i] ?? 0;
    k += 1;
  }
  return shifts;
}

/** What stands in the place of one that has left a list: the next after it that is still there, else the last before it. */
export function inPlaceOf(order: readonly string[], id: string, stays: (id: string) => boolean): string | undefined {
  const at = order.indexOf(id);
  if (at < 0) return undefined;
  return order.slice(at).find(stays) ?? order.slice(0, at).findLast(stays);
}
