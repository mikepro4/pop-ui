// The whole of it: each page in each view, several side by side in one Chrome, and what was met told once.
import { CannotRun, findChrome, startChrome } from './chrome.ts';
import { chosen, inOrder, join, type Kind, type Met } from './join.ts';
import { look } from './look.ts';
import type { Options } from './options.ts';
import { openPage, type Page as Opened } from './page.ts';
import type { RuleName } from './rules/rule.ts';
import { nameOf, type View } from './views.ts';

export type Page = {
  /** As it was given. */
  address: string;
  /** Where it led. */
  led: string;
  status: number;
  /** How much of it was looked at: what is pressed, and what bears words. */
  controls: number;
  texts: number;
  /** What of it was not looked at, each a sentence that begins with the page: “has a frame in it…”. */
  notes: readonly string[];
};
/** `isWhole` is false where a view of a page took too long and is missing: its note says which. */
export type Report = { pages: readonly Page[]; views: readonly View[]; rules: readonly RuleName[]; kinds: readonly Kind[]; isWhole: boolean; seconds: number };
export { chosen };

/** Longest a page may take in one view, in ms. */
const LONGEST = 360_000;

/** The page went elsewhere, or was loaded anew, while it was looked at. */
class Left extends CannotRun {}
const plain = (address: string): string => address.replace(/#.*$/, '').replace(/\/$/, '');
const leftFor = (address: string, to: string): Left =>
  new Left(plain(new URL(address).href) === plain(to) ? `${address} is loaded anew again and again while it is looked at. Ask for it as it stands still.` : `${address} goes on to ${to} while it is looked at. Give the address of a page that stays.`);

/** A page was not done with in one view in the time it has. */
class Late extends CannotRun {}
async function within<T>(work: Promise<T>, most: number, why: string): Promise<T> {
  let late: NodeJS.Timeout | undefined;
  const end = new Promise<never>((_, fail) => (late = setTimeout(() => fail(new Late(why)), most)));
  try {
    return await Promise.race([work, end]);
  } finally {
    clearTimeout(late);
  }
}

/** `onStep` is told of each view as it is done; `signal` ends it all, and leaves nothing behind; `longest` is what a page has for one view, in ms. */
export async function audit(options: Options, { onStep, signal, longest = LONGEST }: { onStep?: (done: number, of: number) => void; signal?: AbortSignal; longest?: number } = {}): Promise<Report> {
  const from = performance.now();
  const chrome = await startChrome(findChrome(options.chrome), options.flags, { signal });
  try {
    const views = options.views;
    const phone = views.find((one) => one.finger);
    // The keyboard is walked at a desk, or where there is none in the narrowest view; menus are opened there and on one phone.
    const walked = views.some((one) => !one.finger) ? views.filter((one) => !one.finger) : views.filter((one) => one.size === phone?.size);
    const opened = views.filter((one) => !one.finger || one === phone);
    const tasks = options.addresses.flatMap((address, i) => views.map((view) => ({ address, i, view })));
    const pages: Page[] = [];
    const met: Met[] = [];
    const missing: typeof tasks = [];
    const most = `longer than ${Math.round(longest / 6000) / 10} minutes`;
    let done = 0;

    const one = async ({ address, i, view }: (typeof tasks)[number], onOpen: (page: Opened) => void): Promise<void> => {
      const page = await openPage(chrome, view, { cookies: options.cookies, passes: options.passes, ...(options.theme ? { theme: options.theme } : {}) });
      onOpen(page);
      const gone = page.left.then((to): never => {
        throw leftFor(address, to);
      });
      const looked = async (): Promise<void> => {
        const { status, led } = await page.open(address);
        const { controls, texts, frames } = await page.ask('counts');
        const { faults, notes } = await look(page, { rules: options.rules, menus: opened.includes(view), keyboard: walked.includes(view) });
        if (frames) notes.unshift('has a frame in it: what is in a frame is looked at only by its own address.');
        for (const fault of faults) met.push({ ...fault, page: address, view, looked: fault.met === 'by keyboard' ? walked : fault.met === 'in a menu' ? opened : views });
        const known = pages[i];
        pages[i] = { address, led, status, controls: Math.max(controls, known?.controls ?? 0), texts: Math.max(texts, known?.texts ?? 0), notes: [...new Set([...(known?.notes ?? []), ...notes])] };
      };
      try {
        await Promise.race([looked(), gone]);
      } catch (error) {
        // Chrome may say that what it was asked for is lost before it says that the page has gone.
        if (!(error instanceof CannotRun)) await Promise.race([gone, new Promise((done) => setTimeout(done, 1000))]);
        throw error;
      } finally {
        await page.close();
      }
    };
    const work = async (): Promise<void> => {
      for (let task = tasks.shift(); task; task = tasks.shift()) {
        const why = `${task.address} (${task.view.size}, ${task.view.theme}) took ${most}.`;
        for (let again = false; ; again = true) {
          let page: Opened | undefined;
          try {
            await within(one(task, (opened) => (page = opened)), longest, why);
            break;
          } catch (error) {
            if (error instanceof Late && !signal?.aborted) {
              // What the others have found is said all the same, and that this one is missing.
              missing.push(task);
              void page?.close();
              break;
            }
            // A page that was loaded anew under it (a development server does so once it knows what the page imports) is looked at again.
            if (again || (error instanceof CannotRun && !(error instanceof Left)) || signal?.aborted) throw error;
          }
        }
        done += 1;
        onStep?.(done, options.addresses.length * views.length);
      }
    };
    await Promise.all(Array.from({ length: Math.min(options.jobs, tasks.length) }, work));
    for (const { address, i, view } of missing) {
      if (!pages[i]) throw new CannotRun(`${address} took ${most} in every view.`);
      pages[i] = { ...pages[i], notes: [...pages[i].notes, `took ${most} as ${nameOf(view)}: that view is missing here. Ask for it alone: --views ${nameOf(view)}`] };
    }
    const empty = pages.find((page) => !page.controls && !page.texts);
    if (empty) throw new CannotRun(`${empty.address} is empty: not one word and nothing to press. Does it run?`);
    return { pages, views, rules: [...options.rules], kinds: join(inOrder(met, options.addresses, views)), isWhole: !missing.length, seconds: (performance.now() - from) / 1000 };
  } finally {
    await chrome.stop();
  }
}
