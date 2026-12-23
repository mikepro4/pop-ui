'use client';
// What the window round a chat tells the field in it. Without one (a composer by itself, in a page of the application's),
// there is nothing to tell.
import { createContext } from 'react';

export type ComposerHousing = {
  /** The window is folded to its field: one line, with Send and a way to open the window. The same elements, shown or
   *  not: what is typed, its caret and its attachments stay as they are. */
  folded: boolean;
  onOpen(): void;
  /** Where the keyboard goes as it leaves the field, when nothing had it before: the talk. */
  talk?(): HTMLElement | null;
};

export const ComposerHousingContext = createContext<ComposerHousing | null>(null);
