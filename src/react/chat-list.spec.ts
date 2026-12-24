import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'ChatList',
  family: 'chat',
  release: '0.3',
  entry: '/draft',
  exports: [
    'ChatList',
    'ChatSummary',
    'ChatListProps',
    'ChatGroup',
  ],
  purpose: 'The chats of a piece or a place in one list: a search, New chat, then groups (pinned, this piece, earlier) of rows with each chat’s name, what it is about and when; rename, pin and delete on each.',
  anatomy: [
    { part: 'Surface', measure: 'In a Chat’s `list`: a Popover on the raised ground, 4 px under the head and 8 px in from the window’s sides, at most 420 px wide and 70% of the window’s height, its rows alone scrolling', note: 'By itself it is a column of a page, on the panel’s ground, as wide as what it stands in' },
    { part: 'Search', measure: 'A 28 px field on the well, radius 7, 8 px in from the sides: a 12 px search icon, 12 px words, a button that clears it while it holds any' },
    { part: 'New chat', measure: 'A 28 px row: a 12 px plus, “New chat”, its key (⇧ ⌘ J) at the end in ink 3', note: 'Only where `onNew` is given' },
    { part: 'Group label', measure: '11 px weight 600 in ink 3, 8 px sides, 8 px above and 4 below' },
    { part: 'Row', measure: '40 px tall, straight (radius 0), full width, 8 px sides, a hairline along the top of every row but the first of its group; the name at 12 px weight 500 in ink 1, cut; under it what it is about and when at 11 px in ink 2, the first cut before the second', note: 'After the name a 9 px box whose room is always kept: a 6 px accent dot when unread, a 9 px ring at work' },
    { part: 'Row actions', measure: 'Pin, Rename and Delete, each where its callback is given: 24 px, 2 px apart, over the row’s end, the words fading out under them; Delete behind a divider (6 px each side)', note: 'The pointer’s alone; none under a finger' },
    { part: 'Rename', measure: 'A 24 px field in place of the row’s words, with the name in it' },
  ],
  api: `import type { JSX, Ref } from 'react';
// MenuEntry: see Menu.

export function ChatList(props: ChatListProps): JSX.Element;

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

export type ChatListProps = {
  /** The chats, those of a group in the order they are drawn in. */
  chats: readonly ChatSummary[];
  /** The groups in their order. One with no chat in it is not drawn; a chat of none of them stands last, under no label.
   *  Chats that were deleted and can be had back are a group of your own ("Deleted"), with a line in \`menu\` that does it. */
  groups: readonly ChatGroup[];
  /** The chat that is open now. */
  current?: string | null;
  onOpen(id: string): void;
  /** Left out, there is no New chat. */
  onNew?(): void;
  /** Told of the name as it was typed, without the room round it; not of an empty one, nor of the one it has. A double click
   *  on a name writes it, or its pencil, F2 and its menu; under a chat's title, where the first press opens the chat and
   *  closes the list, only those three do. */
  onRename?(id: string, title: string): void;
  /** Ask before you take it away, if you like: the chat stands in the list until it is in \`chats\` no longer. */
  onDelete?(id: string): void;
  onPin?(id: string, pinned: boolean): void;
  query?: string;
  defaultQuery?: string;
  onQuery?(query: string): void;
  /** What a search leaves. Default: every word of it is in the title or in \`about\`, whatever its case and accents. */
  filter?(chat: ChatSummary, query: string): boolean;
  /** More lines for a chat's menu, after its own. */
  menu?(chat: ChatSummary): readonly MenuEntry[];
  /** They are still coming: skeleton rows stand where they will be. Those that are here already stay. */
  loading?: boolean;
  /** Its name to assistive technology. Default "Chats". */
  label?: string;
  ref?: Ref<HTMLDivElement>;
};

export type ChatGroup = {
  id: string;
  label: string;
};`,
  example: `function Chats({ chats, open, current }: { chats: readonly ChatSummary[]; open: (id: string) => void; current: string }) {
  const [all, setAll] = useState(chats);
  return (
    <ChatList chats={all} current={current} onOpen={open}
      groups={[{ id: 'pinned', label: 'Pinned' }, { id: 'here', label: 'This piece' }, { id: 'earlier', label: 'Earlier' }]}
      onRename={(id, title) => setAll((list) => list.map((c) => (c.id === id ? { ...c, title } : c)))}
      onDelete={(id) => setAll((list) => list.filter((c) => c.id !== id))} />
  );
}`,
  contract: [
    'The chats and their groups are the consumer’s; the list draws the groups in the order given and skips an empty one. A chat of none of them stands last, under no label.',
    'With more than 40 chats, only the rows in view and a few on either side are in the page.',
    'A press on a row opens it (onOpen); the current chat has the chosen fill. In a Chat’s `list`, opening a chat or New chat closes the list and puts the keyboard in the chat’s field.',
    'Rename (F2, the row’s pencil, its menu) turns the name into a field in place: ↵, or leaving the field, calls onRename with the trimmed name (nothing if empty or unchanged), Esc puts it back. Delete calls onDelete (asking first is the consumer’s). Pin calls onPin.',
    'Search filters as the person types: every word of it is in the title or in `about`, whatever its case and accents, unless `filter` says otherwise. Esc clears it; a second Esc is the Popover’s, and closes that.',
    'The keyboard stays in the search while the arrows go through the rows, so a letter typed at any moment is searched for.',
    'Never: fetches, stores or deletes a chat; keeps its own copy of the chats; wraps a name onto two lines.',
  ],
  states: [
    { state: 'rest', shows: 'Search, New chat, the groups with their rows parted by hairlines; the current chat on the chosen fill.' },
    { state: 'hover', shows: 'A row one step of fill in 140 ms and its actions over its end.' },
    { state: 'pressed', shows: 'The row takes the pressed fill; nothing scales (a list row).' },
    { state: 'focus', shows: 'The search has a 1.5 px accent ring; with a row in hand the ring is inside that row instead, and its actions are shown.' },
    { state: 'loading', shows: 'Six skeleton rows of the rows’ height, while there are no chats yet; chats that are here stay.' },
    { state: 'unread', shows: 'A 6 px accent dot after the name, which does not move for it.' },
    { state: 'working', shows: 'A 9 px ring after the name, in the dot’s place: work goes on in that chat.' },
    { state: 'empty', shows: 'No chats: messages.chat.noChats (“No chats yet”); no match: messages.chat.noneFound(query).' },
  ],
  keys: [
    { keys: '↑ ↓', does: 'With the keyboard in the search: the row before or after, the first by ↓. ↑ from the first is back in the search.' },
    { keys: 'Home', does: 'The first row, with a row in hand; otherwise it is the text’s.' },
    { keys: 'End', does: 'The last row, with a row in hand; otherwise it is the text’s.' },
    { keys: '← →', does: 'With words in the search and a row in hand: back to the text, and its caret moves.' },
    { keys: '↵', does: 'Open the row in hand; with none, the first that was found. While renaming, keep the name.' },
    { keys: 'F2', does: 'Rename the row in hand (onRename).' },
    { keys: '⇧ ⌘ J', does: 'With the keyboard in the list: a new chat (onNew).' },
    { keys: '⌘ ⌫', does: 'Delete the row in hand (onDelete). While the search holds words, it is the text’s.' },
    { keys: 'Type', does: 'Search: letters go to the field from anywhere in the list.' },
    { keys: 'Esc', does: 'While renaming: put the name back. Otherwise clear the search; again, close the Popover it stands in.' },
    { keys: '⇧ F10', does: 'The menu of the row in hand; the Menu key does the same.' },
  ],
  pointer: [
    'Press a row: open it. Rest: its actions over its end.',
    'Double-click the name: rename. Not in a Chat’s `list`, where the first press opens the chat and closes the list.',
    'Right click a row: its menu (Rename, Pin or Unpin, Delete, then `menu`), never the browser’s.',
  ],
  touch: [
    'In a Chat’s `list` it stands in a Sheet.',
    'Rows of 56 px with 15 px names. No buttons over a row: they are lines of the menu that a hold opens. The search stays over the rows as they scroll.',
  ],
  a11y: {
    role: 'A search field (role combobox) that keeps the keyboard and names the row in hand by aria-activedescendant, over a listbox of options, each group a role group with its label. The current chat has aria-selected and aria-current.',
    name: 'The listbox `label`, default messages.chat.chats (“Chats”); the search messages.chat.findChat; each option its title, what it is about, when, then “working” and “new answer” where they are so.',
    says: 'Half a second after typing rests, how many were found (“3 chats”) or that none was, politely.',
    notes: [
      'The row actions are reached by their keys (F2, ⌘ ⌫) and by the row’s menu, never by ⇥: an option of a listbox holds no control, so the buttons over it are hidden from assistive technology.',
    ],
  },
  tokens: [
    '--pu-ground-raised',
    '--pu-shadow-float',
    '--pu-radius-xl',
    '--pu-radius-control',
    '--pu-line',
    '--pu-hairline',
    '--pu-well',
    '--pu-well-hover',
    '--pu-fill-chosen',
    '--pu-press',
    '--pu-accent',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-ink-3',
    '--pu-control-md',
    '--pu-control-sm',
    '--pu-type',
    '--pu-type-sm',
    '--pu-focus-ring',
    '--pu-chatlist-dot',
    '--pu-chatlist-row',
    '--pu-chatlist-naming',
    '--pu-chatlist-ground',
    '--pu-chatlist-side',
    '--pu-chatlist-fill',
    '--pu-chatlist-fade',
  ],
  doDont: [
    { do: 'Keep rows straight with a real border-top between them.', dont: 'Round the rows and draw the line as a one-edge shadow: it bends at the corners.' },
    { do: 'Name a chat after what was done, and let the person rename it.', dont: 'Name it after the first words typed.' },
    { do: 'Show the actions on hover over the row’s end.', dont: 'Draw three icons on every row at rest.' },
  ],
  size: 39939,
};
