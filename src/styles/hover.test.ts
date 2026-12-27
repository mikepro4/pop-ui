// What a sheet says of `:hover`, as it is built (scripts/styles/hover.mjs): it holds where a pointer hovers and nowhere else. A
// finger that has tapped a thing is said to hover over it until it taps something else, so a bare `:hover` left a button with a
// pointer's ground. The sheets are written as ever, and what is read here is what they become: no rule asks for a hover where
// nothing hovers, with a mouse all is as it was written, and under a finger a rule that also says something else says it as
// before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gateHover } from '../../scripts/styles/hover.mjs';
import { loadSheets, readSheet, selectors, type Block, type Sheet } from '../../scripts/styles/css.ts';

const MOUSE = '@media (any-hover: hover)';
const FINGER = '@media (any-hover: none)';
const HOVER = /:hover(?![\w-])/;
const NEVER = ':not(:root, *)';
/** A scrollbar's own part: no finger is ever on one. */
const BAR = /::-webkit-scrollbar/;
/** The package's sheets, and the pages' own, which are built by the same rule. */
const site = fileURLToPath(new URL('../../site/src/', import.meta.url));
const written: Sheet[] = [...loadSheets(), ...readdirSync(site).filter((one) => one.endsWith('.css')).map((one) => readSheet(`site/${one}`, readFileSync(site + one, 'utf8')))];
const built = written.map((sheet) => readSheet(sheet.file, gateHover(sheet.text)));
const at = (block: Block): string => `${block.file}: ${block.path.join(' > ')}`;
/** Written for a pointer that hovers by its own hand. */
const gated = (block: Block): boolean => block.path.some((one) => /^@media\b.*\bhover: hover\)/.test(one));
/** What one kind of pointer has of a sheet: all but what is held to the other, without the gates that the build put round it. */
const seenBy = (blocks: readonly Block[], own: string, other: string): Pick<Block, 'path' | 'decls'>[] =>
  blocks.filter((block) => !block.path.includes(other)).map(({ path, decls }) => ({ path: path.filter((one) => one !== own), decls }));

test('as a sheet is built no rule asks for a hover where nothing hovers', () => {
  assert.ok(written.flatMap((sheet) => sheet.blocks).filter((block) => HOVER.test(block.prelude)).length > 150, 'the sheets say :hover, or this reads nothing');
  const bare = built.flatMap((sheet) => sheet.blocks).filter((block) => block.path.some((one) => HOVER.test(one)) && !gated(block) && !BAR.test(block.prelude));
  assert.deepEqual(bare.map(at), []);
});

test('for a pointer that hovers every sheet is as it is written', () => {
  written.forEach((sheet, i) => assert.deepEqual(seenBy(built[i]!.blocks, MOUSE, FINGER), seenBy(sheet.blocks, MOUSE, FINGER), sheet.file));
});

test('where nothing hovers a rule is there in its place with what else it says, and is as heavy as it was', () => {
  written.forEach((sheet, i) => {
    const had = sheet.blocks.filter((block) => !gated(block));
    const has = seenBy(built[i]!.blocks.filter((block) => !gated(block)), FINGER, MOUSE);
    let next = 0;
    for (const { path, decls } of has) {
      assert.ok(!path.some((one) => HOVER.test(one) && !BAR.test(one)));
      const said = path.map((one) => one.replaceAll(NEVER, ':hover'));
      const from = had.findIndex((block, k) => k >= next && block.path.length === said.length && block.path.every((one, n) => selectors(said[n]!).every((member) => selectors(one).includes(member))) && JSON.stringify(block.decls) === JSON.stringify(decls));
      assert.ok(from >= 0, `${sheet.file}: ${path.join(' > ')} is written nowhere, or not in this place`);
      next = from + 1;
    }
    const more = had.filter((block) => block.path.every((one) => selectors(one).some((member) => !HOVER.test(member))));
    assert.ok(has.length >= more.length, `${sheet.file}: ${more.length} rules say something else, and ${has.length} are there`);
  });
});

test('what of a rule is left where nothing hovers', () => {
  const both = (rule: string, still: string) => `${MOUSE} { ${rule} }${still && ` ${FINGER} { ${still} }`}`;
  for (const [rule, still] of [
    // Said of a hover alone: nothing.
    ['.a:hover { color: red; }', ''],
    ['.a:hover > .b, .a .c:hover::before { color: red; }', ''],
    ['.a:is(:hover, .b:hover) { color: red; }', ''],
    // Beside something else: that.
    ['.a:hover, .a[data-open] { color: red; }', '.a[data-open] { color: red; }'],
    ['.a:is(:hover, [data-open]) > .b { color: red; }', `.a:is(${NEVER}, [data-open]) > .b { color: red; }`],
    ['.a:where(:focus-visible, :hover) { color: red; }', `.a:where(:focus-visible, ${NEVER}) { color: red; }`],
    // Said of what is not hovered over: always.
    ['.a:not(:hover) { color: red; }', `.a:not(${NEVER}) { color: red; }`],
    // Rules inside it weigh as much as the heaviest of its list, so all of that stays round them.
    [':where(.a), .c:hover { .b { color: red; } }', `:where(.a), .c${NEVER} { .b { color: red; } }`],
    ['.a:hover, .a[data-open] { & .b:hover { color: red; } }', `.a${NEVER}, .a[data-open] { & .b${NEVER} { color: red; } }`],
    ['.a:hover { .b { color: red; } }', ''],
    // Said of a hover in a selector alone, not in what stands in one, nor in the rule.
    ['.a:hover, .a[title=":hover, {"], .a\\:hover { content: ":hover"; animation-name:hover; /* :hover */ }', '.a[title=":hover, {"], .a\\:hover { content: ":hover"; animation-name:hover; /* :hover */ }'],
    ['.a:HOVER, .b { color: red; }', '.b { color: red; }'],
  ] as const) assert.equal(gateHover(rule), both(rule, still), rule);
  assert.equal(gateHover('.a { color: red; &:hover { color: blue; } }'), `.a { color: red; ${both('&:hover { color: blue; }', '')} }`, 'a rule inside another is held where it stands');
  for (const same of [
    '/* .a:hover { } */ .b { content: ".a:hover { }"; }',
    '.a:hover-x { color: red; }',
    '.a\\:hover, .a[title=":hover"] { color: red; }',
    '@media (hover: hover) { .a:hover { color: red; } }',
    '@media (hover: hover) and (pointer: fine) { .a { &:hover { color: red; } } }',
    '@media only screen and (any-hover:hover), print and (hover) { .a:hover { color: red; } }',
    '.a::-webkit-scrollbar-thumb:hover { background: red; }',
  ]) assert.equal(gateHover(same), same, 'left as it is');
  for (const media of ['not (hover: hover)', '(hover: hover), (pointer: fine)', '(hover: hover) or (pointer: fine)', '(hover: none)', '(width > 40em)'])
    assert.equal(gateHover(`@media ${media} { .a:hover { color: red; } }`), `@media ${media} { ${both('.a:hover { color: red; }', '')} }`, media);
});

test('a sheet is read to its end whatever stands in it: strings, addresses and comments, closed or not', () => {
  const rule = '.a:hover { color: red; }';
  const held = `${MOUSE} { ${rule} }`;
  // What begins in one of these ends with it, and the rule after it is one.
  for (const before of ['.b { content: "\\\\"; }', '.b { content: "\\""; }', ".b { content: '}\\'{'; }", '.b { background: url(data:text/plain;a,b/*x{>); }', '.b { background: url( "a)b{" ); }', '.b { background: URL(a\\)b{); }', '.b\\{ { color: red; }', '/* it\'s { */', '.b { content: "never closed\n; }'])
    assert.equal(gateHover(`${before} ${rule}`), `${before} ${held}`, before);
  // What is never closed goes on to the end, and is left as it is.
  for (const open of ['/* .a:hover {', '.b { background: url(a.png', '.b { content: "a', '.a:hover { color: red;', '.b:is(.a:hover', '.b { color: red; \\', '} }', '{', '"', "'", '\\']) assert.equal(gateHover(`${rule} ${open}`), `${held} ${open}`, open);
  const long = `.b { background: url("data:text/plain,${'A'.repeat(3_000_000)}"); }`;
  assert.equal(gateHover(long + rule), long + held);
});
