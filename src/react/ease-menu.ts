// What every easing part's own menu offers, and the keys they share: open the library, copy the easing (its stored
// spelling), paste one (read by the model, one commit), copy it as CSS, and set it straight or held. The clipboard is
// the page's own; a paste that is not an easing changes nothing and says so.
import { parseEase } from '../time/ease.ts';
import { toCSS } from '../time/css.ts';
import type { Ease } from '../time/types.ts';
import { announce } from './announce.ts';
import { askKeys, type KeyFacts } from './match-keys.ts';
import type { MenuEntry } from './menu.ts';
import type { EaseMessages } from './ease-messages.ts';

/** The keys the easing parts answer, as the key table writes them. */
export const EASE_KEYS = { library: 'E', copy: '⌃ ⌘ C', paste: '⌃ ⌘ V' } as const;
/** Copy and paste off a Mac, where ⌃ and ⌘ are one key: what isKeys answers there, and so what is written there. */
export const EASE_KEYS_ELSEWHERE = { copy: 'Ctrl C', paste: 'Ctrl V' } as const;

/** Whether a press is `keys`, on the system of its page: copy and paste by the spelling they have there. */
export function isKeys(press: KeyFacts, keys: string, doc?: Document): boolean {
  const pair = (['copy', 'paste'] as const).find((act) => EASE_KEYS[act] === keys);
  return askKeys(press, doc)(keys, pair && EASE_KEYS_ELSEWHERE[pair]);
}

/** A plain letter or sign, with no ⌘, ⌃ or ⌥ held. */
export const isPlain = (event: { altKey: boolean; ctrlKey: boolean; metaKey: boolean }): boolean => !event.altKey && !event.ctrlKey && !event.metaKey;

/** Writes `text` to the clipboard of `doc`; says `words` when it went. */
export function copyText(text: string, doc: Document | undefined, words?: string): void {
  const clipboard = doc?.defaultView?.navigator.clipboard;
  if (!clipboard) return;
  clipboard.writeText(text).then(
    () => words && announce(words, doc),
    () => undefined,
  );
}

/** Reads an easing from the clipboard of `doc`: its stored spelling, or nothing (said) when the text is not one, or is
 *  one that `allows` does not have. */
export function pasteEase(doc: Document | undefined, words: EaseMessages, use: (ease: Ease) => void, allows?: (ease: Ease) => boolean): void {
  const clipboard = doc?.defaultView?.navigator.clipboard;
  if (!clipboard?.readText) return;
  clipboard.readText().then(
    (text) => {
      const ease = parseEase(text);
      if (ease === null || allows?.(ease) === false) announce(words.nothingToPaste, doc);
      else use(ease);
    },
    () => undefined,
  );
}

export type EaseMenuActions = {
  ease: Ease;
  words: EaseMessages;
  doc: () => Document | undefined;
  /** Every easing: the library. Left out, the line is not there. */
  openLibrary?: () => void;
  /** One commit of a new easing, by a line of the menu. */
  set: (ease: Ease) => void;
  /** Which easings there are to set: no line sets another. */
  allows?: ((ease: Ease) => boolean) | undefined;
  disabled?: boolean;
  mixed?: boolean;
};

/** The easing's menu: Every easing, Copy easing, Paste easing, Copy as CSS, then Linear and Hold. */
export function easeLines(a: EaseMenuActions): MenuEntry[] {
  const { words, ease } = a;
  const off = Boolean(a.disabled);
  const lines: MenuEntry[] = [];
  if (a.openLibrary) lines.push({ id: 'library', label: words.everyEasing, keys: EASE_KEYS.library, disabled: off, onSelect: a.openLibrary });
  lines.push(
    { id: 'copy', label: words.copyEasing, keys: EASE_KEYS.copy, otherKeys: EASE_KEYS_ELSEWHERE.copy, disabled: Boolean(a.mixed), onSelect: () => copyText(ease, a.doc(), words.copied) },
    { id: 'paste', label: words.pasteEasing, keys: EASE_KEYS.paste, otherKeys: EASE_KEYS_ELSEWHERE.paste, disabled: off, onSelect: () => pasteEase(a.doc(), words, a.set, a.allows) },
    { id: 'css', label: words.copyAsCss, disabled: Boolean(a.mixed), onSelect: () => copyText(toCSS(ease), a.doc(), words.copied) },
  );
  const plain = (['linear', 'hold'] as const).filter((one) => a.allows?.(one) !== false);
  if (plain.length) lines.push({ type: 'separator' }, ...plain.map((one) => ({ id: one, label: words[one], disabled: off, onSelect: () => a.set(one) })));
  return lines;
}
