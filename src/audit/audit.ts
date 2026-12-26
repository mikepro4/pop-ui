// The whole of it: each page in each view, several side by side in one Chrome, and what was met told once.
import { CannotRun, findChrome, startChrome } from './chrome.ts';
import { chosen, join, type Kind, type Met } from './join.ts';
import { look } from './look.ts';
import type { Options } from './options.ts';
import { openPage } from './page.ts';
import type { RuleName } from './rules/rule.ts';
import type { View } from './views.ts';

export type Page = {
  /** As it was given. */
  address: string;
  /** Where it led. */
  led: string;
  status: number;
  /** How much of it was looked at: what is pressed, and what bears words. */
  controls: number;
  texts: number;
};
export type Report = { pages: readonly Page[]; views: readonly View[]; rules: readonly RuleName[]; kinds: readonly Kind[]; seconds: number };
export { chosen };

/** Longest a page may take in one view, in ms. */
const LONGEST = 240_000;

async function within<T>(work: Promise<T>, most: number, why: string): Promise<T> {
  let late: NodeJS.Timeout | undefined;
  const end = new Promise<never>((_, fail) => (late = setTimeout(() => fail(new CannotRun(why)), most)));
  try {
    return await Promise.race([work, end]);
  } finally {
    clearTimeout(late);
  }
}

/** `onStep` is told of each view as it is done; `signal` ends it all, and leaves nothing behind. */
export async function audit(options: Options, { onStep, signal }: { onStep?: (done: number, of: number) => void; signal?: AbortSignal } = {}): Promise<Report> {
  const from = performance.now();
  const chrome = await startChrome(findChrome(options.chrome), options.flags);
  const stop = (): void => void chrome.stop();
  signal?.addEventListener('abort', stop);
  try {
    const views = options.views;
    const phone = views.find((one) => one.finger);
    // The keyboard is walked at a desk, or where there is none in the narrowest view; menus are opened there and on one phone.
    const walked = views.some((one) => !one.finger) ? views.filter((one) => !one.finger) : views.filter((one) => one.size === phone?.size);
    const opened = views.filter((one) => !one.finger || one === phone);
    const tasks = options.addresses.flatMap((address, i) => views.map((view) => ({ address, i, view })));
    const pages: Page[] = [];
    const met: Met[] = [];
    let done = 0;

    const one = async ({ address, i, view }: (typeof tasks)[number]): Promise<void> => {
      const page = await openPage(chrome, view, { cookies: options.cookies, passes: options.passes, ...(options.theme ? { theme: options.theme } : {}) });
      try {
        const { status, led } = await page.open(address);
        const { controls, texts } = await page.ask('counts');
        const known = pages[i];
        pages[i] = { address, led, status, controls: Math.max(controls, known?.controls ?? 0), texts: Math.max(texts, known?.texts ?? 0) };
        for (const fault of await look(page, { rules: options.rules, menus: opened.includes(view), keyboard: walked.includes(view) }))
          met.push({ ...fault, page: address, view, looked: fault.met === 'by keyboard' ? walked : fault.met === 'in a menu' ? opened : views });
      } finally {
        await page.close();
      }
    };
    const work = async (): Promise<void> => {
      for (let task = tasks.shift(); task; task = tasks.shift()) {
        const why = `${task.address} (${task.view.size}, ${task.view.theme}) took longer than ${LONGEST / 60_000} minutes.`;
        try {
          await within(one(task), LONGEST, why);
        } catch (error) {
          // A page that was loaded anew under it (a development server does so once it knows what the page imports) is looked at again.
          if (error instanceof CannotRun || signal?.aborted) throw error;
          await within(one(task), LONGEST, why);
        }
        done += 1;
        onStep?.(done, options.addresses.length * views.length);
      }
    };
    await Promise.all(Array.from({ length: Math.min(options.jobs, tasks.length) }, work));
    const empty = pages.find((page) => !page.controls && !page.texts);
    if (empty) throw new CannotRun(`${empty.address} is empty: not one word and nothing to press. Does it run?`);
    return { pages, views, rules: [...options.rules], kinds: join(met), seconds: (performance.now() - from) / 1000 };
  } finally {
    signal?.removeEventListener('abort', stop);
    await chrome.stop();
  }
}
