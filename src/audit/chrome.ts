// The browser the audit looks with: the Chrome (or one of its family) that is on the computer already. It is started without
// a window, on a profile of its own that is taken away again, and spoken to over its own protocol through two pipes: there is
// no port that another program could reach, and a Chrome whose pipes close ends by itself, however the audit ended.
//
// Nothing of it reaches the person's screen, ears or clipboard: no window, no sound, no prompt, no notification, no picker.
import { spawn } from 'node:child_process';
import { accessSync, constants, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import type { Readable, Writable } from 'node:stream';
import { GUARD, PREFERENCES } from './guard.ts';
import type { Asks, Gives, Method, Target, Told } from './protocol.ts';

/** A reason the audit cannot be made at all, in words for whoever ran it. */
export class CannotRun extends Error {}

const canRun = (file: string): boolean => {
  try {
    accessSync(file, constants.X_OK);
    return true;
  } catch {
    return false;
  }
};

/** Where Chrome and its family usually are, the plainest first. */
function usualPlaces(env: NodeJS.ProcessEnv, platform: NodeJS.Platform): string[] {
  if (platform === 'darwin')
    return ['Google Chrome', 'Google Chrome for Testing', 'Chromium', 'Microsoft Edge', 'Brave Browser', 'Google Chrome Beta', 'Google Chrome Dev', 'Google Chrome Canary'].flatMap((name) =>
      ['/Applications', path.join(homedir(), 'Applications')].map((dir) => path.join(dir, `${name}.app`, 'Contents', 'MacOS', name)));
  if (platform === 'win32')
    return [['Google', 'Chrome', 'Application', 'chrome.exe'], ['Chromium', 'Application', 'chrome.exe'], ['Microsoft', 'Edge', 'Application', 'msedge.exe'], ['BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe']].flatMap((parts) =>
      [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].flatMap((dir) => (dir ? [path.join(dir, ...parts)] : [])));
  return ['google-chrome-stable', 'google-chrome', 'chromium', 'chromium-browser', 'microsoft-edge-stable', 'microsoft-edge', 'brave-browser', 'chrome'].flatMap((name) =>
    (env.PATH ?? '').split(path.delimiter).filter(Boolean).map((dir) => path.join(dir, name)));
}

/** The Chrome to look with: the one named (--chrome, or the CHROME variable), or the first that is where one usually is. */
export function findChrome(named?: string, env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform, runs: (file: string) => boolean = canRun): string {
  const asked = named ?? env.CHROME;
  if (asked) {
    if (runs(asked)) return asked;
    throw new CannotRun(`There is no Chrome to run at ${asked} (${named ? '--chrome' : 'the CHROME variable'}).`);
  }
  const found = usualPlaces(env, platform).find(runs);
  if (found) return found;
  throw new CannotRun('No Chrome was found on this computer. Say where one is: --chrome <path>, or the CHROME variable. Chromium, Edge and Brave will do.');
}

/** What it is started with, beside its profile. */
export const FLAGS: readonly string[] = [
  '--headless=new',
  '--remote-debugging-pipe',
  '--no-first-run',
  '--no-default-browser-check',
  '--hide-scrollbars',
  '--force-color-profile=srgb',
  // Nothing on the screen: the loupe that picks a colour is the system's own, and is drawn even by a Chrome with no window.
  '--disable-blink-features=EyeDropperAPI',
  '--disable-notifications',
  '--deny-permission-prompts',
  '--mute-audio',
  '--no-pings',
  // Nothing of the person's: no keychain asked for, nothing brought in, nothing reported.
  '--password-store=basic',
  '--use-mock-keychain',
  '--disable-sync',
  '--disable-extensions',
  '--disable-component-extensions-with-background-pages',
  '--disable-component-update',
  '--disable-default-apps',
  '--disable-background-networking',
  '--disable-breakpad',
  // Or twenty seconds in it wakes its updater, which is the person's own, and which no page has asked for.
  '--disable-updater-scheduler',
  '--metrics-recording-only',
  // A page that is not in front is drawn as one that is: several are looked at beside each other.
  '--disable-backgrounding-occluded-windows',
  '--disable-renderer-backgrounding',
  '--disable-background-timer-throttling',
  // The first: a copy of the whole application would be made for each run on a Mac, and left behind by one that was stopped. The
  // last four ask Google for the time, for what a new tab offers and for a list of dangerous pages, and connect to where one
  // searches, whatever page is open; and the address under them is where it would ask who is signed in. Nobody is there.
  '--disable-features=MacAppCodeSignClone,Translate,MediaRouter,OptimizationHints,NetworkTimeServiceQuerying,AimEnabled,SafeBrowsingHashPrefixRealTimeLookups,PreconnectToSearch',
  '--gaia-url=http://localhost:9',
];

/** Flags that are a list. Chrome hears the last of each and no other. */
const LIST = /^--(?:dis|en)able-(?:blink-)?features=/;

/** The audit's flags, and then these. A list among them goes on with the audit's own: in its place it would undo it. */
export function flagsWith(more: readonly string[]): string[] {
  const flags = [...FLAGS];
  for (const flag of more) {
    const [list] = LIST.exec(flag) ?? [];
    const at = list ? flags.findIndex((one) => one.startsWith(list)) : -1;
    if (list && at >= 0) flags[at] += `,${flag.slice(list.length)}`;
    else flags.push(flag);
  }
  return flags;
}

/** The words a message ends with. */
const END = '\0';
/** Whatever comes that is a page of its own to Chrome is told of, and stands still until it is let go. */
export const HOLD = { autoAttach: true, waitForDebuggerOnStart: true, flatten: true } as const;

export type Chrome = {
  /** Asks Chrome, or one page of it (`session`), and waits for the answer. */
  send<M extends Method>(method: M, asks: Asks<M>, session?: string): Promise<Gives<M>>;
  /** Hears what a page tells of itself. Returns what stops it. */
  hear(session: string, listener: (told: Told) => void): () => void;
  /** Ends it, and takes its profile away. */
  stop(): Promise<void>;
  /** Once it has ended, by this or by itself. */
  ended: Promise<void>;
};

/** Longest it may take to answer for the first time, in ms. On a computer that has much else to do it takes some seconds. */
const FIRST = 30_000;

/** Starts it. `flags` are the caller's own, after the audit's; `signal` ends it, while it starts too; `first`: how long it may say
 *  nothing, for what is no Chrome never answers. */
export async function startChrome(file: string, flags: readonly string[] = [], { signal, first = FIRST }: { signal?: AbortSignal | undefined; first?: number } = {}): Promise<Chrome> {
  signal?.throwIfAborted();
  const profile = mkdtempSync(path.join(tmpdir(), 'pop-ui-audit-'));
  mkdirSync(path.join(profile, 'Default'));
  writeFileSync(path.join(profile, 'Default', 'Preferences'), JSON.stringify(PREFERENCES));
  // Chrome refuses to be root's without this one, and in a container there is often nobody else.
  const root = process.platform === 'linux' && process.getuid?.() === 0 ? ['--no-sandbox'] : [];
  const child = spawn(file, [...flagsWith([`--user-data-dir=${profile}`, ...root, ...flags]), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] });
  const [, , said, into, from] = child.stdio as unknown as [null, null, Readable, Writable, Readable];

  let lastWords = '';
  said.setEncoding('utf8').on('data', (text: string) => (lastWords = (lastWords + text).slice(-2000)));
  let next = 1;
  const waiting = new Map<number, { done(value: never): void; fail(error: Error): void; method: string }>();
  const listeners = new Map<string, Set<(told: Told) => void>>();
  let gone: Error | null = null;
  const end = (why: string): void => {
    gone ??= new CannotRun(why);
    for (const one of waiting.values()) one.fail(gone);
    waiting.clear();
  };
  const ended = new Promise<void>((done) => {
    child.once('error', (error) => {
      end(`Chrome did not start: ${error.message}`);
      done();
    });
    child.once('exit', (code, signal) => {
      end(`Chrome ended by itself (${signal ?? code}).${lastWords ? ` It said:\n${lastWords.trim()}` : ''}`);
      done();
    });
  });
  // A pipe that breaks as it ends is told by its end.
  into.on('error', () => undefined);

  const parts: Buffer[] = [];
  from.on('data', (chunk: Buffer) => {
    let at = 0;
    for (let to = chunk.indexOf(0); to >= 0; to = chunk.indexOf(0, at)) {
      parts.push(chunk.subarray(at, to));
      const text = Buffer.concat(parts).toString('utf8');
      parts.length = 0;
      at = to + 1;
      const message = JSON.parse(text) as { id?: number; result?: never; error?: { message: string }; sessionId?: string } & Told;
      if (message.id !== undefined) {
        const one = waiting.get(message.id);
        waiting.delete(message.id);
        if (message.error) one?.fail(new Error(`${one.method}: ${message.error.message}`));
        else one?.done(message.result as never);
      } else for (const listener of listeners.get(message.sessionId ?? '') ?? []) listener(message);
    }
    if (at < chunk.length) parts.push(chunk.subarray(at));
  });

  const chrome: Chrome = {
    send: (method, asks, session) =>
      new Promise((done, fail) => {
        if (gone) return fail(gone);
        const id = next;
        next += 1;
        waiting.set(id, { done: done as (value: never) => void, fail, method });
        into.write(JSON.stringify({ id, method, params: asks, ...(session ? { sessionId: session } : {}) }) + END);
      }),
    hear: (session, listener) => {
      const all = listeners.get(session) ?? new Set();
      listeners.set(session, all.add(listener));
      return () => void all.delete(listener);
    },
    stop: async () => {
      if (!gone) {
        void chrome.send('Browser.close', {}).catch(() => undefined);
        const late = setTimeout(() => child.kill('SIGKILL'), 3000);
        void ended.then(() => clearTimeout(late));
      }
      await ended;
      // What it has started beside itself may live on for a minute, and holds the other ends of them.
      for (const pipe of [said, into, from]) pipe.destroy();
      try {
        // Its helpers may still be writing as it goes.
        rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
      } catch {
        // On Windows one may hold a file for longer than that. The folder is in the system's own place for what may go, and what
        // was found is worth more than it.
      }
    },
    ended,
  };
  /** The page the audit has made in each of its contexts, which is the first there. */
  const own = new Map<string, string>();
  // Every page is held as it begins. The audit's own goes on at once. Any other is a tab that a page has opened, in whatever way, and
  // nobody looks at it: it is closed. It is let go before that, with the guard over it, for one that keeps its opener stands in the
  // same thread: while the tab is held the page is too, and neither of them can be closed.
  const begun = async (session: string, { targetId, browserContextId }: Target): Promise<void> => {
    if (!own.has(browserContextId)) own.set(browserContextId, targetId);
    const isOwn = own.get(browserContextId) === targetId;
    if (!isOwn) await Promise.all([chrome.send('Page.enable', {}, session), chrome.send('Page.addScriptToEvaluateOnNewDocument', { source: GUARD }, session)]);
    await chrome.send('Runtime.runIfWaitingForDebugger', {}, session);
    if (!isOwn) await chrome.send('Target.closeTarget', { targetId });
  };
  chrome.hear('', ({ params: { sessionId, targetInfo } }) => {
    if (sessionId && targetInfo) void begun(sessionId, targetInfo).catch(() => undefined);
  });
  const stop = (): void => void chrome.stop();
  signal?.addEventListener('abort', stop);
  void ended.then(() => signal?.removeEventListener('abort', stop));
  const late = setTimeout(() => {
    end(`${file} did not answer within ${first / 1000} seconds. Is it a Chrome?`);
    child.kill('SIGKILL');
  }, first);
  try {
    await chrome.send('Target.setAutoAttach', { ...HOLD, filter: [{ type: 'page' }] });
  } catch (error) {
    await chrome.stop();
    throw error;
  } finally {
    clearTimeout(late);
  }
  return chrome;
}
