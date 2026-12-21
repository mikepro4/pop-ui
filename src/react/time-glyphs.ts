'use client';
// The icons the timeline and the transport draw on their buttons, by what each button does, from the package's
// icon set. Each is hidden from assistive technology: the button names itself.
import { createElement as h, type ReactElement } from 'react';
import type { IconComponent } from '../icons/icon.ts';
import {
  ChevronRightIcon,
  CollapseIcon,
  CurveIcon,
  DiamondIcon,
  ExpandIcon,
  LoopIcon,
  MagnetIcon,
  MinusIcon,
  MoreIcon,
  NextKeyIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  PrevKeyIcon,
  ToStartIcon,
  TrashIcon,
} from '../icons/icons.ts';

export type TimeGlyph = 'play' | 'pause' | 'to-start' | 'key-before' | 'key-after' | 'loop' | 'snap' | 'minus' | 'plus' | 'fold' | 'unfold' | 'more' | 'add-key' | 'delete' | 'easing' | 'twist';

const ICONS: Readonly<Record<TimeGlyph, IconComponent>> = {
  play: PlayIcon,
  pause: PauseIcon,
  'to-start': ToStartIcon,
  'key-before': PrevKeyIcon,
  'key-after': NextKeyIcon,
  loop: LoopIcon,
  snap: MagnetIcon,
  minus: MinusIcon,
  plus: PlusIcon,
  fold: CollapseIcon,
  unfold: ExpandIcon,
  more: MoreIcon,
  'add-key': DiamondIcon,
  delete: TrashIcon,
  easing: CurveIcon,
  twist: ChevronRightIcon,
};

/** The icon of a time part's button, at the scope's middle size. */
export function timeGlyph(name: TimeGlyph): ReactElement {
  return h(ICONS[name], { size: 'md' });
}
