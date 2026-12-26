// Choosing by looking, its stylesheets read as text: where the library browser draws a ring and where it does not, in a
// contrast theme too, and the one press of a thing that is heard, large; a card's tag, read on any picture.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheets, selectors, type Block } from '../../scripts/styles/css.ts';
import { contrast, over } from '../../scripts/styles/colour.ts';
import { THEMES, colourOf, context } from '../../scripts/styles/contrast.ts';

const blocks = loadSheets().find((s) => s.file === 'components/library-browser.css')!.blocks;
const forced = '@media (forced-colors: active)';
const at = (where: string, under?: string): Block[] => blocks.filter((b) => b.path.some((p) => selectors(p).includes(where)) && (under ? b.path.includes(under) : !b.path.some((p) => p.startsWith('@media'))));
const decl = (where: string, prop: string, under?: string): string | undefined => at(where, under).flatMap((b) => b.decls).findLast((d) => d.prop === prop)?.value;

test('the ring is a control’s: a tile has it round its picture; what the browser gives the keyboard to itself has none, in a contrast theme either', () => {
  const tile = '.pu-librarybrowser__tile:focus-visible .pu-librarybrowser__well';
  assert.equal(decl(tile, 'outline'), 'var(--pu-focus-width) solid var(--pu-accent)');
  assert.equal(decl(tile, 'outline-offset'), 'var(--pu-focus-gap)');
  assert.match(decl(tile, 'outline', forced) ?? '', /Highlight/);
  for (const part of ['scroll', 'grid', 'details']) {
    const where = `.pu-librarybrowser__${part}:focus-visible`;
    assert.deepEqual([decl(where, 'outline'), decl(where, 'box-shadow')], ['none', 'none'], part);
    assert.equal(at(where, forced).length, 0, `${part}: nothing of it in a contrast theme`);
  }
  // The window keeps its shadow, which the ring would take the place of.
  assert.deepEqual([decl('.pu-librarybrowser__sheet', 'outline'), decl('.pu-librarybrowser__sheet', 'box-shadow')], ['none', 'var(--pu-shadow-float)']);
});

test('the grid has the last column of the window, which with one kind, and so no rail, is all of it', () => {
  assert.equal(decl('.pu-librarybrowser__body', 'grid-template-columns'), 'auto minmax(0, 1fr)');
  assert.equal(decl('.pu-librarybrowser__main', 'grid-column'), '-2 / -1');
});

test('the rail’s one stop is the open kind: in a contrast theme the keyboard on it is told from the kind being open', () => {
  const open = '.pu-librarybrowser__kind[aria-current="true"]';
  assert.match(decl(open, 'outline', forced) ?? '', /^2px solid Highlight$/);
  assert.equal(decl(`${open}:focus-visible`, 'outline-width', forced), '4px');
});

test('the open kind’s icon holds 3 to 1 on its tile, in every hue and in both themes', () => {
  const icon = '.pu-librarybrowser__kind[aria-current="true"] .pu-librarybrowser__icon';
  for (const theme of THEMES) for (const hue of [1, 2, 3, 4, 5, 6, 7]) {
    const map = context(loadSheets(), theme, 'compact');
    map.set('--pu-kind', `var(--pu-kind-${hue})`);
    map.set('--tile', decl(icon, 'background')!);
    const [ground, ink] = [colourOf(map, '--tile'), colourOf(map, '--pu-kind')];
    const got = contrast(over(ink, ground), ground);
    assert.ok(ground.a === 1 && got >= 3, `${theme}, hue ${hue}: ${got.toFixed(2)} on a ground of ${ground.a}`);
  }
});

test('the foot is as tall in a popover and a sheet, which set no measure of it, as in the window', () => {
  const set = decl('.pu-librarybrowser', '--pu-librarybrowser-foot');
  assert.equal(decl('.pu-librarybrowser__foot', 'min-height'), `var(--pu-librarybrowser-foot, ${set})`);
});

test('a kind’s own controls: a field and a number stand as wide whatever is chosen, a row of words as wide as its words', () => {
  const rule = blocks.find((b) => b.decls.some((d) => d.prop === 'width' && d.value === 'var(--pu-librarybrowser-control)'))!;
  const which = rule.path.at(-1)!;
  // The root of a row of words is a field too.
  assert.match(which, /\.pu-field:not\(\.pu-segmented\)/);
  assert.match(which, /\.pu-value\b/);
});

test('a kind’s own control is never squeezed on their line, so one that has no room there goes behind the button; alone it is no wider than the line', () => {
  const one = '.pu-librarybrowser__control';
  assert.deepEqual([decl(one, 'flex'), decl(one, 'max-width')], ['none', '100%']);
  // The script counts the line's width as their room, and its paddings would be in it.
  const line = at(`${one}s`).flatMap((b) => b.decls).filter((d) => d.prop.startsWith('padding'));
  assert.deepEqual(line, []);
  assert.match(decl(`${one}s`, 'margin') ?? '', /--pu-librarybrowser-pad/);
});

test('why a thing cannot be added now is read over any picture: what is under the words is blurred, and no edge of the picture shines round them; in a contrast theme they have a whole ground', () => {
  const note = '.pu-librarybrowser__note';
  assert.match(decl(note, 'backdrop-filter') ?? '', /^blur\(/);
  // Cut by the picture's corners, not by its own beside them: at a size that is no whole pixel a line of the picture was left.
  const over = `.pu-librarybrowser__well > ${note}`;
  assert.deepEqual([decl(over, 'inset'), decl(over, 'border-radius')], ['-1px', '0']);
  // A contrast theme changes a ground's colour and keeps its clearness.
  assert.deepEqual([decl(note, 'background', forced), decl(note, 'backdrop-filter', forced)], ['Canvas', 'none']);
});

test('the facts of a tile give way to its buttons where it has some, and only there', () => {
  const hides = blocks.filter((b) => b.decls.some((d) => d.prop === 'visibility' && d.value === 'hidden')).flatMap((b) => selectors(b.path.at(-1)!)).filter((s) => s.includes('__facts'));
  assert.equal(hides.length, 2, 'under the pointer, and with the keyboard on it');
  for (const which of hides) assert.match(which, /__end > \.pu-librarybrowser__facts:not\(:only-child\)$/);
});

test('the Add of a thing that is heard stands level with its name: beside two lines at the first, whose height is its own, and in the middle of one', () => {
  const take = '.pu-librarybrowser__tile[data-plays] .pu-librarybrowser__take';
  assert.deepEqual([decl(take, 'grid-row'), decl(take, 'align-self')], ['1 / span 2', 'start']);
  assert.match(decl('.pu-librarybrowser__body:not([data-touch]) .pu-librarybrowser__tile[data-plays] .pu-librarybrowser__line', 'min-height') ?? '', /--pu-iconbutton/);
  const alone = '.pu-librarybrowser__tile[data-plays] .pu-librarybrowser__meta:not(:has(> .pu-librarybrowser__about)) > .pu-librarybrowser__take';
  assert.deepEqual([decl(alone, 'grid-row'), decl(alone, 'align-self')], ['1', 'center']);
});

test('the facts of a row end as far from its edge as those of a card do; beside an Add of its own there is no room to add', () => {
  const card = decl('.pu-librarybrowser__meta', 'padding')!.split(' ')[1];
  assert.equal(decl('.pu-librarybrowser__row[data-shape="list"] .pu-librarybrowser__meta', 'padding'), '0');
  assert.equal(decl('.pu-librarybrowser__row[data-shape="list"] .pu-librarybrowser__tile:not([data-plays]) .pu-librarybrowser__facts', 'margin-inline-end'), card);
});

test('a name typed in a row, or beside an Add, ends where its line does: its ring is on no edge of the tile and on no button', () => {
  const wide = decl('.pu-librarybrowser__naming', 'width');
  const short = ':is(.pu-librarybrowser__row[data-shape="list"], .pu-librarybrowser__tile[data-plays]) .pu-librarybrowser__naming';
  assert.deepEqual([wide, decl(short, 'width'), decl(short, 'margin-inline-end')], ['calc(100% + 8px)', 'calc(100% + 4px)', '0']);
});

test('while a question is asked in the foot, what stands at its end is not drawn: it does nothing, and its keys are the question’s', () => {
  assert.equal(decl('.pu-librarybrowser__foot > [inert]', 'visibility'), 'hidden');
});

test('right to left, Back points to where its line begins, and the two arrows on the line of a before and after still point away from it', () => {
  assert.equal(decl('.pu-librarybrowser__detailshead:dir(rtl) > .pu-iconbutton:first-child svg', 'rotate'), '0.5turn');
  const both = loadSheets().find((s) => s.file === 'components/before-after.css')!.blocks;
  const grip = both.filter((b) => b.path.some((p) => selectors(p).includes('.pu-beforeafter:dir(rtl) .pu-beforeafter__grip'))).flatMap((b) => b.decls);
  assert.equal(grip.find((d) => d.prop === 'flex-direction')?.value, 'row-reverse');
});

test('a thing that is heard, large: its sign is a finger’s 44 px, a press anywhere on a picture of the browser’s own is its press, and no further', () => {
  const large = '.pu-librarybrowser__large';
  assert.equal(decl(`${large} > .pu-librarybrowser__hear`, '--pu-librarybrowser-hear'), '44px');
  assert.deepEqual([decl(large, 'position'), decl(large, 'overflow')], ['relative', 'hidden']);
  const area = `${large} > .pu-librarybrowser__picture + .pu-librarybrowser__hear::before`;
  assert.deepEqual([decl(area, 'position'), decl(area, 'content')], ['absolute', '""']);
  assert.match(decl(area, 'inset') ?? '', /^-/);
});

test('a card’s tag holds 4.5 to 1 on a white, a grey and a black picture, in both themes, and has its own ground in a contrast theme', () => {
  const card = loadSheets().find((s) => s.file === 'components/card.css')!.blocks;
  const tag = (prop: string, path = ''): string => card.filter((b) => b.path.some((p) => selectors(p).includes('.pu-card__tag')) && b.path.some((p) => p.startsWith('@media')) === Boolean(path)).flatMap((b) => b.decls).findLast((d) => d.prop === prop)!.value;
  for (const theme of THEMES) {
    const map = context(loadSheets(), theme, 'compact');
    map.set('--ground', tag('background'));
    map.set('--ink', tag('color'));
    for (const level of [1, 0.5, 0]) {
      const ground = over(colourOf(map, '--ground'), { r: level, g: level, b: level, a: 1 });
      const got = contrast(over(colourOf(map, '--ink'), ground), ground);
      assert.ok(got >= 4.5, `${theme}, a picture ${level} light: ${got.toFixed(2)}`);
    }
  }
  assert.deepEqual([tag('background', forced), tag('outline', forced)], ['Canvas', '1px solid CanvasText']);
});
