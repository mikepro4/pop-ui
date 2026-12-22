// A surface over the editor with keys of its own (a sheet, a player filling the window): while it has them, what is bound at
// the window is deaf, but for the keys it lists. Apart from the registry, so that a history that hears its own ⌘ Z can ask.
import { asOne } from './key-names.ts';

type Quiet = { but: () => readonly string[]; since: number };
const quiets = new WeakMap<Document, Set<Quiet>>();

let turns = 0;
/** One count for what must be told apart by which came first: what is bound, a press, a quiet. */
export const nextTurn = (): number => (turns += 1);

/** From now until what it returns is called, only what `but` lists is heard at the window: keys as they are written, or
 *  commands. The list is read at each press. */
export function hush(doc: Document, but: () => readonly string[]): () => void {
  const quiet: Quiet = { but, since: nextTurn() };
  const all = quiets.get(doc) ?? new Set();
  quiets.set(doc, all.add(quiet));
  return () => void all.delete(quiet);
}

/** Whether a key bound at the window is deaf now. With several quiets at once, each must list it. */
export const isHushed = (doc: Document, keys: string, command?: string): boolean =>
  [...(quiets.get(doc) ?? [])].some(({ but }) => !but().some((one) => one === command || asOne(one) === asOne(keys)));

/** When the last quiet began; 0 with none. A press before it was in what the quiet surface now covers. */
export const hushedSince = (doc: Document): number => Math.max(0, ...[...(quiets.get(doc) ?? [])].map((quiet) => quiet.since));
