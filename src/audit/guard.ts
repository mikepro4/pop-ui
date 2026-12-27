// What is kept from the person at the computer while a page is looked at: everything in it that would reach them.

/**
 * Said in a page, in every frame of it and in every tab that it opens, before any script of its own. Their clipboard keeps what it
 * holds, nothing is printed, shared or spoken, no picker and no passkey's prompt of the system opens, and an address of another
 * program is not gone to. A script's press with a key held, or of the middle button, is not made: it opens a tab, and Chrome asks
 * for the page in it before anybody is told that there is one.
 */
export const GUARD = `(() => {
const refuse = () => Promise.reject(new DOMException('Not while it is looked at.', 'NotAllowedError'));
const put = (on, name, value) => { try { if (on && name in on) Object.defineProperty(on, name, { value, configurable: true, writable: true }); } catch {} };
put(window, 'print', () => undefined);
for (const name of ['showOpenFilePicker', 'showSaveFilePicker', 'showDirectoryPicker']) put(window, name, refuse);
put(window, 'open', () => null);
const tell = EventTarget.prototype.dispatchEvent;
put(EventTarget.prototype, 'dispatchEvent', function (event) { return /^(?:aux)?click$/.test(event?.type) && (event.metaKey || event.ctrlKey || event.shiftKey || event.button === 1) ? true : tell.call(this, event); });
put(Navigator.prototype, 'share', refuse);
if (window.Clipboard) for (const name of ['write', 'writeText', 'read', 'readText']) put(Clipboard.prototype, name, refuse);
if (window.Notification) put(Notification, 'requestPermission', () => Promise.resolve('denied'));
if (window.CredentialsContainer) for (const name of ['get', 'create']) put(CredentialsContainer.prototype, name, refuse);
if (window.MediaDevices) put(MediaDevices.prototype, 'getDisplayMedia', refuse);
if (window.SpeechSynthesis) put(SpeechSynthesis.prototype, 'speak', () => undefined);
for (const one of [HTMLInputElement, HTMLSelectElement]) put(one.prototype, 'showPicker', () => undefined);
const press = HTMLElement.prototype.click;
put(HTMLInputElement.prototype, 'click', function () { if (!/^(?:file|color|date|datetime-local|month|week|time)$/.test(this.type)) press.call(this); });
const run = Document.prototype.execCommand;
put(Document.prototype, 'execCommand', function (name, ...more) { return /^(?:copy|cut|paste|print)$/i.test(name) ? false : run.call(this, name, ...more); });
if (window.navigation) navigation.addEventListener('navigate', (event) => { if (!/^(?:https?|about|blob|data|file|javascript):/i.test(event.destination.url)) event.preventDefault(); });
})();`;

/**
 * The same said to Chrome itself, by its own list of refused addresses, for where no script hears of it: a frame that is given such
 * an address, one with no origin, a page that is answered with one. Chrome hands `mailto:` to the person's mail program without a
 * word. For any other it asks first, in a window that is not there.
 */
export const PREFERENCES = { policy: { url_blocklist: ['mailto:*'] } };
