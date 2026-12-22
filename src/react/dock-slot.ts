'use client';
// What a panel docked in a panel group is told by the group (its side, whether it is folded, the fold button its head
// shows at its outer edge), and how a Panel at any depth inside a group's region tells the group it is there. Kept
// apart so that a Panel used alone takes in nothing of the group.
import { createContext, type ReactNode } from 'react';
import type { MenuEntry } from './menu.ts';
import type { PanelDock } from './panel.ts';

export type DockSlot = {
  id: string;
  side: 'start' | 'end';
  direction: 'row' | 'column';
  folded: boolean;
  /** Drawn at the head's outer edge, where the rail's open button lands when the panel folds. */
  foldButton: ReactNode;
};

export const DockSlotContext = createContext<DockSlot | null>(null);

/** Whether a part stands in a docked panel's rail, under the dock's own button that opens the panel. */
export const DockRailContext = createContext(false);

/** What a docked panel is: its id, its dock, its name in words, its ground's menu. `read` gives its latest dock (its
 *  rail and callbacks) when the group draws. */
export type DockInfo = { id: string; dock: PanelDock; title: string; menu?: readonly MenuEntry[] | false | undefined };

/** On a component that draws a Panel and whose own `menu` is another thing's (the inspector's is its subject's): the name
 *  of its prop that holds the panel's, for a group that reads the dock from its props. */
export const PANEL_MENU = Symbol('pop-ui.panel-menu');

/** Given by a group's region: a Panel with a dock inside it, at any depth, says so (null when it goes). */
export const DockRegisterContext = createContext<((info: DockInfo | null) => void) | null>(null);

/** The form of the editor's shell a part stands in (a bar takes the phone's form with it), or null outside one. */
export const ShellFormContext = createContext<'desk' | 'bar' | 'phone' | null>(null);
