// An icon as an SVG string, for a page with no React: the same markup the React component renders, so the two can be
// swapped. No React, no DOM; it runs in Node and in a worker.
//
//   import { ICON_PATHS, iconMarkup } from '…/icons/paths' and '…/icons/markup'
//   button.innerHTML = iconMarkup(ICON_PATHS.plus, { label: 'Add' });

import type { IconPaths } from './paths.ts';

export type IconMarkupOptions = {
  /** The scope's size by name (as the component's `size`); left out, 16 px. */
  size?: 'sm' | 'md' | 'lg';
  /** Given: role img with this name. Left out: aria-hidden. */
  label?: string;
  className?: string;
  /** Written as data-pu-icon, as the components do. */
  name?: string;
};

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** One icon's svg, from its paths. */
export function iconMarkup(paths: IconPaths, options: IconMarkupOptions = {}): string {
  const { size, label, className, name } = options;
  let open = `<svg class="${escape(className ? `pu-icon ${className}` : 'pu-icon')}" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" focusable="false"`;
  if (name) open += ` data-pu-icon="${escape(name)}"`;
  if (size) open += ` data-pu-size="${size}"`;
  open += label ? ` role="img" aria-label="${escape(label)}"` : ' aria-hidden="true"';
  let body = '';
  if (paths.line) body += `<path d="${escape(paths.line)}"></path>`;
  if (paths.solid) body += `<path d="${escape(paths.solid)}" fill="currentColor"></path>`;
  if (paths.fill) body += `<path d="${escape(paths.fill)}" fill="currentColor" stroke="none"></path>`;
  return `${open}>${body}</svg>`;
}
