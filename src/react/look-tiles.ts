'use client';
// LookTiles: looks to choose from, each drawn on one's own words and on the ground it was made for. It is StyleTiles (its
// search, its groups, its preview and its keys), whose styles are looks: what is here draws one.
import { createElement as h, useCallback, type JSX, type ReactNode } from 'react';
import type { Look } from '../looks/look.ts';
import { Label } from './label.ts';
import { StyleTiles, type StyleItem, type StyleTilesProps } from './style-tiles.ts';

export type LookItem = StyleItem & { look: Look };

export type LookTilesProps = Omit<StyleTilesProps<LookItem>, 'render'> & {
  /** Draws the icon a look names. `iconByName` draws POP UI's own; without one a look's icon is left out. */
  iconFor?: (name: string) => ReactNode;
};

export function LookTiles(props: LookTilesProps): JSX.Element {
  const { iconFor, ...rest } = props;
  const render = useCallback(
    ({ look }: LookItem, sample: string) => {
      // One icon that nothing draws is not asked for: here a look is a picture, and not a Label with something missing.
      const drawn = iconFor || look.icon?.name === 'dot' ? look : { ...look, icon: null };
      return h('span', { className: 'pu-looktiles__look', 'data-ground': look.ground }, h(Label, { look: drawn, ...(iconFor ? { iconFor } : {}), children: sample }));
    },
    [iconFor],
  );
  return h(StyleTiles<LookItem>, { ...rest, render } as StyleTilesProps<LookItem>);
}
