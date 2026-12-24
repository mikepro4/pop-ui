import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Icons',
  family: 'foundations',
  release: '0.1',
  entry: '/icons',
  exports: [
    'createIcon',
    'IconSize',
    'IconProps',
    'IconComponent',
    'DiamondIcon',
    'ICON_NAMES',
    'ICON_PATHS',
    'IconName',
    'IconPaths',
    'iconMarkup',
    'IconMarkupOptions',
  ],
  purpose: 'POP UI’s own icons for an editor: 154 marks on a 16 px grid with a 1.5 px stroke, the key diamond in its three states and the editor’s own marks among them. One React component per icon, so an application carries only those it uses.',
  anatomy: [
    { part: 'Grid', measure: '16 × 16 with a 1 px safe margin' },
    { part: 'Stroke', measure: '1.5 px, round caps and joins, currentColor; a fill only for a mark that is solid (the filled diamond, say)' },
    { part: 'Shown at', measure: '16 px, as drawn; with `size` sm · md · lg, the scope’s 12 · 14 · 16 px in compact, 14 · 16 · 20 comfortable, 16 · 20 · 24 touch' },
    { part: 'Edges', measure: 'At 16 px the straight edges fall on whole or half pixels: crisp on a 2× screen; on a 1× screen a 1.5 px line has one crisp edge and one soft' },
    { part: 'Names', measure: 'What it shows, in lower case with hyphens (prev-key, align-left); the export is that name without its hyphens, each word with a capital, and Icon after it (PrevKeyIcon)' },
  ],
  api: `import type { CSSProperties, ReactElement, ReactNode, Ref } from 'react';

/**
 * An icon of your own in the same style: drawn on the 16 px grid, with the 1.5 px line in currentColor and round
 * caps and joins, shown at the sizes POP UI's icons are. With \`filled\`, what you give is filled and has no line (for
 * a mark that is solid).
 *
 *   const BeatIcon = createIcon('beat', createElement('path', { d: 'M8 3v10M4 8h8' }));
 */
export function createIcon(name: string, paths: ReactNode, options?: {
  filled?: boolean;
}): IconComponent;

/** The density scope's small, middle or large icon size (--pu-icon-sm, -md, -lg). Left out: the 16 px it is drawn at. */
export type IconSize = 'sm' | 'md' | 'lg';

export type IconProps = {
  /** Left out, the icon is shown at the 16 px it is drawn at; given, at the scope's size of that name. */
  size?: IconSize;
  /** Given: role img with this name. Left out: aria-hidden (the control that holds it names itself). */
  label?: string;
  className?: string;
  /** Yours, passed through; the icon sets no style of its own. */
  style?: CSSProperties;
  ref?: Ref<SVGSVGElement>;
};

export type IconComponent = ((props: IconProps) => ReactElement) & {
  readonly iconName: string;
  displayName?: string;
};

export const DiamondIcon: IconComponent;

/** The names of every icon, in alphabetical order, for docs and tests. */
export const ICON_NAMES: readonly IconName[];

/** Every icon by name. */
export const ICON_PATHS: {
  readonly 'align-bottom': IconPaths;
  readonly 'align-centre': IconPaths;
  readonly 'align-left': IconPaths;
  readonly 'align-middle': IconPaths;
  readonly 'align-right': IconPaths;
  readonly 'align-top': IconPaths;
  readonly 'arrow-down': IconPaths;
  readonly 'arrow-left': IconPaths;
  readonly 'arrow-right': IconPaths;
  readonly 'arrow-up': IconPaths;
  readonly 'arrow-up-right': IconPaths;
  readonly attach: IconPaths;
  readonly beat: IconPaths;
  readonly bell: IconPaths;
  readonly bolt: IconPaths;
  readonly bookmark: IconPaths;
  readonly 'bookmark-filled': IconPaths;
  readonly 'bring-forward': IconPaths;
  readonly camera: IconPaths;
  readonly carousel: IconPaths;
  readonly chain: IconPaths;
  readonly chat: IconPaths;
  readonly check: IconPaths;
  readonly 'chevron-down': IconPaths;
  readonly 'chevron-left': IconPaths;
  readonly 'chevron-right': IconPaths;
  readonly 'chevron-up': IconPaths;
  readonly clock: IconPaths;
  readonly close: IconPaths;
  readonly collapse: IconPaths;
  readonly columns: IconPaths;
  readonly computer: IconPaths;
  readonly copy: IconPaths;
  readonly cube: IconPaths;
  readonly cursor: IconPaths;
  readonly curve: IconPaths;
  readonly danger: IconPaths;
  readonly diamond: IconPaths;
  readonly 'diamond-dot': IconPaths;
  readonly 'diamond-filled': IconPaths;
  readonly dice: IconPaths;
  readonly 'distribute-horizontal': IconPaths;
  readonly 'distribute-vertical': IconPaths;
  readonly download: IconPaths;
  readonly drop: IconPaths;
  readonly 'ease-hold': IconPaths;
  readonly 'ease-spring': IconPaths;
  readonly 'ease-steps': IconPaths;
  readonly expand: IconPaths;
  readonly external: IconPaths;
  readonly eye: IconPaths;
  readonly 'eye-off': IconPaths;
  readonly eyedropper: IconPaths;
  readonly film: IconPaths;
  readonly filter: IconPaths;
  readonly fit: IconPaths;
  readonly flag: IconPaths;
  readonly folder: IconPaths;
  readonly frame: IconPaths;
  readonly 'frame-waves': IconPaths;
  readonly globe: IconPaths;
  readonly grid: IconPaths;
  readonly 'grid-dense': IconPaths;
  readonly grip: IconPaths;
  readonly group: IconPaths;
  readonly hand: IconPaths;
  readonly hash: IconPaths;
  readonly heart: IconPaths;
  readonly 'heart-filled': IconPaths;
  readonly hexagon: IconPaths;
  readonly history: IconPaths;
  readonly home: IconPaths;
  readonly image: IconPaths;
  readonly info: IconPaths;
  readonly insert: IconPaths;
  readonly keyboard: IconPaths;
  readonly layers: IconPaths;
  readonly line: IconPaths;
  readonly list: IconPaths;
  readonly lock: IconPaths;
  readonly loop: IconPaths;
  readonly 'loop-span': IconPaths;
  readonly magnet: IconPaths;
  readonly marker: IconPaths;
  readonly mask: IconPaths;
  readonly masonry: IconPaths;
  readonly menu: IconPaths;
  readonly mic: IconPaths;
  readonly minus: IconPaths;
  readonly moon: IconPaths;
  readonly more: IconPaths;
  readonly music: IconPaths;
  readonly 'next-key': IconPaths;
  readonly palette: IconPaths;
  readonly 'panel-bottom': IconPaths;
  readonly 'panel-left': IconPaths;
  readonly 'panel-right': IconPaths;
  readonly paste: IconPaths;
  readonly pause: IconPaths;
  readonly pen: IconPaths;
  readonly pin: IconPaths;
  readonly play: IconPaths;
  readonly plus: IconPaths;
  readonly 'prev-key': IconPaths;
  readonly quote: IconPaths;
  readonly rec: IconPaths;
  readonly 'rec-ring': IconPaths;
  readonly record: IconPaths;
  readonly redo: IconPaths;
  readonly reset: IconPaths;
  readonly reverse: IconPaths;
  readonly ripple: IconPaths;
  readonly search: IconPaths;
  readonly 'send-backward': IconPaths;
  readonly shape: IconPaths;
  readonly 'shapes-exclude': IconPaths;
  readonly 'shapes-intersect': IconPaths;
  readonly 'shapes-subtract': IconPaths;
  readonly 'shapes-union': IconPaths;
  readonly shuffle: IconPaths;
  readonly sliders: IconPaths;
  readonly smile: IconPaths;
  readonly solo: IconPaths;
  readonly sort: IconPaths;
  readonly sound: IconPaths;
  readonly 'sound-off': IconPaths;
  readonly sparkle: IconPaths;
  readonly sparks: IconPaths;
  readonly split: IconPaths;
  readonly star: IconPaths;
  readonly 'star-filled': IconPaths;
  readonly stop: IconPaths;
  readonly success: IconPaths;
  readonly sun: IconPaths;
  readonly tag: IconPaths;
  readonly target: IconPaths;
  readonly text: IconPaths;
  readonly 'to-start': IconPaths;
  readonly transition: IconPaths;
  readonly trash: IconPaths;
  readonly trophy: IconPaths;
  readonly undo: IconPaths;
  readonly ungroup: IconPaths;
  readonly unlock: IconPaths;
  readonly upload: IconPaths;
  readonly user: IconPaths;
  readonly wand: IconPaths;
  readonly warning: IconPaths;
  readonly wave: IconPaths;
  readonly window: IconPaths;
  readonly wireframe: IconPaths;
  readonly 'work-area': IconPaths;
  readonly 'zoom-in': IconPaths;
  readonly 'zoom-out': IconPaths;
};

export type IconName = keyof typeof ICON_PATHS;

/**
 * One icon's drawing. \`line\` is drawn by the line alone; \`solid\` is filled and drawn by the line too (a solid mark
 * whose edge is the line's); \`fill\` is filled with no line (shapes set on whole and half pixels).
 */
export type IconPaths = {
  readonly line?: string;
  readonly solid?: string;
  readonly fill?: string;
};

/** One icon's svg, from its paths. A size other than sm, md or lg is refused (it would be written into the markup). */
export function iconMarkup(paths: IconPaths, options?: IconMarkupOptions): string;

export type IconMarkupOptions = {
  /** The scope's size by name (as the component's \`size\`); left out, 16 px. */
  size?: 'sm' | 'md' | 'lg';
  /** Given: role img with this name. Left out: aria-hidden. */
  label?: string;
  className?: string;
  /** Written as data-pu-icon, as the components do. */
  name?: string;
};`,
  example: `import { DiamondFilledIcon, createIcon } from '@mikepro4/pop-ui/icons';

const TallyIcon = createIcon('tally', <path d="M4.75 3v10M7.75 3v10M10.75 3v10" />);

function Keyed({ name }: { name: string }) {
  return <span><DiamondFilledIcon size="sm" label="Keyed" /> {name} <TallyIcon size="sm" /></span>;
}`,
  contract: [
    'Each icon is its own export; the package marks only its CSS as having side effects, so unused icons are dropped by any bundler.',
    'An icon is an svg of viewBox 0 0 16 16, fill none, stroke currentColor, stroke-width 1.5, round caps and joins, focusable false.',
    'Without `label` it is aria-hidden; with one it is role img named by it.',
    'It is drawn once, as a square, and scaled whole: at 16 px, or at the scope’s size when `size` is given.',
    'No two icons are alike: as shapes, every pair stands at least 0.5 px apart on the 16 px grid.',
    'The editor’s marks are in the set: easing (ease-hold, ease-steps, ease-spring), distribute, wave, marker, work-area, loop-span and beat.',
    'iconMarkup writes the same svg as a string from ICON_PATHS, without React.',
    'Never: an icon named after what it does in one application; a rendered picture as an icon.',
  ],
  states: [],
  keys: [
    { keys: '—', does: 'None: an icon is not interactive; the button that holds it has the keys.' },
  ],
  pointer: [
    'None.',
  ],
  touch: [
    'With `size` it is 16 · 20 · 24 px in the touch scope; 24 in a TabBar.',
  ],
  a11y: {
    role: 'aria-hidden by default; role img when it carries a label.',
    name: '`label`, when the icon is the only thing that says what it is.',
    says: 'Nothing when hidden; its label otherwise.',
    notes: [
      'currentColor, so it takes the ink of its control and its contrast with it.',
      'Forced colours: currentColor follows the system’s text colour.',
    ],
  },
  tokens: [
    '--pu-icon-sm',
    '--pu-icon-md',
    '--pu-icon-lg',
  ],
  doDont: [
    { do: 'Give an icon beside words a `size`, so that it follows the scope.', dont: 'Squeeze an icon into a box of another ratio.' },
    { do: 'Give every icon-only button its name and a tooltip with its key.', dont: 'Leave an icon as the only name of a control.' },
  ],
  size: 8574,
};
