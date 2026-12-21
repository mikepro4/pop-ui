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

/** The svg's attributes, in the order iconMarkup (markup.ts) writes them, so the two give the same markup. */
export function svgAttributes(name: string, props: IconProps, viewBox: string): Record<string, unknown> {
  const { size, label, className, style, ref } = props;
  const attrs: Record<string, unknown> = {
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
  };
  if (size) attrs['data-pu-size'] = size;
  if (label) {
    attrs.role = 'img';
    attrs['aria-label'] = label;
  } else attrs['aria-hidden'] = true;
  if (style) attrs.style = style;
  if (ref) attrs.ref = ref;
  return attrs;
}

/** The three kinds of path an icon is made of, as React elements. */
function parts(paths: IconPaths): ReactElement[] {
  const out: ReactElement[] = [];
  if (paths.line) out.push(createElement('path', { key: 'line', d: paths.line }));
  if (paths.solid) out.push(createElement('path', { key: 'solid', d: paths.solid, fill: 'currentColor' }));
  if (paths.fill) out.push(createElement('path', { key: 'fill', d: paths.fill, fill: 'currentColor', stroke: 'none' }));
  return out;
}

function named(name: string, render: (props: IconProps) => ReactElement): IconComponent {
  const component = render as IconComponent & { iconName: string };
  component.iconName = name;
  component.displayName = `${name.replace(/(^|-)([a-z0-9])/g, (_, __, c: string) => c.toUpperCase())}Icon`;
  return component;
}

/** One of POP UI's own icons, from its paths. */
export function drawn(name: string, paths: IconPaths): IconComponent {
  const children = parts(paths);
  return named(name, (props: IconProps) => createElement('svg', svgAttributes(name, props, '0 0 16 16'), ...children));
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
  return named(name, (props: IconProps) => createElement('svg', svgAttributes(name, props, '0 0 16 16'), children));
}
