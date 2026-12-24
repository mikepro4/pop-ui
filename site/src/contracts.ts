// What an application must know to get an editor right, in plain words. What is said here is what the code does: the names
// stand in the package's own sources, the numbers in its styles (parts.test.ts holds the page to both), and the rules of
// typing are the README's, read from it.
import { HOLD_MOST } from '../../src/react/commit-hold.ts';
import { PACKAGE, type Block } from './sections.ts';
import { inWords } from './tokens.ts';
import type { Setup } from './twin.ts';

/** One of the live examples (lives.ts), and what it is of, for a reader who does not see it. */
export type LiveBlock = { kind: 'live'; id: 'steps' | 'typing' | 'keys'; text: string };
export type ContractSection = { id: string; title: string; says: string; more?: readonly { slug: string; name: string }[]; blocks: readonly (Block | LiveBlock)[] };
export type Contracts = { address: string; name: string; lead: string; sections: readonly ContractSection[] };

/** The rule its example follows. */
export const ONE_HISTORY = 'Make one history, above everything that changes a value, and hand it down. With one in each row every one of them answers ⌘ Z, and changes are taken back out of order.';

/** The example of a value and its undo. It is run as it stands, with two rows (books.test.ts). */
export const STEP = `import { ValueRow } from '${PACKAGE}/draft';
import { useHistory, type History } from '${PACKAGE}/react';

type Layer = { id: string; name: string; size: number };
type Save = (id: string, size: number) => void;

export function Editor({ layers, save }: { layers: Layer[]; save: Save }) {
  // One for the whole editor, above everything that changes a value.
  const history = useHistory({ keys: true });
  return (
    <>
      {layers.map((layer) => (
        <Size key={layer.id} layer={layer} history={history} save={save} />
      ))}
    </>
  );
}

function Size({ layer, history, save }: { layer: Layer; history: History; save: Save }) {
  const setSize = (size: number) => save(layer.id, size);
  return (
    <ValueRow
      label={layer.name + ' size'}
      value={layer.size}
      min={0}
      max={100}
      step={1}
      resetValue={48}
      onInput={setSize}
      onCommit={(commit) => {
        setSize(commit.value);
        history.record(commit, setSize);
      }}
      onCancel={setSize}
    />
  );
}`;

export function contractsOf(setup: Setup): Contracts {
  const finger = (name: string): string => inWords(`--pu-${name}`, 'touch');
  return {
    address: '/contracts',
    name: 'Contracts',
    lead: 'What the parts promise an application, and what they need of it. They hold for every part, so an editor learns them once.',
    sections: [
      {
        id: 'changes', title: 'One drag is one step of undo',
        says: 'Many inputs, then exactly one commit.',
        more: [{ slug: 'use-history', name: 'useHistory' }, { slug: 'use-value', name: 'useValue' }],
        blocks: [
          { kind: 'live', id: 'steps', text: 'Change the size by one drag, one held arrow key or one typing. However many inputs that takes, it is one commit, and one step to undo. Esc in the middle of a drag commits nothing.' },
          {
            kind: 'rows', heads: ['What is called', 'What you do'],
            rows: [
              { name: '`onInput(value, gesture)`', text: 'With every move. Draw it. Store nothing, send nothing, make no step.' },
              { name: '`onCommit(commit)`', text: 'Once, at the end. Store it, send it, make one step. It holds `value`, `from` (what it was as the gesture began), `gesture` and a `label` for your history.' },
              { name: '`onCancel(from)`', text: 'In the place of a commit: Esc, a lost pointer, or a gesture that came back to where it began. Put `from` back.' },
            ],
          },
          { kind: 'text', text: 'One gesture is a drag from its press to its release; an arrow key from down to up, with all its repeats; a typing from its first letter to ↵, ⇥ or the press that leaves it; a choice from a menu; a reset.' },
          { kind: 'code', language: 'tsx', code: STEP },
          {
            kind: 'list',
            items: [
              ONE_HISTORY,
              'Give a part a `key` that names the thing it edits. Two layers may have the same size: without a key, one field would go on from the other.',
              `A part draws the value you give it. If your store takes a commit later than the next frame, put \`HoldCommits\` round the parts: until your answer comes, and for ${HOLD_MOST} ms at most, they go on from what they committed.`,
              'Return `false` from `onCommit` when you do not take the commit. The part goes back at once.',
              'If you have a history of your own, use that, and leave `useHistory` out.',
              'Looking is not changing. A zoom, a scroll, a fold or a choice of layers makes no step.',
            ],
          },
        ],
      },
      {
        id: 'typing', title: 'Undo while a word is still being typed',
        says: 'What is typed is kept by whatever leaves the field, before that does its own work.',
        more: [{ slug: 'text-field', name: 'TextField' }],
        blocks: [
          { kind: 'live', id: 'typing', text: 'Type a new name, and without pressing ↵ choose the other layer. The name is kept, for the layer it was typed for, and is one step. Press ⌘ Z while you type: the letters go back first, and the steps after them.' },
          { kind: 'list', items: setup.rules },
          { kind: 'code', language: 'tsx', code: setup.example },
          { kind: 'text', text: 'Before your application acts with no press and no key (a timer, an autosave, a message from a server that closes something), call `keepEdits()`: it keeps what is being typed. A key bound with `useKeys` does so by itself, before it runs.' },
        ],
      },
      {
        id: 'keys', title: 'Focus, and who gets a key',
        says: 'A key is heard once, by the nearest that wants it.',
        more: [{ slug: 'use-keys', name: 'useKeys' }, { slug: 'keys-sheet', name: 'KeysSheet' }],
        blocks: [
          { kind: 'live', id: 'keys', text: 'With a keyboard, press D in the field, then with the panel pressed, then after a press beside both. The same key is a letter, a command of the panel, and a command of the page.' },
          { kind: 'text', text: 'In this order:' },
          {
            kind: 'list', counted: true,
            items: [
              'An input method that is building a word has every key. Nobody else hears one.',
              'What is open on top has the keyboard to itself: a dialog, an open menu, a modal sheet. What lies under it is deaf, and Esc closes only the topmost.',
              'A text being typed keeps its letters, its arrows, ⌘ A, ⌘ C, ⌘ X and ⌘ V, and ⌘ Z while it has something of its own to undo.',
              'A focused control keeps what works it: Space and ↵ on a button, the arrows on a slider.',
              'Then the panel that has the focus, the innermost first. If nothing has it, the panel that was pressed last.',
              'Then the window.',
            ],
          },
          {
            kind: 'list',
            items: [
              'Bind keys with `useKeys` and never by a listener of your own: it is what knows this order. Give a panel’s keys its element as `place`.',
              'Return `false` from `run` when there is nothing to act on, and the key goes on to the next.',
              'Write keys as a Mac does (`⇧ ⌘ Z`). They are heard and shown as the reader’s own system has them.',
              'What closes gives the focus back to what opened it. If that is gone, to the nearest thing that is left.',
              'Every key you bind is owed a line in `KeysSheet`, and a button that does the same.',
            ],
          },
        ],
      },
      {
        id: 'page', title: 'What moves the page, and what does not',
        says: 'The page scrolls when a person scrolls it, and at no other time.',
        more: [{ slug: 'use-trackpad', name: 'useTrackpad' }, { slug: 'canvas-view', name: 'CanvasView' }],
        blocks: [
          {
            kind: 'rows', heads: ['What a person does', 'What moves'],
            rows: [
              { name: 'A wheel over a value', text: 'The page. No value ever changes by a wheel.' },
              { name: 'A wheel over a list', text: 'The list. While it has more than it shows, the page does not take over at its end.' },
              { name: 'A wheel over a picture', text: 'The picture, while it is larger than its place; otherwise the page.' },
              { name: 'A swipe sideways', text: 'The timeline, if it has somewhere to go. If not, nothing: it is never the browser’s Back.' },
              { name: 'A pinch, or ⌘ with the wheel', text: 'A timeline or a picture under it grows about that point, and the page does not. Anywhere else it is the browser’s own zoom.' },
              { name: 'An arrow key in a part', text: 'The value or the choice. The page stays.' },
              { name: 'A value that changes', text: 'Nothing beside it. Its digits are of one width, and its field keeps its own.' },
              { name: 'An open dialog', text: 'What it holds. The page under it waits.' },
            ],
          },
          { kind: 'text', text: 'A zoom is told to you when its gesture ends, and is not a step. Whatever a pinch does must have a key and a button too.' },
        ],
      },
      {
        id: 'touch', title: 'Under a finger',
        says: 'The same parts, in the density `touch`. It is chosen by itself where the first pointer is a finger, unless you set a density at the root.',
        more: [{ slug: 'use-touch-view', name: 'useTouchView' }, { slug: 'use-long-press', name: 'useLongPress' }, { slug: 'safe-area', name: 'Safe areas' }],
        blocks: [
          {
            kind: 'list',
            items: [
              `A target is ${finger('target')} on its side at least, with ${finger('gap')} between two, and may be larger than what is drawn of it.`,
              `What is typed is ${finger('type-field')}: a phone would zoom the page to a smaller field.`,
              'One finger is for the thing, two are for the view. A drag that sets out along a list scrolls it; one that sets out along a bar moves the value.',
              'A finger held still is the right click. Whatever is in a menu must be reached some other way as well.',
              'There is no hover. What only shows on hover at a desk is always shown here, or stands in the thing’s menu.',
              'Menus and popovers come as sheets from the foot of the screen, and a number opens a `Dial`.',
              'The outer edges of the screen are the system’s: no drag begins there.',
            ],
          },
          { kind: 'text', text: 'The parts keep clear of a notch and of the keyboard only if the page asks for its whole screen. In your page’s head:' },
          { kind: 'code', language: 'html', code: '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">' },
        ],
      },
      {
        id: 'accessibility', title: 'For everyone',
        says: 'The parts do their half. This is yours.',
        blocks: [
          {
            kind: 'rows', heads: ['What a part does', 'What it needs of you'],
            rows: [
              { name: 'It has its role, its state and its keys', text: 'A `label` in the reader’s words: “Size”, not “Layer 3 size input”. The words a part says by itself can be put in another language with `MessagesProvider`.' },
              { name: 'It says what came of a change, once, at the end', text: 'Do not announce the same again, and never announce an `onInput`.' },
              { name: 'What a drag does, keys do', text: 'The same for a drag of your own: `usePointerDrag` gives you the pointer’s half only.' },
              { name: 'Its words read at 4.5 : 1 in both themes', text: 'If you set an accent or a ground of your own, measure it again.' },
              { name: 'No state is told by colour alone', text: 'Keep the icon or the word beside a kind’s hue.' },
              { name: 'It stops moving where less motion is asked for', text: 'Time your own transitions by the same variables, and they stop with it.' },
              { name: 'It can be off with a reason', text: 'Give `disabled` the reason in words, and it can be focused and read. `true` alone tells nobody why.' },
            ],
          },
        ],
      },
    ],
  };
}
