import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Composer',
  family: 'chat',
  release: '0.3',
  entry: '/draft',
  exports: [
    'Composer',
    'ComposerSend',
    'ComposerProps',
  ],
  purpose: 'The field that grows from one line to six, with what goes with the message as chips over it, Add and the consumer’s tools on its left, who answers and Send on its right. Send becomes Stop in the same place while work goes on; what is typed then waits; a draft is never lost.',
  anatomy: [
    { part: 'Box', measure: 'Radius 12, the well, an even 1 px ring of the line inside; padding 9 8 6 10 px; 8 px between its rows', note: 'Focused: one step lighter (the well’s hover) and a 1.5 px ring in the accent' },
    { part: 'Chips', measure: 'What goes with the message: 24 px tall, radius 7, the second fill; an 18 px thumb or an icon, the label at 11 px weight 500 cut at 168 px, and with onRemoveAttachment a 20 px × (messages.chat.leaveOut)', note: 'They wrap; 4 px apart' },
    { part: 'Field', measure: 'A textarea at the reading size (12.5 px at 1.5), one line at first, growing to six, then it scrolls; 16 px under touch (no zoom on focus)' },
    { part: 'Row', measure: 'Add (24 px IconButton opening `addMenu`) and the consumer’s tools on the left, 4 px apart; `end` (the AnswererChip) and Send on the right; Send 28 px with 4 px more on its left' },
    { part: 'The Add menu under “/”', measure: 'Typing “/” as the field’s first character opens `addMenu` itself over the box’s left end, where Add’s own menu stands: the same Menu (its box, its width of 272 px, its two-line rows of 40 px: a 12 px icon and the title in the first ink at the label weight, 500; what it does under it at 11 px in the regular weight and the second ink), 6 px above the box, at most 420 px and 62% of the window tall, then it scrolls', note: 'Focus stays in the field; the first line is lit (the fill a line has under the pointer)' },
    { part: 'Send and Stop', measure: 'One 28 px true circle (corner-shape round) in the same place: an arrow up on ink 1 to send; a square to stop; the third fill and the disabled ink when there is nothing to send', note: 'It changes its picture, never its size or place' },
    { part: 'Waiting line', measure: 'Over the box: 32 px, radius 10, the well; a clock, “Waiting: …” cut to one line, and with onWaiting an Edit button and ×', note: 'One line a waiting message, coming in 200 ms from 4 px below; more than four scroll' },
    { part: 'Held line', measure: 'Over the box when sending is held: 32 px, the well, the reason in the consumer’s words (“Not connected yet.”), read whole, and the consumer’s one action', note: 'The field stays live: what is typed waits' },
    { part: 'Folded form', measure: 'Inside a folded Chat: one line, 40 px tall, radius 12, the field at 12.5 px, how much goes with it (“2 attached”), Send and an Open button; the chips, the tools and the lines over the box are hidden' },
    { part: 'Touch', measure: 'Send, Add and the tools 44 px, a chip 36 px with a 44 px target for its ×; the field at 16 px; the box over the keyboard' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';
// Attachment: see Talk.
// Controlled: see Value.
// MenuEntry: see Menu.

export function Composer(props: ComposerProps): JSX.Element;

/** What is sent. */
export type ComposerSend = {
  text: string;
  attachments: readonly Attachment[];
};

export type ComposerProps = (Controlled<string> | {
  value?: undefined;
  defaultValue?: undefined;
}) & {
  /**
   * Told as often as the text changes: for a letter, a paste, a draft that has come back, a line of the list under "/"
   * that took the slash away. With \`value\` the application gives it back; what the person types is drawn at once whether
   * it does or not, and a value that it was not told in the last five seconds takes the field's place. (So a text that the
   * application changes, to capitals say, is given back at once: later it would take what has been typed meanwhile.)
   */
  onChange?(text: string): void;
  /**
   * A message, by ↵ or by Send: its text and its attachments, once. Never while \`held\`, nor with nothing to send.
   *
   * With \`value\`, the application empties the field by giving "", once for each message, as it takes it or within five
   * seconds of its answer. Until then the message may stand there, but it is not sent again, and it leaves as the next one
   * begins: what is typed after it is a message of its own. Without \`value\` the field empties itself.
   *
   * So from the sending until five seconds after the answer an empty \`value\` is about that message, and what has been typed
   * since stays. A Clear button of your own takes the words out as the hand does, whatever is on its way, by the field's
   * \`ref\`: \`field.focus(); field.select(); document.execCommand('delete')\`.
   *
   * A message that was not taken is in the field again, over what was typed since: answer \`false\`, or give a promise of
   * \`false\`. (A promise that fails does the same, and the browser reports what it failed with.) What went along with it is
   * the application's to give back.
   */
  onSend(message: ComposerSend): void;
  /** What is sent along with the text: a chip for each thing, first in the box. What is shown is what is sent: take off what
   *  has gone along as the message is taken, or it goes with the next one too. */
  attachments?: readonly Attachment[];
  /** The × of a chip. Left out, the chips have none. */
  onRemoveAttachment?(id: string): void;
  /** The files let go anywhere on the composer, or pasted into it: all of them in one call. Left out, it takes none. */
  onFiles?(files: readonly File[]): void;
  /** The lines that Add (+) opens: whatever a message can take along. Without any there is no Add. Where a line has
   *  \`items\`, the list under "/" shows those next, in its own place. */
  addMenu?: readonly MenuEntry[];
  /** A "/" typed at the start of the field brings up the same lines, to be chosen with the keys. Default true. */
  slash?: boolean;
  /** Icon buttons after Add. */
  tools?: ReactNode;
  /** Before Send: who answers (AnswererChip). */
  end?: ReactNode;
  /** An answer is being made. Send is Stop then, as long as nothing is typed; with a text, it says that the message waits
   *  until the answer has ended. */
  working?: boolean;
  /** Stop, or Esc. Left out, there is no Stop. */
  onStop?(): void;
  /** Sending is held, and why: said over the field, which goes on taking words. */
  held?: string;
  /** What can be done about that, as a button beside it: Connect, Update. */
  heldAction?: {
    label: string;
    onPress(): void;
  };
  /** Messages sent meanwhile, which wait for the answer to end. */
  waiting?: readonly {
    id: string;
    text: string;
  }[];
  /** \`edit\`: its text is in the field again, after what is typed there; \`remove\`: it is not to go. Either way, take it out
   *  of \`waiting\`. */
  onWaiting?(id: string, what: 'edit' | 'remove'): void;
  /** Asked as ↑ is pressed with nothing typed: the message sent last, to be written anew; or null. */
  onEditLast?(): string | null;
  placeholder?: string;
  /** The most lines the field is tall: a longer text scrolls in it. Default 6. */
  lines?: number;
  /** Keeps what is typed for the session under this name, so that a reload finds it. A page that shows more than one chat
   *  needs a name for each: another name is another text, and a message that fails goes back to the chat of its name. What
   *  you give in the second after you have opened a chat is taken as that chat's text, and what is typed there meanwhile
   *  stays.
   *
   *  A new chat may go without, until it has a name of its own. Its words are there again when it is shown again (the field
   *  keeps them: not after a reload, nor in a Composer made anew), and they go along under the name it gets. But a name that
   *  has a draft already, or that comes with a \`value\` of yours, is an old chat's, and each keeps its own. An empty \`value\`
   *  says that too, until something has been sent in the new chat: from then on an old one with nothing in it cannot be told
   *  from the name that the new one gets, and takes the words along. Where that matters, and where each chat has a Composer
   *  made anew, give a new chat a name from the start, one that it keeps. Give an old one's with its first drawing: what is
   *  typed before that is the new chat's.
   *
   *  (A message that was on its way as the page was loaded again is no draft: whether it was taken is the application's to
   *  ask.) */
  draftKey?: string;
  /** The field's name. Default: "Message". */
  label?: string;
  /** The field. */
  ref?: Ref<HTMLTextAreaElement>;
};`,
  example: `function Ask({ onSend, working, onStop }: { onSend: (message: ComposerSend) => void; working: boolean; onStop: () => void }) {
  const [text, setText] = useState('');
  const [files, setFiles] = useState<readonly Attachment[]>([]);
  return (
    <Composer value={text} onChange={setText} attachments={files} working={working} onStop={onStop}
      draftKey="chat:draft" placeholder="Say what to change"
      onRemoveAttachment={(id) => setFiles((all) => all.filter((f) => f.id !== id))}
      onFiles={(dropped) => setFiles((all) => [...all, ...dropped.map((f) => ({ id: f.name, label: f.name }))])}
      onSend={(message) => { onSend(message); setText(''); setFiles([]); }} />
  );
}`,
  contract: [
    'Controlled first: value and onChange, or defaultValue. The Composer never clears itself on send in the controlled form (the consumer sets the value); uncontrolled, it clears after onSend. Answer onSend with false, or a promise of it, and the text is in the field again.',
    '↵ sends; ⇧ ↵ is a new line; ⌘ ↵ sends too, under a finger as well, where ↵ makes a line; ↵ while an input method is composing (event.isComposing) does nothing but finish the word. A text of only spaces with no attachments sends nothing.',
    'Send and Stop are one button in one place: working with an empty field and an onStop, it is Stop (a square); working with text, it is Send with the tooltip messages.chat.sendAfter, and onSend is called (the consumer makes it wait and passes it back in `waiting`).',
    'Held (`held` given): Send is disabled with the reason as its tooltip and description, the reason stands over the field with heldAction, and the field stays live: the text is kept and sent by the person once nothing holds it. The field never becomes dead.',
    'The field grows from one line to `lines` (6), then scrolls; the browser sizes it by its text where it can (field-sizing), else it is measured at each change. In a chat’s foot the box grows upward, and Send stays where it is.',
    '“/” as the first character of the field (with `addMenu` given and `slash` not false) opens Add’s menu over the field for the keys alone: focus never leaves the field and the slash is typed as usual. The first line is lit; ↑ ↓ walk the lines round the ends; ↵ or Tab takes the lit line exactly as a press on it in Add’s menu would, and the slash and what followed it leave the field; Esc closes the menu and leaves what was typed (it opens again only after the slash is deleted and typed anew). While the menu is open ↵ never sends and ↑ never calls onEditLast.',
    'What is typed after the slash narrows the lines by their label and second line (“/li” leaves Link…); when nothing matches, the menu goes and the text is ordinary text, so a message that begins with a path (/tmp/a.png) is still sent by ↵. A line with items of its own turns the menu to those items in place (the same keys; Esc goes back to the lines, a second Esc closes); typing can also find such an item by its name from the first level.',
    'The pointer lights a line by moving over it and takes it by a press, without taking focus from the field: there is one lit line, whichever of the two moved last.',
    'Esc while working stops (onStop); otherwise it leaves the field (focus returns to what had it before, or the talk). It never closes the chat and never clears the text.',
    '↑ in an empty field calls onEditLast; a string back is put in the field with the caret at its end. With text in the field ↑ moves the caret.',
    'Files dropped on the Composer, or anywhere on the Chat it stands in, and files pasted are given to onFiles, all in one call; words or a link dropped beside the field go to the end of the text. What goes with the message shows as chips the consumer passes back in attachments.',
    'draftKey keeps the draft in sessionStorage (written at most every 300 ms and on blur), restored on mount; the controlled form calls onChange with the restored text once after mount, so the server’s markup and the first render agree.',
    'A right click in the field opens the field’s menu (Cut, Copy, Paste, Select all), then Add’s lines; never the browser’s.',
    'Never: sends anything itself, keeps a history of messages, or decides what an attachment is.',
  ],
  states: [
    { state: 'rest', shows: 'The box on the well with its ring, the placeholder in ink 3, Send in the third fill (nothing to send).' },
    { state: 'hover', shows: 'Add and the tools take a step of fill in 140 ms, and Send’s circle goes a shade back; the box itself does not change.' },
    { state: 'pressed', shows: 'Send gives to 0.94 in 90 ms (a circle presses further than a pill), the others to 0.97.' },
    { state: 'focus', shows: 'The box one step lighter with a 1.5 px accent ring, however the field was reached. When the field begins with “/”: Add’s menu over the box’s left end, one line lit, the field still focused with its caret after the slash.' },
    { state: 'disabled', shows: 'Held: Send disabled with the reason; the held line over the box; the field still takes words.' },
    { state: 'working', shows: 'With the field empty and an onStop, Send is a square on ink 1 (Stop); with text, the arrow again (“Send after this answer”).' },
    { state: 'waiting', shows: 'A waiting line over the box for each message that goes after the answer: Edit puts it back in the field, × removes it.' },
    { state: 'folded', shows: 'The one-line form inside a folded Chat: the field, the count of what is attached, Send, Open; the same draft.' },
  ],
  keys: [
    { keys: '/', does: 'As the field’s first character: Add’s menu over the field, its first line lit (with `addMenu`, unless `slash` is false). Anywhere else in the text it is a plain slash.' },
    { keys: '↑ ↓', does: 'With that menu open: walk its lines, round the ends.' },
    { keys: '↵ or Tab', does: 'With that menu open: take the lit line (never send).' },
    { keys: '↵', does: 'With the keyboard in the field: send. Under a finger, a new line; while composing a word, finish it.' },
    { keys: '⇧ ↵', does: 'A new line.' },
    { keys: '⌘ ↵', does: 'Send, under a finger too. With nothing to send it is the application’s.' },
    { keys: '↑', does: 'In an empty field: change the last message (onEditLast).' },
    { keys: 'Esc', does: 'With the menu under “/” open: close it (from a line’s own items: back to the lines) and keep what was typed. Otherwise: stop while work goes on (from anywhere on the Composer), or leave the field. The chat stays open. While an input method is composing, Esc cancels only the composition.' },
    { keys: '⌘ Z', does: 'The field’s own undo of typing; the application’s when the field has nothing of its own to undo.' },
    { keys: '⇧ ⌘ Z', does: 'The field’s own redo, after an undo there; otherwise the application’s.' },
    { keys: '⌘ Y', does: 'Away from a Mac: redo too.' },
    { keys: '⌘ V', does: 'Paste: files go to onFiles, text into the field.' },
    { keys: '⇧ F10', does: 'With the keyboard in the field: its menu; the Menu key does the same.' },
  ],
  pointer: [
    'Press Send: send, or Stop while working with nothing typed.',
    'Press Add: its menu above the row, its first line focused: ↑ ↓ walk the lines round the ends, Home and End go to the first and the last, ↵ or Space takes one, Esc closes and returns focus to Add; press a chip’s ×: onRemoveAttachment.',
    'Drop files on it: onFiles. Drop words or a link: they go into the text. The box shows a dashed accent ring while something it takes is carried over it.',
    'Press the box beside the field: the keyboard goes to the field. Right click in the field: the field’s menu.',
  ],
  touch: [
    'The field at 16 px, so the browser does not zoom into it; Send, Add and the tools 44 px; while a phone’s keyboard is up the box stands 8 px over it, where the place it is in can give way.',
    'The keyboard’s return key makes a new line (enterkeyhint is enter), since ⇧ is not at hand; Send sends. A finger held in the text is the system’s own; it opens no menu of the field’s.',
  ],
  a11y: {
    role: 'A form (role form, named) holding a textarea and buttons; Send is a button whose name changes with its use; the chips and the waiting lines are lists.',
    name: 'The field: `label`, default messages.chat.message (“Message”); Send messages.chat.send, messages.chat.sendAfter or messages.chat.stop.',
    says: 'Held: the reason is the description of the field and of Send, and is said when ↵ is pressed with something to send. A message put in the waiting list says “Waiting: …” politely.',
    notes: [
      'Send’s tooltip has its key (↵, or Esc for Stop) in aria-keyshortcuts.',
      'The menu under “/” is a listbox named messages.chat.add (“Add to the message”); the field takes aria-controls (the listbox) and aria-activedescendant (the lit line) while it is open, so a screen reader says each line as it is walked while the caret stays in the field. Add’s own menu, opened by a press, is a menu of menuitems with the focus on its lines.',
      'A chip is text; its × is a button named messages.chat.leaveOut(label).',
    ],
  },
  tokens: [
    '--pu-well',
    '--pu-well-hover',
    '--pu-line',
    '--pu-accent-line',
    '--pu-fill-2',
    '--pu-fill-3',
    '--pu-ink-1',
    '--pu-ink-3',
    '--pu-ink-off',
    '--pu-ground',
    '--pu-radius-asset',
    '--pu-radius-xl',
    '--pu-radius-control',
    '--pu-radius-round',
    '--pu-corner-shape',
    '--pu-control-sm',
    '--pu-control-md',
    '--pu-type-sm',
    '--pu-type-field',
    '--pu-talk-type',
    '--pu-talk-leading',
    '--pu-duration-fast',
    '--pu-duration-press',
    '--pu-focus-ring',
    '--pu-composer-pad',
    '--pu-composer-lines',
    '--pu-composer-send',
    '--pu-composer-chip',
    '--pu-composer-chip-label',
    '--pu-composer-line',
    '--pu-composer-menu',
    '--pu-composer-menu-most',
    '--pu-composer-type',
    '--pu-composer-pad-inline',
    '--pu-composer-stop',
    '--pu-composer-folded',
    '--pu-composer-least',
    '--pu-composer-gap',
    '--pu-composer-leading',
    '--pu-composer-line-pad',
  ],
  doDont: [
    { do: 'Keep Send and Stop in one place, changing only the picture.', dont: 'Put Stop somewhere else (inside the steps): the person has to look for it.' },
    { do: 'Let the field take words while sending is held, and say why it is held.', dont: 'Disable the field: what a person came to say has nowhere to go.' },
    { do: 'Finish a composed word on ↵.', dont: 'Send on the ↵ that ends an input method’s word.' },
    { do: 'Keep the draft per chat across a reload.', dont: 'Lose a long message to a reload or a change of housing.' },
    { do: 'Open under “/” the very menu Add opens: one list to learn, by a press or by the keys.', dont: 'Give “/” a list of its own that the + button does not show: two lists for one job.' },
  ],
  size: 45655,
};
