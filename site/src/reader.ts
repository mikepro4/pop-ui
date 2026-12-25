// What a page that is read does for its reader: a press copies, words typed find, a curve plays. No page needs it to be
// read, and it draws nothing of its own: it writes an attribute, and the sheet shows it. Bundled into one file (pages.mjs).

/** How long "Copied" stands in the place of what was copied, and a whole sentence on the line kept for one. */
const SAID = 1200;
const TOLD = 6000;

let last: { element: HTMLElement; timer: number } | null = null;
/** One line that a screen reader is told by, made at the first press. */
let told: HTMLElement | null = null;

function tell(words: string): void {
  if (!told) {
    told = document.createElement('p');
    told.className = 'doc-hidden';
    told.setAttribute('role', 'status');
    // Out of the page, which grows by a line of it otherwise.
    told.style.cssText = 'position: fixed; top: 0; left: 0';
    document.body.append(told);
  }
  const line = told;
  line.textContent = '';
  // A line that says the same twice is said once: it is emptied first, and filled a moment later.
  setTimeout(() => (line.textContent = words), 50);
}

/** The line kept for what a press did, with what stands on it between presses. */
let line: { element: HTMLElement; rests: string; timer: number } | null = null;

function sayOnLine(says: string): boolean {
  const element = document.querySelector<HTMLElement>('[data-told]');
  if (!element) return false;
  if (line) clearTimeout(line.timer);
  const rests = line?.rests ?? element.textContent ?? '';
  element.textContent = says;
  element.setAttribute('data-said', '');
  line = { element, rests, timer: window.setTimeout(() => {
    element.textContent = rests;
    element.removeAttribute('data-said');
    line = null;
  }, TOLD) };
  return true;
}

function say(element: HTMLElement, how: 'copied' | 'refused'): void {
  const { says } = element.dataset;
  if (says && sayOnLine(how === 'copied' ? says : 'Not copied: the browser refused. Choose the words by hand.')) return;
  if (last) {
    clearTimeout(last.timer);
    last.element.removeAttribute('data-said');
  }
  element.setAttribute('data-said', how);
  tell(how === 'copied' ? 'Copied' : 'Not copied: the browser refused');
  last = { element, timer: window.setTimeout(() => element.removeAttribute('data-said'), SAID) };
}

function copy(element: HTMLElement): void {
  const text = element.dataset.copy || document.getElementById(element.dataset.copyOf ?? '')?.textContent || '';
  // A page that is not on https has no clipboard to write to.
  const written = navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject(new Error('no clipboard'));
  written.then(() => say(element, 'copied'), () => say(element, 'refused'));
}

function play(from: HTMLElement): void {
  const part = from.closest('.doc-part');
  if (!part) return;
  part.removeAttribute('data-playing');
  // The lanes go back in no time, and set out again from there.
  void (part as HTMLElement).offsetWidth;
  part.setAttribute('data-playing', '');
}

/** Where the search and its sheet stand, by the build. */
declare const SEARCH: string;
declare const SEARCH_SHEET: string;
let searching = false;
function search(): void {
  for (const one of document.querySelectorAll<HTMLDetailsElement>('.doc-drop[open]')) one.open = false;
  if (searching) return void dispatchEvent(new Event('site-search'));
  searching = true;
  const sheet = document.createElement('link');
  sheet.rel = 'stylesheet';
  sheet.href = SEARCH_SHEET;
  const styled = new Promise((done) => (sheet.onload = sheet.onerror = done));
  document.head.append(sheet);
  // One that did not come is asked for again at the next press.
  Promise.all([import(SEARCH) as Promise<typeof import('./search.ts')>, styled]).then(([one]) => one.begin(), () => (searching = false));
}

addEventListener('keydown', (event) => {
  if (event.defaultPrevented || event.shiftKey || event.altKey || !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'k') return;
  event.preventDefault();
  if (!event.repeat) search();
});

/** The lists that open under the bar: one at a time, closed by Esc and by a press anywhere else. */
const drops = (): NodeListOf<HTMLDetailsElement> => document.querySelectorAll('.doc-drop[open]');
addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  for (const one of drops()) {
    one.open = false;
    one.querySelector('summary')?.focus();
  }
});
addEventListener('pointerdown', (event) => {
  for (const one of drops()) if (!one.contains(event.target as Node)) one.open = false;
});

addEventListener('click', (event) => {
  const from = event.target instanceof Element ? event.target : null;
  if (from?.closest('[data-search]')) search();
  const copied = from?.closest<HTMLElement>('[data-copy], [data-copy-of]');
  // What a person has chosen by hand is theirs to copy: a drag over the words is not a press.
  if (copied && !getSelection()?.toString()) copy(copied);
  const played = from?.closest<HTMLElement>('[data-play]');
  if (played) play(played);
  const slow = from?.closest('[data-slow]')?.querySelector('button');
  if (slow) {
    const on = slow.getAttribute('aria-pressed') !== 'true';
    slow.setAttribute('aria-pressed', String(on));
    slow.toggleAttribute('data-pressed', on);
    slow.closest('.doc-part')?.toggleAttribute('data-slowly', on);
  }
});

/** The words a person types, each of which must be in what is found. */
export function matches(text: string, typed: string): boolean {
  const all = text.toLowerCase();
  return typed.toLowerCase().split(/\s+/).every((word) => all.includes(word));
}

for (const place of document.querySelectorAll<HTMLElement>('.doc-find')) {
  const input = place.querySelector('input');
  const said = place.querySelector('[role=status]');
  const within = document.getElementById(place.dataset.within ?? '');
  if (!input || !said || !within) continue;
  const items = [...within.querySelectorAll<HTMLElement>('[data-find]')];
  const groups = [...within.querySelectorAll<HTMLElement>('section, table, .doc-part')];
  const find = (): void => {
    const typed = input.value.trim();
    let count = 0;
    for (const one of items) {
      const found = !typed || matches(one.dataset.find || (one.textContent ?? ''), typed);
      one.hidden = !found;
      if (found) count += 1;
    }
    for (const one of groups) one.hidden = Boolean(typed) && !one.querySelector('[data-find]:not([hidden])');
    said.textContent = !typed ? '' : count ? `${count} ${count === 1 ? place.dataset.one : place.dataset.many}` : 'None';
  };
  input.addEventListener('input', find);
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing || !input.value.trim()) return;
    const first = within.querySelector<HTMLElement>('[data-find]:not([hidden]) a[href]');
    if (first) first.click();
  });
  // A browser that comes back to the page gives the field its words again.
  if (input.value) find();
}
