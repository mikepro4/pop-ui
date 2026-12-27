// The wall of parts in the browser: a tile's part comes when a reader is near it, with its neighbours, and is then the part
// itself. What plays in one rests while nobody sees it.
import PACKS from 'packs';
import { wakeNear } from './islands.ts';
import { Standing } from './wall-tile.ts';

const tiles = [...document.querySelectorAll<HTMLElement>('[data-stands]')];

wakeNear(tiles, (element) => `${element.dataset.stands}-`, async (element) => {
  const slug = element.dataset.stands ?? '';
  const part = (await PACKS[Number(element.dataset.pack)]?.())?.default[slug];
  return part && { part: Standing, props: { ...JSON.parse(element.dataset.with ?? '{}'), part } };
});

/** What plays in a tile goes on where it was once the tile is seen again; what a hand set playing is paused. (What goes by a scroll
 *  and not by the time does not play.) */
const rested = new WeakMap<Element, readonly Animation[]>();
const rest = (stage: Element): void => {
  const running = stage.getAnimations({ subtree: true }).filter((one) => one.playState === 'running' && one.timeline === document.timeline);
  for (const one of running) one.pause();
  rested.set(stage, [...(rested.get(stage) ?? []), ...running]);
  stage.querySelector<HTMLElement>('.pu-transport__play[aria-label="Pause"]')?.click();
};
const sight = new IntersectionObserver((seen) => {
  for (const { isIntersecting, target } of seen) {
    target.toggleAttribute('data-away', !isIntersecting);
    if (!isIntersecting) rest(target);
    else {
      for (const one of rested.get(target) ?? []) if (one.playState === 'paused') one.play();
      rested.delete(target);
    }
  }
});
/** One that comes to life out of sight begins at rest. */
const woken = new MutationObserver((changes) => {
  for (const { target } of changes) {
    const stage = (target as Element).closest('.wall-tile__stage[data-away]');
    if (stage) rest(stage);
  }
});
for (const one of document.querySelectorAll('.wall-tile__stage')) {
  sight.observe(one);
  woken.observe(one, { subtree: true, attributeFilter: ['data-live'] });
}

/** The job in sight is the one marked in the row of jobs. */
const jobs = new Map([...document.querySelectorAll<HTMLAnchorElement>('.wall-jobs a')].map((link) => [link.hash.slice(1), link]));
const sections = [...jobs.keys()].flatMap((id) => document.getElementById(id)?.closest('section') ?? []);
const mark = (): void => {
  const top = 160;
  if (!sections.some((one) => one.getBoundingClientRect().top <= top)) document.querySelector('.wall-jobs')?.scrollTo({ left: 0 });
  const now = sections.findLast((one) => one.getBoundingClientRect().top <= top);
  for (const [id, link] of jobs) {
    const on = now?.querySelector('h2')?.id === id;
    if (on === link.hasAttribute('aria-current')) continue;
    link.toggleAttribute('aria-current', on);
    if (!on) continue;
    link.setAttribute('aria-current', 'true');
    // A row that goes sideways keeps the marked one in sight, and the page where it is.
    const row = link.parentElement;
    row?.scrollTo({ left: link.offsetLeft - (row.clientWidth - link.offsetWidth) / 2, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
};
let asked = false;
addEventListener('scroll', () => {
  if (asked) return;
  asked = true;
  requestAnimationFrame(() => {
    asked = false;
    mark();
  });
}, { passive: true });
mark();
