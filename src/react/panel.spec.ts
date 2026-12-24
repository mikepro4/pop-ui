import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Panel',
  family: 'shell',
  release: '0.1',
  entry: '/react',
  exports: [
    'Panel',
    'PanelDock',
    'PanelProps',
  ],
  purpose: 'A surface that holds one part of an editor: a 36 px head with its title (or tabs) and its actions, a body that scrolls, an optional foot. Under the touch scope it becomes a Sheet with detents. Docking to a side, resizing by its edge and folding to a rail come with PanelGroup, through `dock`.',
  anatomy: [
    { part: 'Surface', measure: 'Radius --pu-radius-asset (12 compact, 20 comfortable, 16 touch); the panel ground --pu-ground-panel; the floating shadow --pu-shadow-float, whose first layer is a 1 px ring of the line', note: 'In an EditorShell, 8 px from the window’s edges and from the next panel' },
    { part: 'Head', measure: '36 px tall (44 docked under touch); 12 px in on the start side, 6 px on the end side; a straight hairline under it, across the panel’s inner width' },
    { part: 'Title', measure: '12 px weight 600 in ink 1, cut with an ellipsis', note: 'Or tabs in its place: cut at their end, never running under the actions' },
    { part: 'Actions', measure: 'Icon buttons of 24 px, 2 px apart, at the head’s end; IconButton gives each its tooltip with its key' },
    { part: 'Under', measure: 'Optional: what stands between the head and the body and does not scroll with it (a subject’s line, a search)' },
    { part: 'Body', measure: 'Takes the rest and scrolls; 8 px of padding, none with flush', note: 'Windows: POP UI’s bar (10 px, 8 in the compact scope); a Mac: the system’s' },
    { part: 'Foot', measure: '8 px padding, a hairline over it; not drawn in the Sheet' },
    { part: 'Touch', measure: 'A Sheet: the grabber, a 44 px head (the title 17 px in its middle, Done at its end), detents peek, half and full' },
  ],
  api: `import type { JSX, KeyboardEvent as ReactKeyboardEvent, ReactNode, Ref } from 'react';
// SheetProps: see Sheet.
// MenuEntry: see Menu.
// RenderProp: see Value.

export function Panel(props: PanelProps): JSX.Element;

/** Docked to a side of a panel group: resized by its edge, folded to a rail. */
export type PanelDock = {
  side: 'start' | 'end';
  size?: number;
  onSize?(px: number): void;
  min: number;
  max: number;
  /** Where a double-click on the edge returns it. */
  rest: number;
  folded?: boolean;
  onFold?(folded: boolean): void;
  /** What it shows folded: 40 px that still works. */
  rail?: ReactNode;
};

export type PanelProps = {
  id: string;
  title?: ReactNode;
  /** Replaces the title: tabs. */
  head?: ReactNode;
  /** Icon buttons, 24 px, 2 px apart. */
  actions?: ReactNode;
  /** Under the head, and not scrolled with the body: what the panel is about, a search. In the sheet it stays at the
   *  top as the rest scrolls. */
  under?: ReactNode;
  foot?: ReactNode;
  /** The body without its 8 px inset. */
  flush?: boolean;
  /** Its accessible name when the title is not plain words. */
  label?: string;
  /** The title's heading level. Default 2. */
  level?: 2 | 3 | 4;
  /** Rows still coming: the head stays, the body shows quiet rows of a row's height. */
  loading?: boolean;
  /** Its form under the touch scope; false keeps it a panel. Default: a sheet with peek, half and full. */
  sheet?: Omit<SheetProps, 'children'> | false;
  /** Honoured inside a PanelGroup (or an EditorShell's region); ignored, with a warning in development, outside one. */
  dock?: PanelDock;
  /** The menu of its ground (a right click where nothing more particular is). */
  menu?: readonly MenuEntry[] | false;
  className?: string;
  /** A key pressed in it (not in what floats out of it), before its own keys, in either of its forms. */
  onKeyDown?(event: ReactKeyboardEvent<HTMLElement>): void;
  children: ReactNode;
  ref?: Ref<HTMLElement>;
  render?: RenderProp<{
    folded: boolean;
  }>;
  /** Marks of your own, on its element in either of its forms. */
  [mark: \`data-\${string}\`]: string | number | boolean | undefined;
};`,
  example: `function LightPanel() {
  const [glow, setGlow] = useState(0.64);
  return (
    <Panel id="light" title="Light" actions={<IconButton icon={ResetIcon} label="Reset the glow" onClick={() => setGlow(0)} />}>
      <Section title="Glow" hint={glow + ' s'}>
        <ValueRow label="Glow" unit="s" value={glow} min={0} max={2} step={0.01} resetValue={0}
          onInput={setGlow} onCommit={(c) => setGlow(c.value)} />
      </Section>
    </Panel>
  );
}`,
  contract: [
    'A Panel is a region landmark named by its title (or `label`, needed when the head holds tabs); its head’s title is a heading.',
    'The body is its one scroller; the head, `under` and the foot stay put.',
    'Under the touch scope, unless sheet={false} or it is docked in a PanelGroup, the same children are drawn in a Sheet with the panel’s title: first the head (tabs) if it has one, then the actions, then `under`, then the body. `foot` is not drawn there: put what must be reached in the body too.',
    'A right click on its ground opens `menu` (where nothing more particular is under the pointer). Without `menu` it does nothing with a right click. Inside a context-menu provider its lines come first, then the registry’s for a panel; menu={false} leaves it all to the registry.',
    '`dock` is PanelGroup’s: side, min, max and rest are required together because a docked panel needs all four; outside a PanelGroup `dock` is ignored, with a warning in development.',
    'Tabs in its head never run under its actions: they give way to icons, then scroll.',
  ],
  states: [
    { state: 'rest', shows: 'The surface, the head with its hairline, the body.' },
    { state: 'focus', shows: 'The panel draws no ring of its own; the focused control inside it does.' },
    { state: 'loading', shows: 'The head stays; the body shows four quiet rows of a value row’s height, and the region is aria-busy.' },
  ],
  keys: [
    { keys: '⇥', does: 'From the head’s actions into the body: the body itself first when it has something to scroll (the arrows then scroll it), then its controls, in order.' },
    { keys: '⇧ F10', does: 'Its `menu`, when focus is on the panel itself (it takes focus by script, never by ⇥).' },
  ],
  pointer: [
    'Wheel and two fingers up and down scroll the body.',
    'Right click on its ground: its `menu`; with none, the browser’s.',
  ],
  touch: [
    'A Sheet with detents peek, half and full; the title becomes the sheet’s; Done lowers it to its lowest detent, or closes it when sheet has closable or modal.',
    'Its actions are 44 px targets in one row over the body, 8 px apart.',
    'A long press (450 ms) on its ground, not on words or a control: its `menu`.',
  ],
  a11y: {
    role: 'region (a landmark), named; its title an h2, h3 or h4 by `level` (default 2).',
    name: 'The title’s text, or `label`.',
    says: 'The region “Light”, holding the heading “Light”; aria-busy while loading. Nothing is announced.',
    notes: [
      'The body is a tab stop only while it has something to scroll.',
    ],
  },
  tokens: [
    '--pu-ground-panel',
    '--pu-radius-asset',
    '--pu-corner-shape',
    '--pu-shadow-float',
    '--pu-line',
    '--pu-hairline',
    '--pu-panel-head',
    '--pu-panel-pad',
    '--pu-type-title',
    '--pu-ink-1',
    '--pu-scrollbar',
  ],
  doDont: [
    { do: 'Put actions at the head’s end, 24 px targets 2 px apart, a divider with 6 px each side before a destructive one.', dont: 'Let two icon buttons touch, or a delete sit beside a frequent action.' },
    { do: 'Part the head from the body with a straight hairline across the inner width.', dont: 'Draw a coloured line along one rounded edge of the panel to say it is active.' },
    { do: 'Give every icon in the head a tooltip with its name and key.', dont: 'Leave an icon to explain itself.' },
  ],
  size: 29150,
};
