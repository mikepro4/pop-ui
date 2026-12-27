'use client';
// KeyHint: a key as the platform writes it, one tile a key ("⌥ ⌘ 1" on a Mac, "Ctrl Alt 1" elsewhere), said by its names
// and never by its signs' Unicode ones.
//
// The markup holds both spellings, and the stylesheet shows the one for <html data-os>, so a server's page and the
// browser's agree and nothing changes as it loads. A page that does not say its system is asked once it runs.
import { createElement as h, type JSX } from 'react';
import { formatKeys, hasOtherForm, saidKeys, type Platform } from './key-format.ts';
import { useUnmarkedPlatform } from './key-hint.ts';
import { useKeyMessages } from './keys-messages.ts';
import { warnOnce } from './parts.ts';

export type KeyHintProps = {
  /** The Mac's way: its signs, a space between tiles, ⌃ ⌥ ⇧ ⌘ then the key: "⌥ ⌘ 1". */
  keys: string;
  /** Its spelling on Windows and Linux when it is not the one the rule gives: "Ctrl Shift [". */
  otherKeys?: string;
  /** tiles (default), or text: the keys as quiet letters, as at the end of a menu's line. */
  look?: 'tiles' | 'text';
  /** Default: the page's (data-os on <html>, else the browser's). */
  platform?: Platform;
  /** Drawn under the touch scope too (a tablet with a keyboard). Default false. */
  showOnTouch?: boolean;
};

/** The tiles of a key, after its name for a reader. A list of hundreds of keys draws them by this, with no part for each. */
export const drawTiles = (tiles: readonly string[], said: string): JSX.Element[] => [
  h('span', { key: 'said', className: 'pu-keyhint__said' }, said),
  ...tiles.map((tile, i) => h('kbd', { key: i, className: 'pu-key-tile', 'aria-hidden': true }, tile)),
];

export function KeyHint(props: KeyHintProps): JSX.Element {
  const { keys, otherKeys: other, look = 'tiles', showOnTouch = false } = props;
  const names = useKeyMessages();
  const unmarked = useUnmarkedPlatform();
  const only = props.platform ?? unmarked;
  try {
    if (process.env.NODE_ENV !== 'production' && other === undefined && !hasOtherForm(keys))
      warnOnce(`the key "${keys}" has both ⌃ and ⌘, which are one key off a Mac: give its spelling there as \`other\`. Until then it is written as on a Mac.`);
  } catch {}

  const spelling = (platform: Platform, shownOn?: 'mac' | 'other' | 'linux'): JSX.Element =>
    h('span', { key: shownOn ?? 'only', className: 'pu-keyhint__keys', 'data-for': shownOn }, drawTiles(formatKeys(keys, platform, other), saidKeys(keys, platform, other, names)));
  const written = (platform: Platform): string => `${formatKeys(keys, platform, other).join(' ')}\n${saidKeys(keys, platform, other, names)}`;
  const one = only !== undefined || (written('mac') === written('windows') && written('mac') === written('linux'));
  // Linux reads its own names: a spelling of its own only where a consumer has made them differ.
  const linux = !one && written('linux') !== written('windows');
  return h(
    'span',
    { className: 'pu-keyhint', 'data-look': look, 'data-on-touch': showOnTouch || undefined, 'data-linux': linux || undefined },
    one ? spelling(only ?? 'mac') : [spelling('mac', 'mac'), spelling('windows', 'other'), linux ? spelling('linux', 'linux') : null],
  );
}
