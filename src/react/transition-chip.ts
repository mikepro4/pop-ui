'use client';
// What stands on a cut of the film's strip: a chip as wide as the frames both scenes are seen, with its easing drawn in
// it; on a plain cut a small one with the cut's icon; and where a scene beside it has no room for either, a mark at the
// strip's foot, with the chip over it once it is pointed at, focused or chosen. A cell of a grid of one row. Where it
// stands and how wide it is are written on it outside React as the strip moves (`write`).
import { createElement as h, memo, useCallback, type CSSProperties, type JSX, type ReactNode } from 'react';
import { SplitIcon } from '../icons/icons.ts';
import type { Ease } from '../time/types.ts';
import { EaseGlyph } from './ease-glyph.ts';
import type { IconLike } from './parts.ts';
import type { Lasting, ScenePlaces } from './scene-places.ts';
import { cutAt } from './transition-math.ts';
import type { TransitionsMessages } from './transitions-messages.ts';

/** A kind of transition you offer: POP UI ships none. `group` puts it among others in a list of them. */
export type JoinKind = { id: string; name: string; icon?: IconLike; group?: string };

/** Where a cut stands on the sheet and how it is drawn there: how wide its frames are, none (a plain cut), or no room for a chip at all. */
export type CutLook = { x: number; width: number; plain: boolean; seam: boolean };

/** How the cut after scene `i` is drawn, given the least a scene may be wide for a chip to stand at its end. */
export function lookOf(places: Pick<ScenePlaces, 'x' | 'w'>, i: number, scenes: readonly Lasting[], frames: number, fps: number, overlap: boolean, room: number): CutLook {
  const { x, width } = cutAt(places, i, scenes, frames, fps, overlap);
  return { x, width, plain: frames === 0, seam: Math.min(places.w[i] ?? 0, places.w[i + 1] ?? 0) < room - 0.01 };
}

/** Its width is its frames' only where a chip has room to be that wide. */
const placed = ({ x, width, plain, seam }: CutLook): { left: string; width: string } => ({ left: `${x}px`, width: plain || seam ? '' : `${width}px` });

/** Writes a look on a cut's element, with how many frames off the beat it is (undefined: there is no beat, nor a mark of one to write). */
export function writeLook(el: HTMLElement, look: CutLook, off: number | undefined): void {
  const at = placed(look);
  if (el.style.left !== at.left) el.style.left = at.left;
  if (el.style.width !== at.width) el.style.width = at.width;
  el.toggleAttribute('data-plain', look.plain);
  el.toggleAttribute('data-seam', look.seam);
  if (off !== undefined) el.setAttribute('data-beat', off === 0 ? 'on' : 'off');
}

export type TransitionChipProps = {
  /** The chips by their scenes, for what writes to them. */
  cells: Map<string, HTMLElement>;
  scene: string;
  /** Its place among the cuts, from 0: after the scene of that place. */
  i: number;
  look: CutLook;
  kind: JoinKind | undefined;
  /** What it is called: its kind, or a cut. */
  name: string;
  frames: number;
  most: number;
  ease: Ease;
  /** Frames off its nearest beat; undefined without a tempo. */
  off: number | undefined;
  chosen: boolean;
  /** The one the keyboard comes to. */
  stop: boolean;
  /** Its edge can be dragged; its body can. */
  lengthens: boolean;
  moves: boolean;
  /** It opens a popover of its own. */
  opens: boolean;
  renderKind: ((kind: JoinKind) => ReactNode) | undefined;
  words: TransitionsMessages;
};

export const TransitionChip = memo(function TransitionChip(props: TransitionChipProps): JSX.Element {
  const { cells, scene, i, look, kind, name, frames, most, off, words } = props;
  const ref = useCallback(
    (el: HTMLElement | null) => {
      if (!el) return;
      cells.set(scene, el);
      return () => {
        if (cells.get(scene) === el) cells.delete(scene);
      };
    },
    [cells, scene],
  );
  const own = kind ? props.renderKind?.(kind) : undefined;
  return h(
    'div',
    {
      ref,
      className: 'pu-transitions__cut',
      role: 'gridcell',
      tabIndex: props.stop ? 0 : -1,
      'aria-colindex': i + 1,
      'aria-selected': props.chosen,
      'aria-roledescription': words.transition,
      'aria-haspopup': props.opens ? 'dialog' : undefined,
      'aria-label': words.transitionAt(name, i + 1, i + 2, frames),
      'aria-description': off === undefined ? undefined : off === 0 ? words.onTheBeat : words.offTheBeat(off),
      'data-pu-join': scene,
      'data-chosen': props.chosen ? '' : undefined,
      'data-moves': props.moves ? '' : undefined,
      'data-plain': look.plain ? '' : undefined,
      'data-seam': look.seam ? '' : undefined,
      'data-beat': off === undefined ? undefined : off === 0 ? 'on' : 'off',
      style: placed(look) as CSSProperties,
    },
    h('span', { className: 'pu-transitions__mark', 'aria-hidden': true }),
    h(
      'span',
      { className: 'pu-transitions__chip', 'aria-hidden': true },
      h('span', { className: 'pu-transitions__picture' }, own ?? h(EaseGlyph, { ease: props.ease })),
      h('span', { className: 'pu-transitions__plain' }, h(SplitIcon, { size: 'sm' })),
      h('span', { className: 'pu-transitions__name', dir: 'auto' }, name),
    ),
    off === undefined ? null : h('span', { className: 'pu-transitions__beat', 'data-pu-round': '', 'aria-hidden': true }),
    props.lengthens
      ? h('span', {
          className: 'pu-transitions__edge',
          'data-pu-edge': '',
          role: 'slider',
          tabIndex: -1,
          'aria-label': words.lengthen,
          'aria-valuemin': 0,
          'aria-valuemax': most,
          'aria-valuenow': frames,
          'aria-valuetext': words.frames(frames),
        })
      : null,
  );
});
