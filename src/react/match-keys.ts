// The one matcher of a key press against keys written the Mac's way ("⇧ ⌘ Z"): on Windows and Linux ⌘ is Ctrl and ⌥ is
// Alt. A press is read once into the few names it answers to, the surest first, and a spelling into the names it asks
// for; they match when one is in both. So a page of hundreds of keys is looked up by name and never tried key by key.
//
// The held keys must be exactly those written. A letter is what the key types; its place on a US keyboard counts only
// where ⌥ on a Mac, a dead key or another alphabet hides the letter. A digit or a sign is what the key types, however it
// is typed ("?" is ⇧ and another key on most keyboards), and then its place: a digit's always (French digits are typed
// with ⇧), a sign's when ⇧ or ⌥ is held or something else hides it. A sign written with AltGr is that sign. What an
// input method is given, and all else that AltGr writes, is nobody's key.
import { osOf } from '../styles/os.ts';
import { heldAs, keyNamed, strokesOf, US_SIGNS } from './key-names.ts';

export type Platform = 'mac' | 'windows' | 'linux' | 'other';

/** What a key event says of a press. A browser's event and React's fit as they are. */
export type KeyFacts = {
  key: string;
  code: string;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  /** The old number of the key. Two things are only said here: 229, a press an input method has taken, and the letter a
   *  key types without the keys held (65 is A), which ⌥ on a Mac hides everywhere else. */
  keyCode?: number;
  isComposing?: boolean;
  getModifierState?(name: string): boolean;
};

/** A press as a handler is given it. */
export type KeyPress = {
  key: string;
  code: string;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  /** The key is held down and the keyboard repeats it. */
  repeat: boolean;
  /** What had the keyboard; null for the page itself. */
  target: Element | null;
};

/** Whether a page's keyboard has ⌘: a Mac's, and an iPad's as a Mac's. By data-os on <html> when it is set, else by what the
 *  browser says. What writes a key asks no more than this, and neither does what hears one: they never differ. */
export function hasCommand(page: Document): boolean {
  const os = page.documentElement.getAttribute('data-os');
  if (os) return os === 'mac' || os === 'ios';
  const nav = page.defaultView?.navigator;
  return /mac|iphone|ipad|ipod/i.test(nav?.platform || nav?.userAgent || '');
}

/** A page's keyboard as a press is matched on it: a Mac's, or any other. */
export function keyboardOf(doc?: Document): Platform {
  const page = doc ?? (typeof document === 'undefined' ? undefined : document);
  return page && hasCommand(page) ? 'mac' : 'other';
}

/** The page's platform by its name, for what calls the keys as it does (Win on Windows). */
export function platformOf(doc?: Document): Platform {
  const page = doc ?? (typeof document === 'undefined' ? undefined : document);
  if (!page) return 'other';
  if (hasCommand(page)) return 'mac';
  const nav = page.defaultView?.navigator as (Navigator & { userAgentData?: { platform?: string } }) | undefined;
  const os = page.documentElement.getAttribute('data-os') || (nav ? osOf({ uaPlatform: nav.userAgentData?.platform, platform: nav.platform, userAgent: nav.userAgent }) : 'other');
  if (os === 'windows') return 'windows';
  return os === 'linux' || os === 'android' || os === 'chromeos' ? 'linux' : 'other';
}

/**
 * Whether AltGr is writing: the right-hand Alt of most keyboards outside the US types their signs (@ [ { €). Windows
 * tells it as Ctrl and Alt together, so a chord of ⌥ ⌘ would run as a person types. Firefox says the same of ⌥ on a
 * Mac, where ⌥ is a key to hold like any other.
 */
export function withAltGr(press: Pick<KeyFacts, 'getModifierState'>, platform: Platform): boolean {
  return platform !== 'mac' && !!press.getModifierState?.('AltGraph');
}

/** Whether an input method has the press (Japanese, Chinese, Korean): its ↵, Esc and arrows are its own. */
export function isComposed(press: Pick<KeyFacts, 'keyCode' | 'isComposing'>): boolean {
  return !!press.isComposing || press.keyCode === 229;
}

/** The keys of a chord as one name: "CS:z" is ⇧ and Ctrl with Z. */
const chord = (ctrl: boolean, alt: boolean, shift: boolean, meta: boolean, name: string): string =>
  `${ctrl ? 'C' : ''}${alt ? 'A' : ''}${shift ? 'S' : ''}${meta ? 'M' : ''}:${name}`;

const SIGN = /^[!-/:-@[-`{-~]$/;
/** The signs a US keyboard types with ⇧. */
const SHIFTED = /^[~!@#$%^&*()_+{}|:"<>?]$/;
/** Turkish has two of them, i and ı, with İ and I over them: each is the letter I. */
const letterOf = (key: string): string => (key === 'ı' || key === 'İ' ? 'i' : key.toLowerCase());

/** The names a press answers to, the surest first; none for a press that is an input method's, or a letter or a chord of
 *  AltGr's. */
export function namesOf(press: KeyFacts, platform: Platform): readonly string[] {
  const { ctrlKey: ctrl, altKey: alt, shiftKey: shift, metaKey: meta } = press;
  // A browser that fills a form in for a person sends a keydown that says nothing.
  const { key = 'Unidentified', code = '' } = press as Partial<KeyFacts>;
  const mac = platform === 'mac';
  if (isComposed(press) || key === 'AltGraph') return [];
  // A German or a French PC writes its brackets with AltGr. It is Ctrl and Alt there or neither: one of them by itself is held.
  if (withAltGr(press, platform)) return SIGN.test(key) && ctrl === alt && !meta ? [chord(false, false, false, false, key)] : [];
  // A held key pressed by itself: some browsers count it as held already, and some do not.
  if (key === 'Control' || key === 'Alt' || key === 'Shift' || key === 'Meta') return [chord(ctrl || key === 'Control', alt || key === 'Alt', shift || key === 'Shift', meta || key === 'Meta', '')];
  // A key that types nothing is told by a word of ASCII; what is typed may be more than one character (Hebrew's points).
  const hidden = key === 'Dead' || key === 'Unidentified';
  if (!hidden && /^[A-Z][A-Za-z\d]+$/.test(key)) return [chord(ctrl, alt, shift, meta, key)];
  const typed = hidden ? '' : letterOf(key);

  const names: string[] = [];
  const add = (name: string | undefined, withShift = shift, withAlt = alt): void => {
    if (!name) return;
    const said = chord(ctrl, withAlt, withShift, meta, name);
    if (!names.includes(said)) names.push(said);
  };
  const letter = /^[a-z]$/.test(typed);
  const [plain, shifted] = code === 'Space' ? ' ' : (US_SIGNS[code] ?? /^Key([A-Z])$/.exec(code)?.[1]!.toLowerCase() ?? '');
  // The letter as the browser still knows it when what is typed is no letter of A to Z.
  const known = !letter && press.keyCode! >= 65 && press.keyCode! <= 90 ? String.fromCharCode(press.keyCode!).toLowerCase() : undefined;
  // The sign a key types with ⇧ is written both ways: "?" and "⇧ ?".
  const place = (): void => {
    add(known ?? plain);
    if (!shift || known) return;
    add(shifted);
    add(shifted, false);
  };

  // With ⌥ on a Mac every key types something else: the key itself, and then a sign that is typed no other way there
  // (a German [ is ⌥ and 5). But with ⌘ or ⌃ most keyboards type what a US one does, with ⌥ or without: such a sign on its own
  // key says no more than that ⌥ is held. Not a bracket's, which Italy and Spain write with ⌥ on that key.
  if (mac && alt && (plain || known)) {
    place();
    const own = (meta || ctrl) && !/[[\]]/.test(typed) && (typed === plain || (shift && typed === shifted));
    if (!own && (/^\d$/.test(typed) || SIGN.test(typed))) add(typed, false, false);
    return names;
  }
  add(typed);
  if (letter || typed === ' ') return names;
  if (!/^\d$/.test(typed) && !SIGN.test(typed)) {
    place();
    return names;
  }
  // The number pad types without ⇧, and has a + of its own.
  if (code.startsWith('Numpad')) return names;
  // A key that no US keyboard has (º in Spain, ¥ in Japan: ⌥ writes their \ there): what it types is all there is to go by.
  if (mac && alt && code.startsWith('Intl')) add(typed, false, false);
  // ⇧ went into the sign that was typed: it is not a key held beside it. With ⌘ most Macs type as if ⇧ were up ("/" for
  // ⇧ ⌘ /), and then it is held; but for the signs that need it, and on the keys of the comma and the period, where a
  // French keyboard has its . and /, and a German one its ; under ⇧.
  const kept = shift && mac && (meta || ctrl) && (typed === plain || !(SHIFTED.test(typed) || code === 'Comma' || code === 'Period'));
  if (shift && !kept) add(typed, false);
  // Zoom in is ⌘ and the key that says "= +", with ⇧ or without.
  if (typed === '=' && !shift) add('+');
  // On its own key the sign that ⇧ would have typed is a name too: ⇧ ⌘ / is ⌘ ?, and ⇧ ⌘ = is ⌘ +.
  if (kept && typed === plain) place();
  else if (US_SIGNS[code] && (shift || code.startsWith('Digit'))) add(plain);
  add(known);
  return names;
}

/** The names a spelling asks for on a platform. `other` is its spelling off a Mac where it has one of its own. None for a
 *  gesture, nor for a key with no form there. */
export function namesAsked(keys: string, platform: Platform, other?: string): readonly string[] {
  const mac = platform === 'mac';
  const names: string[] = [];
  for (const { held, tile } of strokesOf(mac || other === undefined ? keys : other)) {
    const as = heldAs(held, mac);
    if (as) names.push(chord(...as, tile && keyNamed(tile)!));
  }
  return names;
}

/** What a browser never gives a page: a new window or a private one, a new tab, closing either, the closed tab back, going from
 *  tab to tab, and quitting. */
const KEPT = { mac: /^(?:S?M:[ntw]|CS?:Tab|M:q)$/, other: /^(?:CS?:(?:[ntw]|Tab)|C:q)$/ };
export const isKept = (keys: string, platform: Platform, other?: string): boolean => namesAsked(keys, platform, other).some((name) => KEPT[platform === 'mac' ? 'mac' : 'other'].test(name));

/** Whether a name is one character with neither ⌘ nor ⌃ held: what a person types or dictates, and may turn off as keys. */
export const isLetter = (name: string): boolean => /^A?S?:[^ ]$/u.test(name);

/** Whether a press is the keys written: "⇧ ⌘ Z", or any of several ("← →"). */
export function matchKeys(press: KeyFacts, keys: string, platform: Platform): boolean {
  const asked = namesAsked(keys, platform);
  return namesOf(press, platform).some((name) => asked.includes(name));
}

/** A press read once and asked for one key after another, on the system of its page: `const is = askKeys(event, doc)`,
 *  then `is('⌘ A')`. A key with a spelling of its own off a Mac is asked with both: `is('⌃ ⌘ C', 'Ctrl C')`. */
export function askKeys(press: KeyFacts, doc?: Document): (keys: string, other?: string) => boolean {
  const platform = keyboardOf(doc);
  const names = namesOf(press, platform);
  return (keys, other) => namesAsked(keys, platform, other).some((name) => names.includes(name));
}
