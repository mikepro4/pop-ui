import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'EditorShell',
  family: 'shell',
  release: '0.2',
  entry: '/draft',
  exports: [
    'EditorShell',
    'ShellPhone',
    'ShellForm',
    'EditorShellProps',
    'useEditorShell',
    'ShellKeys',
    'FRAME_MESSAGES',
    'FrameMessages',
  ],
  purpose: 'The window of an editor: a bar across the top, a panel at each side, the picture in the middle, a dock at the foot, and a layer over everything, any of which but the picture can be left out. It folds its panels by its own room, can remember a person’s folds and widths, and becomes the phone’s editor (bar, picture, play strip, tool rail, tab bar) under 640 px of its own width.',
  anatomy: [
    { part: 'Shell', measure: 'Three rows: the bar, the middle, the dock; 8 px padding and 8 px between regions (--pu-gap); the window ground', note: 'Panels look afloat (their own corners and 8 px of air) but stay docked' },
    { part: 'Bar', measure: '--pu-control-md + 12 px tall: 40 px compact, 48 comfortable, 56 touch; radius --pu-radius-asset; the panel ground', note: 'What it holds is yours: a TopBar, say' },
    { part: 'Middle', measure: 'A row PanelGroup: the start panel, the picture (PanelGroup.Fill), the end panel; one left out takes no room' },
    { part: 'Dock', measure: 'A column PanelGroup’s end panel at the foot, as tall as its Panel’s dock says (min, max, rest); folded, a rail 40 px tall (52 under touch)' },
    { part: 'Over', measure: 'A layer over the whole shell at --pu-z-raised; only what you put in it takes presses' },
    { part: 'Phone', measure: 'Under 640 px of the shell’s own width, or under 500 px tall under a finger: the bar 44 px over the safe strip, the picture, the play strip 52, the tool rail 64, the tab bar 49 over the home strip; the docked panels are not drawn' },
    { part: 'Bare', measure: 'Only the picture (⌘ .): the bar and every docked panel hidden; Esc or ⌘ . brings them back' },
  ],
  api: `import type { JSX, ReactNode, Ref, RefObject } from 'react';
// LayoutWhy, PanelLayout: see PanelGroup and edges.

export function EditorShell(props: EditorShellProps): JSX.Element;

/** The phone's editor: what each strip holds. */
export type ShellPhone = {
  bar: ReactNode;
  /** The play strip, 52 px. */
  strip?: ReactNode;
  /** The tool rail, 64 px. */
  rail?: ReactNode;
  /** The tab bar, 49 px over the home strip. */
  tabs: ReactNode;
  /** The open sheet, if any. */
  sheet?: ReactNode;
};

export type ShellForm = 'desk' | 'bar' | 'phone';

export type EditorShellProps = {
  /** The bar across the top. */
  bar?: ReactNode;
  /** A Panel docked at the start side (the layers); null leaves the region out. */
  start?: ReactNode | null;
  /** A Panel docked at the end side (the inspector, or a chat). */
  end?: ReactNode | null;
  /** A Panel docked at the foot (the timeline), resized by its top edge. */
  bottom?: ReactNode | null;
  /** The picture: what takes the rest. */
  children: ReactNode;
  /** Laid over everything. */
  over?: ReactNode;
  /** Its form under 640 px; false keeps the desk's shell at any width. Left out: the bar and the picture alone. */
  phone?: ShellPhone | false;
  /** Sizes and folds of every docked panel, by id. */
  layout?: PanelLayout;
  defaultLayout?: PanelLayout;
  onLayout?(layout: PanelLayout, why: LayoutWhy): void;
  /** Fold by its own room. Default true. */
  auto?: boolean;
  /** Only the picture. */
  bare?: boolean;
  onBare?(bare: boolean): void;
  /** Remember a person's widths and folds on this device under this name. */
  storageKey?: string;
  /** Bind the shell's keys (⌥ ⌘ 1, ⌥ ⌘ 2, ⌥ ⌘ 3, ⌘ ., F6). Default true; or the consumer's own spelling of each. */
  keys?: boolean | ShellKeys;
  label?: string;
  className?: string;
  ref?: Ref<HTMLDivElement>;
};

/** Inside the shell: its form, its picture's element (a Sheet's drive), and its folds. */
export function useEditorShell(): ShellApi;

/** The shell's keys, as the key table writes them. */
export type ShellKeys = Partial<Record<'start' | 'end' | 'bottom' | 'bare' | 'areas', string>>;

export const FRAME_MESSAGES: FrameMessages;

export type FrameMessages = {
  /** The shell's name, when it is given no label. */
  editor: string;
  /** The picture's region. */
  picture: string;
  /** An edge's name: "Width of the layers". */
  widthOf: (panel: string) => string;
  /** A foot edge's name: "Height of the timeline". */
  heightOf: (panel: string) => string;
  pixels: (px: number) => string;
  /** The fold button, and the edge's menu: "Fold the layers". */
  fold: (panel: string) => string;
  /** The rail's first button, and the edge's menu: "Open the layers". */
  open: (panel: string) => string;
  /** The tag an edge shows when a release would fold its panel. */
  foldTag: string;
  /** The edge's menu: back to the panel's resting size. */
  toRest: (px: number) => string;
  /** An edge's tooltip: how it is used. */
  edgeHint: (rest: number) => string;
  /** Said when a key folds or opens a panel. */
  folded: (panel: string) => string;
  opened: (panel: string) => string;
  onlyThePicture: string;
  showEverything: string;
  /** The bar. */
  bar: string;
  mainMenu: string;
  /** Which parts that left the bar the main menu now holds. */
  holds: (parts: string) => string;
  /** The adding toolbar's name, and Add… when it shows its plus alone. */
  add: string;
  /** Add…'s word. */
  addMore: string;
  notSaved: string;
  saveToProject: string;
  rename: (title: string) => string;
  /** The title as a reader hears it: "Spring launch, in Harbour", and "Not saved" after it when visiting. */
  inPlace: (title: string, place: string, state: string) => string;
  more: string;
  back: string;
  /** A tab's state after its word. */
  keyedTab: string;
  newCount: (count: number) => string;
  /** The context menu: the field's four lines, the caption, and what Paste says when the browser keeps the clipboard. */
  cut: string;
  copy: string;
  paste: string;
  selectAll: string;
  pasteByKeys: (keys: string) => string;
  /** The name of the menu of text being typed: "Text menu". */
  text: string;
  caption: (kind: string, name: string) => string;
};

// Not exported: what the types above are made of.

type ShellApi = {
  form: ShellForm;
  picture: RefObject<HTMLElement | null>;
  /** Whether a panel is folded: as it is drawn, while your component renders; in a press, as it was asked for last. So
   *  \`fold(id, !folded(id))\` turns it over at every press, as quickly as they come. Your component is the one that calls
   *  \`useEditorShell\`: a button of your bar that is a component of its own calls it itself. */
  folded(id: string): boolean;
  fold(id: string, folded: boolean): void;
  bare: boolean;
};`,
  example: `function Editor({ src }: { src: string }) {
  const [glow, setGlow] = useState(20);
  const reset = () => setGlow(20);
  return (
    <div style={{ height: 640 }}>
      <EditorShell label="Editor" storageKey="editor" phone={false}
        bar={<TopBar title="Spring launch" menu={[{ id: 'reset', label: 'Reset the glow', onSelect: reset }]} />}
        end={
          <Panel id="light" title="Light" dock={{ side: 'end', min: 240, max: 400, rest: 264, rail: <IconButton icon={ResetIcon} label="Reset the glow" onClick={reset} /> }}>
            <ValueRow label="Glow" unit="px" value={glow} min={0} max={100} step={1} resetValue={20} onInput={setGlow} onCommit={(c) => setGlow(c.value)} />
          </Panel>
        }>
        <img src={src} alt="The picture" style={{ objectFit: 'contain', filter: 'drop-shadow(0 0 ' + glow + 'px white)' }} />
      </EditorShell>
    </div>
  );
}`,
  contract: [
    'Every region is yours: left out (null or absent), it takes no room; nothing is drawn by default. The start, end and bottom regions hold Panels with `dock`; the shell lays them in a row PanelGroup (start, picture, end) inside a column PanelGroup (that row, then the dock), so their edges, rails and folding are PanelGroup’s.',
    'It measures its own box (a ResizeObserver, offsetWidth and offsetHeight, so a shell drawn at 50% in a docs page measures right) and draws again only when a bound is crossed, not at each pixel of a resize.',
    'Folding by room (auto) is worked out from the panels it holds, not from constants: the picture keeps at least 560 px of width, and 344 px of height over the dock; as the shell narrows, panels go from rest to least, then fold to rails in order (start first, then end), and the dock folds when the height is short, or as both side panels are on their rails. With a start panel of min 200 and rest 240 and an end panel of min 240 and rest 264, at a desk’s densities: both at rest from 1096 px, at their least from 1032, the start panel a rail under 1032, both rails and the dock folded under 896, the bar form under 672, the phone under 640. auto={false} keeps the desk’s form and folds nothing.',
    'In the bar form the start panel leaves the row and opens over the picture’s start side, at its rest width, by its key or by a button of your bar (useEditorShell: form is "bar", fold(id, false)). Esc, its fold button or a press outside it, but on the bar, closes it.',
    'A person’s own folds and dragged widths win until the shell crosses into another of these states; then the room decides again. With storageKey they are kept on the device and applied after the first paint, so server and client markup agree.',
    'Density comes from the scope; the phone form comes from the shell’s own width (under 640 px, under a mouse too), or from a height under 500 px under a coarse pointer. phone={false} keeps the desk’s shell at any width; with phone left out, the phone form is the bar and the picture alone.',
    'The phone form draws phone.bar, the picture, phone.strip, phone.rail and phone.tabs in their strips with the safe areas. start, end and bottom are not drawn there: give the open one as phone.sheet (a Sheet, or a Panel, which is one under the touch scope) and open it from your tab bar. useEditorShell().picture is the element for a Sheet’s drive, so the picture refits above the sheet as it moves.',
    'Keys: ⌥ ⌘ 1, ⌥ ⌘ 2 and ⌥ ⌘ 3 fold or open the start, end and bottom panels (opening puts the keyboard there); ⌘ . is only the picture, and Esc or ⌘ . brings everything back; F6 and ⇧ F6 move the keyboard from region to region. All can be spelled anew through keys, or left unbound with keys={false}; they are heard with focus in the shell or nowhere, and not while a field has it.',
  ],
  states: [
    { state: 'rest', shows: 'Every region at its size: bar, panels, picture, dock, with 8 px of air.' },
    { state: 'focus', shows: 'F6 moves focus to a region’s first control, which shows its ring; on a folded panel, to its rail’s open button.' },
    { state: 'dragging', shows: 'An edge dragged: data-dragging on the shell; the picture follows the panel’s width in the same frame; the shell’s own measure waits for the release before it decides anything.' },
  ],
  keys: [
    { keys: '⌥ ⌘ 1', does: 'Fold the start panel to its rail, or open it and put the keyboard there.' },
    { keys: '⌥ ⌘ 2', does: 'The same for the end panel.' },
    { keys: '⌥ ⌘ 3', does: 'The same for the dock.' },
    { keys: '⌘ .', does: 'Only the picture; again, everything back.' },
    { keys: 'Esc', does: 'With only the picture: everything back, unless something open over it used the Esc. In the bar form: close the start panel.' },
    { keys: 'F6', does: 'The next region: bar, start panel, picture, end panel, dock.' },
    { keys: '⇧ F6', does: 'The region before.' },
  ],
  pointer: [
    'Edges resize and fold the panels (PanelGroup).',
    'The shell has no menu of its own: a right click on its 8 px of air is for what is round it, a context-menu provider or the browser.',
  ],
  touch: [
    'The phone shell: the bar 44 px over the status strip, the picture, the play strip 52 px, the tool rail 64 px, the tab bar 49 px over the home strip.',
    'With phone.sheet the tool rail is hidden, and the picture refits above the sheet that drives it.',
    'Turned (wider than tall), the tool rail is not drawn; a Panel’s sheet is then a panel of 340 px at the end side, over the picture.',
    'From 640 px of width the desk’s shell is drawn under a finger too, at touch density with 44 px targets and 52 px rails (so its bounds come 12 px of width sooner for each rail).',
  ],
  a11y: {
    role: 'The shell a region; in it the bar a region named messages.frame.bar (“Bar”; no banner, since an application may have its own), the picture one named messages.frame.picture (“Picture”), and each Panel its own.',
    name: '`label` on the root (default messages.frame.editor).',
    says: 'A fold by a key or a button is said in a polite live region: “Layers folded”, “Layers open”. A fold by room is not (nothing was asked).',
    notes: [
      'Focus never lands in a folded region’s hidden body: a folded panel’s rail is what F6 reaches.',
      'Reduced motion: folds and the bare state change without movement.',
      'Zoomed in, the shell measures a narrower box and folds by it.',
    ],
  },
  tokens: [
    '--pu-ground',
    '--pu-ground-panel',
    '--pu-gap',
    '--pu-control-md',
    '--pu-radius-asset',
    '--pu-z-raised',
    '--pu-safe-top',
    '--pu-safe-bottom',
    '--pu-duration-open',
    '--pu-ease-out',
    '--pu-shell-pad',
    '--pu-shell-bar',
    '--pu-shell-phone-bar',
    '--pu-shell-strip',
    '--pu-shell-rail',
    '--pu-shell-tabs',
  ],
  doDont: [
    { do: 'Leave a region out when the editor has nothing for it.', dont: 'Fill a region with an empty panel to keep the grid.' },
    { do: 'Let the shell fold by its own room and keep the person’s folds until the room changes state.', dont: 'Choose the layout by the window’s width or by the pointer.' },
    { do: 'Give each panel a rail that still works when folded.', dont: 'Fold a panel to an empty strip.' },
  ],
  size: 39138,
};
