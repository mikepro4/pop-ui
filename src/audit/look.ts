// One page in one view, gone over by the rules: first as it stands, then each menu that opens in it, then by the keyboard.
import type { Page } from './page.ts';
import type { Rect } from './pictures.ts';
import type { Picture } from './png.ts';
import { circleFaults } from './rules/circle.ts';
import { contrast, contrastFault, type Colour, type Run } from './rules/contrast.ts';
import { edgeFaults } from './rules/edge.ts';
import { plainFault, silentFault, stuckFault, unseenFault, type Stop } from './rules/keyboard.ts';
import { menuFault } from './rules/menu.ts';
import { nameFault, nameless, stateFaults } from './rules/name.ts';
import { optionFaults } from './rules/option.ts';
import { DOUBT, offMiddle, pillFault, type Pill } from './rules/pill.ts';
import type { Fault, RuleName } from './rules/rule.ts';
import { sidewaysFaults } from './rules/sideways.ts';
import { targetFaults } from './rules/target.ts';

export type Asks = {
  rules: ReadonlySet<RuleName>;
  /** Menus are opened, and the keyboard walked, only in the views where they may differ. */
  menus: boolean;
  keyboard: boolean;
};

type Taken = Picture & { scale: number };
/** Two pictures of the window, as it is and with its words see-through. */
type Pair = { as: Taken; bare: Taken };

/** The least a channel differs where there is ink. */
const INK = 10;

/** Goes over the pixels of a place in both pictures that words have changed. */
function inkIn({ as, bare }: Pair, places: readonly Rect[], each: (x: number, y: number, inked: Colour, under: Colour, far: number) => void): void {
  const { scale, width, height } = as;
  for (const place of places)
    for (let y = Math.max(0, Math.floor(place.y * scale)); y < Math.min(height, Math.ceil((place.y + place.height) * scale)); y += 1)
      for (let x = Math.max(0, Math.floor(place.x * scale)); x < Math.min(width, Math.ceil((place.x + place.width) * scale)); x += 1) {
        const at = (y * width + x) * 3;
        const inked: Colour = [as.rgb[at]!, as.rgb[at + 1]!, as.rgb[at + 2]!];
        const under: Colour = [bare.rgb[at]!, bare.rgb[at + 1]!, bare.rgb[at + 2]!];
        const far = Math.max(Math.abs(inked[0] - under[0]), Math.abs(inked[1] - under[1]), Math.abs(inked[2] - under[2]));
        if (far >= 3) each(x / scale, y / scale, inked, under, far);
      }
}

const middleOf = <T>(all: T[], by: (one: T) => number): T => all.sort((a, b) => by(a) - by(b))[Math.floor(all.length / 2)]!;

/** What the pictures say of the words' contrast; null where no ink of theirs is seen. */
export function readRun(run: Run, pair: Pair, lines: readonly Rect[]): { ratio: number; ink: Colour; ground: Colour } | null {
  const all: { inked: Colour; under: Colour; far: number }[] = [];
  let most = 0;
  inkIn(pair, lines, (_x, _y, inked, under, far) => {
    all.push({ inked, under, far });
    most = Math.max(most, far);
  });
  if (all.length < 4) return null;
  // The middle of a stroke, where it is covered whole: the ink's own colour. A thin one has none, and is worked out instead.
  const cores = all.filter((one) => one.far >= most * 0.9);
  const seen = middleOf(cores, ({ inked, under }) => contrast(inked, under));
  const { add, keep } = run.ink;
  const laid = (under: Colour): Colour => [0, 1, 2].map((i) => add[i]! + keep[i]! * under[i]!) as unknown as Colour;
  if (run.isCutOut) return { ratio: contrast(seen.inked, seen.under), ink: seen.inked, ground: seen.under };
  const known = middleOf(all, ({ under }) => contrast(laid(under), under));
  const [bySums, byPixels] = [contrast(laid(known.under), known.under), contrast(seen.inked, seen.under)];
  // Something that fades them both (an opacity over the whole) is in the pixels alone; a stroke never covered whole is in the sums alone.
  if (run.known && Math.abs(contrast(run.known.ground, known.under) - 1) < 0.05) return run.known;
  return bySums >= byPixels && bySums / byPixels < 1.6 ? { ratio: bySums, ink: laid(known.under), ground: known.under } : { ratio: byPixels, ink: seen.inked, ground: seen.under };
}

/** Words that need a picture: to be sure of their contrast, or of their place in a pill. */
async function photographed(page: Page, ids: readonly number[], read: (id: number, pair: Pair, lines: readonly Rect[]) => Promise<void>): Promise<void> {
  let left = [...new Set(ids)];
  if (!left.length) return;
  await page.ask('words.calm', true);
  while (left.length) {
    const here = await page.ask('words.bring', left);
    if (here.length) {
      const as = await page.picture();
      await page.ask('words.hide', true);
      const bare = await page.picture();
      await page.ask('words.hide', false);
      for (const { id, lines } of here) await read(id, { as, bare }, lines);
    }
    const done = new Set(here.map((one) => one.id));
    left = left.filter((id, i) => i > 0 && !done.has(id));
  }
  await page.ask('words.calm', false);
}

/** The rules of a page as it stands, or of what opened in it (`within`). */
async function still(page: Page, rules: ReadonlySet<RuleName>, within?: number): Promise<Fault[]> {
  const faults: Fault[] = [];
  await page.ask('still');
  if (rules.has('sideways') && within === undefined) faults.push(...sidewaysFaults(await page.ask('sideways', page.view.width), page.view.width));
  if (rules.has('circle')) faults.push(...circleFaults(await page.ask('circles', within)));
  if (rules.has('edge')) faults.push(...edgeFaults(await page.ask('edges', within)));
  if (rules.has('option')) faults.push(...optionFaults(await page.ask('options', within)));
  if (rules.has('name')) faults.push(...stateFaults(await page.ask('states', within)));
  if (rules.has('target')) faults.push(...targetFaults(await page.ask('targets', within)));

  const pills = new Map<number, Pill>();
  if (rules.has('pill')) for (const one of await page.ask('pills', within)) if (one.guess > DOUBT) pills.set(one.id, one);
  const runs = new Map<number, Run>();
  if (rules.has('contrast')) for (const one of await page.ask('runs', within)) if (!one.known || one.known.ratio < one.needs) runs.set(one.id, one);
  await photographed(page, [...runs.keys(), ...pills.keys()], async (id, pair, lines) => {
    const run = runs.get(id);
    const seen = run && readRun(run, pair, lines);
    if (run && seen && seen.ratio < run.needs) faults.push(contrastFault(run, seen));
    const pill = pills.get(id);
    const box = pill && (await page.ask('box', pill.box));
    if (!pill || !box) return;
    const ink = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
    inkIn(pair, [{ x: box.left, y: box.top, width: box.right - box.left, height: box.bottom - box.top }], (x, y, _inked, _under, far) => {
      if (far < INK) return;
      const one = 1 / pair.as.scale;
      ink.left = Math.min(ink.left, x);
      ink.top = Math.min(ink.top, y);
      ink.right = Math.max(ink.right, x + one);
      ink.bottom = Math.max(ink.bottom, y + one);
    });
    const off = ink.right > ink.left ? offMiddle(pill, ink, box) : null;
    const fault = off && pillFault(pill, off);
    if (fault) faults.push(fault);
  });
  return faults;
}

async function names(page: Page): Promise<Fault[]> {
  const faults: Fault[] = [];
  for (const { node, role } of nameless(await page.heard())) {
    const one = await page.hold(node);
    if (one?.isShown) faults.push(nameFault(one.at, one.make, role));
  }
  return faults;
}

/** What opens by a press or a right click, each gone over as the page was, and closed again. */
async function menus(page: Page, rules: ReadonlySet<RuleName>): Promise<Fault[]> {
  const faults: Fault[] = [];
  const inside = new Set([...rules].filter((one) => ['name', 'target', 'contrast', 'option', 'pill', 'circle', 'edge'].includes(one)));
  const close = async (before: readonly number[]): Promise<void> => {
    for (let i = 0; i < 3; i += 1) {
      await page.key('Escape');
      await page.ask('still');
      if ((await page.ask('popups')).every((one) => before.includes(one))) return;
    }
  };
  const look = async (id: number): Promise<void> => {
    faults.push(...(await still(page, inside, id)));
  };

  const seen = new Set<string>();
  if (inside.size)
    for (const { id, make, at } of await page.ask('openers')) {
      const before = await page.ask('popups');
      const middle = await page.ask('middle', id);
      if (!middle) continue;
      await page.press(middle.x, middle.y);
      for (const menu of await page.ask('opened', before)) await look(menu);
      seen.add(`${make} ${at.selector}`);
      await close(before);
    }
  if (rules.has('menu') || inside.size)
    for (const { id, at, make } of await page.ask('menu.spots')) {
      const before = await page.ask('popups');
      const asked = await page.ask('menu.click', id);
      if (!asked) continue;
      if (!asked.isKept && rules.has('menu')) faults.push(menuFault(at, make, asked));
      if (asked.menu === null) continue;
      if (!seen.has(make)) {
        seen.add(make);
        await look(asked.menu);
      }
      await close(before);
    }
  return faults;
}

/** The most presses of Tab on one page. */
const FAR = 400;

/** Whether two pictures of the same place differ in it by more than a pixel's noise. */
export function differs(a: Taken, b: Taken, { x, y, width, height }: Rect): boolean {
  let count = 0;
  for (let row = Math.floor(y * a.scale); row < Math.min(a.height, Math.ceil((y + height) * a.scale)); row += 1)
    for (let at = (row * a.width + Math.floor(x * a.scale)) * 3; at < (row * a.width + Math.min(a.width, Math.ceil((x + width) * a.scale))) * 3; at += 3)
      if (Math.abs(a.rgb[at]! - b.rgb[at]!) + Math.abs(a.rgb[at + 1]! - b.rgb[at + 1]!) + Math.abs(a.rgb[at + 2]! - b.rgb[at + 2]!) > 24 && (count += 1) > 3) return true;
  return false;
}

async function keyboard(page: Page, rules: ReadonlySet<RuleName>): Promise<Fault[]> {
  const faults: Fault[] = [];
  await page.rescale(1);
  await page.ask('settle');
  const all = await page.ask('keys.all');
  type Past = { stop: Stop; picture: Taken };
  const past: Past[] = [];
  const came = new Map<number, number>();
  /** It is seen when its place is another with the keyboard there than before it came or after it went. */
  const unseen = (i: number): boolean | null => {
    const one = past[i];
    if (!one || one.stop.id === null) return false;
    const { round } = one.stop;
    if (!round) return true;
    const beside = [past[i - 1], past[i + 1]].filter((other): other is Past => other !== undefined && other.stop.scrolled.split(' ').slice(0, 2).join() === one.stop.scrolled.split(' ').slice(0, 2).join() && other.stop.id !== one.stop.id);
    if (!beside.length) return null;
    return beside.some((other) => !differs(one.picture, other.picture, round));
  };
  const judge = (i: number): void => {
    const stop = past[i]?.stop;
    if (stop && unseen(i)) faults.push(unseenFault(stop));
  };

  const take = async (): Promise<Past> => ({ stop: await page.ask('keys.now'), picture: await page.picture() });
  past.push(await take());
  for (let i = 1; i <= FAR; i += 1) {
    await page.key('Tab');
    const now = await take();
    past.push(now);
    if (i > 1) judge(i - 1);
    const { id, isKept, at, isSilent, isPlain } = now.stop;
    if (id === null) {
      // The end of the page: the key goes on to the browser's own, and comes back at the top.
      if (i > 1) break;
      continue;
    }
    const before = came.get(id);
    if (before === undefined) {
      came.set(id, i);
      if (rules.has('name') && isSilent) faults.push(silentFault(now.stop));
      else if (rules.has('name') && isPlain) faults.push(plainFault(now.stop));
      continue;
    }
    // Here again. Round the whole page, or held inside a dialog that is open, is as it should be.
    const missed = all.filter((one) => !came.has(one));
    if (isKept || !missed.length) break;
    const round = [...came].filter(([, when]) => when >= before).map(([one]) => one);
    await page.key('Escape');
    await page.key('Tab');
    const after = await page.ask('keys.now');
    if (after.id !== null && !round.includes(after.id) && !came.has(after.id)) {
      came.set(after.id, i);
      continue;
    }
    const isHeld = round.length === 1 && before === i - 1 ? after.id === id : await page.ask('keys.takesBack', missed[0]!, round);
    if (isHeld) faults.push(stuckFault(at, round.length - 1));
    break;
  }
  await page.rescale(page.view.scale);
  return rules.has('keyboard') ? faults : faults.filter((one) => one.rule !== 'keyboard');
}

/** Everything that breaks a rule on the page as it stands open. */
export async function look(page: Page, { rules, menus: withMenus, keyboard: withKeys }: Asks): Promise<Fault[]> {
  const faults = await still(page, rules);
  if (rules.has('name')) faults.push(...(await names(page)));
  if (withKeys && (rules.has('keyboard') || rules.has('name'))) faults.push(...(await keyboard(page, rules)));
  if (withMenus) faults.push(...(await menus(page, rules)));
  return faults;
}
