'use client';
// What the window round a chat and the parts the application puts in it tell each other: the field in its foot, and the
// list of chats its title opens. Without one (a composer, or a list, by itself in a page of the application's) there is
// nothing to tell.
import { createContext, type ReactNode, type RefObject } from 'react';

export type ComposerHousing = {
  /** The window is folded to its field: one line, with Send and a way to open the window. The same elements, shown or
   *  not: what is typed, its caret and its attachments stay as they are. */
  folded: boolean;
  onOpen(): void;
  /** Where the keyboard goes as it leaves the field, when nothing had it before: the talk. */
  talk?(): HTMLElement | null;
  /** The top edge of the field's box, by which a person makes it taller. The window draws it; the field gives it its place. */
  edge?: ReactNode;
  /** Files are held over the window: they are the field's wherever in it they are let go. */
  over?: boolean;
  /** Where the field puts what takes them; null while it takes none. */
  files?: RefObject<((files: readonly File[]) => void) | null>;
  /** What the window is drawn as, a window or a sheet: each is another object, and the field in it is made anew. */
  form?: object;
  /** What was last typed, and in which of those: the field that is made in the place of another goes on with it. */
  typed?: { current: { form: object | undefined; name: string | undefined; text: string } | null };
};

export const ComposerHousingContext = createContext<ComposerHousing | null>(null);

/** What the list of chats tells the window. */
export type ChatListHousing = {
  /** A chat was opened, or a new one begun: the list has done what it was opened for. */
  done(): void;
};

export const ChatListContext = createContext<ChatListHousing | null>(null);
