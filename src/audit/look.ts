// One page in one view, gone over by the rules: first as it stands, then each menu that opens in it, then by the keyboard.
import type { Page } from './page.ts';
import type { Rect } from './pictures.ts';
import { at as placeIn, type Picture } from './png.ts';
import { circleFaults } from './rules/circle.ts';
import { contrast, contrastFault, type Colour, type Run } from './rules/contrast.ts';
import { edgeFaults } from './rules/edge.ts';
import { plainFault, silentFault, stuckFault, unseenFault, type Stop } from './rules/keyboard.ts';
import { menuFault } from './rules/menu.ts';
import { nameFault, nameless, stateFaults } from './rules/name.ts';
import { optionFaults } from './rules/option.ts';
import { DOUBT, offMiddle, pillFault, type Edges, type Pill } from './rules/pill.ts';
import type { Fault, RuleName } from './rules/rule.ts';
import { sidewaysFaults } from './rules/sideways.ts';
import { stylesFaults } from './rules/styles.ts';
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

/** The least a channel differs where there is ink; and as a share of what it differs by where there is most of it. The edge of a round corner may be drawn a shade otherwise the second time. */
const INK = 10;
const PART = 0.2;

/** Goes over the pixels of a place in both pictures that words have changed. */
function inkIn({ as, bare }: Pair, places: readonly Rect[], each: (x: number, y: number, inked: Colour, under: Colour, far: number) => void): void {
  const { scale, width, height } = as;
  for (const place of places)
    for (let y = Math.max(0, Math.floor(place.y * scale)); y < Math.min(height, Math.ceil((place.y + place.height) * scale)); y += 1)
      for (let x = Math.max(0, Math.floor(place.x * scale)); x < Math.min(width, Math.ceil((place.x + place.width) * scale)); x += 1) {
        const at = placeIn(as, x, y);
        const inked: Colour = [as.bytes[at]!, as.bytes[at + 1]!, as.bytes[at + 2]!];
        const under: Colour = [bare.bytes[at]!, bare.bytes[at + 1]!, bare.bytes[at + 2]!];
        const far = Math.max(Math.abs(inked[0] - under[0]), Math.abs(inked[1] - under[1]), Math.abs(inked[2] - under[2]));
        if (far >= 3) each(x / scale, y / scale, inked, under, far);
      }
}

const grown = ({ x, y, width, height }: Rect, by: number): Rect => ({ x: x - by, y: y - by, width: width + 2 * by, height: height + 2 * by });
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

/** Where the ink of a word lies in its pill; null where there is none. What is under the pill shows beside its round corners, and a word there is no ink of this one. */
export function inkOf(pair: Pair, places: readonly Rect[], box: Edges, round: number): Edges | null {
  const one = 1 / pair.as.scale;
  const isBeside = (x: number, y: number): boolean => {
    const [across, down] = [Math.min(x - box.left, box.right - x), Math.min(y - box.top, box.bottom - y)];
    return across >= 0 && down >= 0 && across < round && down < round && Math.hypot(round - across, round - down) > round - one;
  };
  const all: { x: number; y: number; far: number }[] = [];
  inkIn(pair, places, (x, y, _inked, _under, far) => {
    if (!isBeside(x + one / 2, y + one / 2)) all.push({ x, y, far });
  });
  const most = all.reduce((so, { far }) => Math.max(so, far), 0);
  let ink: Edges | null = null;
  for (const { x, y, far } of all) {
    if (far < Math.max(INK, most * PART)) continue;
    ink ??= { left: x, top: y, right: x, bottom: y };
    ink = { left: Math.min(ink.left, x), top: Math.min(ink.top, y), right: Math.max(ink.right, x + one), bottom: Math.max(ink.bottom, y + one) };
  }
  return ink;
}

type Seen = { id: number; lines: readonly Rect[]; isVeiled: boolean; isAcross: boolean };

/** Words that need a picture: to be sure of their contrast, or of their place in a pill. */
async function photographed(page: Page, ids: readonly number[], read: (seen: Seen, pair: Pair) => Promise<void>): Promise<void> {
  let left = [...new Set(ids)];
  let again = 0;
  if (!left.length) return;
  await page.ask('words.calm', true);
  while (left.length) {
    const here = await page.ask('words.bring', left);
    const done = new Set<number>();
    if (here.length) {
      const as = await page.picture();
      await page.ask('words.hide', true);
      const bare = await page.picture();
      await page.ask('words.hide', false);
      // What moved meanwhile (a picture came in over it, a part was only now drawn) is not where the pictures show it.
      const now = await page.ask('words.where', here.map((one) => one.id));
      for (const [i, one] of here.entries()) {
        if (Math.hypot(now[i]!.x - one.from.x, now[i]!.y - one.from.y) > 0.5) continue;
        done.add(one.id);
        await read(one, { as, bare });
      }
    }
    const isAgain = here[0]?.id === left[0] && !done.has(left[0]!) && again < 2;
    again = isAgain ? again + 1 : 0;
    left = left.filter((id, i) => (i > 0 || isAgain) && !done.has(id));
  }
  await page.ask('words.calm', false);
}

/** The rules of a page as it stands, or of what opened in it (`within`). */
async function still(page: Page, rules: ReadonlySet<RuleName>, within?: number): Promise<Fault[]> {
  const faults: Fault[] = [];
  await page.ask('still');
  if (rules.has('styles') && within === undefined) {
    faults.push(...stylesFaults(await page.ask('styles')));
    // What it found it leaves mended, and the parts take their places anew.
    if (faults.length) await page.ask('settle');
  }
  if (rules.has('sideways') && within === undefined) faults.push(...sidewaysFaults(await page.ask('sideways'), page.view.width));
  if (rules.has('circle')) faults.push(...circleFaults(await page.ask('circles', within)));
  if (rules.has('edge')) faults.push(...edgeFaults(await page.ask('edges', within)));
  if (rules.has('option')) faults.push(...optionFaults(await page.ask('options', within)));
  if (rules.has('name')) faults.push(...stateFaults(await page.ask('states', within)));
  if (rules.has('target')) faults.push(...targetFaults(await page.ask('targets', within)));

  const pills = new Map<number, Pill>();
  if (rules.has('pill')) for (const one of await page.ask('pills', within)) if (one.guess > DOUBT) pills.set(one.id, one);
  const runs = new Map<number, Run>();
  if (rules.has('contrast')) for (const one of await page.ask('runs', within)) if (!one.known || one.known.ratio < one.needs) runs.set(one.id, one);
  await photographed(page, [...runs.keys(), ...pills.keys()], async ({ id, lines, isVeiled, isAcross }, pair) => {
    const run = runs.get(id);
    // Under a veil or in a mask the picture shows them paler than they are meant (a list fades out at its end): what the styles say holds.
    const seen = run && (isVeiled || run.isMasked ? run.known : readRun(run, pair, lines));
    if (run && seen && seen.ratio < run.needs) faults.push(contrastFault(run, seen));
    const pill = pills.get(id);
    const box = pill && (await page.ask('box', pill.box));
    if (!pill || !box || isAcross) return;
    const ink = inkOf(pair, lines.map((one) => grown(one, 2)), box, pill.round);
    const off = ink && offMiddle(pill, ink, box);
    const fault = off && pillFault(pill, off, box.bottom - box.top);
    if (fault) faults.push(fault);
  });
  return faults;
}

/** What has no name, on the whole page or in what opened in it. */
async function names(page: Page, within?: number): Promise<Fault[]> {
  const faults: Fault[] = [];
  for (const { node, role } of nameless(await page.heard())) {
    const one = await page.hold(node);
    if (one?.isShown && !one.make.startsWith('option ') && (within === undefined || (await page.ask('isIn', within, one.id)))) faults.push(nameFault(one.at, one.make, role));
  }
  return faults;
}

/** What opens by a press or a right click, each gone over as the page was, and closed again. */
async function menus(page: Page, rules: ReadonlySet<RuleName>, note: (text: string) => void): Promise<Fault[]> {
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
    faults.push(...(await still(page, inside, id)), ...(inside.has('name') ? await names(page, id) : []));
  };

  const seen = new Set<string>();
  if (inside.size) {
    const { pressed, passed } = await page.ask('openers');
    const [link, ...others] = passed;
    if (link) note(others.length ? `has ${passed.length} links that say they open a menu, and lead to another page. They were not pressed, nor their menus looked at. The first is ${link.selector}` : `has a link that says it opens a menu, and leads to another page. It was not pressed, nor its menu looked at: ${link.selector}`);
    for (const { id, make, at } of pressed) {
      const before = await page.ask('popups');
      const middle = await page.ask('middle', id);
      if (!middle) continue;
      await page.press(middle.x, middle.y);
      for (const menu of await page.ask('opened', before)) await look(menu);
      seen.add(`${make} ${at.selector}`);
      await close(before);
    }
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

/** The most presses of Tab on one page, and on one thing before it is held to be stuck: a field for a date takes a few, a film many. */
const FAR = 600;
const [LONG, DEEP] = [12, 60];
/** How many of things made alike are looked at with the keyboard on them. */
const ALIKE = 4;
const BEHIND = 'has a dialog open that keeps the keyboard: what is behind it was not walked.';

/** How many pixels in a row, across or down, differ where a person sees a change. The edge of a round corner may differ in a few, each by itself. */
const RUN = 4;
/** Whether two pictures of the window differ to the eye, in a part of it or in all but a part. */
export function differs(a: Taken, b: Taken, within: Rect | null, but: Rect | null = null): boolean {
  const { x, y, width, height } = within ?? { x: 0, y: 0, width: a.width / a.scale, height: a.height / a.scale };
  const [left, right] = [Math.max(0, Math.floor(x * a.scale)), Math.min(a.width, Math.ceil((x + width) * a.scale))];
  /** How many have differed so far, down each column. */
  const down = new Uint8Array(a.width);
  for (let row = Math.max(0, Math.floor(y * a.scale)); row < Math.min(a.height, Math.ceil((y + height) * a.scale)); row += 1) {
    const isBeside = but === null || row < but.y * a.scale || row >= (but.y + but.height) * a.scale;
    let across = 0;
    for (let col = left; col < right; col += 1) {
      if (!isBeside && col >= but.x * a.scale && col < (but.x + but.width) * a.scale) {
        const end = Math.ceil((but.x + but.width) * a.scale);
        down.fill(0, col, end);
        across = 0;
        col = end - 1;
        continue;
      }
      const at = placeIn(a, col, row);
      const isOther = Math.abs(a.bytes[at]! - b.bytes[at]!) + Math.abs(a.bytes[at + 1]! - b.bytes[at + 1]!) + Math.abs(a.bytes[at + 2]! - b.bytes[at + 2]!) > 24;
      across = isOther ? across + 1 : 0;
      down[col] = isOther ? down[col]! + 1 : 0;
      if (across >= RUN || down[col]! >= RUN) return true;
    }
  }
  return false;
}

async function keyboard(page: Page, rules: ReadonlySet<RuleName>, note: (text: string) => void): Promise<Fault[]> {
  const faults: Fault[] = [];
  await page.rescale(1);
  await page.ask('settle');
  const all = await page.ask('keys.all');
  type Past = { stop: Stop; picture: Taken | null; isNew: boolean };
  /** The last three places it was in. */
  const past: Past[] = [];
  const came = new Set<number>();
  /** How many of a make were looked at, and which makes were not seen: of things made alike a few say that they are well. */
  const looked = new Map<string, number>();
  const unseen = new Set<string>();
  /** The one before the last, now that it is known what the window is like with the keyboard gone on. */
  const judge = (last?: Past): void => {
    const [before, one] = last ? [past.at(-2), past.at(-1)] : [past.at(-3), past.at(-2)];
    const after = last ? undefined : past.at(-1);
    if (!one || one.stop.id === null || one.stop.isTyped || one.stop.isDeep || one.stop.isAway) return;
    const { stop: { round, scrolled, id }, picture } = one;
    if (!picture) return;
    // Seen, where anything changed as it came or as it went: on itself, or elsewhere, but for the place it came from or went to.
    const beside = [before, after].flatMap((other) => (other?.picture && other.stop.scrolled === scrolled && other.stop.id !== id ? [{ picture: other.picture, round: other.stop.round }] : []));
    const isSeen = round !== null && (!beside.length || beside.some((other) => differs(picture, other.picture, round) || differs(picture, other.picture, null, other.round && grown(other.round, 24))));
    if (isSeen) return;
    faults.push(unseenFault(one.stop));
    unseen.add(one.stop.make);
  };
  const take = async (): Promise<Past> => {
    const make = await page.ask('keys.make');
    const isNew = (looked.get(make) ?? 0) < ALIKE || unseen.has(make);
    looked.set(make, (looked.get(make) ?? 0) + 1);
    // The one after it is taken too: what the window is like with the keyboard gone on.
    const wants = isNew || past.at(-1)?.isNew === true;
    const one = { stop: await page.ask('keys.now', wants), picture: wants ? await page.picture() : null, isNew };
    past.push(one);
    if (past.length > 3) past.shift();
    return one;
  };
  /** The next in the page that it has not been to: from there it goes on. */
  const goOn = async (from: number): Promise<boolean> => {
    const next = all.slice(all.indexOf(from) + 1).find((one) => !came.has(one));
    if (next !== undefined) await page.ask('keys.put', next);
    return next !== undefined;
  };

  await take();
  let [isPut, again] = [false, 0];
  for (let i = 1; ; i += 1) {
    if (i > FAR) {
      note(`has more to it than ${FAR} presses of Tab: the keyboard was walked so far, and no further.`);
      break;
    }
    if (!isPut) await page.key('Tab');
    isPut = false;
    const { id: last, at: from } = past.at(-1)!.stop;
    const { stop } = await take();
    const { id, at, isKept, isDeep } = stop;
    if (id !== last) judge();
    if (id === null) {
      // The end of the page: the key goes on to the browser's own, and comes back at the top.
      if (i > 1) {
        // Or not the end, where more comes after the furthest it has been to: that one let go of it as it came.
        const now = await page.ask('keys.all');
        const next = now[now.findLastIndex((one) => came.has(one)) + 1];
        if (next !== undefined) note(`loses the keyboard between ${from.selector} and ${(await page.ask('place', next))?.at.selector}: from there on it was not walked.`);
        else if (await page.ask('keys.isShut')) note(BEHIND);
        break;
      }
      continue;
    }
    if (!came.has(id)) {
      came.add(id);
      again = 0;
      if (stop.isSilent && !stop.isAway) faults.push(silentFault(stop));
      else if (stop.isPlain && !stop.isAway) faults.push(plainFault(stop));
      continue;
    }
    // Here again. Round the whole page, or held inside a dialog that is open, is as it should be.
    if (id === last && (again += 1) < (isDeep ? DEEP : LONG)) continue;
    const missed = all.find((one) => !came.has(one));
    if (isKept) {
      if (missed !== undefined) note(BEHIND);
      break;
    }
    if (id === last && !isDeep) {
      await page.key('Escape');
      await page.key('Tab');
      if ((await page.ask('keys.now', true)).id === id) faults.push(stuckFault(at, 0));
    } else if (id !== last && missed !== undefined) {
      const round = [id];
      for (let far = 0; far < came.size; far += 1) {
        await page.key('Tab');
        const next = (await page.ask('keys.now', false)).id;
        if (next === null || next === id) break;
        if (!round.includes(next)) round.push(next);
      }
      await page.key('Escape');
      await page.key('Tab');
      const after = (await page.ask('keys.now', true)).id;
      if (after !== null && round.includes(after) && (await page.ask('keys.takesBack', missed, round))) faults.push(stuckFault(at, round.length - 1));
    }
    if (!(await goOn(id))) break;
    [isPut, again] = [true, 0];
  }
  await page.rescale(page.view.scale);
  return faults.filter((one) => rules.has(one.rule));
}

/** Everything that breaks a rule on the page as it stands open; and in `notes` what was not looked at. */
export async function look(page: Page, { rules, menus: withMenus, keyboard: withKeys }: Asks): Promise<{ faults: Fault[]; notes: string[] }> {
  const notes: string[] = [];
  const note = (text: string): void => void notes.push(text);
  const faults = await still(page, rules);
  if (rules.has('name')) faults.push(...(await names(page)));
  if (withKeys && (rules.has('keyboard') || rules.has('name'))) for (const one of await keyboard(page, rules, note)) faults.push({ ...one, met: 'by keyboard' });
  if (withMenus) for (const one of await menus(page, rules, note)) faults.push({ ...one, met: 'in a menu' });
  return { faults: faults.filter(({ at, rule }) => !at.left?.includes(rule)), notes };
}
