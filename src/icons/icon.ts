// How every icon is drawn in React: one svg of the 16 px grid, the line in the colour of the words round it, hidden
// from assistive technology unless it is given a name. No hooks and no state, so an icon renders on the server to the
// same markup as in the browser. The look (its size in each density, the line's width) is POP UI's CSS: the svg
// carries the class pu-icon and sets no style of its own.

import { createElement, type CSSProperties, type ReactElement, type ReactNode, type Ref } from 'react';
import type { IconPaths } from './paths.ts';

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

export type IconComponent = ((props: IconProps) => ReactElement) & { readonly iconName: string; displayName?: string };

/** The svg's attributes, in the order iconMarkup (markup.ts) writes them, so the two give the same markup. Kept
 *  small on purpose: it is the part every icon shares, and the whole of what one icon adds to a bundle but its path. */
export function svgAttributes(name: string, { size, label, className, ...rest }: IconProps, viewBox: string): Record<string, unknown> {
  return {
    className: className ? `pu-icon ${className}` : 'pu-icon',
    viewBox,
    width: 16,
    height: 16,
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.5,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    focusable: 'false',
    'data-pu-icon': name,
    'data-pu-size': size,
    role: label ? 'img' : undefined,
    'aria-label': label,
    'aria-hidden': label ? undefined : true,
    ...rest,
  };
}

function named(name: string, displayName: string, render: (props: IconProps) => ReactElement): IconComponent {
  return Object.assign(render, { iconName: name, displayName });
}

/** One of POP UI's own icons, from its paths: a line, a solid (filled and lined) and a fill, each when given. */
export function drawn(name: string, displayName: string, { line, solid, fill }: IconPaths): IconComponent {
  const c = 'currentColor';
  const children = [line && createElement('path', { d: line }), solid && createElement('path', { d: solid, fill: c }), fill && createElement('path', { d: fill, fill: c, stroke: 'none' })];
  return named(name, displayName, (props) => createElement('svg', svgAttributes(name, props, '0 0 16 16'), ...children));
}

/**
 * An icon of your own in the same style: drawn on the 16 px grid, with the 1.5 px line in currentColor and round
 * caps and joins, shown at the sizes POP UI's icons are. With `filled`, what you give is filled and has no line (for
 * a mark that is solid).
 *
 *   const BeatIcon = createIcon('beat', createElement('path', { d: 'M8 3v10M4 8h8' }));
 */
export function createIcon(name: string, paths: ReactNode, options: { filled?: boolean } = {}): IconComponent {
  const children = options.filled ? createElement('g', { fill: 'currentColor', stroke: 'none' }, paths) : paths;
  const displayName = `${name.replace(/(^|-)([a-z0-9])/g, (_, __: string, ch: string) => ch.toUpperCase())}Icon`;
  return named(name, displayName, (props: IconProps) => createElement('svg', svgAttributes(name, props, '0 0 16 16'), children));
}
