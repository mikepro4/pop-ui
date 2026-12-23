// The sums of a list of chats: which of them a search leaves, and in which group each is drawn. Free of React and of the
// page.
import { foldWords } from './fold-words.ts';
import { keysOf } from './talk-model.ts';

export type ChatSummary = {
  id: string;
  /** What it is called. Name a chat after what was done in it. An empty one reads as a new chat. */
  title: string;
  /** What it is about: the piece, the project. */
  about?: string;
  /** When it was last written in, in words. */
  when?: string;
  /** The id of its group. */
  group: string;
  pinned?: boolean;
  /** An answer in it has not been read. */
  unread?: boolean;
  /** Work goes on in it. */
  working?: boolean;
};

export type ChatGroup = { id: string; label: string };

/** A chat as it is drawn: by a key of its own, should two of them have one id. */
export type ChatRow = { key: string; chat: ChatSummary };

/** The chats of one group. `label` is undefined for those of a group nobody named; `from` is how many are drawn before. */
export type ChatSection = { id: string; label: string | undefined; rows: readonly ChatRow[]; from: number };

export function rowsOf(chats: readonly ChatSummary[]): ChatRow[] {
  const keys = keysOf(chats);
  return chats.map((chat, i) => ({ key: keys[i]!, chat }));
}

/** What a chat is found by, kept with the chat: a search asks two thousand of them at every letter. */
const kept = new WeakMap<ChatSummary, string>();
function foundBy(chat: ChatSummary): string {
  const had = kept.get(chat);
  if (had !== undefined) return had;
  const words = foldWords(`${chat.title}\n${chat.about ?? ''}`);
  kept.set(chat, words);
  return words;
}

/** Those a search leaves: every word of it is in the title or in what the chat is about, whatever their case and accents. */
export function rowsFound(rows: readonly ChatRow[], query: string, filter?: (chat: ChatSummary, query: string) => boolean): readonly ChatRow[] {
  const words = foldWords(query).split(/\s+/).filter(Boolean);
  if (!words.length) return rows;
  return rows.filter(({ chat }) => (filter ? filter(chat, query) : words.every((word) => foundBy(chat).includes(word))));
}

/** The groups in their order, those with no chat left out, and last the chats whose group is none of these. */
export function sectionsOf(rows: readonly ChatRow[], groups: readonly ChatGroup[]): ChatSection[] {
  const held = new Map(groups.map(({ id, label }) => [id, { id, label: label as string | undefined, rows: [] as ChatRow[] }]));
  const rest = { id: '', label: undefined, rows: [] as ChatRow[] };
  for (const row of rows) (held.get(row.chat.group) ?? rest).rows.push(row);
  let from = 0;
  return [...held.values(), rest].flatMap((section) => {
    const before = from;
    from += section.rows.length;
    return section.rows.length ? [{ ...section, from: before }] : [];
  });
}

/** The one in hand after the row `gone` has left the list: the next that is still there, else the one before. */
export function rowAfter(gone: string, was: readonly ChatRow[], now: readonly ChatRow[]): ChatRow | undefined {
  const at = was.findIndex((row) => row.key === gone);
  const here = new Map(now.map((row) => [row.key, row]));
  const stays = ({ key }: ChatRow): boolean => here.has(key);
  const next = at < 0 ? undefined : (was.slice(at).find(stays) ?? was.slice(0, at).findLast(stays));
  return next && here.get(next.key);
}
