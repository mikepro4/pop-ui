'use client';
// A scene on the film's strip: the consumer's picture, flat, under its number, its name and its length, each written
// only where the tile has room for it. What is open, chosen or kept by Find is an even ring round it or its weight,
// never a line along an edge; how ready it is, a whole ring in its corner, over its still as soon as there is one. An
// option of the strip's list: it holds no control of its own, so its ⋯ and its ends are the pointer's alone (the keys
// have their own ways to both).
import { createElement as h, memo, useCallback, useState, type CSSProperties, type JSX, type ReactNode } from 'react';
import { MoreIcon } from '../icons/icons.ts';
import { lengthWords } from './film-words.ts';
import { useLive, type PictureState } from './live-limit.ts';
import type { Scene, ScenePlaces } from './scene-places.ts';
import { tileAt, type FilmStage } from './scene-stage.ts';
import type { ScenesMessages } from './scenes-messages.ts';
import { Spinner } from './spinner.ts';

/** How ready a scene's picture is. `preparing`: all of it is here, and it is being made ready to draw. */
export type SceneState = 'waiting' | 'loading' | 'preparing' | 'ready' | 'failed';
/** The same, with how much of it is here (0 to 1) or why it did not come. */
export type SceneReady = SceneState | { state: SceneState; share?: number; reason?: string };
/** What a scene's picture is told: whether it may play, whether it is worth drawing, and how wide it is drawn. */
export type ScenePictureState = PictureState & { width: number };

type Readiness = { state: SceneState; share?: number; reason?: string };
/** A scene no state is given for is ready. */
export const readinessOf = (ready: SceneReady | undefined): Readiness => (ready === undefined ? { state: 'ready' } : typeof ready === 'string' ? { state: ready } : ready);

/** How ready a scene is, in words; nothing to say of one that is. */
export function readySaid(ready: SceneReady | undefined, words: ScenesMessages): string | undefined {
  const { state, share, reason } = readinessOf(ready);
  if (state === 'waiting') return words.ready.waiting;
  if (state === 'loading' || state === 'preparing') return words.ready.loading(state === 'preparing' ? 1 : share);
  return state === 'failed' ? words.ready.failed(reason) : undefined;
}

export type SceneTileProps = {
  stage: FilmStage;
  places: ScenePlaces;
  scene: Scene;
  /** The seconds it holds the strip: all it lasts, or up to where the next comes over it. */
  holds: number;
  /** Its place in the film, from 0, and how many there are. */
  i: number;
  count: number;
  /** The element's id, for the list that names it as the one the keys are on. */
  id: string;
  open: boolean;
  chosen: boolean;
  /** The one the keys are on. */
  active: boolean;
  /** Left out by Find. */
  dim: boolean;
  /** Within 240 px of the view. */
  near: boolean;
  ready: SceneReady | undefined;
  picture: ((scene: Scene, state: ScenePictureState) => ReactNode) | undefined;
  /** Its ends can be dragged. */
  trims: boolean;
  /** It has a menu, for its ⋯ to open. */
  menu: boolean;
  words: ScenesMessages;
  second: string;
  language: string;
};

export const SceneTile = memo(function SceneTile(props: SceneTileProps): JSX.Element {
  const { stage, places, scene, i, count, open, chosen, near, ready, picture, words } = props;
  const [over, setOver] = useState(false);
  const { state, share } = readinessOf(ready);
  // On its way: only its still can be here, so it does not play, nor take the place of one that would.
  const coming = state !== 'ready' && state !== 'failed';
  const { live, ref: liveRef } = useLive(open || over, { near: near && !coming });
  const ref = useCallback(
    (el: HTMLDivElement | null) => {
      if (!el) return;
      stage.tiles.set(i, el);
      liveRef(el);
      return () => {
        liveRef(null);
        if (stage.tiles.get(i) === el) stage.tiles.delete(i);
      };
    },
    [stage, i, liveRef],
  );
  const at = tileAt(places, i, props.holds, stage.seam);
  const drawn = picture?.(scene, { live, near, width: Math.round(at.width) });
  const shown = drawn !== null && drawn !== undefined && drawn !== false;
  const about = [readySaid(ready, words), at.widened ? words.widened : undefined].filter(Boolean).join(', ');
  return h(
    'div',
    {
      ref,
      className: 'pu-scenes__tile',
      id: props.id,
      role: 'option',
      'aria-selected': chosen,
      'aria-current': open || undefined,
      'aria-setsize': count,
      'aria-posinset': i + 1,
      'aria-label': words.sceneAt(i + 1, scene.name, scene.seconds),
      'aria-description': about || undefined,
      'data-pu-scene': scene.id,
      'data-open': open || undefined,
      'data-chosen': chosen || undefined,
      'data-active': props.active || undefined,
      'data-dim': props.dim || undefined,
      'data-ready': state,
      'data-narrow': at.narrow || undefined,
      'data-timed': at.timed || undefined,
      'data-widened': at.widened || undefined,
      'data-pictured': shown || undefined,
      style: { left: `${at.left}px`, width: `${at.width}px` } as CSSProperties,
      onPointerEnter: (event: { pointerType: string }) => setOver(event.pointerType === 'mouse'),
      onPointerLeave: () => setOver(false),
    },
    shown ? h('span', { className: 'pu-scenes__picture', 'aria-hidden': true }, drawn) : null,
    h(
      'span',
      { className: 'pu-scenes__foot', 'aria-hidden': true },
      h('span', { className: 'pu-scenes__title' }, h('span', { className: 'pu-scenes__said' }, h('span', { className: 'pu-scenes__number' }, i + 1), h('span', { className: 'pu-scenes__name', dir: 'auto' }, scene.name))),
      h('span', { className: 'pu-scenes__length' }, lengthWords(scene.seconds, props.second, props.language)),
    ),
    // A blank tile says by itself that its turn is still to come; one with its still would pass for ready.
    coming && (shown || state !== 'waiting')
      ? h(
          'span',
          { className: 'pu-scenes__mark', 'aria-hidden': true },
          state === 'loading' && share === undefined && !shown ? h(Spinner, { size: 'sm' }) : h('span', { className: 'pu-scenes__share', 'data-pu-round': '', style: { '--pu-scenes-share': state === 'preparing' ? 1 : Math.min(1, Math.max(0, share ?? 0)) } as CSSProperties }),
        )
      : state === 'failed'
        ? h('span', { className: 'pu-scenes__mark', 'aria-hidden': true }, h('span', { className: 'pu-scenes__failed', 'data-pu-round': '' }))
        : null,
    props.trims && i > 0 ? h('span', { className: 'pu-scenes__grip', 'data-pu-grip': 'start', 'aria-hidden': true }) : null,
    props.trims ? h('span', { className: 'pu-scenes__grip', 'data-pu-grip': 'end', 'aria-hidden': true }) : null,
    props.menu ? h('span', { className: 'pu-scenes__more', 'data-pu-more': '', 'aria-hidden': true }, h(MoreIcon, { size: 'sm' })) : null,
  );
});
