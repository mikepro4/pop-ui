// What is said of a load, and in what order what it needs is listed. Nothing here knows of a page: given what a store
// knows and the words, the badge's line, what is read out of it and the list's order come out.
import type { FeedbackMessages } from './feedback-messages.ts';
import { cameOf, onItsWay, type Need, type NeedState, type ReadinessSnapshot } from './readiness-store.ts';

/** What the badge says, and what stands before its words: a ring that fills, a dot, or nothing. */
export type BadgeLook = {
  state: 'loading' | 'playable' | 'offline' | 'failed' | 'here';
  /** Beside the ring or the dot. */
  words: string;
  /** For a reader. */
  name: string;
};

/** What counts for playing: what is needed soon, or everything when nobody said what that is. */
const soonOf = (needs: readonly Need[]): readonly Need[] => {
  const soon = needs.filter((need) => need.soon);
  return soon.length ? soon : needs;
};

/** Whether what is needed soon is here while the rest is on its way. */
const playable = (now: ReadinessSnapshot): boolean => now.soonReady && now.ready < now.total && now.needs.some((need) => need.soon);

/**
 * The badge's line, or null while it has none and gives way to what stands in its place at rest. `open`: its list is, and
 * it stays to be pressed again whatever becomes of the load.
 */
export function badgeLook(now: ReadinessSnapshot, words: FeedbackMessages, open: boolean): BadgeLook | null {
  if (!now.shown && !open) return null;
  const line = (state: BadgeLook['state'], lead: string, count: string): BadgeLook => ({ state, words: `${lead} · ${count}`, name: `${lead}: ${count}` });
  if (now.offline && now.ready < now.total) {
    const soon = soonOf(now.needs);
    return line('offline', words.offline, words.ofTotal(soon.filter((need) => need.state === 'ready').length, soon.length));
  }
  if (now.failed > 0) return { state: 'failed', words: words.failedCount(now.failed), name: words.failedCount(now.failed) };
  if (now.done) return { state: 'here', words: words.everythingHere, name: words.everythingHere };
  const count = words.ofTotal(now.ready, now.total);
  if (playable(now)) return line('playable', words.readyToPlay, count);
  return { state: 'loading', words: count, name: `${words.loading}: ${count}` };
}

/** What has been read out of a load, so that each thing is said once. */
export type Said = { load: boolean; playable: boolean; offline: boolean; failed: ReadonlySet<string> };

export const NOTHING_SAID: Said = { load: false, playable: false, offline: false, failed: new Set() };

/** Words that end as a sentence does. */
export const sentence = (words: string): string => (/[.!?…。！？]$/.test(words) ? words : `${words}.`);

/**
 * What a snapshot gives to read out after what was said before: that a load is shown, that it can be played, that
 * everything is here, that there is no connection, and each thing that could not load, by its name and its reason when it
 * is one. Never a count that goes on, and nothing of a load that is over before anything could be said of it.
 */
export function toSay(was: Said, now: ReadinessSnapshot, words: FeedbackMessages): { said: Said; line: string } {
  const lines: string[] = [];
  const failed = now.needs.filter((need) => need.state === 'failed');
  const fresh = failed.filter((need) => !was.failed.has(need.id));
  const load = was.load ? !now.done : now.shown && now.needs.some((need) => onItsWay(need.state));
  const offline = load && now.offline;
  const soon = load && playable(now) && now.failed === 0;
  if (load && !was.load) lines.push(words.loadingNeeds);
  if (offline && !was.offline) lines.push(badgeLook(now, words, true)!.name);
  if (fresh.length === 1) lines.push(`${fresh[0]!.name}: ${sentence(words.couldNotLoad)} ${fresh[0]!.reason ?? words.noReason}`);
  else if (fresh.length) lines.push(words.failedCount(now.failed));
  if (soon && !was.playable) lines.push(words.readyToPlay);
  if (was.load && !load && now.ready === now.total) lines.push(words.everythingHere);
  return { said: { load, playable: load && (was.playable || soon), offline, failed: new Set(failed.map((need) => need.id)) }, line: lines.map(sentence).join(' ') };
}

/** One kind's needs, in the order they are listed. */
export type NeedGroup = { kind: string; needs: readonly Need[] };

/** What asks for a person first: what could not load, what is coming, what waits, what is here. */
const TURN: Record<NeedState, number> = { failed: 0, loading: 1, preparing: 1, waiting: 2, ready: 3 };

/**
 * The needs by kind, each kind's in their turn, and the kinds in the turn of their first; in each turn as they were told
 * of, and the kinds as they were given. With `stood`, each stays where it stood (a hand is over them, or the keyboard is
 * on one): what is new comes last of its kind, and what has gone leaves.
 */
export function groupNeeds(needs: readonly Need[], kinds: Readonly<Record<string, unknown>>, stood?: readonly NeedGroup[]): NeedGroup[] {
  const byKind = new Map<string, Need[]>();
  for (const need of needs) {
    const group = byKind.get(need.kind);
    if (group) group.push(need);
    else byKind.set(need.kind, [need]);
  }
  if (stood) {
    const at = new Map<string, number>();
    for (const group of stood) for (const need of group.needs) at.set(need.id, at.size);
    const place = (need: Need): number => at.get(need.id) ?? at.size;
    const order = new Map(stood.map((group, i) => [group.kind, i]));
    return Array.from(byKind, ([kind, of]) => ({ kind, needs: of.sort((a, b) => place(a) - place(b)) })).sort((a, b) => (order.get(a.kind) ?? order.size) - (order.get(b.kind) ?? order.size));
  }
  const given = Object.keys(kinds);
  const rank = (kind: string): number => (given.includes(kind) ? given.indexOf(kind) : given.length);
  const turn = (need: Need): number => TURN[need.state];
  return Array.from(byKind, ([kind, of]) => ({ kind, needs: of.sort((a, b) => turn(a) - turn(b)) })).sort((a, b) => turn(a.needs[0]!) - turn(b.needs[0]!) || rank(a.kind) - rank(b.kind));
}

/** How many of them are here. */
export const hereOf = (needs: readonly Need[]): number => needs.filter((need) => need.state === 'ready').length;

/**
 * The list's foot: how much of what it lists has come, in bytes where they are known and by count where not, and the time
 * left (`left`, null where it is not of what is listed). Of what could not load nothing has come.
 */
export function footOf(needs: readonly Need[], left: number | null, offline: boolean, words: FeedbackMessages): string {
  let all = 0;
  let got = 0;
  for (const need of needs) {
    const bytes = need.bytes ?? 0;
    all += bytes;
    if (need.state !== 'failed') got += bytes * cameOf(need);
  }
  const here = hereOf(needs) === needs.length;
  const size = all > 0 ? words.sizeOf(got, all) : here ? '' : words.ofTotal(hereOf(needs), needs.length);
  const last = here ? '' : offline ? words.offline : left !== null && needs.some((need) => onItsWay(need.state)) ? words.secondsLeft(left) : '';
  return [here ? words.everythingHere : '', size, last].filter(Boolean).join(' · ');
}
