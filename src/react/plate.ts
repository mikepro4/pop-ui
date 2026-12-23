'use client';
// The painted surface of a look, alone: a card, a price box, a callout that shares a label's look. Any element is drawn as
// one by CSS: the look comes in as custom properties on its style, and one stylesheet reads them for every look there is.
// It has no state and takes no press of its own; drawn as a button or a link it answers as a Label does.
import { type CSSProperties, type HTMLAttributes, type JSX, type ReactNode, type Ref, useMemo } from 'react';
import type { Look, LookColour } from '../looks/look.ts';
import { lookVars } from '../looks/look-css.ts';
import { cx, renderPart, type RenderProp } from './parts.ts';

export type PlateProps = Omit<HTMLAttributes<HTMLElement>, 'children' | 'style'> & {
  look: Look;
  /** The colour it sits on, against which its hover, its press and its focus outline are worked out. Default the theme's. */
  ground?: LookColour;
  children?: ReactNode;
  /** Laid over the look's own custom properties. */
  style?: CSSProperties;
  /** Another element drawn as the plate: render={<section />}. */
  render?: RenderProp<{ look: Look }>;
  ref?: Ref<HTMLElement>;
};

/** A look's custom properties, worked out once for each look and ground. */
export const useLookVars = (look: Look, ground: LookColour | undefined): CSSProperties => useMemo(() => lookVars(look, ground) as CSSProperties, [look, ground]);

export function Plate(props: PlateProps): JSX.Element {
  const { look, ground, children, className, style, render, ...rest } = props;
  const vars = useLookVars(look, ground);
  const circle = look.shape.corners === 'circle' || undefined;
  return renderPart(render, 'div', { ...rest, className: cx('pu-plate', className), 'data-shape': circle && 'circle', style: { ...vars, ...style }, children }, { look });
}
