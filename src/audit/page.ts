// One page in one view, as somebody has it before them: opened, waited for until it stands, asked, pressed and photographed.
import { CannotRun, HOLD, type Chrome } from './chrome.ts';
import { KEPT, kit, type Kit } from './kit.ts';
import type { Rect } from './pictures.ts';
import { readPng, type Picture } from './png.ts';
import type { Heard } from './protocol.ts';
import type { View } from './views.ts';

/**
 * What a page is kept from doing while it is looked at, and every frame in it, before any script of its own: everything that would
 * reach the person at the computer. Their clipboard keeps what it holds, nothing is printed or shared, and no picker of the system opens.
 */
const GUARD = `(() => {
const refuse = () => Promise.reject(new DOMException('Not while it is looked at.', 'NotAllowedError'));
const put = (on, name, value) => { try { if (on && name in on) Object.defineProperty(on, name, { value, configurable: true, writable: true }); } catch {} };
put(window, 'print', () => undefined);
for (const name of ['showOpenFilePicker', 'showSaveFilePicker', 'showDirectoryPicker']) put(window, name, refuse);
put(window, 'open', () => null);
put(Navigator.prototype, 'share', refuse);
if (window.Clipboard) for (const name of ['write', 'writeText', 'read', 'readText']) put(Clipboard.prototype, name, refuse);
if (window.Notification) put(Notification, 'requestPermission', () => Promise.resolve('denied'));
for (const one of [HTMLInputElement, HTMLSelectElement]) put(one.prototype, 'showPicker', () => undefined);
const press = HTMLElement.prototype.click;
put(HTMLInputElement.prototype, 'click', function () { if (!/^(?:file|color|date|datetime-local|month|week|time)$/.test(this.type)) press.call(this); });
const run = Document.prototype.execCommand;
put(Document.prototype, 'execCommand', function (name, ...more) { return /^(?:copy|cut|paste)$/i.test(name) ? false : run.call(this, name, ...more); });
})();`;

const PHONE = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/{version} Mobile Safari/537.36';

export type PageOptions = {
  cookies?: readonly { name: string; value: string }[];
  /** How the page keeps its theme, where it does not ask the system: an attribute of its root, or `class`. */
  theme?: string;
  /** What is left alone (options.ts). */
  passes?: readonly { rule: string | null; selector: string | null }[];
};

export type Page = {
  readonly view: View;
  /** Opens it and waits until it stands. Says what it answered with, and where it led. */
  open(address: string): Promise<{ status: number; led: string }>;
  ask<K extends keyof Kit>(name: K, ...given: Parameters<Kit[K]>): Promise<Awaited<ReturnType<Kit[K]>>>;
  /** Everything as assistive technology is told of it. */
  heard(): Promise<readonly Heard[]>;
  /** The number we hold a thing by that Chrome names by its own. */
  hold(node: number): Promise<Awaited<ReturnType<Kit['heldBy']>> | null>;
  /** The window as it is drawn, or a part of it; `scale` is how many pixels of the picture are one of the page's. */
  picture(of?: Rect): Promise<Picture & { scale: number }>;
  /** How many drawn pixels are one of the page's. */
  rescale(scale: number): Promise<void>;
  key(key: 'Tab' | 'Escape', shift?: boolean): Promise<void>;
  /** A press in the window: of a mouse at a desk, of a finger on a phone. */
  press(x: number, y: number): Promise<void>;
  /** Where it has gone by itself since it was opened; null where it stands. */
  went(): string | null;
  close(): Promise<void>;
};

const KEYS = { Tab: 9, Escape: 27 } as const;
/** Longest waits, in ms: for an address to answer and its page to load, and for what it goes on to ask for. */
const LOAD = 30_000;
const REST = 6000;

export async function openPage(chrome: Chrome, view: View, options: PageOptions = {}): Promise<Page> {
  // Not `disposeOnDetach`: with it a Chrome whose audit was killed closes its pages first, and stays for as long as they take.
  const { browserContextId } = await chrome.send('Target.createBrowserContext', { disposeOnDetach: false });
  const { targetId } = await chrome.send('Target.createTarget', { url: 'about:blank', browserContextId, width: view.width, height: view.height });
  const { sessionId } = await chrome.send('Target.attachToTarget', { targetId, flatten: true });
  const send: Chrome['send'] = (method, asks) => chrome.send(method, asks, sessionId);

  /** What it is still waiting for of the network, and the frame that waits for it. */
  const asked = new Map<string, string>();
  let lastWord = Date.now();
  let status = 200;
  /** Its own frame, which Chrome calls by the page's name from the start. */
  const document = targetId;
  let onLoad: (() => void) | null = null;
  let [isOpen, isOver] = [false, false];
  let went: string | null = null;
  void chrome.ended.then(() => {
    isOver = true;
    onLoad?.();
  });
  const hearing = [chrome.hear(sessionId, ({ method, params }) => {
    if (method === 'Page.loadEventFired') onLoad?.();
    else if (method === 'Page.frameNavigated' && isOpen && params.frame?.id === document) went = params.frame.url;
    else if (method === 'Page.javascriptDialogOpening') void send('Page.handleJavaScriptDialog', { accept: params.type === 'beforeunload' }).catch(() => undefined);
    else if (method === 'Network.requestWillBeSent' && !/^(?:EventSource|WebSocket|Ping|Media)$/.test(params.type ?? '')) {
      asked.set(params.requestId ?? '', params.frameId ?? '');
      lastWord = Date.now();
    } else if (method === 'Network.loadingFinished' || method === 'Network.loadingFailed') {
      asked.delete(params.requestId ?? '');
      lastWord = Date.now();
    } else if (method === 'Network.responseReceived' && params.type === 'Document' && params.frameId === document && params.response) status = params.response.status;
  })];

  /** All that keeps a page from the person, for it and for each frame of another site in it, which is a page of its own to Chrome. */
  const guarded = (session: string): Promise<unknown> => {
    hearing.push(chrome.hear(session, ({ method, params: { sessionId: own, targetInfo } }) => {
      if (method !== 'Target.attachedToTarget' || !own) return;
      // The frame's own answer is told of there, and not here.
      for (const [request, frame] of asked) if (frame === targetInfo?.targetId) asked.delete(request);
      // It goes on once it has the guard; and one that can take none (a worker: it has no window) goes on at once.
      const goOn = (): void => void chrome.send('Runtime.runIfWaitingForDebugger', {}, own).catch(() => undefined);
      void guarded(own).then(goOn, goOn);
    }));
    return Promise.all([
      chrome.send('Page.enable', {}, session),
      chrome.send('Page.addScriptToEvaluateOnNewDocument', { source: GUARD }, session),
      chrome.send('Page.setInterceptFileChooserDialog', { enabled: true }, session),
      chrome.send('Target.setAutoAttach', HOLD, session),
    ]);
  };

  const { product } = await chrome.send('Browser.getVersion', {});
  await Promise.all([
    chrome.send('Browser.setDownloadBehavior', { behavior: 'deny', browserContextId }),
    guarded(sessionId),
    send('Network.enable', {}),
    // Not `mobile`: a phone draws a page that is too wide small enough to fit, and then nothing is where it says it is.
    send('Emulation.setDeviceMetricsOverride', { width: view.width, height: view.height, deviceScaleFactor: view.scale, mobile: false }),
    send('Emulation.setTouchEmulationEnabled', { enabled: view.finger, maxTouchPoints: view.finger ? 5 : 1 }),
    send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: view.theme }, { name: 'prefers-reduced-motion', value: 'reduce' }] }),
    send('Emulation.setFocusEmulationEnabled', { enabled: true }),
    ...(view.finger ? [send('Emulation.setUserAgentOverride', { userAgent: PHONE.replace('{version}', product.split('/')[1] ?? '130.0.0.0'), platform: 'Linux armv81', userAgentMetadata: { platform: 'Android', platformVersion: '14', architecture: '', model: 'K', mobile: true } })] : []),
  ]);
  if (options.theme) {
    const root = 'document.documentElement';
    const name = JSON.stringify(options.theme);
    const put = options.theme === 'class' ? `${root}.classList.remove('light', 'dark'); ${root}.classList.add('${view.theme}');` : `${root}.setAttribute(${name}, '${view.theme}');`;
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `if (${root}) { ${put} } addEventListener('DOMContentLoaded', () => { ${put} });` });
  }

  let world = 0;
  const evaluate = async (expression: string): Promise<unknown> => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, contextId: world, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  const settled = async (): Promise<void> => {
    const end = Date.now() + REST;
    while (!isOver && Date.now() < end && (asked.size > 0 || Date.now() - lastWord < 300)) await new Promise((done) => setTimeout(done, 50));
  };

  const page: Page = {
    view,
    async open(address) {
      for (const { name, value } of options.cookies ?? []) await send('Network.setCookie', { url: address, name, value });
      asked.clear();
      const loaded = new Promise<void>((done) => (onLoad = done));
      const { frameId, errorText } = await send('Page.navigate', { url: address });
      if (errorText) throw new CannotRun(`${address} did not answer (${errorText.replace('net::ERR_', '').toLowerCase().replaceAll('_', ' ')}).`);
      const late = setTimeout(() => onLoad?.(), LOAD);
      await loaded;
      clearTimeout(late);
      await settled();
      isOpen = true;
      world = (await send('Page.createIsolatedWorld', { frameId, worldName: 'POP UI audit' })).executionContextId;
      for (const { selector } of options.passes ?? [])
        if (selector && !(await evaluate(`(() => { try { return document.querySelector(${JSON.stringify(selector)}), true; } catch { return false; } })()`))) throw new CannotRun(`--ignore ${selector}: this is no selector, and no rule.`);
      await evaluate(kit(options.passes));
      await page.ask('settle');
      await page.ask('through');
      await settled();
      await page.ask('settle');
      return { status, led: String(await evaluate('location.href')) };
    },
    ask: async (name, ...given) => (await evaluate(`globalThis.${KEPT}[${JSON.stringify(name)}](${given.map((one) => JSON.stringify(one) ?? 'undefined').join(', ')})`)) as never,
    heard: async () => (await send('Accessibility.getFullAXTree', {})).nodes,
    async hold(node) {
      const { object } = await send('DOM.resolveNode', { backendNodeId: node, executionContextId: world, objectGroup: 'audit' });
      if (!object.objectId) return null;
      const { result } = await send('Runtime.callFunctionOn', { functionDeclaration: `function () { return this instanceof Element ? globalThis.${KEPT}.heldBy(this) : null; }`, objectId: object.objectId, returnByValue: true });
      return (result.value ?? null) as Awaited<ReturnType<Kit['heldBy']>> | null;
    },
    async picture(of) {
      const { data } = await send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true, ...(of ? { clip: { ...of, scale: 1 } } : {}) });
      const picture = readPng(Buffer.from(data, 'base64'));
      return { ...picture, scale: picture.width / (of?.width ?? view.width) };
    },
    rescale: async (scale) => void (await send('Emulation.setDeviceMetricsOverride', { width: view.width, height: view.height, deviceScaleFactor: scale, mobile: false })),
    async key(key, shift = false) {
      const one = { key, code: key, windowsVirtualKeyCode: KEYS[key], modifiers: shift ? 8 : 0 };
      await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...one });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', ...one });
    },
    async press(x, y) {
      if (view.finger) {
        await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        return;
      }
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
    },
    went: () => went,
    async close() {
      for (const stop of hearing) stop();
      await chrome.send('Target.disposeBrowserContext', { browserContextId }).catch(() => undefined);
    },
  };
  return page;
}
