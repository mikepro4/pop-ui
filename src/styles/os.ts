// Which system a page runs on, written on <html> as data-os before the first paint. scrollbars.css hangs every rule
// from it: POP UI draws its own bar where the system's bars are classic (data-os="windows" or "linux") and nothing
// anywhere else, so a Mac, an iPad, a phone or ChromeOS keeps its own overlay bars.
//
// Put `osScript` in a <script> at the top of <head> (with your page's nonce, if it has one): it runs as the page is
// read, before anything under it is drawn, so no classic bar flashes, and it cannot throw. A page that moves without
// reloading needs nothing more: the mark stays on <html>. If <html> already carries data-os (set by your server,
// or by hand to look at the Windows design on a Mac), the script leaves it alone.
//
// No measurement is used (a scroller's offsetWidth less its clientWidth is 0 with overlay bars): it would give a Mac
// set to always show its scroll bars POP UI's bar, and it needs a laid-out page.

/** The systems told apart. Only "windows" and "linux" get POP UI's scrollbar. */
export type Os = 'windows' | 'linux' | 'mac' | 'ios' | 'android' | 'chromeos' | 'other';

/** What a browser says of itself. Every field may be missing. */
export type OsClues = {
  /** navigator.userAgentData.platform, where the browser gives it ("Windows", "macOS", "Linux", "Android" …). */
  uaPlatform?: string | undefined;
  /** navigator.platform ("Win32", "MacIntel", "Linux x86_64" …). */
  platform?: string | undefined;
  /** navigator.userAgent. */
  userAgent?: string | undefined;
  /** navigator.maxTouchPoints: an iPad says it is a Mac, but a Mac has no touch points. */
  maxTouchPoints?: number | undefined;
};

/**
 * The system, from what the browser says. Self-contained on purpose: `osScript` carries its source into the page,
 * so it reads nothing outside itself.
 */
export function osOf(clues: OsClues): Os {
  const text = [clues.uaPlatform, clues.platform, clues.userAgent].map((s) => String(s || '')).join(' ');
  // Android's agent also says Linux, ChromeOS's says X11, and an iPad's says Macintosh: the narrower first.
  if (/android/i.test(text)) return 'android';
  if (/\bcros\b|chrome ?os/i.test(text)) return 'chromeos';
  if (/iphone|ipad|ipod/i.test(text)) return 'ios';
  if (/\bwin/i.test(text)) return 'windows';
  if (/\bmac/i.test(text)) return (clues.maxTouchPoints || 0) > 1 ? 'ios' : 'mac';
  if (/linux|x11/i.test(text)) return 'linux';
  return 'other';
}

type NavigatorWithHints = Navigator & { userAgentData?: { platform?: string } };

function cluesOf(nav: NavigatorWithHints): OsClues {
  return {
    uaPlatform: nav.userAgentData && nav.userAgentData.platform,
    platform: nav.platform,
    userAgent: nav.userAgent,
    maxTouchPoints: nav.maxTouchPoints,
  };
}

/**
 * Marks <html> with data-os unless it is marked already, and returns the mark. For a page that cannot run the head
 * script; `osScript` does the same before the first paint.
 */
export function markOs(doc: Document = document, nav: Navigator = navigator): Os | string {
  const root = doc.documentElement;
  const had = root.getAttribute('data-os');
  if (had) return had;
  const os = osOf(cluesOf(nav));
  root.setAttribute('data-os', os);
  return os;
}

/** The inline script for the top of <head>. It holds `osOf` itself, so it needs no import and no other file. */
export const osScript: string =
  '(function(){try{var h=document.documentElement,n=navigator,d=n.userAgentData;' +
  "if(!h.getAttribute('data-os'))h.setAttribute('data-os',(" +
  osOf.toString() +
  ')({uaPlatform:d&&d.platform,platform:n.platform,userAgent:n.userAgent,maxTouchPoints:n.maxTouchPoints}))' +
  '}catch(e){}})();';
