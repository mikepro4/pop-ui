// How each part hangs on the wall: beside what, how wide, and the one sentence of what a hand does there and what answers. The
// parts of a job hang in the order they stand in here, three cells to a row, or two halves; a new part needs its line (`hung`, wall-page.ts).

import type { Values } from './knob.ts';

export type Tile = {
  /** One for a row or a control, two or three for what needs the width to be worked: a timeline, a picture, a window. Half of the
   *  three is for one detail of a timeline. */
  span: 1 | 1.5 | 2 | 3;
  says: string;
  /** As tall as two rows: two small ones hang beside it. */
  tall?: true;
  /** The width it is drawn at, where the one of its own page is not the one for the wall. */
  width?: number;
  /** It has nothing to press and nothing that changes: it stands as it was drawn, and asks for no script. */
  still?: true;
  /** What its part is given here and not on its own page. */
  given?: Values;
  /** What is too tall to stand here: the same part at its own size, drawn small, as much of it as `shown` says. It is used on its page. */
  mini?: { width: number; height: number; shown: number };
};

const one = (says: string, more: Omit<Tile, 'span' | 'says'> = {}): Tile => ({ span: 1, says, ...more });
const half = (says: string, more: Omit<Tile, 'span' | 'says'> = {}): Tile => ({ span: 1.5, says, ...more });
const two = (says: string, more: Omit<Tile, 'span' | 'says'> = {}): Tile => ({ span: 2, says, ...more });
const three = (says: string, more: Omit<Tile, 'span' | 'says'> = {}): Tile => ({ span: 3, says, ...more });

export const TILES: Readonly<Record<string, Tile>> = {
  // Time
  'bezier-pad': one('Drag a handle and the curve follows it, holding to thirds and to the level.'),
  'spring-pad': one('Drag the picture: right feels longer, up bounces more.'),
  'time-model': one('Keys in, the value at any moment out: the arithmetic under every part of time.', { still: true }),
  'ease-library': one('Rest on an easing to wear it. Press to keep it; leave, and the one before comes back.', { tall: true }),
  'stagger-pad': one('Shape the pace, and the bars show when each piece starts.', { tall: true }),
  'ease-row': one('Press the picture for the library, or drag it: up is stronger, down is softer.'),
  'ease-glyph': one('Any easing as a small picture, drawn from the curve itself. The dot runs along it.'),
  timeline: three('Drag the ruler to scrub, a key or a bar to move it. Each drag is one step to undo.'),
  transport: one('Press Play, or drag the clock sideways to scrub it.'),
  'fold-strip': two('Press to jump, drag to scrub: a timeline folded to one line.'),
  'track-bar-key': three('Drag a key along its lane, or a bar by its body or an end. What it lands on holds it.'),
  'key-popover': half('Double-click a key: its value, its moment and how it arrives open beside it.'),
  playhead: half('Press the ruler and drag: the line goes under the pointer. Rest on a lane, and a grey one says the time there.'),
  'curve-editor': three('Drag a key or a handle of the graph. The numbers under it are the same curve, typed.'),
  markers: half('Drag a flag to move a named moment: keys and bars hold to it. The span between the grips is what plays.'),
  ruler: half('Press and drag to scrub. The steps between the marks follow the zoom.', { given: { beats: false } }),
  beats: half('The bars and beats of a tempo stand on the lanes, and what is dragged holds to them.'),
  minimap: half('Drag the window over the whole length, and the lanes under it follow.'),
  'curves-view': three('The curves of a timeline’s values in the place of its rows, where there is room. Drag a key or a handle in them.'),
  'scenes-view': three('Press a scene to open it, drag its end to change its length, drag the ruler to cross them all.'),
  'transition-lane': three('Press the chip on a cut to choose it, and again for its length and easing.'),

  // Values
  value: one('Drag along it. Every move is told at once, and letting go is one step to undo.'),
  'value-row': one('Drag the name to scrub, double-click it to reset, press the diamond for a key.'),
  pair: one('Scrub a letter. With the link on, the other side keeps the proportion.'),
  'value-range': one('Drag an end, or the span between them to move both.'),
  angle: one('Press the dial and move round it. ⇧ holds it to steps of 15°.'),
  keyframe: one('Press to put a key here or take it away. Its shape says which keys there are.'),
  'colour-picker': one('Press the field for strength and light, a strip for the hue. The code is typed in the same place.', { tall: true }),
  'colour-value': one('Press the field and the picker opens beside it. The chain says it follows a named colour.'),
  palette: one('Double-click a name to change it, drag a row to move it, press a swatch for its colour.'),
  stops: two('Press the bar for a new stop, drag one along it, pull it off to take it away.', { width: 560 }),
  swatch: one('A colour as a small shape. Rest on it for its name and code.'),
  segmented: one('Press a word, or use the arrows: one of a few, all of them in sight.'),
  select: one('Rest on a line to see it at work. Leave, and what was chosen comes back.'),
  switch: one('Press it, or its words: on or off, at once.'),
  tiles: one('Press the one that looks right. The arrows go from one to the next.'),
  chips: one('Press several: each goes on or off by itself, with its count.'),
  'list-item': one('Press one to choose it, ⇧ for a range. Drag it by its grip to change the order.'),
  button: one('Press it. The accent is for the one thing to do next.'),
  'icon-button': one('Press it. Rest on it, and its name and its key are said.'),
  'text-field': one('Type. Enter keeps the words, Esc puts back the ones before.'),
  card: one('Press to open it. Rest on it for what else can be done.'),
  'library-browser': one('Press for the whole library: kinds at the side, and every tile live as you rest on it.'),
  dial: two('Pull the ruler under the line: one value at a time, for a thumb.', { width: 560 }),
  'dial-field': one('Type in it, or scrub its letter. Under a finger, a press opens the dial.'),
  'rest-options': three('Rest on one to see it at work, leave and it is gone, press to keep it.'),

  // Labels
  'look-tiles': two('Rest on a look and your words wear it. Press to keep it.', { tall: true, width: 640 }),
  label: one('Press it. The look is data: how it is at rest, under a pointer, pressed and off.'),
  plate: one('The painted surface of a look alone, under anything you put on it.', { still: true }),
  'look-editor': one('A look made by hand: fill, border, corners, words and shadows, in each of its states.', { tall: true, mini: { width: 300, height: 927, shown: 660 } }),
  'shadow-list': one('Drag a shadow by its grip to change the order. The numbers under them are of the one in hand.'),
  'look-states': one('One look in one of its states, as the data draws it.'),
  look: two('A look written down: fill, border, corners, words and shadows, with no code in it.'),

  // The picture and the canvas
  'selection-box': three('Press a shape to choose it, drag it, pull a handle, turn it from outside a corner.'),
  'text-in-place': three('Double-click the words, and type where they stand. A press anywhere else keeps them.'),
  lights: one('Drag a light on the picture. Its row and its numbers follow.', { tall: true }),
  'plain-lights': one('The same lights, drawn by a small renderer of their own.'),
  frame: one('Drag the dot: a frame gives every control on a picture one way to be moved.'),
  handle: one('Drag the point. Rest on it for its name and value.'),
  'picture-field': one('What the picture is, and Replace. A file can be dropped on it.'),
  focus: one('Drag the point that stays in view, or a corner of the crop. The dashes are what other shapes would keep.'),
  'style-tiles': one('Rest on a style and the words wear it. Press to keep it.'),
  'font-picker': one('Open it, and each family is written in its own face. Rest on one to see it in the line.'),
  'turn-handle': two('Pull round from just outside a corner. ⇧ keeps to steps of 15°.'),
  'hit-test': one('Move over the shapes. What is under the pointer is named, the top one first.'),
  'canvas-view': three('Pinch, or ⌘ with the wheel, and the view comes closer about the pointer. Two fingers move it.'),
  'canvas-rulers': three('Pull a guide out of a ruler, drag it, or press it twice to type its place.'),
  presence: one('Press somebody to follow them, or “+2” for everybody. Let Ben leave, and the others close up.'),
  'presence-cursors': one('Press the picture and the others come to look. Who is out of sight is at its edge: press them to go there.'),
  'presence-selections': one('Press a shape: your box, and round it the line of each who has chosen the same. Drag it, and the lines go with it.'),

  // The editor’s frame
  'editor-shell': three('Drag the edge of a panel to resize it, or fold it from its head. On a phone the picture has the whole place.'),
  layers: one('Press a row, drag it to a new place or into a group, double-click its name to change it.'),
  'layers-rail': one('The same layers folded to a rail. Press one to choose it, rest on it for its name.'),
  'side-nav': one('Press a place to go there. The button at its head folds it to its icons.'),
  inspector: one('Press a tab for another side of what is chosen.'),
  panel: one('A surface with its title, its presses and what scrolls under them.'),
  section: one('Press its head: folded, it says its values in one line.'),
  'layer-row': one('Rest on the row for its eye and its lock. Double-click its name to change it.'),
  tabs: one('Press one, or use the arrows. A dot or a count says what waits there.'),
  'tool-rail': one('Press a tool for the thing in hand. The row goes sideways under a thumb.'),
  'tab-bar': one('Press a place at the foot of a phone. Each has a finger’s room.'),
  sheet: one('Press to bring it up from the foot, then pull its grabber: it rests at each of its heights.'),
  'empty-state': one('Where nothing is yet: one sentence, and the press that comes next.'),
  readiness: one('Load it again and watch the ring fill. Press it for what is still to come.'),
  skeleton: one('The shape of what is coming, where it will be, so nothing jumps when it is there.', { still: true }),
  spinner: one('Work going on with no shape to show and no share to count.', { still: true }),
  badge: one('A count, a word or a dot on something else. Presses go to what it marks.', { still: true }),
  'safe-area': one('Keeps what you draw clear of the edges of a phone’s screen, and of its keyboard.'),
  scrollbars: one('Thin ones on Windows and Linux. Everywhere else the system’s own.'),
  'panel-group': three('Drag an edge: the panel follows, and folds when it is pushed under 120 px.'),
  'top-bar': three('Press the title to rename it. As the bar narrows, its parts go into the menu one by one.'),

  // Commands
  'command-palette': one('Press, type a few letters, press Enter: going and doing from one field.', { given: { keys: false } }),
  menu: one('Open it, and the arrows go through it. Letters find a line by its name.'),
  'context-menu': one('Right-click a line, or hold it: the menu is of the thing under the pointer.'),
  popover: one('Press for the controls it holds, beside what opened them. Esc closes it.'),
  dialog: one('Press for one question over the window. The keys stay inside it until it is answered.'),
  toast: one('Take a layer away: a line says so, with Undo, and waits while you rest on it.'),
  tooltip: one('Rest on it for a third of a second. With the keyboard it comes at once.'),
  'key-hint': two('A key as the machine you are on writes it: ⌘ on a Mac, Ctrl elsewhere.', { still: true }),
  'keys-sheet': one('Press for every key of the application, and rest on a line to see its keys light.'),
  'key-table': two('One table of every key. Two acts on the same key in one place are found and named.'),

  // Chat
  chat: three('Drag its head to move the window, an edge to resize it. On a phone it opens from its button.'),
  'choice-turn': one('Rest on an option to see it on the picture. Press it, and it is the answer.', { tall: true }),
  composer: one('Type: the field grows with the words. ↵ sends, ⇧ ↵ is a new line.'),
  suggestions: one('Press the next step, and it is sent. Rest on it for why.'),
  steps: one('What is being done now, one step after another, with Stop at hand.'),
  'job-rows': one('Long work as rows. Press the one thing that can be done about each.'),
  talk: one('Scroll back and it stays where you read. At its foot it follows the answer.', { tall: true }),
  'chat-list': one('Press a chat to open it, or type to find one. Double-click its name to change it.'),
  'steps-card': one('Press the step that is next: only that one has a button.'),
  'answerer-chip': one('Who answers, and in what state. Press it to change who.'),
  'chat-button': one('Press it to open the chat. The dot says there is something new.'),

  // Foundations
  icons: three('Drawn on one grid for an editor. All of them are here, and a page brings only the ones it names.', { still: true }),
  colour: one('The roles a colour can have: a ground, an ink, chosen, keyed. Dark and light have the same ones.', { still: true }),
  kinds: one('Seven hues that tell a text from a shape from a picture, in a list and on a timeline alike.', { still: true }),
  type: one('A size and a weight for each job, with figures that do not jump as they change.', { still: true }),
  density: one('The same parts at three sizes: compact, comfortable, and for a finger.'),
  tokens: one('Change a value once, and every part under it takes it.'),
  corners: one('A superellipse where the browser can draw one, and a circle of a smaller radius elsewhere.'),
  motion: one('Press Move for how long a part takes, and on which curve.'),
  cursors: one('Rest a mouse here for the pointer a gesture has, and keeps until it ends.'),
  'use-long-press': one('Hold a finger still, or right-click: the same thing comes.'),
  'shape-glyphs': three('Thirty shapes, most of them drawn by a formula with its numbers set.', { still: true }),
  'use-value': one('Drag the number, the arrows step it, Esc puts it back: the contract every value has.'),
  'use-history': one('Change the glow, then undo it. One drag is one step, however far it went.'),
  'use-keys': one('Press here, then the keys: they answer only in the place they are for.'),
  'use-pointer-drag': one('Drag the dot. It goes as far as the hand did, at whatever scale it is drawn.'),
  'use-touch-view': two('Two fingers move and zoom the view. One is left to the tool in hand.'),
  'use-loupe': one('Put a finger on it: what the finger covers is shown over it, larger.'),
  'use-trackpad': two('Pinch to zoom about the fingers, two fingers sideways to pan.'),
  'use-virtual-rows': two('Scroll it: thousands of names, and only the ones in sight are drawn.'),
  'use-leaving': one('Close it: it is gone at once, and a picture of it is seen to go.'),
};
