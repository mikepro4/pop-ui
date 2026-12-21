// The platform mark: what each browser is told apart as, and the head script agreeing with osOf case by case.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { markOs, osOf, osScript, type Os, type OsClues } from './os.ts';

const CASES: readonly [string, OsClues, Os][] = [
  ['Chrome on Windows 11, with client hints', { uaPlatform: 'Windows', platform: 'Win32', userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36' }, 'windows'],
  ['Firefox on Windows, no client hints', { platform: 'Win32', userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:150.0) Gecko/20100101 Firefox/150.0' }, 'windows'],
  ['Chrome on Linux', { uaPlatform: 'Linux', platform: 'Linux x86_64', userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36' }, 'linux'],
  ['Firefox on Linux', { platform: 'Linux x86_64', userAgent: 'Mozilla/5.0 (X11; Linux x86_64; rv:150.0) Gecko/20100101 Firefox/150.0' }, 'linux'],
  ['Safari on a Mac', { platform: 'MacIntel', userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15', maxTouchPoints: 0 }, 'mac'],
  ['Chrome on a Mac', { uaPlatform: 'macOS', platform: 'MacIntel', userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36', maxTouchPoints: 0 }, 'mac'],
  ['an iPad that says it is a Mac', { platform: 'MacIntel', userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15', maxTouchPoints: 5 }, 'ios'],
  ['an iPhone', { platform: 'iPhone', userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', maxTouchPoints: 5 }, 'ios'],
  ['Chrome on Android (its agent also says Linux)', { uaPlatform: 'Android', platform: 'Linux armv81', userAgent: 'Mozilla/5.0 (Linux; Android 15; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36', maxTouchPoints: 5 }, 'android'],
  ['ChromeOS (its agent also says X11)', { uaPlatform: 'Chrome OS', platform: 'Linux x86_64', userAgent: 'Mozilla/5.0 (X11; CrOS x86_64 15000.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36' }, 'chromeos'],
  ['nothing said at all', {}, 'other'],
];

for (const [name, clues, want] of CASES) test(`osOf: ${name} → ${want}`, () => assert.equal(osOf(clues), want));

/** A stand-in <html> that keeps its attributes. */
function fakeRoot(attrs: Record<string, string> = {}) {
  const held = new Map(Object.entries(attrs));
  return {
    getAttribute: (n: string) => held.get(n) ?? null,
    setAttribute: (n: string, v: string) => void held.set(n, v),
    held,
  };
}

function navigatorOf(c: OsClues) {
  return {
    platform: c.platform,
    userAgent: c.userAgent,
    maxTouchPoints: c.maxTouchPoints,
    userAgentData: c.uaPlatform === undefined ? undefined : { platform: c.uaPlatform },
  };
}

/** Runs the head script as a page would, with `document` and `navigator` standing in. */
function runScript(root: ReturnType<typeof fakeRoot>, nav: unknown) {
  new Function('document', 'navigator', osScript)({ documentElement: root }, nav);
}

test('the head script marks <html> exactly as osOf does, case by case', () => {
  for (const [name, clues, want] of CASES) {
    const root = fakeRoot();
    runScript(root, navigatorOf(clues));
    assert.equal(root.held.get('data-os'), want, name);
  }
});

test('the head script leaves a mark already set, and never throws', () => {
  const marked = fakeRoot({ 'data-os': 'windows' });
  runScript(marked, navigatorOf({ platform: 'MacIntel', maxTouchPoints: 0 }));
  assert.equal(marked.held.get('data-os'), 'windows');
  const broken = {
    get platform(): string {
      throw new Error('no');
    },
  };
  assert.doesNotThrow(() => runScript(fakeRoot(), broken));
  assert.doesNotThrow(() => new Function('document', 'navigator', osScript)(undefined, undefined));
});

test('markOs does the same for a page that cannot run the head script', () => {
  const root = fakeRoot();
  const doc = { documentElement: root } as unknown as Document;
  const nav = navigatorOf(CASES[0]?.[1] ?? {}) as unknown as Navigator;
  assert.equal(markOs(doc, nav), 'windows');
  assert.equal(root.held.get('data-os'), 'windows');
  const kept = fakeRoot({ 'data-os': 'linux' });
  assert.equal(markOs({ documentElement: kept } as unknown as Document, nav), 'linux');
});

test('the head script is one self-contained expression, with no import and nothing of Node in it', () => {
  assert.ok(!/\bimport\b|\brequire\(|\bexport\b/.test(osScript));
  assert.ok(osScript.startsWith('(function(){try{') && osScript.endsWith('}catch(e){}})();'));
});

test('the head script carries the detector itself (built from osOf’s own source), every pattern included', () => {
  assert.ok(osScript.includes(osOf.toString()), 'osScript does not hold osOf');
  for (const pattern of ['android', 'cros', 'iphone|ipad|ipod', '\\bwin', '\\bmac', 'linux|x11', 'maxTouchPoints'])
    assert.ok(osScript.includes(pattern), `osScript lacks ${pattern}`);
});
