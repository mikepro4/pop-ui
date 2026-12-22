// The stylesheet of what a piece waits for, read as text: the ring whole at every share, the badge and the rows as large as
// their scope says, every word read on the grounds it stands on in both themes, the phone's bar with the words under the
// name, straight rows in a list that is held to its room, and everything told by colour told without it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contrast, over } from '../../scripts/styles/colour.ts';
import { colourOf, context, SCOPES, THEMES } from '../../scripts/styles/contrast.ts';
import { loadSheets, selectors, type Block } from '../../scripts/styles/css.ts';

const sheets = loadSheets();
const of = (file: string): Block[] => sheets.find((s) => s.file === `components/${file}.css`)!.blocks;
/** The whole selector a block draws, its nested parts read into it. */
const whole = (b: Block): string[] =>
  b.path.filter((p) => !p.startsWith('@')).reduce<string[]>((above, p) => (above.length ? above.flatMap((a) => selectors(p).map((s) => (s.includes('&') ? s.replaceAll('&', a) : `${a} ${s}`))) : selectors(p)), []);
/** What the rule of `where` declares of `prop`: outside every media query, or inside the one that says `under`. */
const decl = (file: string, where: string, prop: string, under?: string): string | undefined =>
  of(file)
    .filter((b) => whole(b).includes(where) && (under ? b.path.some((p) => p.includes(under)) : !b.path.some((p) => p.startsWith('@media'))))
    .flatMap((b) => b.decls)
    .findLast((d) => d.prop === prop)?.value;
const ready = (where: string, prop: string, under?: string): string | undefined => decl('readiness', where, prop, under);
const FORCED = 'forced-colors';
const BADGE = '.pu-readybadge__button';
const BAR = '.pu-topbar__under > .pu-readybadge';
const SHEET = '.pu-popover-sheet > .pu-readylist';

test('the ring: a whole circle of one thickness at every share, its track under it all round, as the spinner is drawn', () => {
  for (const b of of('parts').filter((x) => whole(x).some((s) => s.startsWith('.pu-ring')))) for (const d of b.decls) assert.ok(!/^border(-width|-style|-color)?$/.test(d.prop), 'a mask, never a border, which rounds to a whole pixel');
  const ring = (prop: string): string | undefined => decl('parts', '.pu-ring::before', prop);
  assert.equal(ring('background'), 'conic-gradient(currentColor calc(var(--pu-ready-share) * 1turn), var(--pu-ring-track) 0)');
  assert.equal(ring('mask'), decl('parts', '.pu-spinner::before', 'mask')!.replaceAll('--pu-spinner-ring', '--pu-ring-line'));
  assert.equal(ring('inset'), '0');
  const map = context(sheets, 'dark', 'compact');
  assert.deepEqual([map.get('--pu-ring-line'), decl('parts', '.pu-ring[data-size="lg"]', '--pu-ring-line')], ['1.5px', '2px']);
  // As large as the spinner of the same size.
  for (const size of ['', '[data-size="sm"]', '[data-size="lg"]']) assert.equal(decl('parts', `.pu-ring${size}`, 'width'), decl('parts', `.pu-spinner${size}`, 'width'), size);
  assert.equal(decl('parts', '.pu-ring::before', 'color', FORCED), 'CanvasText');
});

test('the badge is the scope’s small control and never less than a finger’s target; its mark keeps one room, so its words never move', () => {
  assert.equal(ready(BADGE, 'block-size'), 'max(var(--pu-control-sm), var(--pu-target))');
  assert.equal(ready(BADGE, 'white-space'), 'nowrap');
  assert.equal(ready(BADGE, 'font-variant-numeric'), 'tabular-nums');
  assert.equal(ready('.pu-readybadge__dot', 'inline-size'), decl('parts', '.pu-ring[data-size="sm"]', 'width'));
  assert.equal(ready('.pu-readybadge__dot', 'block-size'), 'var(--pu-icon-sm)');
  // Its words are of an odd size in a control of an even one: they stand half a pixel low, and either mark beside them too,
  // but not where the mark stands alone.
  const marks = ':is(.pu-ring, .pu-readybadge__dot)';
  assert.deepEqual([ready(`${BADGE} > ${marks}`, 'translate'), ready(`${BAR} > ${BADGE} > ${marks}`, 'translate')], ['0 0.5px', 'none']);
  // The chosen fill lasts as long as its list, under a hand too: it is written after both.
  const order = of('readiness').flatMap(whole).filter((s) => s.startsWith(`button${BADGE}`) && s !== `button${BADGE}`);
  assert.deepEqual(order, [`button${BADGE}:hover`, `button${BADGE}:active`, `button${BADGE}[aria-expanded="true"]`]);
});

test('every scope says how tall a row is: 30, 34 and 52 px', () => {
  assert.deepEqual(SCOPES.map((scope) => context(sheets, 'dark', scope).get('--pu-ready-row')), ['30px', '34px', '52px']);
  assert.equal(ready('.pu-readylist__row', 'min-block-size'), 'var(--pu-ready-row)');
});

test('what it says is read on its grounds, at rest, hovered and chosen, in both themes; what has come is told from what has not', () => {
  const low: string[] = [];
  const read = (what: string, least: number, ratio: number): void => {
    if (ratio < least) low.push(`${what}: ${ratio.toFixed(2)}`);
  };
  const inks: [string, string][] = [
    ['the badge', ready(BADGE, 'color')!],
    ['the badge, failed', ready(`.pu-readybadge[data-state="failed"] ${BADGE}`, 'color')!],
    ['a row’s name', ready('.pu-readylist__called', 'color')!],
    ['where it is used', ready('.pu-readylist__used', 'color')!],
    ['how it goes', ready('.pu-readylist__state', 'color')!],
    ['how it goes, coming', ready('.pu-readylist__state:is([data-state="loading"], [data-state="preparing"])', 'color')!],
    ['how it goes, failed', ready('.pu-readylist__state[data-state="failed"]', 'color')!],
  ];
  const name = (value: string): string => /^var\((--[\w-]+)\)$/.exec(value)![1]!;
  for (const theme of THEMES) {
    const map = context(sheets, theme, 'compact');
    for (const [what, value] of inks) {
      const [ground, fills] = what.startsWith('the badge')
        ? ['--pu-ground-panel', [ready(`button${BADGE}:hover`, 'background')!, ready(`button${BADGE}[aria-expanded="true"]`, 'background')!]]
        : ['--pu-ground-raised', [ready('.pu-readylist__row[data-picks]:hover', 'background')!]];
      const base = colourOf(map, ground!);
      for (const on of [base, ...(fills as string[]).map((fill) => over(colourOf(map, name(fill)), base))]) read(`${theme}, ${what}`, 4.5, contrast(over(colourOf(map, name(value)), on), on));
    }
    // The ring in either of its inks beside its track, on the bar and on what is chosen of it.
    for (const ink of ['--pu-ink-2', '--pu-ink-3']) for (const ground of ['--pu-ground-panel', '--pu-ground-raised']) {
      const base = colourOf(map, ground);
      read(`${theme}, a share in ${ink} on ${ground}`, 3, contrast(over(colourOf(map, ink), base), over(colourOf(map, '--pu-ring-track'), base)));
    }
  }
  assert.deepEqual(low, []);
});

test('nothing here is in the accent or in the key’s amber: a load is no choice, and what could not load is no key', () => {
  for (const b of of('readiness')) for (const d of b.decls) assert.ok(!/--pu-(accent|key|keyed|warning)\b/.test(d.value), `${b.path.join(' ')} ${d.prop}: ${d.value}`);
});

test('in a phone’s bar the ring stands in a finger’s target at the name’s end, which goes on to 6 px from it, and its words under the name', () => {
  const target = 'max(var(--pu-control-sm), var(--pu-target))';
  assert.equal(ready(`${BAR} > ${BADGE}`, 'inline-size'), target);
  // Half of what the target has besides the ring stands empty before it, and the name keeps 4 px at its own end: 2 and 4.
  assert.equal(ready(`.pu-topbar__named:has(${BADGE})`, 'padding-inline-end'), `calc((${target} + var(--pu-icon-sm)) / 2 + 2px)`);
  assert.equal(decl('top-bar', '.pu-topbar[data-phone] .pu-topbar__title', 'padding-inline'), '4px');
  assert.equal(ready(`.pu-topbar__named:has(${BADGE}) > .pu-topbar__under`, 'padding-inline-end'), '0');
  assert.deepEqual([ready(`${BAR} > ${BADGE}`, 'position'), ready(`${BAR} > ${BADGE}`, 'inset-inline-end')], ['absolute', '0']);
  // One of the two copies of its words is drawn, and never both.
  assert.deepEqual([ready('.pu-readybadge__under', 'display'), ready(`${BAR} > .pu-readybadge__under`, 'display')], ['none', 'inline']);
  assert.equal(ready(`${BAR} > ${BADGE} > .pu-readybadge__words`, 'display'), 'none');
  // They take a press where the ring does, and leave it to the name where it opens nothing.
  assert.equal(ready(`${BAR}:has(> button) > .pu-readybadge__under`, 'pointer-events'), 'auto');
  assert.equal(ready(`${BAR} > .pu-readybadge__under`, 'pointer-events'), undefined);
  assert.equal(ready('.pu-topbar__under:has(> .pu-readybadge[data-state="failed"])', 'color'), 'var(--pu-danger)', 'the dots of a line that is cut too');
});

test('in a phone’s bar no ground says that the list is open: under the end of the name, or alone where the ring was', () => {
  assert.equal(ready(`${BAR} > ${BADGE}[aria-expanded="true"]`, 'background'), 'transparent');
});

test('how a thing goes is said in as many words as a language needs, and the size beside it gives way to nothing', () => {
  // Its column is as wide as its words where they are longer than the others’, and never narrower than a bar and a word.
  assert.match(ready('.pu-readylist__row', 'grid-template-columns')!, / minmax\(120px, auto\)$/);
  // Under a finger where it is used gives way before the size does, which would stand under the bar; and the name over the
  // two, which is cut, makes neither wider.
  assert.match(ready(`${SHEET} .pu-readylist__row`, 'grid-template')!, /\/ 24px minmax\(0, auto\) minmax\(min-content, 1fr\) auto$/);
  assert.equal(ready(`${SHEET} .pu-readylist__called`, 'contain'), 'inline-size');
  // What could not load says so in both lines of its row where a language is long, but breaks no word for it.
  const failed = `${SHEET} .pu-readylist__state[data-state="failed"]`;
  assert.deepEqual(['inline-size', 'white-space', 'word-break', 'text-align'].map((name) => ready(failed, name)), ['min-content', 'normal', 'keep-all', 'end']);
  assert.equal(ready(`${SHEET} .pu-readylist__state`, 'min-inline-size'), '122px');
});

test('at a desk a name has the room it needs, and where it is used what is left of it', () => {
  // A share of the shrinking, however small, would take a hair from a name that fits, and its last letters for the dots.
  assert.deepEqual([ready('.pu-readylist__called', 'flex'), ready('.pu-readylist__called', 'max-inline-size')], ['none', '100%']);
  assert.deepEqual([ready('.pu-readylist__used', 'flex'), ready('.pu-readylist__used', 'min-inline-size')], ['0 1 auto', '0']);
});

test('the list: 480 px wide and 548 tall at most, within the window; its rows scroll between its head and its foot', () => {
  const map = context(sheets, 'dark', 'compact');
  assert.deepEqual([map.get('--pu-ready-list'), map.get('--pu-ready-most'), map.get('--pu-ready-bar')], ['480px', '548px', '32px']);
  const surface = '.pu-popover:has(> .pu-popover__body > .pu-readylist)';
  assert.equal(ready(surface, 'width'), 'min(var(--pu-ready-list), calc(100vw - 16px))');
  assert.equal(ready(surface, 'max-height'), 'min(var(--pu-ready-most), calc(100vh - 16px))');
  assert.equal(ready('.pu-readylist__rows', 'overflow-y'), 'auto');
  assert.equal(ready('.pu-readylist__rows', 'min-block-size'), '0');
  assert.equal(ready('.pu-readylist__foot', 'flex'), 'none');
  // What is looked at stays where it is scrolled to as the rows are put in order anew.
  assert.equal(ready('.pu-readylist__rows', 'overflow-anchor'), 'none');
});

test('all that is written in a row stands on one line, and what is drawn beside the middle of it', () => {
  assert.deepEqual([ready('.pu-readylist__row', 'align-items'), ready('.pu-readylist__row', 'align-content')], ['baseline', 'center']);
  for (const part of ['what', 'state']) assert.equal(ready(`.pu-readylist__${part}`, 'align-items'), 'baseline', part);
  for (const part of ['picture', 'bar']) assert.equal(ready(`.pu-readylist__${part}`, 'align-self'), 'center', part);
  // Under a finger the state stands beside both lines.
  assert.equal(ready(`${SHEET} .pu-readylist__state`, 'align-self'), 'center');
});

test('one that could not load is held for its menu without its text being taken, or the system’s own callout shown', () => {
  for (const prop of ['user-select', '-webkit-user-select', '-webkit-touch-callout']) assert.equal(ready('.pu-readylist__item', prop), 'none', prop);
});

test('past two dozen of a kind, what is in a row out of sight is not laid out, and the row stands as tall as any', () => {
  assert.equal(ready('.pu-readylist__item:nth-child(n + 25) > .pu-readylist__row', 'content-visibility'), 'auto');
  // Its height is its scope’s, and what is in it never makes it taller: a line of type, and under a finger two.
  const px = (map: ReadonlyMap<string, string>, token: string): number => parseFloat(map.get(token)!);
  for (const scope of SCOPES) {
    const map = context(sheets, 'dark', scope);
    const lines = 1.2 * px(map, '--pu-type') + (scope === 'touch' ? 3 + 1.2 * px(map, '--pu-type-sm') : 0);
    assert.ok(lines < px(map, '--pu-ready-row'), `${scope}: ${lines}`);
  }
});

test('what stands over a row is a whole number of pixels high, its lines of type too: every row is drawn as the one before it', () => {
  const lines = [ready('.pu-readylist__head', 'font')!, ready('.pu-readylist__reason', 'line-height')!, ready('.pu-readylist__foot', 'line-height')!];
  for (const scope of SCOPES) {
    const type = parseFloat(context(sheets, 'dark', scope).get('--pu-type-sm')!);
    for (const line of lines) assert.ok(Number.isInteger(type + Number(/calc\(var\(--pu-type-sm\) \+ (\d+)px\)/.exec(line)?.[1])), `${scope}: ${line}`);
  }
  // Under a finger a bar stands in the middle of its row with what is over it, on a whole pixel too.
  const over = parseFloat(ready(`${SHEET} .pu-readylist__bar`, 'margin-block-start')!);
  const row = parseFloat(context(sheets, 'dark', 'touch').get('--pu-ready-row')!);
  assert.ok(Number.isInteger((row - over - parseFloat(ready('.pu-readylist__bar', 'block-size')!)) / 2 + over));
});

test('its rows are straight, with a hairline between them that is the item’s own, over a hovered one too', () => {
  assert.equal(ready('.pu-readylist__item', 'border-width'), 'var(--pu-hairline) 0 0');
  assert.equal(ready('.pu-readylist__item', 'border-radius'), '0');
  assert.equal(ready('.pu-readylist__row', 'border-radius'), '0');
  assert.equal(ready('.pu-readylist__row', 'border-width'), undefined);
});

test('the bar of what is coming fills by its own share; full, it breathes, and stands still where movement is not wanted', () => {
  const fill = '.pu-readylist__bar::before';
  assert.equal(ready(fill, 'inline-size'), 'calc(var(--pu-ready-p) * 100%)');
  assert.equal(ready('.pu-readylist__bar', 'inline-size'), 'var(--pu-ready-bar)');
  // A true pill at any width: half of its height, never a share of its width.
  assert.deepEqual([ready('.pu-readylist__bar', 'block-size'), ready('.pu-readylist__bar', 'border-radius'), ready(fill, 'border-radius')], ['3px', '1.5px', 'inherit']);
  assert.match(ready(fill, 'transition')!, /var\(--pu-duration-fast\)/);
  assert.match(ready('.pu-readylist__bar[data-whole]::before', 'animation')!, /^pu-breathe calc\(var\(--pu-duration-pulse\) \* 0\.3125\) /, 'once a second, there and back');
});

test('in its sheet a row is of two lines, the sheet itself scrolls, and the foot stays in sight', () => {
  assert.equal(ready('.pu-sheet__title .pu-readylist__kinds', 'display'), 'none', 'its title stands alone, in the middle');
  assert.equal(ready(`${SHEET} > .pu-readylist__rows`, 'overflow'), 'visible');
  assert.equal(ready(`${SHEET} > .pu-readylist__foot`, 'position'), 'sticky');
  assert.equal(ready(`${SHEET} > .pu-readylist__foot`, 'background'), 'var(--pu-ground-sheet)', 'the rows go by under it');
  const areas = ready(`${SHEET} .pu-readylist__row`, 'grid-template')!;
  for (const area of ['called', 'used', 'size', 'state', 'picture']) assert.ok(areas.includes(area) && ready(`${SHEET} .pu-readylist__${area}`, 'grid-area') === area, area);
  // Its buttons are a finger’s.
  assert.equal(ready('.pu-readylist__acts', '--pu-button-h'), 'max(var(--pu-control-sm), var(--pu-target))');
  // The word of the one with no ground begins where the reason over it does, and stands no nearer to it on one line.
  assert.equal(ready(`${SHEET} .pu-readylist__acts > [data-tone="quiet"]`, 'margin-inline-start'), 'calc(-1 * var(--pu-button-pad))');
  assert.equal(ready(`${SHEET} .pu-readylist__why`, 'column-gap'), 'calc(10px + var(--pu-button-pad))');
});

test('what a key brings into view in its sheet is brought clear of the foot, which stands over the rows', () => {
  const foot = '.pu-readylist__foot';
  const more = (value: string | undefined): number => Number(/(\d+)px\)?/.exec(value!)![1]);
  // Its hairline, the room over its words, their line and the room under them, besides the type and the safe area.
  const tall = 1 + more(ready(foot, 'padding')) + more(ready(foot, 'line-height')) + more(ready(`${SHEET} > ${foot}`, 'padding-block-end'));
  const margin = ready(`${SHEET} :is(.pu-readylist__row, .pu-readylist__acts > *)`, 'scroll-margin-block-end')!;
  assert.ok(margin.startsWith('calc(var(--pu-safe-bottom) + var(--pu-type-sm) + ') && more(margin) >= tall, `${margin}, and the foot is ${tall}`);
});

test('a contrast theme takes grounds away: the dot, the bars and the open badge are drawn in the theme’s', () => {
  for (const mark of ['.pu-readybadge__dot::before', '.pu-readylist__bar::before']) assert.deepEqual([ready(mark, 'background', FORCED), ready(mark, 'forced-color-adjust', FORCED)], ['CanvasText', 'none']);
  assert.ok(ready('.pu-readylist__bar', 'outline', FORCED)!.includes('CanvasText'));
  assert.ok(ready(`${BADGE}[aria-expanded="true"]`, 'outline', FORCED)!.includes('ButtonText'));
});
