'use client';
// What a panel docked in a panel group is told by the group: its side, whether it is folded, and the fold button its
// head shows at its outer edge. Kept apart so that a Panel used alone takes in nothing of the group.
import { createContext, type ReactNode } from 'react';

export type DockSlot = {
  id: string;
  side: 'start' | 'end';
  direction: 'row' | 'column';
  folded: boolean;
  /** Drawn at the head's outer edge, where the rail's open button lands when the panel folds. */
  foldButton: ReactNode;
};

export const DockSlotContext = createContext<DockSlot | null>(null);
