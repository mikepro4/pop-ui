// Where one is and what can be done, their three stylesheets read as text: the sums that make a server's page right at any
// width; what keeps a rail's names for a reader and its places still as a page loads; where one is, shown by fill; the two
// phone's bars, which never look like each other, each over the home strip and none on the keyboard; whose a sideways swipe
// is; and every ink on every ground it is drawn on here. What only a browser shows is measured in one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheets, selectors, type Block } from '../../scripts/styles/css.ts';
import { SCOPES, THEMES, colourOf, context, resolve } from '../../scripts/styles/contrast.ts';
import { contrast, over } from '../../scripts/styles/colour.ts';

const sheets = loadSheets();
const forced = '@media (forced-colors: active)';
const RAIL = '@container pu-sidenav (max-width: 120px)';
/** The declarations of one sheet's rules whose chain of selectors, joined, is `where`; in a media or container block only
 *  if named. */
function reader(file: string) {
  const { blocks } = sheets.find((s) => s.file === `components/${file}.css`)!;
  const at = (where: string, under?: string): Block[] =>
    blocks.filter((b) => {
      const chain = b.path.filter((p) => !p.startsWith('@'));
      const joined = chain.slice(1).reduce((all, p) => all.flatMap((a) => selectors(p).map((s) => s.replaceAll('&', a))), selectors(chain[0] ?? ''));
      return joined.includes(where) && (under ? b.path.includes(under) : !b.path.some((p) => /^@(media|container)/.test(p)));
    });
  return { blocks, at, decl: (where: string, prop: string, under?: string): string | undefined => at(where, under).flatMap((b) => b.decls).findLast((d) => d.prop === prop)?.value };
}
const side = reader('side-nav');
const tabs = reader('tab-bar');
const tools = reader('tool-rail');

/** What a sum of the stylesheet comes to (px) in a container `cqi` px wide, with these variables besides the tokens. */
function px(sum: string, cqi: number, more: Record<string, string> = {}): number {
  const map = context(sheets, 'dark', 'compact');
  for (const [name, value] of Object.entries(more)) map.set(name, value);
  const text = resolve(map, sum).replaceAll('100cqi', `(${cqi})`).replace(/([\d.])px/g, '$1').replaceAll('calc(', '(');
  assert.match(text, /^[-+*/(),.\d\seaximnclp]+$/, sum);
  return new Function('min', 'max', 'clamp', `return ${text}`)(Math.min, Math.max, (least: number, n: number, most: number) => Math.max(least, Math.min(n, most)));
}

test('the side is whole, a rail or nothing by sums of the shell’s width alone, and the phone’s part is there exactly when the side is not', () => {
  const stands = (cqi: number, more: Record<string, string> = {}, shell = '.pu-sidenav-shell[data-phone]') => {
    const now = side.decl('.pu-sidenav[data-fit]', '--pu-sidenav-now')!;
    const apart = side.decl(shell, '--pu-sidenav-apart')!;
    return [px(side.decl('[data-fit] > .pu-sidenav__box', 'inline-size')!, cqi, { '--pu-sidenav-now': now, '--pu-sidenav-apart': apart, ...more }), px(side.decl('.pu-sidenav-shell__phone', 'inline-size')!, cqi, more)];
  };
  // A width that a browser has rounded by half of a 64th of a pixel is the bound's own: the script reads it so too.
  assert.deepEqual([1440, 1220, 1219.995, 1219.98, 900, 640, 639.98, 390, 320].map((width) => stands(width)), [[232, 0], [232, 0], [232, 0], [48, 0], [48, 0], [48, 0], [0, 639.98], [0, 390], [0, 320]]);
  const own = { '--pu-sidenav-whole-from': '900px', '--pu-sidenav-phone-under': '500px' };
  assert.deepEqual([900, 899, 500, 499].map((width) => stands(width, own)), [[232, 0], [48, 0], [48, 0], [0, 499]]);
  assert.deepEqual([1440, 1219, 639, 320].map((width) => stands(width, {}, '.pu-sidenav-shell')[0]), [232, 48, 48, 48], 'with nothing for a phone the side stays');
});

test('at a phone nothing is left of the side but its lists’ places: whatever stands in it has no width, and the main area comes to every edge', () => {
  const at = (where: string, prop: string, cqi: number) => px(side.decl(where, prop)!, cqi, { '--pu-sidenav-apart': side.decl('.pu-sidenav-shell[data-phone]', '--pu-sidenav-apart')! });
  const area = (cqi: number) => [at('.pu-sidenav-shell__main', 'margin-block', cqi), px(side.decl('.pu-sidenav-shell__main', 'margin-inline')!.replace(/^0 /, ''), cqi, { '--pu-sidenav-apart': side.decl('.pu-sidenav-shell[data-phone]', '--pu-sidenav-apart')! }), at('.pu-sidenav-shell__main', 'border-radius', cqi)];
  assert.deepEqual([at('.pu-sidenav-shell__side', 'max-inline-size', 390), area(390)], [0, [0, 0, 0]]);
  assert.ok(at('.pu-sidenav-shell__side', 'max-inline-size', 640) > 5000);
  assert.ok(area(640).every((n) => n >= 6), String(area(640)));
});

test('a bar takes no room from a rail: the system’s own is not drawn there, and POP UI’s lies in its edge; in the whole side a row gives way to one', () => {
  const lists = ':is(.pu-sidenav__groups, .pu-sidenav__list):not([data-os="windows"] *, [data-os="linux"] *)';
  assert.deepEqual([side.decl(lists, 'scrollbar-width', RAIL), side.decl(lists, 'scrollbar-width')], ['none', undefined]);
  // What a list has for its rows (100%): its room, and the edge that it lies over, less the bar.
  const row = (cqi: number, bar: number) => px(side.decl('.pu-sidenav__nav', '--pu-sidenav-row')!.replace('100%', `${cqi - 16 + 8 - bar}px`), cqi, { '--pu-sidenav-edge': '8px' });
  assert.deepEqual([row(48, 0), row(48, 8), row(232, 8), row(232, 15)], [32, 32, 216, 209]);
  assert.equal(side.decl('.pu-sidenav__nav', '--pu-scrollbar'), 'var(--pu-sidenav-edge)');
});

test('in a rail what is new is a dot on the sign’s top corner, clear of the row’s own', () => {
  const dot = ['inset-block-start', 'inset-inline-end'].map((prop) => px(side.decl('.pu-sidenav__dot', prop, RAIL)!.replace('50%', '16px'), 0));
  // A row of 32 px, a sign of 14 in its middle, a dot of 5: its middle on the sign's corner.
  assert.deepEqual(dot, [16 - 7 - 2.5, 16 - 7 - 2.5]);
});

test('a rail is a square of the scope’s large control and 8 px either side; its container query stands between it and the narrowest whole', () => {
  const rail = SCOPES.map((scope) => px(resolve(context(sheets, 'dark', scope), 'var(--pu-sidenav-rail)'), 0));
  assert.deepEqual(rail, [48, 56, 68]);
  assert.ok(rail.every((width) => width < 120) && px('var(--pu-sidenav-whole)', 0) > 120);
});

test('nothing eases as a page loads: in a shell the side moves only once the shell has been measured', () => {
  const eased = side.blocks.filter((b) => b.decls.some((d) => d.prop === 'transition' && /inline-size/.test(d.value)));
  assert.deepEqual(eased.flatMap((b) => selectors(b.prelude)), ['.pu-sidenav:not([data-fit])', '.pu-sidenav-shell[data-range] .pu-sidenav']);
  assert.equal(side.decl('.pu-sidenav__box', 'transition'), undefined, 'what its places are laid out in takes its width at once');
});

test('in a rail the words are out of sight and still there to be read; no rule takes a name or a heading away', () => {
  for (const word of ['.pu-sidenav__word', '.pu-sidenav__label']) assert.deepEqual([side.decl(word, 'clip-path', RAIL), side.decl(word, 'position', RAIL)], ['inset(50%)', 'absolute'], word);
  for (const b of side.blocks.filter((one) => one.decls.some((d) => (d.prop === 'display' && d.value.startsWith('none')) || (d.prop === 'visibility' && d.value === 'hidden'))))
    for (const s of selectors(b.prelude)) assert.ok(!/__(word|label|item|row|list)$/.test(s), s);
});

test('with no side or under a phone’s bar nothing of it is reached, and its lists keep where they stood: hidden, never taken out', () => {
  assert.equal(side.decl('.pu-sidenav__nav', 'visibility', '@container pu-sidenav (max-width: 1px)'), 'hidden');
  assert.equal(side.decl('.pu-sidenav-shell[data-range="phone"] > .pu-sidenav-shell__row > .pu-sidenav-shell__side', 'visibility'), 'hidden', 'its own, and not that of a shell in its main area');
  assert.equal(side.decl('.pu-sidenav-shell__foot', 'display', '@container pu-sidenav-phone (max-width: 1px)'), 'none');
});

test('where one is shows by fill and ink alone: no line at an edge, no weight, no size', () => {
  const said = (r: ReturnType<typeof reader>, mark: RegExp) => new Set(r.blocks.filter((b) => mark.test(b.path.join(' ')) && !b.path.includes(forced)).flatMap((b) => b.decls.map((d) => d.prop)));
  assert.deepEqual([...said(side, /__item.*\[aria-current\]|&\[aria-current\]/)].sort(), ['background', 'color']);
  assert.deepEqual([...said(tabs, /__item:is\(\[aria-current\]|\[data-chosen\]/)].sort(), ['background', 'color']);
});

test('the browser finds the place one is at by itself only until the script has the lists: at their foot, with a row after it', () => {
  const found = side.blocks.filter((b) => b.decls.some((d) => d.prop === 'scroll-initial-target'));
  assert.equal(found.length, 1);
  assert.ok(found[0]!.path.includes('.pu-sidenav__nav:not([data-live])'));
  assert.equal(found[0]!.decls.find((d) => d.prop === 'scroll-snap-align')?.value, 'end');
  const list = '.pu-sidenav__nav:not([data-live]) .pu-sidenav__list';
  for (const [form, row] of [[undefined, 'var(--pu-control-md)'], [RAIL, 'var(--pu-control-lg)']] as const) assert.deepEqual([side.decl(list, 'scroll-padding-block-end', form), side.decl('.pu-sidenav__item', 'block-size', form)], [row, row]);
});

test('the tab bar’s items share its width and their words stay on one line; it is 49 px over the home strip, in every scope', () => {
  assert.deepEqual([tabs.decl('.pu-tabbar__item', 'flex'), tabs.decl('.pu-tabbar__item', 'min-inline-size')], ['1 1 0', '0']);
  assert.deepEqual(['white-space', 'overflow', 'text-overflow'].map((prop) => tabs.decl('.pu-tabbar__word', prop)), ['nowrap', 'hidden', 'ellipsis']);
  assert.equal(tabs.decl('.pu-tabbar', 'block-size'), 'calc(var(--pu-tabbar-h) + var(--pu-safe-bottom))');
  assert.match(tabs.decl('.pu-tabbar', 'padding')!, /^0 .* var\(--pu-safe-bottom\) calc/, 'nothing to press in the home strip');
  for (const scope of SCOPES) assert.deepEqual(['--pu-tabbar-h', '--pu-toolrail-h', '--pu-toolrail-chip'].map((name) => context(sheets, 'dark', scope).get(name)), ['49px', '64px', '44px'], scope);
});

test('the tab bar and the tool rail never look like each other: their grounds, their lines, icon over word and beside it', () => {
  assert.deepEqual([tabs.decl('.pu-tabbar', 'background'), tools.decl('.pu-toolrail', 'background')], ['var(--pu-ground)', 'var(--pu-ground-raised)']);
  assert.deepEqual([tabs.decl('.pu-tabbar::before', 'inset'), tools.decl('.pu-toolrail::after', 'inset')], ['0 0 auto', 'auto 0 0'], 'one along its top, one along its foot');
  assert.deepEqual([tabs.decl('.pu-tabbar__item', 'flex-direction'), tools.decl('.pu-toolrail__chip', 'flex-direction')], ['column', undefined]);
  assert.deepEqual([tabs.decl('.pu-tabbar__item', 'background'), tools.decl('.pu-toolrail__chip', 'background')], ['none', 'var(--pu-well)'], 'chips are filled at rest');
});

test('none of them rides up on a phone’s keyboard: no measure of theirs is the room it leaves', () => {
  for (const [name, { blocks }] of Object.entries({ side, tabs, tools }))
    for (const b of blocks) for (const d of b.decls) assert.ok(!/--pu-(viewport|keyboard)|[\d.](d|l|s)?vh/.test(d.value), `${name}: ${b.prelude} ${d.prop}`);
});

test('a sideways swipe is the tool strip’s, and one beside it is nobody’s: neither is the browser’s Back', () => {
  assert.deepEqual([tools.decl('.pu-toolrail__track', 'touch-action'), tools.decl('.pu-toolrail', 'touch-action')], ['pan-x pinch-zoom', 'pinch-zoom']);
  // Coming from the other side it goes on keeping its swipe (base.css).
  assert.deepEqual(['animation', 'animation-timeline', 'animation-range'].map((prop) => tools.decl('.pu-toolrail__track[data-by]', prop)), ['pu-toolrail-come var(--pu-duration-page) var(--pu-ease-out), none, none, pu-keeps-x linear', 'auto, auto, auto, scroll(self x)', 'normal, normal, normal, 0% 200%']);
  assert.equal(tools.decl('.pu-toolrail', 'overflow-x'), 'clip', 'a level slides in within it');
  assert.deepEqual([tools.decl('.pu-toolrail', 'grid-template-columns'), tools.decl('.pu-toolrail__track', 'grid-column')], ['auto auto minmax(0, 1fr)', '3'], 'and its chips, however many, make nothing it stands in any wider');
});

test('a chip’s fade goes at the strip’s end; a level slides by the person’s own motion, and from the other side right to left', () => {
  assert.equal(tools.decl('.pu-toolrail__track[data-end]', '--pu-toolrail-fades'), '0px');
  const from = (s: string) => tools.decl(`.pu-toolrail__track${s}`, '--pu-toolrail-from');
  assert.deepEqual([from('[data-by]'), from('[data-by="back"]'), from('[data-by="in"]:dir(rtl)'), from('[data-by="back"]:dir(rtl)')], ['var(--pu-toolrail-slide)', 'calc(-1 * var(--pu-toolrail-slide))', 'calc(-1 * var(--pu-toolrail-slide))', 'var(--pu-toolrail-slide)']);
  const slide = tools.blocks.find((b) => b.path.some((p) => p.startsWith('@keyframes')) && b.decls.length)!;
  assert.equal(slide.decls.find((d) => d.prop === 'translate')!.value, 'calc(var(--pu-toolrail-from) * var(--pu-motion)) 0');
});

test('a finger that rests on any of them selects nothing; the callout is the system’s only on a link with no menu of its own', () => {
  for (const [r, s] of [[side, '.pu-sidenav__nav'], [tabs, '.pu-tabbar'], [tools, '.pu-toolrail']] as const) assert.deepEqual([r.decl(s, 'user-select'), r.decl(s, '-webkit-user-select')], ['none', 'none'], s);
  assert.equal(side.decl('.pu-sidenav__field', 'user-select'), 'text');
  assert.deepEqual([side.decl('.pu-sidenav__item[data-own]', '-webkit-touch-callout'), side.decl('.pu-sidenav__item', '-webkit-touch-callout')], ['none', undefined]);
  assert.deepEqual([tabs.decl('.pu-tabbar__item:not([href])', '-webkit-touch-callout'), tabs.decl('.pu-tabbar__item', '-webkit-touch-callout')], ['none', undefined]);
  assert.equal(tools.decl('.pu-toolrail__chip', '-webkit-touch-callout'), 'none');
});

test('every ink here is read on the ground it is drawn on: words at 4.5 to 1, signs at 3', () => {
  for (const theme of THEMES)
    for (const scope of SCOPES) {
      const map = context(sheets, theme, scope);
      const c = (name: string) => colourOf(map, `--pu-${name}`);
      const mix = (name: string, share: string) => ({ ...c(name), a: c(name).a * (parseFloat(share) / 100) });
      const [ground, raised] = [c('ground'), c('ground-raised')];
      const chosen = over(mix('accent', tools.decl('.pu-toolrail', '--pu-toolrail-chosen')!), raised);
      const words: [string, Parameters<typeof contrast>[0], Parameters<typeof contrast>[1]][] = [
        ['a place under the pointer', c('ink-1'), over(c('well-hover'), ground)],
        ['the place one is at', c('ink-1'), over(c('fill-3'), ground)],
        ['its count', c('ink-3'), over(c('fill-3'), ground)],
        ['a count under the pointer', c('ink-3'), over(c('well-hover'), ground)],
        ['the find', c('ink-3'), over(c('well'), ground)],
        ['a chip', c('ink-1'), over(c('well'), raised)],
        ['the chosen chip', c('ink-1'), chosen],
        ['a chip that takes away', c('danger'), over(c('well'), raised)],
      ];
      for (const [what, ink, on] of words) assert.ok(contrast(ink, on) >= 4.5, `${what}, ${theme} ${scope}: ${contrast(ink, on).toFixed(2)}`);
      const signs: typeof words = [
        ['a chip’s icon', c('ink-2'), over(c('well'), raised)],
        ['a chip that keys', c('key'), over(c('well'), raised)],
        ['a chosen chip that keys', c('key'), chosen],
        ['the way back', c('ink-1'), over(c('well'), raised)],
        ['a chip holds more', c('ink-3'), over(c('well'), raised)],
        ['something new', c('accent'), ground],
        ...[1, 2, 3, 4, 5, 6, 7].map((n): (typeof words)[number] => [`what is in hand, kind ${n}`, c(`kind-${n}`), over(mix(`kind-${n}`, tools.decl('.pu-toolrail', '--pu-toolrail-where')!), raised)]),
      ];
      for (const [what, ink, on] of signs) assert.ok(contrast(ink, on) >= 3, `${what}, ${theme} ${scope}: ${contrast(ink, on).toFixed(2)}`);
    }
});

test('a contrast theme: where one is, what is open and what is chosen are the system’s pair, what is off its grey, lines are seen', () => {
  for (const [r, s] of [[side, '.pu-sidenav__item[aria-current]'], [tools, '.pu-toolrail__chip[data-chosen]']] as const)
    assert.deepEqual(['forced-color-adjust', 'background', 'color'].map((prop) => r.decl(s, prop, forced)), ['none', 'Highlight', 'HighlightText'], s);
  assert.deepEqual(['forced-color-adjust', 'background', 'color'].map((prop) => tabs.decl('.pu-tabbar__item:is([aria-current], [data-open]) > .pu-tabbar__icon', prop, forced)), ['none', 'Highlight', 'HighlightText']);
  for (const [r, s] of [[side, '.pu-sidenav__item:is([aria-disabled], :disabled)'], [tabs, '.pu-tabbar__item:is([aria-disabled], :disabled)'], [tools, '.pu-toolrail__chip:is([aria-disabled], :disabled)']] as const) assert.equal(r.decl(s, 'color', forced), 'GrayText', s);
  for (const [r, s] of [[tabs, '.pu-tabbar::before'], [tools, '.pu-toolrail::after'], [tools, '.pu-toolrail__line']] as const) assert.equal(r.decl(s, 'background', forced), 'CanvasText', s);
  assert.equal(side.decl('.pu-sidenav__sign[data-picture]', 'forced-color-adjust', forced), 'none', 'a picture is left as it is');
});
