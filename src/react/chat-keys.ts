'use client';
// The key that opens a chat and folds it. It is bound as every key of a page is (use-keys.ts), so it is not heard behind a
// dialog, under an open menu, or while what fills the window has the keys to itself. Here is only whose it is: every chat of
// the page binds its key, and whichever of them is asked gives the press to the one that was used last.
import { useEffect } from 'react';
import { keyboardOf, matchKeys } from './match-keys.ts';
import { useKeys, type KeyHandler } from './use-keys.ts';
import { useLatest } from './use-pointer-drag.ts';

type Listening = { keys: string; root(): HTMLElement | null; act(): void };

/** The chats that have a key, the one used last first; those never used after them, as they came. */
const chats: Listening[] = [];

/** One for all of them, so that many chats with one key are no clash of keys. */
const answer: KeyHandler = (press) => {
  const mine = chats.find((chat) => {
    const root = chat.root();
    return root && !root.closest('[inert]') && matchKeys(press, chat.keys, keyboardOf(root.ownerDocument));
  });
  mine?.act();
  return mine !== undefined;
};

/** Calls `act` as the key is pressed anywhere in the page, when this chat is the one to answer. */
export function useChatKey(keys: string | false, root: () => HTMLElement | null, act: () => void): void {
  const latest = useLatest({ root, act });
  useKeys(keys ? [{ keys, run: answer, name: 'the chat' }] : []);
  useEffect(() => {
    const doc = latest.current.root()?.ownerDocument;
    if (!keys || !doc) return;
    const chat: Listening = { keys, root: () => latest.current.root(), act: () => latest.current.act() };
    chats.push(chat);
    const used = (event: Event): void => {
      const at = chats.indexOf(chat);
      if (at > 0 && chat.root()?.contains(event.target as Node | null)) chats.unshift(...chats.splice(at, 1));
    };
    doc.addEventListener('pointerdown', used, true);
    doc.addEventListener('focusin', used, true);
    return () => {
      chats.splice(chats.indexOf(chat), 1);
      doc.removeEventListener('pointerdown', used, true);
      doc.removeEventListener('focusin', used, true);
    };
  }, [keys]);
}
