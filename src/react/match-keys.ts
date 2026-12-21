// The matcher of a key press against keys written the Mac's way ("⇧ ⌘ Z"): on Windows and Linux ⌘ is Ctrl and
// ⌥ is Alt. Modifiers must match exactly. A letter is matched by what the key types, and by its place on the
// keyboard only when ⌥ on a Mac or a non-Latin layout changed the character. Carried inside the package for the
// history's undo keys before the keys hook is released.
import { osOf } from '../styles/os.ts';

export type Platform = 'mac' | 'windows' | 'linux' | 'other';

export type KeyPress = { key: string; code: string; altKey: boolean; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean };

/** The page's platform for keys: data-os on <html> when it is set, else what the browser says. An iPad's keyboard has ⌘ as a Mac's does. */
export function platformOf(doc?: Document): Platform {
  const page = doc ?? (typeof document === 'undefined' ? undefined : document);
  const nav = page?.defaultView?.navigator as (Navigator & { userAgentData?: { platform?: string } }) | undefined;
  const os =
    page?.documentElement?.getAttribute('data-os') ||
    (nav ? osOf({ uaPlatform: nav.userAgentData?.platform, platform: nav.platform, userAgent: nav.userAgent, maxTouchPoints: nav.maxTouchPoints }) : 'other');
  if (os === 'mac' || os === 'ios') return 'mac';
  if (os === 'windows') return 'windows';
  if (os === 'linux' || os === 'android' || os === 'chromeos') return 'linux';
  return 'other';
}

export function matchKeys(press: KeyPress, keys: string, platform: Platform): boolean {
  const parts = keys.trim().split(/\s+/);
  const name = parts.pop() ?? '';
  const command = parts.includes('⌘');
  const control = parts.includes('⌃');
  const mac = platform === 'mac';
  if (!mac && command && control) return false;
  const want = {
    metaKey: mac && command,
    ctrlKey: mac ? control : command || control,
    altKey: parts.includes('⌥'),
    shiftKey: parts.includes('⇧'),
  };
  if (want.metaKey !== press.metaKey || want.ctrlKey !== press.ctrlKey || want.altKey !== press.altKey || want.shiftKey !== press.shiftKey) return false;
  if (/^[A-Z]$/i.test(name)) {
    if (/^[a-z]$/i.test(press.key)) return press.key.toLowerCase() === name.toLowerCase();
    return press.code === `Key${name.toUpperCase()}`;
  }
  if (/^[0-9]$/.test(name)) return press.key === name || press.code === `Digit${name}`;
  return press.key === name;
}
