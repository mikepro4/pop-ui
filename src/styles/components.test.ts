// The components' CSS, read as text: every rule scoped to POP UI's own classes, in the components layer; every state
// a part marks has its look, every class a part draws has its rule and every rule's class is drawn; the craft rules
// that can be read from a stylesheet (a menu line on one line and the menu as wide as its longest line, the word in
// the middle of a button, no coloured line along one edge, a press that gives only by the scope's token, white words
// only on the accent's fill, no key hints under a finger); a contrast theme; and every size a part reads set by each
// density scope.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { SHEETS, STYLES_DIR, loadSheets, props, selectors, type Block } from '../../scripts/styles/css.ts';
import { contrast, over, parseColour } from '../../scripts/styles/colour.ts';
import { GROUNDS, PRELUDE, THEMES, blockOf, colourOf, context, resolve } from '../../scripts/styles/contrast.ts';

const sheets = loadSheets();
const parts = sheets.filter((s) => s.file.startsWith('components/'));
const blocks = parts.flatMap((s) => s.blocks);
const rule = (selector: string): Block[] => blocks.filter((b) => selectors(b.prelude).some((s) => s === selector));
const decl = (selector: string, prop: string): string | undefined => {
  for (const b of rule(selector)) for (const d of b.decls) if (d.prop === prop) return d.value;
  return undefined;
};
const REACT_DIR = new URL('../react/', import.meta.url);
const allSelectors = blocks.flatMap((b) => selectors(b.prelude));
const has = (pattern: RegExp, what: string) => assert.ok(allSelectors.some((s) => pattern.test(s)), `no rule for ${what}`);

test('every component sheet is imported by index.css and sits in the components layer', () => {
  assert.ok(parts.length >= 5);
  for (const s of parts) assert.ok(SHEETS.includes(s.file as (typeof SHEETS)[number]));
  const files = readdirSync(STYLES_DIR + 'components').filter((f) => f.endsWith('.css'));
  for (const f of files) assert.ok((SHEETS as readonly string[]).includes(`components/${f}`), f);
  for (const b of blocks) assert.equal(b.path[0], '@layer pop-ui.components', `${b.file}: ${b.path.join(' > ')}`);
});

test('every rule is scoped to POP UI’s own classes (or is a step of its own keyframes)', () => {
  for (const b of blocks) {
    if (b.path.some((p) => p.startsWith('@keyframes'))) continue;
    // What a variable of POP UI's own is: whether it is handed down.
    if (b.prelude.startsWith('@property --pu-')) continue;
    // A nested rule (&…) belongs to the rule it sits in, which the walk reads as its own block.
    const scoped = b.path.filter((p) => !p.startsWith('@')).some((p) => /\.pu-/.test(p));
    assert.ok(scoped, `${b.file}: ${b.path.join(' > ')}`);
  }
});

/** What stands last in a selector, the thing it dresses: after its last space, >, + or ~ outside brackets. */
function dressed(selector: string): string {
  let depth = 0;
  let from = 0;
  for (let i = 0; i < selector.length; i++) {
    const c = selector[i] ?? '';
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (depth === 0 && ' >+~'.includes(c)) from = i + 1;
  }
  return selector.slice(from);
}

/** Whether what a selector dresses is named by a class of POP UI's own. What it is not, and what it holds, name nothing;
 *  `&` is named as the rule round it is (`round`, outermost first), and `:is()` when each of its selectors is. */
function named(selector: string, round: readonly string[]): boolean {
  let own = '';
  const choices: string[] = [];
  let rest = dressed(selector);
  for (let m; (m = /:(not|has|is|where)\(/.exec(rest)); ) {
    const start = m.index + m[0].length;
    let end = start;
    for (let depth = 1; depth > 0 && end < rest.length; end++) depth += rest[end] === '(' ? 1 : rest[end] === ')' ? -1 : 0;
    if (m[1] === 'is' || m[1] === 'where') choices.push(rest.slice(start, end - 1));
    own += rest.slice(0, m.index);
    rest = rest.slice(end);
  }
  own += rest;
  if (/\.pu-/.test(own) || choices.some((list) => selectors(list).every((s) => named(s, round)))) return true;
  return own.includes('&') && round.length > 0 && selectors(round.at(-1)!).every((s) => named(s, round.slice(0, -1)));
}

test('a rule with :has() names what it dresses by a class of ours: with a bare :not(), * or [attribute] there, a browser tries it on every element it styles, the page’s too', () => {
  const nameless = (path: readonly string[]): string[] => {
    const rules = path.filter((p) => !p.startsWith('@'));
    const round = rules.slice(0, -1);
    return selectors(rules.at(-1) ?? '').filter((s) => [...round, s].some((p) => p.includes(':has(')) && !named(s, round));
  };
  // What it refuses, and what it lets by.
  for (const bad of ['.pu-a:has(> .pu-b) > :not(.pu-b)', '.pu-a:has(.pu-b) *', '.pu-a:has(.pu-b) [data-on]', ':not(:has(.pu-b))', ':is(.pu-a > *):has(.pu-b)']) assert.deepEqual(nameless([bad]), [bad]);
  assert.deepEqual(nameless(['.pu-a', '&:has(> .pu-b) > :not(.pu-b)']), ['&:has(> .pu-b) > :not(.pu-b)']);
  assert.deepEqual(nameless(['.pu-a:has(> .pu-b)', '& > *']), ['& > *']);
  for (const good of [['.pu-a:has(> .pu-b) > .pu-c'], ['.pu-a', '&:has(> .pu-b)'], ['.pu-a > :is(.pu-b, .pu-c):not(:has(.pu-d))'], ['.pu-a > :not(.pu-b)']]) assert.deepEqual(nameless(good), []);

  const found = sheets.flatMap((s) => s.blocks).flatMap((b) => nameless(b.path).map((s) => `${b.file}: ${s}`));
  // The one there is: what a page puts over a chat's field is the page's own and has no class of ours to name it by.
  assert.deepEqual(found, ['components/chat.css: .pu-chat[data-fold="field"] .pu-chat__foot > :not(.pu-composer, :has(.pu-composer))']);
});

test('a name read its own way (dir="auto") stands at the start of its row: in the spelling Chrome knows, then in everyone’s', () => {
  const BOTH = ['-webkit-match-parent', 'match-parent'];
  const aligned = (b: Block): string[] => b.decls.filter((d) => d.prop === 'text-align').map((d) => d.value);
  for (const name of ['.pu-layerrow__name', '.pu-layerrow__field', '.pu-listitem__name', '.pu-panel__title', '.pu-dial__label']) assert.deepEqual(rule(name).flatMap(aligned), BOTH, name);
  // Neither spelling alone, in any sheet: a browser that does not know it is left with the end its words begin at.
  for (const b of blocks) if (aligned(b).some((v) => v.endsWith('match-parent'))) assert.deepEqual(aligned(b), BOTH, `${b.file}: ${b.prelude}`);
});

test('a menu line is one line, and the menu is as wide as its longest line, up to the window less 16 px', () => {
  assert.equal(decl('.pu-menu__line', 'white-space'), 'nowrap');
  assert.equal(decl('.pu-menu', 'width'), 'max-content');
  assert.equal(decl('.pu-menu', 'min-width'), 'var(--pu-menu-min)');
  assert.equal(decl('.pu-menu', 'max-width'), 'calc(100vw - 16px)');
  assert.equal(decl('.pu-menu__group', 'white-space'), 'nowrap');
});

test('a line’s second line stands under its label and is read whole: it makes the menu wider only so far, then it wraps; the row is 40 px', () => {
  assert.equal(decl('.pu-menu__line:has(> .pu-menu__text)', 'min-height'), '40px');
  assert.equal(decl('.pu-menu__more', 'white-space'), 'normal');
  assert.equal(decl('.pu-menu__more', 'text-overflow'), undefined, 'not cut');
  assert.deepEqual(['width', 'min-width', 'max-width'].map((p) => decl('.pu-menu__more', p)), ['max-content', '100%', '20em']);
  assert.equal(decl('.pu-sheetmenu__more', 'white-space'), 'normal', 'in the sheet of lines too');
});

test('the sheet of lines: lines a finger’s height, each word on one line, a reason whole under it, no ring round its list or a line in hand', () => {
  assert.equal(decl('.pu-sheetmenu__line', 'min-height'), '48px');
  assert.equal(decl('.pu-sheetmenu__line', 'white-space'), 'nowrap');
  assert.equal(decl('.pu-sheetmenu__word', 'text-overflow'), 'ellipsis', 'cut, never wrapped, at a phone’s width');
  assert.equal(decl('.pu-sheetmenu__icon', 'width'), '20px');
  // A disabled line's reason: under its word, wrapping as it must, never cut (a finger cannot rest on it to read it).
  assert.equal(decl('.pu-sheetmenu__text', 'flex-direction'), 'column');
  assert.equal(decl('.pu-sheetmenu__why', 'white-space'), 'normal');
  assert.equal(decl('.pu-sheetmenu__why', 'overflow-wrap'), 'anywhere');
  assert.equal(decl('.pu-sheetmenu__why', 'text-overflow'), undefined, 'not cut');
  assert.equal(decl('.pu-sheetmenu__why', 'overflow'), undefined);
  assert.equal(decl('.pu-sheetmenu__why', 'max-width'), undefined);
  // The list takes focus when opened by a press, and the line in hand shows by its fill: the base ring stays off both.
  const noRing = (part: string) =>
    blocks.some((b) => b.path.includes(part) && b.path.some((p) => p.includes(':focus-visible')) && b.decls.some((d) => d.prop === 'box-shadow' && d.value === 'none'));
  assert.ok(noRing('.pu-sheetmenu'), 'no ring round the list');
  assert.ok(noRing('.pu-sheetmenu__line'), 'no ring on a line in hand');
});

test('a menu’s sheet going down keeps its scrim under the finger: a quick second tap lands on nothing behind it', () => {
  // The sheet's own rule lets a closing layer's scrim through; the sheet of lines takes it back, more specific.
  assert.equal(decl('.pu-sheet-layer[data-closing] > .pu-sheet__scrim', 'pointer-events'), 'none');
  assert.equal(decl('.pu-sheet-layer[data-closing] > .pu-sheet__scrim:has(+ .pu-sheetmenu-sheet)', 'pointer-events'), 'auto');
});

test('in a contrast theme a disabled line of a menu, and of its sheet, is GrayText, with all that has an ink of its own in it', () => {
  const forced = blocks.filter((b) => b.path.includes('@media (forced-colors: active)'));
  const colour = (selector: string) => forced.find((b) => selectors(b.prelude).includes(selector))?.decls.find((d) => d.prop === 'color')?.value;
  for (const [menu, parts] of [
    ['.pu-menu', ['icon', 'mark', 'keys', 'hint', 'more']],
    ['.pu-sheetmenu', ['icon', 'mark', 'hint', 'why', 'more']],
  ] as const) {
    assert.equal(colour(`${menu}__line[aria-disabled]`), 'GrayText');
    for (const part of parts) assert.equal(colour(`${menu}__line[aria-disabled] ${menu}__${part}`), 'GrayText', `${menu}: ${part}`);
  }
});

test('a tooltip wraps its words inside its box (at most 240 px, its sentence 200), its corner 6 px as the spec says', () => {
  assert.equal(decl('.pu-tooltip', 'max-width'), 'min(240px, calc(100vw - 16px))');
  assert.equal(decl('.pu-tooltip__line', 'white-space'), undefined, 'no line held on one line');
  assert.equal(decl('.pu-tooltip__name', 'overflow-wrap'), 'anywhere');
  assert.equal(decl('.pu-tooltip__more', 'max-width'), '200px');
  assert.equal(decl('.pu-tooltip__keys', 'flex'), 'none', 'the key tiles stay whole');
  assert.equal(decl('.pu-tooltip', 'border-radius'), 'calc(var(--pu-tooltip-radius) * var(--pu-radius-scale))');
  const tokens = props(sheets.find((s) => s.file === 'tokens.css')!.blocks.find((b) => b.decls.some((d) => d.prop === '--pu-tooltip-radius'))!);
  assert.equal(tokens.get('--pu-tooltip-radius'), '6px');
});

test('where a browser draws no superellipse, a corner of any part is drawn at 0.8 of its radius: by the radius tokens, or by their scale itself', () => {
  const given = new Map<string, string[]>();
  for (const s of sheets) for (const b of s.blocks) for (const d of b.decls) if (d.prop.startsWith('--')) given.set(d.prop, [...(given.get(d.prop) ?? []), d.value]);
  const scaled = (value: string): boolean =>
    /--pu-radius-/.test(value) || [...value.matchAll(/var\((--pu-[\w-]+)\)/g)].some(([, name]) => given.get(name!)?.every(scaled) ?? false);
  // Round at every size, in every browser: half of a height, and the ends of a line. A plate's corners are the look's that it paints.
  const asItIs = (value: string): boolean => /\/ 2(\)$| \+ )|^(0|inherit|999px)$|--pu-plate-radius/.test(value) || value.split(' ').every((one) => parseFloat(one) <= 2.5);
  let read = 0;
  for (const b of blocks) {
    if (b.decls.some((d) => d.prop === 'corner-shape' && d.value === 'round')) continue;
    for (const d of b.decls) {
      if (!/^border(-[a-z]+)*-radius$/.test(d.prop) || asItIs(d.value)) continue;
      read += 1;
      assert.ok(scaled(d.value), `${b.file}: ${b.path.at(-1)} { ${d.prop}: ${d.value} }`);
    }
  }
  assert.ok(read > 100, String(read));
});

test('what Safari reads by a name of its own is said by that name too: words that a press does not choose, the blur of what is behind', () => {
  let read = 0;
  for (const s of sheets)
    for (const b of s.blocks)
      for (const name of ['user-select', 'backdrop-filter']) {
        const said = [name, `-webkit-${name}`].map((prop) => b.decls.filter((d) => d.prop === prop).at(-1)?.value);
        if (said.every((value) => value === undefined)) continue;
        read += 1;
        assert.equal(said[1], said[0], `${b.file}: ${b.path.at(-1)}, ${name}`);
      }
  assert.ok(read > 100, String(read));
});

test('a toggle that is on keeps its fill: no hover or press fill of a button reaches it', () => {
  for (const b of blocks.filter((x) => x.file === 'components/button.css')) {
    const where = b.path.join(' ');
    if (!/:hover|:active/.test(where) || !b.decls.some((d) => d.prop === 'background')) continue;
    assert.ok(/:not\([^)]*\[data-pressed\]/.test(where), `${where} sets a fill an on toggle would lose`);
  }
});

test('measures a part shares come from tokens: the spinner’s ring, a key’s tile, a line still coming, danger’s hover', () => {
  // The ring is a mask, never a border: a border of 1.5 px is 1 on a plain screen.
  assert.ok(!rule('.pu-spinner').some((b) => b.decls.some((d) => /^border(-width|-style|-color)?$/.test(d.prop))));
  assert.equal(decl('.pu-spinner', '--pu-spinner-ring'), 'var(--pu-icon-stroke)');
  assert.equal(decl('.pu-key-tile', 'height'), 'var(--pu-key-tile)');
  assert.equal(decl('.pu-key-tile', 'min-width'), 'var(--pu-key-tile)');
  assert.match(decl('.pu-key-tile', 'font') ?? '', /var\(--pu-key-tile-type\)/);
  assert.equal(decl('.pu-skeleton', 'height'), 'var(--pu-space-2)');
  for (const b of blocks.filter((x) => x.file === 'components/button.css'))
    for (const d of b.decls) if (d.prop === 'background') assert.ok(!/color-mix|\d+%/.test(d.value), `${b.path.join(' ')}: ${d.value}`);
});

test('a button’s word stands in the middle: equal padding, centred, never wrapped; its height from the scope', () => {
  assert.equal(decl('.pu-button', 'padding'), '0 var(--pu-button-pad)');
  assert.equal(decl('.pu-button', 'justify-content'), 'center');
  assert.equal(decl('.pu-button', 'white-space'), 'nowrap');
  assert.equal(decl('.pu-button', 'height'), 'var(--pu-button-h)');
  assert.equal(decl('.pu-iconbutton', 'width'), 'var(--pu-iconbutton)');
  assert.equal(decl('.pu-iconbutton', 'height'), 'var(--pu-iconbutton)');
});

test('no coloured line along one edge of a rounded shape: no one-sided borders, no inset edge shadows', () => {
  for (const b of blocks)
    for (const d of b.decls) {
      assert.ok(!/^border-(left|right|bottom|inline|block)/.test(d.prop), `${b.file}: ${b.prelude} sets ${d.prop}`);
      if (d.prop === 'border-top-color') assert.ok(b.decls.some((x) => x.prop === 'border-radius' && /round/.test(x.value)), 'only a spinner turns a quarter of its ring');
      if (d.prop === 'box-shadow') assert.ok(!/inset\s+-?\d+px\s+0\s+0\s|inset\s+0\s+-?\d+px\s+0\s/.test(d.value), `${b.prelude}: ${d.value}`);
    }
});

test('a press gives only by the scope’s token (nothing scales under a thumb); opening and closing scale by the motion tokens', () => {
  for (const b of blocks)
    for (const d of b.decls)
      if (d.prop === 'scale' || d.prop === 'transform') {
        const where = b.path.join(' ');
        const token = /@(keyframes|starting-style)/.test(where) ? 'var(--pu-open-scale)' : /\[data-state="closed"\]$/.test(where) ? 'var(--pu-close-scale)' : 'var(--pu-press-scale)';
        assert.ok(d.value === (d.prop === 'scale' ? token : `scale(${token})`), `${b.prelude}: ${d.prop}: ${d.value}`);
      }
});

test('white words only on the accent’s fill, never on the plain accent', () => {
  for (const b of blocks)
    if (b.decls.some((d) => d.prop === 'color' && d.value === 'var(--pu-on-accent)'))
      assert.ok(b.decls.some((d) => d.prop === 'background' && /--pu-accent-fill/.test(d.value)), `${b.prelude}`);
  for (const b of blocks) for (const d of b.decls) if (d.prop === 'background') assert.notEqual(d.value, 'var(--pu-accent)', b.prelude);
});

test('floating parts take no room until placed, and a tooltip takes no press', () => {
  for (const s of ['.pu-menu', '.pu-popover', '.pu-tooltip']) {
    assert.equal(decl(s, 'position'), 'fixed', s);
    assert.equal(decl(s, 'visibility'), 'hidden', s);
  }
  assert.equal(decl('.pu-tooltip', 'pointer-events'), 'none');
});

test('every density scope sets the measures the buttons read', () => {
  for (const [scope, h, pad, square] of [
    ['compact', '24px', '10px', '24px'],
    ['comfortable', '32px', '16px', '32px'],
    ['touch', '44px', '16px', '44px'],
  ] as const) {
    const map = props(blockOf(sheets, PRELUDE[scope]));
    assert.equal(map.get('--pu-button-h'), h, scope);
    assert.equal(map.get('--pu-button-pad'), pad, scope);
    assert.equal(map.get('--pu-iconbutton'), square, scope);
  }
});

test('Value: a look for each of its states', () => {
  has(/\.pu-value\b.*__well:hover/, 'hover');
  has(/\.pu-value\[data-look="track"\].*:active/, 'pressed (a track only)');
  has(/__well:focus-within/, 'focus (a field)');
  for (const state of ['dragging', 'scrubbing', 'disabled', 'mixed', 'error', 'loading'])
    has(new RegExp(`\\.pu-value\\[data-state="${state}"\\]`), state);
  has(/\.pu-value\[data-keyed="some"\]/, 'between');
  assert.ok(!allSelectors.some((s) => /\.pu-value\[data-state="keyed"\]/.test(s)), 'keyed is drawn as at rest');
});

test('Value: a number, a typed number and its unit read left to right in any page (a minus stays before the number)', () => {
  for (const part of ['.pu-value__input', '.pu-value__number', '.pu-value__unit']) {
    assert.equal(decl(part, 'direction'), 'ltr', part);
    assert.equal(decl(part, 'unicode-bidi'), 'isolate', part);
  }
  assert.equal(decl('.pu-value__input:dir(rtl)', 'text-align'), 'right', 'a field in a right-to-left page stands at its start');
});

test('Value: in a right-to-left page the unit keeps its room to the well’s edge and a prefix its nearness to the number; a track runs as in any page', () => {
  const sides = (selector: string): (string | undefined)[] => [decl(selector, 'padding-left'), decl(selector, 'padding-right')];
  const pad = 'var(--pu-value-pad)';
  assert.deepEqual(sides('.pu-value__unit'), [undefined, pad]);
  assert.deepEqual(sides('.pu-value__unit:dir(rtl)'), [pad, '0'], 'its well ends at the left there');
  assert.deepEqual(sides('.pu-value__prefix + .pu-value__input'), ['0', undefined]);
  assert.deepEqual(sides('.pu-value__prefix + .pu-value__input:dir(rtl)'), [pad, '0'], 'the prefix is at its right');
  assert.equal(decl('.pu-value[data-look="track"] > .pu-value__well', 'direction'), 'ltr', 'its fill begins at the left, so its number ends at the right');
  assert.deepEqual(sides('.pu-value[data-look="track"] .pu-value__unit:dir(rtl)'), ['0', pad]);
});

test('ValueRow: the name’s ink for each state, and the empty diamond shown on hover and focus', () => {
  for (const mark of ['data-changed', 'data-keyed', 'data-state="scrubbing"', 'data-disabled']) has(new RegExp(`\\.pu-value-row\\[${mark.replace(/[[\]"]/g, '\\$&')}\\] \\.pu-value-row__name`), mark);
  has(/\.pu-value-row\[data-stacked\]/, 'stacked');
  has(/\.pu-value-row:hover .*\[data-state="none"\]/, 'the empty diamond on hover');
  has(/\.pu-value-row:focus-within .*\[data-state="none"\]/, 'the empty diamond on focus');
  const text = readFileSync(STYLES_DIR + 'components/value-row.css', 'utf8');
  assert.match(text, /@container \(min-width: 320px\)/, 'the wider name from a 320 px row');
  assert.match(text, /container-type: inline-size/);
});

test('ValueRow: the container query measures the row itself, and under a finger the row is stacked', () => {
  const blocks = sheets.find((s) => s.file === 'components/value-row.css')!.blocks;
  const container = blocks.filter((b) => b.decls.some((d) => d.prop === 'container-type'));
  assert.deepEqual(container.map((b) => b.prelude), ['.pu-value-row']);
  // A padding on the container is taken out of what @container measures: 320 px would then be 320 px inside the inset.
  assert.deepEqual(container[0]!.decls.filter((d) => /^padding|^border/.test(d.prop)).map((d) => d.prop), [], 'no padding or border on the container');
  const grid = blocks.find((b) => b.prelude === '.pu-value-row__grid')!;
  assert.ok(grid.decls.some((d) => d.prop === 'padding-inline' && d.value === 'var(--pu-row-inset)'), 'the inset is the grid’s');
  assert.ok(grid.decls.some((d) => d.prop === 'grid-template-areas' && d.value === 'var(--pu-row-areas)'), 'the scope chooses the form');
  const scopes = readFileSync(STYLES_DIR + 'scopes.css', 'utf8');
  const areas = [...scopes.matchAll(/--pu-row-areas: ([^;]+);/g)].map((m) => m[1]);
  assert.deepEqual(areas, ['"head control key"', '"head control key"', '"head head key" "control control control"', '"head head key" "control control control"'], 'one line at a desk; under touch, chosen or by the pointer, stacked');
});

const says = (of: (prelude: string) => boolean, prop: string): string | undefined => blocks.find((b) => of(b.prelude))?.decls.find((d) => d.prop === prop)?.value;

test('a panel’s title begins where the names of the rows under it do: the pad of its body and their inset, less what the head has', () => {
  assert.equal(says((one) => one.startsWith('.pu-panel__head:has('), 'margin-inline-start'), 'calc(var(--pu-panel-pad) + var(--pu-row-inset) - 12px)');
  // Those in a section stand farther in, by what it keeps at its sides.
  assert.equal(says((one) => /^\.pu-panel__head:has\(.*> \.pu-section\)/.test(one), 'margin-inline-start'), 'calc(var(--pu-panel-pad) + 8px + var(--pu-row-inset) - 12px)');
  assert.equal(says((one) => one === '.pu-section', 'padding'), '4px 8px');
  assert.match(says((one) => one === '.pu-panel__head', 'padding-inline') ?? '', /^12px /);
  assert.equal(says((one) => one === '.pu-panel__body', 'padding'), 'var(--pu-panel-pad)');
});

test('a timeline folded on the rail of a dock is one line, under a finger too', () => {
  assert.equal(says((one) => one === '.pu-dock__rail-body .pu-timeline__head', 'grid-template-areas'), '"lead play tail"');
  assert.equal(says((one) => one === '.pu-dock__rail-body .pu-timeline__tools', 'display'), 'none');
});

test('ValueRow: with a caption under its control the name and the key stand on the control’s own line', () => {
  const blocks = sheets.find((s) => s.file === 'components/value-row.css')!.blocks;
  const rule = blocks.find((b) => b.prelude.includes('[data-pu-caption]'))!;
  assert.match(rule.prelude, /^\.pu-value-row:not\(\[data-stacked\]\) > \.pu-value-row__grid:has\(/, 'a stacked row has given the control a line already');
  assert.match(rule.prelude, /\.pu-field__hint:not\(\[hidden\]\)/, 'a sentence that is only read aloud is no caption');
  const of = (part: string) => new Map(blocks.find((b) => b.prelude === part && b.path.at(-2) === rule.prelude)!.decls.map((d) => [d.prop, d.value]));
  assert.equal(rule.decls.find((d) => d.prop === 'align-items')?.value, 'var(--pu-row-caption)');
  // The first line is as tall as the control, and the name and the key stand in the middle of it.
  assert.deepEqual([of('& > .pu-value-row__head').get('min-height'), of('& > .pu-value-row__head').get('align-content')], ['var(--pu-value-height)', 'center']);
  assert.equal(of('& > .pu-value-row__key').get('margin-block-start'), 'calc((var(--pu-value-height) - var(--pu-row-key)) / 2)');
  const scopes = readFileSync(STYLES_DIR + 'scopes.css', 'utf8');
  const values = (name: string) => [...scopes.matchAll(new RegExp(`${name}: ([^;]+);`, 'g'))].map((m) => m[1]);
  assert.deepEqual(values('--pu-row-caption'), ['start', 'start', 'center', 'center'], 'at a desk; stacked under a finger, as ever');
  // Under a finger the first line is the key slot’s: as tall as the least height above, which then moves nothing.
  assert.deepEqual(values('--pu-value-height').slice(2), values('--pu-row-key').slice(2));
});

test('Keyframe: three shapes, hover, pressed and disabled in one box', () => {
  has(/\.pu-keyframe\[data-state="here"\] \.pu-keyframe__shape/, 'here, filled');
  has(/\.pu-keyframe__dot/, 'some, the dot');
  has(/\.pu-keyframe:not\(:disabled\):hover/, 'hover');
  has(/\.pu-keyframe:not\(:disabled\):active/, 'pressed');
  has(/\.pu-keyframe:disabled/, 'disabled');
  const text = readFileSync(STYLES_DIR + 'components/keyframe.css', 'utf8');
  for (const p of ['width: var(--pu-row-key)', 'height: var(--pu-row-key)']) assert.ok(text.includes(p), p);
});

test('every pu- class a component draws has a rule, and every rule’s class is drawn by a component', () => {
  const sources = readdirSync(REACT_DIR).filter((f) => f.endsWith('.ts') && !f.endsWith('.spec.ts') && !f.includes('.test'));
  const drawn = new Set<string>();
  // Every class named where a part sets className, in a string, a template or a choice between them.
  for (const f of sources)
    for (const line of readFileSync(new URL(f, REACT_DIR), 'utf8').matchAll(/className: ([^\n]+)/g))
      for (const m of (line[1] ?? '').matchAll(/(?<![\w-])(pu-[a-z0-9_-]+)/g)) drawn.add(m[1] ?? '');
  const styled = new Set(allSelectors.flatMap((s) => [...s.matchAll(/\.(pu-[a-z0-9_-]+)/g)].map((m) => m[1] ?? '')));
  assert.deepEqual([...drawn].filter((c) => !styled.has(c)).sort(), []);
  assert.deepEqual([...styled].filter((c) => !drawn.has(c)).sort(), []);
});

test('a circle is a true circle and nothing draws a line along one edge of a rounded shape', () => {
  for (const s of sheets)
    for (const b of s.blocks)
      for (const d of b.decls) {
        assert.ok(!/^border-(left|right|top|bottom)$/.test(d.prop), `${s.file}: ${b.prelude} draws ${d.prop}`);
        if (d.prop === 'box-shadow') assert.ok(!/inset\s+-?\d+px\s+0\s+0\s+0|inset\s+0\s+-?\d+px\s+0\s+0/.test(d.value) || /inset 0 0 0/.test(d.value), `${b.prelude}: a shadow along one edge`);
      }
});

test('no key hints under a finger: a menu line’s keys show only at a desk', () => {
  assert.equal(decl('.pu-menu__keys', 'display'), 'var(--pu-desk-only)');
  for (const scope of ['touch', 'coarse'] as const) {
    const map = props(blockOf(sheets, PRELUDE[scope], scope === 'coarse' ? ['@media (pointer: coarse)'] : []));
    assert.equal(map.get('--pu-desk-only'), 'none', scope);
  }
  assert.equal(props(blockOf(sheets, PRELUDE.compact)).get('--pu-desk-only'), 'block');
});

test('a contrast theme: menus, popovers and tooltips keep an edge, the line in hand and a button’s state their system colours', () => {
  const forced = blocks.filter((b) => b.path.includes('@media (forced-colors: active)'));
  const at = (selector: string) => forced.filter((b) => selectors(b.prelude).includes(selector));
  for (const s of ['.pu-menu', '.pu-popover', '.pu-tooltip']) assert.ok(at(s).some((b) => b.decls.some((d) => d.prop === 'border' && /CanvasText/.test(d.value))), s);
  assert.ok(at('.pu-menu__line[data-active]').some((b) => b.decls.some((d) => d.prop === 'outline' && /Highlight/.test(d.value))), 'the line in hand');
  for (const s of ['.pu-button', '.pu-iconbutton']) assert.ok(at(s).some((b) => b.decls.some((d) => d.prop === 'border' && /ButtonText/.test(d.value))), s);
  assert.ok(at('.pu-iconbutton[data-pressed]').some((b) => b.decls.some((d) => d.prop === 'background' && d.value === 'Highlight')), 'a toggle that is on');
  // Every on look, whatever its tone, is Highlight: the forced rule is as specific as the tones' own, and later.
  const toned = forced.find((b) => selectors(b.prelude).includes('.pu-iconbutton[data-pressed][data-tone]'));
  assert.ok(toned?.decls.some((d) => d.prop === 'background' && d.value === 'Highlight'), 'the key and chosen tones too');
  for (const tone of ['chosen', 'key']) {
    const own = blocks.find((b) => b.file === 'components/button.css' && !b.path.includes('@media (forced-colors: active)') && b.path.join(' ').includes(`[data-tone="${tone}"][data-pressed]`) && b.decls.some((d) => d.prop === 'background'));
    assert.ok(own && blocks.indexOf(own) < blocks.indexOf(toned!), `${tone}: the forced rule comes after the tone's own`);
  }
});

test('a contrast theme: a button that is on is Highlight under HighlightText, and no tone’s own fill outranks that', () => {
  const forced = blocks.filter((b) => b.path.includes('@media (forced-colors: active)'));
  for (const s of ['.pu-button[data-pressed]', '.pu-iconbutton[data-pressed]']) {
    const on = forced.find((b) => selectors(b.prelude).includes(s));
    assert.ok(on?.decls.some((d) => d.prop === 'background' && d.value === 'Highlight'), `${s}: Highlight`);
    assert.ok(on?.decls.some((d) => d.prop === 'color' && d.value === 'HighlightText'), `${s}: HighlightText`);
  }
  // A plain button's tones colour it by one attribute at most where it is on: the forced rule (two, and later) wins.
  for (const b of blocks.filter((x) => x.file === 'components/button.css' && !forced.includes(x))) {
    const where = b.path.filter((p) => !p.startsWith('@')).join(' ');
    if (!where.startsWith('.pu-button') || !b.decls.some((d) => d.prop === 'background' || d.prop === 'color')) continue;
    if (/:not\([^)]*data-pressed/.test(where) || /:hover|:active|:focus/.test(where)) continue;
    assert.ok((where.match(/\[[^\]]+\]/g) ?? []).length <= 1, `${where} would outrank the contrast theme's look of a button that is on`);
  }
});

test('a popover held to its room scrolls its body and keeps its head, with a ring’s room round its controls', () => {
  assert.equal(decl('.pu-popover', 'overflow'), 'hidden');
  assert.equal(decl('.pu-popover', 'flex-direction'), 'column');
  assert.equal(decl('.pu-popover__head', 'flex'), 'none');
  assert.equal(decl('.pu-popover__body', 'overflow-y'), 'auto');
  assert.equal(decl('.pu-popover__body', 'min-height'), '0');
  assert.equal(decl('.pu-popover__body', 'padding'), 'var(--pu-focus-width)');
});

test('a chip of the library’s groups is wider than tall: its corner is the control’s beside it, never a share of its box', () => {
  const chip = blocks.filter((b) => b.file === 'components/ease-library.css' && selectors(b.prelude).includes('.pu-easelibrary__chip'));
  const last = (prop: string): string | undefined => chip.flatMap((b) => b.decls).findLast((d) => d.prop === prop)?.value;
  assert.deepEqual([last('border-radius'), last('corner-shape')], [decl('.pu-easelibrary__keep', 'border-radius'), decl('.pu-easelibrary__keep', 'corner-shape')]);
  assert.equal(last('border-radius'), 'var(--pu-radius-control)');
});

test('the easing parts: a sheet of tiles is no scroller of its own, numbers read left to right, the switch a finger’s target', () => {
  const sheetBody = blocks.find((b) => b.prelude === '.pu-easelibrary[data-layout="sheet"] .pu-easelibrary__body');
  assert.ok(sheetBody?.decls.some((d) => d.prop === 'overflow' && d.value === 'visible'), 'the sheet scrolls, not the library’s body');
  for (const s of ['.pu-bezierpad__numbers', '.pu-curves__numbers', '.pu-curves__speeds', '.pu-easerow__numbers', '.pu-easelibrary__numbers'])
    assert.equal(decl(s, 'direction'), 'ltr', s);
  assert.match(decl('.pu-curves__mode', 'height') ?? '', /var\(--pu-target\)/);
  assert.equal(decl('.pu-easelibrary[data-layout="strip"] .pu-easelibrary__all', 'height'), decl('.pu-easelibrary__pick', 'height'), 'a strip’s last button is as tall as its picks');
  assert.equal(decl('.pu-sheet .pu-easelibrary[data-layout="dock"]', 'width'), '100%', 'a strip’s library is as wide as its sheet');
  assert.equal(decl('.pu-popover [data-pu-library-of] > .pu-easelibrary[data-layout="dock"]', 'height'), 'min(400px, 45vh)', 'and in a popover it has a height, for its list to scroll in');
  assert.match(decl('.pu-curves__mode', 'min-width') ?? '', /var\(--pu-target\)/);
  assert.equal(decl('.pu-bezierpad__numbers', 'min-height'), 'var(--pu-value-height)', 'the numbers keep their room');
});

test('an easing’s row stands in line with the rows of values beside it, and its numbers are there whole or not at all', () => {
  assert.equal(decl('.pu-easerow__label', 'padding-inline-start'), decl('.pu-value-row__grid', 'padding-inline'), 'the names');
  assert.equal(decl('.pu-value-row__grid', 'column-gap'), 'var(--pu-row-gap)');
  assert.equal(decl('.pu-easerow', 'column-gap'), '8px');
  assert.equal(decl('.pu-easerow__label', 'width'), 'calc(var(--pu-row-inset) + var(--pu-row-name) + var(--pu-row-gap) - 8px)', 'the controls');
  assert.deepEqual(['display', 'flex-wrap', 'height', 'overflow', 'text-overflow'].map((prop) => decl('.pu-easerow__numbers', prop)), ['flex', 'wrap', '1.2em', 'hidden', undefined]);
});

test('a key’s popover is of one width at a desk, and as wide as its sheet under a finger; its rows stand on its title’s edge and end on its own', () => {
  assert.equal(decl('.pu-keypopover', 'width'), 'min(var(--pu-keypopover-width), calc(100vw - 32px))');
  assert.equal(decl('.pu-sheet .pu-keypopover', 'width'), '100%');
  for (const card of ['.pu-keypopover', '.pu-markerpopover', '.pu-transitions__card']) {
    assert.equal(decl(card, '--pu-row-inset'), '0px', card);
    assert.equal(decl(card, '--pu-row-key'), '0px', `${card}: its rows have no diamond, and keep no room for one`);
  }
  assert.equal(decl('.pu-value-row__control', 'margin-inline-end'), 'calc(min(var(--pu-row-gap), var(--pu-row-key)) - var(--pu-row-gap))', 'nor for the gap before it');
});

test('an easing’s row is one of a list of rows: as tall as a value’s, its picture inside it at every density', () => {
  assert.equal(decl('.pu-easerow', 'min-height'), decl('.pu-value-row__grid', 'min-height'));
  const px = (v: string | undefined): number => Number(/^(\d+)px$/.exec(v ?? '')?.[1]);
  const rows = sheets.find((s) => s.file === 'scopes.css')!.blocks.filter((b) => b.decls.some((d) => d.prop === '--pu-easerow-glyph-h'));
  assert.equal(rows.length, 4);
  for (const { path, decls } of rows) {
    const of = (prop: string): number => px(decls.find((d) => d.prop === prop)?.value);
    assert.ok(of('--pu-easerow-glyph-h') <= of('--pu-row'), path.join(' '));
  }
});

test('one key colour in the timeline: the name column’s Keyframe draws in the lanes’ key colour', () => {
  const blocks = sheets.find((s) => s.file === 'components/timeline.css')!.blocks;
  const own = blocks.find((b) => b.prelude === '.pu-timeline__name .pu-keyframe');
  assert.ok(own, 'a rule for the name column’s Keyframe');
  assert.ok(own.decls.some((d) => d.prop === '--pu-key-mark' && d.value === 'var(--pu-timeline-key-mark)'), 'its mark reads the lanes’ token');
  const mark = blocks.find((b) => b.prelude === '.pu-timeline__mark')!;
  assert.ok(mark.decls.some((d) => d.prop === 'background' && d.value === 'var(--pu-timeline-key-mark)'), 'and so do the lanes’ marks');
});

test('as narrow as a phone, what an application puts at the start of a timeline’s head has a line of its own where the tools need theirs', () => {
  const narrow = sheets.find((s) => s.file === 'components/timeline.css')!.blocks.filter((b) => b.path.includes('@container pu-timeline (width < 480px)'));
  const says = (of: string): [string, string][] => narrow.filter((b) => b.prelude === of).flatMap((b) => b.decls.map(({ prop, value }): [string, string] => [prop, value]));
  assert.deepEqual([says('.pu-timeline__start'), says('.pu-timeline__end')], [[['flex-wrap', 'wrap']], [['align-self', 'end']]], 'and the menu at the end stands in the line of the tools');
});

test('a sheet and its title take the keyboard only to hold it: neither draws a ring round itself', () => {
  const held = (of: string): string | undefined =>
    blocks.find((b) => b.file === 'components/sheet.css' && b.path.at(-1) === '&:focus-visible' && b.path.at(-2) === of)?.decls.find((d) => d.prop === 'box-shadow')?.value;
  assert.equal(held('.pu-sheet'), 'var(--pu-shadow-sheet)');
  assert.equal(held('.pu-sheet__title'), 'none');
});

test('a sheet’s grabber is pressed over a finger’s 44 px where a head is under it, and never over Back or Done; the FoldStrip’s knob has a shadow for each theme', () => {
  const rooms = blocks.filter((b) => b.file === 'components/sheet.css' && b.prelude.endsWith('::after'));
  assert.equal(rooms[0]?.decls.find((d) => d.prop === 'height')?.value, '44px');
  const drawn = rooms.filter((b) => b.decls.some((d) => d.prop === 'content'));
  assert.deepEqual(drawn.map((b) => b.decls.find((d) => d.prop === 'display')?.value), ['var(--pu-touch-only)'], 'and a mouse has the strip alone');
  assert.equal(decl('.pu-sheet__grab', 'width'), '96px', 'beside it the strip is dragged, and a tap there is no tap on it');
  assert.ok(Number(decl('.pu-sheet__done', 'z-index')) > Number(decl('.pu-sheet__grab', 'z-index')));
  const [dark, light] = THEMES.map((theme) => context(sheets, theme, 'touch').get('--pu-foldstrip-knob-shadow'));
  assert.ok(dark && light && dark !== light);
});

test('the spans of a FoldStrip are seen on every ground of both themes, and are a step stronger under the pointer', () => {
  for (const theme of THEMES) {
    const map = context(sheets, theme, 'touch');
    for (const name of GROUNDS) {
      const ground = colourOf(map, name);
      const [rest, under] = ['--pu-foldstrip-span', '--pu-foldstrip-span-hover'].map((token) => contrast(over(parseColour(resolve(map, `var(${token})`)), ground), ground)) as [number, number];
      assert.ok(rest >= 1.4 && under > rest * 1.08, `${theme}, ${name}: ${rest.toFixed(2)}, ${under.toFixed(2)}`);
    }
  }
});

test('a line that would delete and cannot now is in the disabled ink, as every line that is off: in a menu, its sheet and the palette', () => {
  const within = (line: string): Block[] => blocks.filter((b) => b.path.includes(line));
  for (const line of ['.pu-menu__line', '.pu-sheetmenu__line']) {
    const red = within(line).filter((b) => b.decls.some((d) => d.prop === 'color' && d.value === 'var(--pu-danger)'));
    assert.equal(red.length, 2, `${line}: its words and its icon`);
    for (const b of red) assert.ok(b.path.includes('&[data-danger]:not([aria-disabled])'), b.path.join(' > '));
  }
  // As many classes in each, so the later wins.
  const row = within('.pu-command__row').map((b) => b.prelude);
  const [red, off] = [row.findIndex((p) => p.startsWith('&[data-danger]')), row.findIndex((p) => p.startsWith('&[aria-disabled]'))];
  assert.ok(red >= 0 && off > red);
});

test('a name whose line is as low as its letters is cut at its end alone, so that what hangs under the line (g, p, y) is whole', () => {
  for (const s of ['.pu-librarybrowser__label', '.pu-lights__word', '.pu-scenes__name', '.pu-fontpicker__own']) {
    assert.deepEqual([decl(s, 'overflow'), decl(s, 'overflow-x'), decl(s, 'text-overflow')], [undefined, 'clip', 'ellipsis'], s);
    // What is clipped and not hidden asks for the room of all its words, unless it is told that it may be less.
    assert.ok(decl(s, 'min-width') === '0' || decl(s, 'max-width') === '100%', s);
  }
});
