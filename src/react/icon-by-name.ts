// POP UI's own icons by name, for data that names one (a look's icon). It holds the whole set, so a bundle that asks for it
// carries every icon there is: about 9 kB. A page that knows its icons imports those instead.
import { createElement, type ReactNode } from 'react';
import { drawn, type IconComponent } from '../icons/icon.ts';
import { ICON_PATHS, type IconPaths } from '../icons/paths.ts';

const made = new Map<string, IconComponent>();

/** The icon of that name, or null when there is none. */
export function iconByName(name: string): ReactNode {
  const paths: IconPaths | undefined = Object.prototype.hasOwnProperty.call(ICON_PATHS, name) ? (ICON_PATHS as Record<string, IconPaths>)[name] : undefined;
  if (!paths) return null;
  if (!made.has(name)) made.set(name, drawn(name, name, paths));
  return createElement(made.get(name)!);
}
