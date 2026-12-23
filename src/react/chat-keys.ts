'use client';
// The key that opens a chat and folds it. It is heard once for a page, however many chats are on it: the one that was
// used last answers, and one behind a dialog or an open menu does not. What uses the key itself keeps it.
import { useEffect } from 'react';
import { isCovered, topSurface } from './layers.ts';
import { matchKeys, platformOf } from './match-keys.ts';
import { isMethodKey } from './text-keys.ts';
import { useLatest } from './use-pointer-drag.ts';

type Listening = { keys: string; root(): HTMLElement | null; act(): void };

/** The chats of a page, the one used last first; those never used after them, as they came. */
const pages = new WeakMap<Document, Listening[]>();

/** What has the keyboard to itself while it is open: a menu, a list of choices. A popover does not. */
const KEEPS = '[role="menu"], [role="listbox"]';

/** The key is not the chat's now: it is behind a dialog, or such a thing is open over it, other than its own list. */
function outOfReach(root: HTMLElement): boolean {
  if (root.closest('[inert]')) return true;
  const top = isCovered(root) ? topSurface(root.ownerDocument) : null;
  return Boolean(top && !top.querySelector('.pu-chat__list') && (top.matches(KEEPS) || top.querySelector(KEEPS)));
}

function listen(doc: Document, chat: Listening): () => void {
  const view = doc.defaultView;
  const chats = pages.get(doc) ?? [];
  if (!chats.length) pages.set(doc, chats);
  chats.push(chat);
  const used = (event: Event): void => {
    const at = chats.indexOf(chat);
    if (at > 0 && chat.root()?.contains(event.target as Node | null)) chats.unshift(...chats.splice(at, 1));
  };
  // Every chat hears the key, and only the first of those that could answer does: it is prevented for the rest.
  const heard = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || isMethodKey(event)) return;
    const platform = platformOf(doc);
    const mine = chats.find((one) => {
      const root = one.root();
      return root && matchKeys(event, one.keys, platform) && !outOfReach(root);
    });
    if (!mine) return;
    event.preventDefault();
    if (!event.repeat) mine.act();
  };
  doc.addEventListener('pointerdown', used, true);
  doc.addEventListener('focusin', used, true);
  view?.addEventListener('keydown', heard);
  return () => {
    chats.splice(chats.indexOf(chat), 1);
    doc.removeEventListener('pointerdown', used, true);
    doc.removeEventListener('focusin', used, true);
    view?.removeEventListener('keydown', heard);
  };
}

/** Calls `act` as the key is pressed anywhere in the page, when this chat is the one to answer. */
export function useChatKey(keys: string | false, root: () => HTMLElement | null, act: () => void): void {
  const latest = useLatest({ root, act });
  useEffect(() => {
    const doc = latest.current.root()?.ownerDocument;
    if (!keys || !doc) return;
    return listen(doc, { keys, root: () => latest.current.root(), act: () => latest.current.act() });
  }, [keys]);
}
