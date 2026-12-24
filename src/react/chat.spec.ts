import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Chat',
  family: 'chat',
  release: '0.3',
  entry: '/draft',
  exports: [
    'Chat',
    'ChatMessages',
    'ChatHousing',
    'ChatPlace',
    'ChatBounds',
    'ChatProps',
    'CHAT_MESSAGES',
    'ChatDock',
  ],
  purpose: 'The window of a chat beside an editor, in three housings drawn by one component: docked in a column, floating as a window that moves and resizes by every edge, and folded to one field (or to a round button). The head, the talk and the composer are the same elements in each, so the conversation, where it was scrolled and what was typed stay when the housing changes.',
  anatomy: [
    { part: 'Frame', measure: 'Radius 12 (the asset radius) as a superellipse; the panel ground; docked: an even 1 px ring of the line; floating: a fine ring and two shadows', note: 'A CSS container named pu-chat, so what stands in it can be laid out by the chat’s own size' },
    { part: 'Head', measure: '40 px tall (touch 44), 6 px in from each side, a straight hairline under it across the frame’s inner width', note: 'Floating: its empty parts move the window; the cursor over them stays the arrow' },
    { part: 'Title', measure: 'The chat’s name at 12 px weight 600, cut with an ellipsis; with `list` it is a button of 28 px, as wide as its words, with a 12 px chevron in ink 3', note: 'Opens `list` (a ChatList) in a Popover 4 px under the head, 8 px in from the frame’s sides' },
    { part: 'Actions', measure: 'Your `actions`, a divider (1 × 16 px, 6 px each side), Larger and Fold: IconButtons of 24 px, 2 px apart, at the end', note: 'Fold is the last; Larger is there only while the chat floats' },
    { part: 'Body', measure: 'Takes the rest, and scrolls' },
    { part: 'Composer area', measure: 'Padding 0 8 8 px; 6 px between the suggestions, a waiting line and the Composer' },
    { part: 'Docked', measure: '340 px wide at first, 300 to 480 by its inner edge, as tall as what it stands in' },
    { part: 'Floating', measure: '380 × 560 at first; 320 × 400 least; 640 wide and 85% of the container’s height greatest; 8 px from the container’s edges; into a corner when let go within 48 px of both its sides', note: 'Larger: up to 960 wide, the container’s height less 8 px at the head and the foot, centred, its words and its field in a column of at most 720; neither moved nor resized while large' },
    { part: 'Edges', measure: 'A 6 px zone straddling the frame’s line on each side (14 px in from the corners), a 16 × 16 px zone at each corner; on hover a 2 px accent line, while dragging the line and a tag with the size', note: 'Docked: the inner edge alone, in the middle of the gap beside it. The top edge of the Composer is one more, docked and floating: it makes the field taller' },
    { part: 'Folded field', measure: 'As wide as the docked column (340): the last answer as a 28 px line (radius 10), 6 px over a 40 px field (radius 12); the field is the Composer in its one-line form, Send 28 px, Open 24 px', note: 'A floating window folds to the corner it is nearest; a docked one to the foot at its own side, 16 px in. At the top the line is under the field' },
    { part: 'Folded button', measure: 'The ChatButton, 40 px, in the corner at the end of the foot, 16 px in (at the start with a dock at the start)', note: '`foldTo` button' },
    { part: 'Motion', measure: 'Between housings, into a corner and to Larger: left, top, width and height in 360 ms on the out curve; none under reduced motion' },
    { part: 'Touch', measure: 'A Sheet with a 44 px head: folded at its lowest height, open at half or full; the composer over the keyboard' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';
// SheetProps: see Sheet.
// MenuEntry: see Menu.
// RenderProp: see Value.

export function Chat(props: ChatProps): JSX.Element;

export type ChatMessages = {
  /** The chat's name, when it is given no label: its landmark's, and the log's. */
  chat: string;
  /** The round button's name, and what opens a folded chat. */
  open: string;
  fold: string;
  /** Larger, and back to its place: the window's button and its menu's line. */
  larger: string;
  smaller: string;
  /** The name of an edge that resizes the window; its value is \`size\`. */
  resize: string;
  /** The same of the edge that makes the field taller. */
  resizeField: string;
  /** The tag beside an edge being dragged, "380 × 560"; a width alone is said with its unit, "340 px". */
  size: (width: number, height?: number) => string;
  /** The menu's four corners. \`mirrored\` is true where the page reads from right to left: there the start is the right. */
  snapTo: (corner: 'top-start' | 'top-end' | 'bottom-start' | 'bottom-end', mirrored?: boolean) => string;
  /** After the round button's name while an answer waits to be read: "Open the chat, new answer". */
  newAnswer: string;
  /** The name of a message of the person's own, and of one by whoever answers: "Ada said". */
  you: string;
  said: (name: string) => string;
  /** The name of an answer that is still arriving: "Ada is answering". */
  answering: (name: string) => string;
  /** The pill that goes down to the newest words. */
  latest: string;
  copy: string;
  copied: string;
  /** What Copy says where the browser keeps its clipboard to itself. */
  copyFailed: string;
  /** One answer is one step: taken back whole, and put back whole. */
  undoThis: string;
  redoThis: string;
  /** In place of the count of changes, once an answer is taken back. */
  takenBack: string;
  /** The line under what an answer changed: "3 changes, one step". */
  changes: (count: number) => string;
  /** The same as a sentence, at the end of what a screen reader hears: "3 changes." */
  changesSaid: (count: number) => string;
  /** The name of the button that is a changed thing: "Slower title, Scene 1: go to it". */
  goTo: (where: string) => string;
  /** The first line of a changed thing's own menu. */
  goToIt: string;
  backToHere: string;
  tryAgain: string;
  goOn: string;
  /** Beside Try again and Go on, when an answer that did not finish had changed something. */
  undoDone: string;
  /** An answer's end when the consumer gives no reason of its own. */
  ended: Readonly<Record<'failed' | 'stopped', string>>;
  /** A finished answer as a screen reader hears it, once and whole. \`who\` is \`said(name)\`; \`after\` a reason or a count. */
  spoken: (who: string, text: string, after?: string) => string;
  /** The fold of a long answer. */
  showAll: string;
  showLess: string;
  /** Under a question's replies, and after the name of the one that was given. */
  typeYourOwn: string;
  yourAnswer: string;
  /** The name of the list of what goes, or went, with a message. */
  attached: string;
  working: string;
  stop: string;
  stopNamed: (name: string) => string;
  /** The one action of a job, by the job's name: "Try again, Tall film". */
  actionNamed: (action: string, name: string) => string;
  /** The seconds of work, written once a second: "38 s", "2 min 5 s". */
  seconds: (count: number) => string;
  /** The line that work folds to: "4 steps". */
  steps: (count: number) => string;
  /** After a step's own words, for a screen reader: "step 2 of 3, now". \`state\` is one of \`stepStates\`. */
  stepOf: (step: number, count: number, state: string) => string;
  /** \`stopped\` is the step that work was stopped at; \`to-come\`, one of a card's that is not next yet. */
  stepStates: Readonly<Record<'done' | 'now' | 'next' | 'failed' | 'stopped' | 'to-come', string>>;
  /** A job's state in a word: it waits for something, it waits its turn, it is being made, and its three ends. */
  jobState: Readonly<Record<'waiting' | 'queued' | 'making' | 'done' | 'failed' | 'stopped', string>>;
  /** Said once as a job's state changes: "Square film: Done", "Tall film failed: The picture was too large." */
  jobSaid: (title: string, state: string, why?: string) => string;
  keep: string;
  kept: (name: string) => string;
  /** The option goes with the next message. */
  referTo: string;
  fullScreen: string;
  /** The field's name. */
  message: string;
  send: string;
  /** Send's words while an answer is being made. */
  sendAfter: string;
  /** The button of what can go with a message, and the name of the same list under a typed slash. */
  add: string;
  leaveOut: (label: string) => string;
  /** How many things go with the message, where there is no room to show them: "2 attached". */
  attachedCount: (count: number) => string;
  /** The list of messages that go after the answer; and one of them: "Waiting: And the ending too". */
  waiting: string;
  waitingText: (text: string) => string;
  edit: string;
  removeWaiting: string;
  /** The row of next steps that came with an answer: by whom, and when nobody is named. */
  writtenBy: (name: string) => string;
  nextSteps: string;
  why: (reason: string) => string;
  /** A next step's own menu. */
  sendIt: string;
  putInField: string;
  notThis: string;
  /** The title of the sheet about whoever answers. */
  whoAnswers: string;
  answerer: Readonly<Record<'connected' | 'working' | 'connecting' | 'not-connected' | 'update' | 'offline', string>>;
  /** The chip's name: "Ada, a detail: Connected". */
  answererNamed: (name: string, detail: string | undefined, state: string) => string;
  /** Said once as the state changes: "Ada, not connected". */
  answererSaid: (name: string, state: string) => string;
  chats: string;
  /** The search field's name and its placeholder. */
  findChat: string;
  newChat: string;
  rename: string;
  delete: string;
  pin: string;
  unpin: string;
  noChats: string;
  noneFound: (query: string) => string;
  clearFind: string;
  /** Said as a search settles: "3 chats". */
  chatsCount: (count: number) => string;
  /** A chat's marks as a screen reader hears them after its name. */
  chatMarks: Readonly<Record<'unread' | 'working', string>>;
};

/** Where a chat is: a column of the page, a window over it, or folded to its field. */
export type ChatHousing = 'docked' | 'floating' | 'folded';

/** A floating window's place in its container: from the container's top left, in CSS pixels. */
export type ChatPlace = {
  x: number;
  y: number;
  w: number;
  h: number;
};

/** How small and how large a person can make a floating window. */
export type ChatBounds = {
  minW: number;
  minH: number;
  maxW: number;
  maxH: number;
};

export type ChatProps = {
  /** A column of the page, a window over it, or folded to its field. */
  housing: ChatHousing;
  /** Asked for by Fold, Open and the key: give it back as \`housing\`. Left out, the chat neither folds nor opens. */
  onHousing?(housing: ChatHousing): void;
  /** What Open opens when the chat has been folded for as long as the page is there. Default floating. */
  openTo?: 'docked' | 'floating';
  /** What it is folded to: its field, with the last answer over it, or a round button (ChatButton), where a page has no
   *  room for that. What is typed stays, and is not to be seen in the button. Default field. */
  foldTo?: 'field' | 'button';
  /** The chat's name, in its head. */
  title: string;
  /** What the title opens: the other chats (ChatList). Left out, the title is only words. */
  list?: ReactNode;
  listOpen?: boolean;
  onListOpen?(open: boolean): void;
  /** Icon buttons in the head, before Larger and Fold. */
  actions?: ReactNode;
  /** What is said (Talk), or what stands in its place while nobody answers (StepsCard). */
  children: ReactNode;
  /** What is typed: a Composer, and over it whatever goes with it (Suggestions). */
  composer: ReactNode;
  /** Folded, the last answer in one line over the field. It is said to a screen reader as it comes, once. */
  last?: string;
  /** Folded while work goes on: the step it is at, and when it began (ms since the epoch), in the place of \`last\`. */
  working?: {
    step: string;
    startedAt?: number;
  } | null;
  /**
   * Where the floating window stands and how large it is. A place given anew moves it there; what a person makes of it
   * stands whether it is given back or not. A place kept on a larger screen is fitted into this one.
   */
  place?: ChatPlace;
  defaultPlace?: ChatPlace;
  /** At each frame of a move or a resize, for what goes along with it. Set no state here. */
  onPlaceInput?(place: ChatPlace): void;
  /** Once, when it was let go, or moved by a key or from the menu. */
  onPlace?(place: ChatPlace): void;
  /** How small and how large a person can make it. Default 320 × 400 to 640 × 85% of what it stands in. */
  bounds?: Partial<ChatBounds>;
  /** Kept free at the top of what it stands in: a bar of the application's. Default 8. */
  top?: number;
  /** The floating window at its largest, in the middle. Left out, the chat keeps it itself. */
  large?: boolean;
  onLarge?(large: boolean): void;
  /** Docked, how wide it is. As with \`place\`, given anew it is taken. */
  dockWidth?: number;
  defaultDockWidth?: number;
  onDockInput?(width: number): void;
  onDockWidth?(width: number): void;
  /** Docked: its side (default end), the least and the most of its width, and what a double press gives back. Default 300
   *  to 480, 340. */
  dock?: ChatDock;
  /** Opens the chat with the keyboard in its field, and folds it. Default ⌘ J; false for none. */
  keys?: string | false;
  /** What it is under a finger: a sheet, with these of its own, or (false) nothing at all. */
  sheet?: Omit<SheetProps, 'children'> | false;
  /** Its name to assistive technology. Default "Chat". */
  label?: string;
  /** More lines for the window's own menu. */
  menu?: readonly MenuEntry[];
  ref?: Ref<HTMLElement>;
  render?: RenderProp<{
    housing: ChatHousing;
    large: boolean;
  }>;
};

export const CHAT_MESSAGES: ChatMessages;

/** The column a docked chat is: its side, how narrow and how wide it can be made, and what a double press gives back. */
export type ChatDock = {
  side?: 'start' | 'end';
  min?: number;
  max?: number;
  rest?: number;
};`,
  example: `function Assistant({ turns, onSend, onStop }: { turns: readonly Turn[]; onSend: (message: ComposerSend) => void; onStop: () => void }) {
  const [housing, setHousing] = useState<ChatHousing>('floating');
  const [text, setText] = useState('');
  const working = turns.some((t) => (t.kind === 'answer' && t.state === 'arriving') || t.kind === 'steps');
  return (
    <Chat housing={housing} onHousing={setHousing} title="A calmer opening"
      composer={
        <>
          <Suggestions items={text || working ? [] : nextOf(turns)} onPick={(s) => onSend({ text: s.text, attachments: [] })} />
          <Composer value={text} onChange={setText} working={working} onStop={onStop}
            onSend={(message) => { onSend(message); setText(''); }}
            end={<AnswererChip name="Ada" state={working ? 'working' : 'connected'} />} />
        </>
      }>
      <Talk turns={turns} onStop={onStop} />
    </Chat>
  );
}`,
  contract: [
    'One component, three housings. The head, the body and the composer area stay mounted at the same place in the tree when the housing changes, so the conversation, the scroll position, the draft and the caret stay. Only between a window and a sheet, as the touch scope comes or goes, are they made anew; a draft the Composer keeps itself goes along.',
    'The housing is controlled. Fold (the − button, ⌘ J, the window’s menu) calls onHousing("folded"); Open (the folded line, the field’s Open button, ⌘ J, the menu, the ChatButton) calls onHousing with the housing it was folded from, or `openTo` when it was never open. Without onHousing there is no Fold and no key.',
    'Folded to a field, the field is the same Composer in its one-line form (it carries data-housing="folded"): what was typed in the window is in the field, and ↵ there sends as it does in the window. Whatever else is in `composer` is hidden. Folded to a button, the Composer is hidden too and stays mounted, so the draft waits.',
    'Floating: dragged by its head (never by a button or a field in it) and resized by four edges and four corners, each through usePointerDrag. While the pointer moves only CSS variables on the root are written and onPlaceInput is called; React renders nothing. On release onPlace is called once, if the place is another.',
    'The window stays whole and inside its container (8 px from its edges and under `top`), whatever happens to the container’s size: the nearest box round it that is positioned, or the browser’s window. A size or place that had to give way comes back with the room. Resizing by an edge keeps the opposite edge where it was.',
    'Docked: its inner edge resizes it between dock.min and dock.max (300 to 480); a double-click on the edge returns it to dock.rest (340); onDockInput is called at each frame, for what is beside it to follow without a render; onDockWidth once on release.',
    'Esc during a move or a resize puts the window back where it was (onPlaceInput with the old place, no onPlace). Esc otherwise is never the window’s: in the field it stops the work or leaves the field (Composer); the chat never closes on Esc.',
    'Larger (floating only) is its button, a double press on the head, or a line of the window’s menu; Smaller returns it to its place. `large` and onLarge control it; without them the Chat keeps it itself.',
    'Where the keyboard goes: opened by a person, into the field (under a finger, onto the talk, so that no keyboard comes up). Folded by the key, into the folded field; by a press of the pointer, to the page, unless it was in the field, which keeps it.',
    'Files dropped anywhere on the chat go to the Composer’s onFiles.',
    'A right click that nothing in the chat has answered opens the window’s own menu: Larger or Smaller while it floats, Fold or Open, the four corners while it floats, then `menu`. The talk and the field have menus of their own.',
    'Under the touch scope the Chat is a Sheet that is never dismissed, only lowered: pulled down to its lowest height it is folded, pulled up it is open, and onHousing is told of both. With sheet={false} nothing is drawn there.',
    'Never: sends, stores or fetches a message; knows who or what answers; holds the conversation (the turns come in through Talk); resizes itself to its content; closes on Esc.',
  ],
  states: [
    { state: 'rest', shows: 'The frame in its housing: docked with its line, floating with its shadow, folded as the field (or the button).' },
    { state: 'hover', shows: 'An edge under the pointer shows its 2 px accent line in 140 ms; the folded line’s words go from ink 2 to ink 1.' },
    { state: 'focus', shows: 'The frame draws no ring of its own; the focused control inside it does. A focused edge separator shows its line in the full accent at 1.5 px.' },
    { state: 'dragging', shows: 'Moving or resizing: data-dragging says which edge (or “move”), and the cursor stays what it was at the press. While resizing, the edge keeps its line and a tag beside it says the size (“380 × 560”).' },
    { state: 'large', shows: 'Floating, in the middle and as tall as there is room; no edges, and the head does not move it.' },
    { state: 'folded', shows: 'The field with the last answer as a line over it (or the round button); the window’s place and size are remembered for opening.' },
    { state: 'working', shows: 'Folded while work goes on: the line shows a 10 px spinning ring, the step being done and, with `startedAt`, the seconds. Folded to a button, the button’s own ring.' },
    { state: 'empty', shows: 'The body shows its children, whatever they are: a Talk, or a StepsCard while nobody answers. It has no words of its own for an empty chat.' },
  ],
  keys: [
    { keys: '⌘ J', does: 'Folded: open and put the keyboard in the field. Open: fold. Heard wherever the keyboard is in the page; of several chats, the one used last answers. `keys` changes it, or takes it away.' },
    { keys: 'Esc', does: 'During a move or a resize: put the window back. Never closes the chat.' },
    { keys: '← →', does: 'On the focused side edge: wider or narrower by 8 px, the way the edge would be pulled.' },
    { keys: '↑ ↓', does: 'On the focused foot edge: shorter or taller by 8 px. On the field’s top edge: a line more or less.' },
    { keys: '⇧ ← →', does: 'On the focused side edge: by 40 px.' },
    { keys: '⇧ ↑ ↓', does: 'On the focused foot edge: by 40 px. On the field’s top edge: by five lines.' },
    { keys: 'Home', does: 'On a focused edge: the least size.' },
    { keys: 'End', does: 'On a focused edge: the greatest size; for the field, half the window.' },
    { keys: '↵', does: 'On a focused edge: back to the size it rests at; for the field, as tall as its text.' },
    { keys: '⇧ F10', does: 'With the keyboard on the chat’s own controls: the window’s menu; the Menu key does the same. The talk and the field open theirs.' },
  ],
  pointer: [
    'Press and drag the head’s empty part (floating): the window moves; it starts after 3 px, and follows the pointer at whatever scale the window is drawn.',
    'Drag an edge or a corner: resize within the bounds, the opposite edge staying put; docked, the inner edge only.',
    'Double-press the head (floating): Larger, again Smaller. Double-click an edge: back to the size it rests at. Drag the Composer’s top edge: a taller field, up to half the window.',
    'Let go within 48 px of a corner’s two sides: it settles there in 360 ms.',
    'Right click on the head or the frame: the window’s menu at the pointer.',
    'Press the folded line: open. Drop files on the chat: they go to the Composer.',
  ],
  touch: [
    'A consumer that wants no chat on a phone passes sheet={false} and draws nothing there. For one that wants it, the rest of this list holds.',
    'Under the touch scope the window is a Sheet: half or full while it is open; Fold, or a pull down, lowers it to its peek, which shows the last answer’s line and the field.',
    'Its buttons are 44 px. While the keyboard is up the open sheet takes all the room over it, so the last words stay in view over the field.',
    'Nothing moves or resizes by a finger: the sheet’s heights are the only sizes. A long press on the head opens the chat’s menu as a sheet of lines.',
  ],
  a11y: {
    role: 'A complementary landmark (role complementary) named by `label` (default messages.chat.chat), holding the title, the talk and the composer. Under a finger the Sheet is that landmark. Folded to a button there is none, only the ChatButton.',
    name: '`label`, or messages.chat.chat (“Chat”); each edge separator messages.chat.resize (“Resize the chat”), the field’s messages.chat.resizeField, with the size in aria-valuetext (messages.chat.size).',
    says: 'A change of housing says nothing of its own. While the chat is folded, a new `last` is said politely once, a second after it has stopped changing and `working` is over.',
    notes: [
      'Edges: the docked edge, floating the end and bottom edges, and the field’s top edge are focusable separators (role separator, aria-orientation, aria-valuenow, aria-valuemin, aria-valuemax), so every size the pointer can give, the keys can give too. The other edges and the corners are pointer shortcuts.',
      'Moving a floating window by keys: the window’s menu holds the four corners and Larger.',
      'Reduced motion: no glide between housings or into a corner.',
    ],
  },
  tokens: [
    '--pu-ground-panel',
    '--pu-radius-asset',
    '--pu-corner-shape',
    '--pu-line',
    '--pu-hairline',
    '--pu-shadow-float',
    '--pu-accent',
    '--pu-ink-1',
    '--pu-ink-3',
    '--pu-type-title',
    '--pu-control-md',
    '--pu-control-sm',
    '--pu-icon-sm',
    '--pu-scrollbar',
    '--pu-duration-fast',
    '--pu-ease-out',
    '--pu-z-raised',
    '--pu-chat-head',
    '--pu-chat-dock',
    '--pu-chat-float-w',
    '--pu-chat-float-h',
    '--pu-chat-margin',
    '--pu-chat-edge',
    '--pu-chat-corner',
    '--pu-chat-move',
    '--pu-chat-gap',
    '--pu-chat-edge-line',
    '--pu-chat-edge-in',
    '--pu-chat-measure',
    '--pu-chat-list-most',
    '--pu-chat-shadow',
    '--pu-chat-line',
    '--pu-chat-window',
    '--pu-chat-w',
    '--pu-chat-in',
    '--pu-chat-inset',
    '--pu-chat-h',
    '--pu-chat-edge-out',
    '--pu-chat-list-w',
    '--pu-chat-list-h',
  ],
  doDont: [
    { do: 'Use one Chat and change its housing: docked where the chat is how the work is done, floating where the room belongs to other panels.', dont: 'Draw a second chat for the other housing: it has a scroll position and a draft of its own.' },
    { do: 'Keep one Composer element in `composer`, so the folded field and the window share the draft.', dont: 'Give the folded field a draft of its own: words typed in the window are lost when it folds.' },
    { do: 'Write styles in onPlaceInput and onDockInput, and store the place on onPlace and onDockWidth.', dont: 'Set React state on every frame of a resize: the editor beside it would redraw per move.' },
    { do: 'Let Esc stop the work or leave the field.', dont: 'Close the chat on Esc: it is where the person was working.' },
  ],
  size: 49356,
};
