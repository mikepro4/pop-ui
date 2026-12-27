// What is said, its steps, its jobs and its choices: their four stylesheets read as text. Every scope's measures; words
// that can be selected in a list where nothing else can; long words that break; what shows late keeps its room; square
// rows ruled off by a border; an edge for every box in a contrast theme; and no rule that would make a browser style a
// long talk whole again, which cost a frame of 19 ms with 400 turns.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheets, props, selectors, type Block } from '../../scripts/styles/css.ts';
import { PRELUDE, SCOPES, THEMES, blockOf, colourOf, context } from '../../scripts/styles/contrast.ts';
import { contrast, over, type Rgba } from '../../scripts/styles/colour.ts';

const sheets = loadSheets();
const FILES = ['talk', 'steps', 'job-rows', 'choice-turn'].map((f) => `components/${f}.css`);
const blocks = sheets.filter((s) => FILES.includes(s.file)).flatMap((s) => s.blocks);
const forced = '@media (forced-colors: active)';
const still = '@media (prefers-reduced-motion: reduce)';

/** A block's selectors whole: what stands above it written out where it says `&`. */
const whole = (b: Block): string[] => {
  const chain = b.path.filter((p) => !p.startsWith('@'));
  return chain.slice(1).reduce((all, p) => all.flatMap((a) => selectors(p).map((s) => (s.includes('&') ? s.replaceAll('&', a) : `${a} ${s}`))), selectors(chain[0] ?? ''));
};
/** What another sheet declares for a selector of its own. */
const blocksOf = (file: string, where: string): Map<string, string> => new Map(sheets.filter((s) => s.file === `components/${file}.css`).flatMap((s) => s.blocks).filter((b) => b.prelude === where).flatMap((b) => b.decls.map((d) => [d.prop, d.value] as const)));
const at = (where: string, under?: string): Block[] => blocks.filter((b) => whole(b).includes(where) && (under ? b.path.includes(under) : !b.path.some((p) => p.startsWith('@media'))));
const decl = (where: string, prop: string, under?: string): string | undefined => at(where, under).flatMap((b) => b.decls).findLast((d) => d.prop === prop)?.value;

/** A selector's compounds, each with what joins it to the one before: brackets are left whole. */
const parts = (selector: string): { compound: string; joined: string }[] => {
  const out: { compound: string; joined: string }[] = [];
  let depth = 0;
  let word = '';
  let joined = '';
  const push = (): void => {
    if (word) out.push({ compound: word, joined });
    word = '';
  };
  for (const c of selector) {
    if (c === '(' || c === '[') depth += 1;
    if (c === ')' || c === ']') depth -= 1;
    if (depth || !/[\s>+~]/.test(c)) word += c;
    else {
      if (word) {
        push();
        joined = ' ';
      }
      if (c.trim()) joined = c;
    }
  }
  push();
  return out;
};

/** Whether a compound says which elements it means: by a class, an id, an attribute or a type. A list does where each of
 *  its own does. What it is not says nothing. */
const names = (compound: string): boolean => {
  const list = /:(?:is|where)\((.*)\)/.exec(compound)?.[1];
  let bare = compound;
  for (let was = ''; was !== bare; ) [was, bare] = [bare, bare.replace(/\([^()]*\)/g, '')];
  if (/[.#[]|^[a-z]/i.test(bare.replace(/::?[\w-]+/g, ''))) return true;
  return list !== undefined && selectors(list).every((s) => names(parts(s).at(-1)?.compound ?? ''));
};

test('every scope sets the measures: words of 12.5, 14 and 15 px, a change of 26, 32 and 44, a reply of 30, 36 and 44, a job of 40, 48 and 56', () => {
  const measures = ['--pu-talk-type', '--pu-talk-change', '--pu-talk-reply', '--pu-jobs-row', '--pu-talk-back', '--pu-talk-acts', '--pu-talk-back-place', '--pu-talk-back-press'];
  const want = {
    compact: ['12.5px', '26px', '30px', '40px', '24px', '0', 'absolute', 'none'],
    comfortable: ['14px', '32px', '36px', '48px', '24px', '0', 'absolute', 'none'],
    touch: ['15px', '44px', '44px', '56px', '44px', '1', 'static', 'auto'],
  } as const;
  for (const scope of SCOPES) {
    const map = props(blockOf(sheets, PRELUDE[scope]));
    assert.deepEqual(measures.map((n) => map.get(n)), [...want[scope]], scope);
  }
  // And what needs them reads them.
  assert.equal(decl('.pu-talk__change', 'block-size'), 'var(--pu-talk-change)');
  assert.equal(decl('.pu-talk__reply', 'min-block-size'), 'var(--pu-talk-reply)');
  assert.equal(decl('.pu-jobs__row', 'min-block-size'), 'var(--pu-jobs-row)');
});

test('what a person reads can be selected, whoever wrote it, and nothing else in the list: a press held on a line selects none', () => {
  assert.deepEqual([decl('.pu-talk__log', 'user-select'), decl('.pu-talk__log', '-webkit-user-select'), decl('.pu-talk__log', '-webkit-touch-callout')], ['none', 'none', 'none']);
  assert.equal(decl('.pu-jobs__row', 'user-select'), 'none');
  for (const words of ['.pu-talk__text', '.pu-talk__said', '.pu-talk__reason', '.pu-choice__text', '.pu-choice__note', '.pu-jobs__why'])
    assert.deepEqual([decl(words, 'user-select'), decl(words, '-webkit-user-select')], ['text', 'text'], words);
});

test('a word with no end breaks and never makes the talk wider; a consumer’s line of code scrolls by itself; the list never sideways', () => {
  for (const words of ['.pu-talk__text', '.pu-talk__said', '.pu-talk__reason', '.pu-talk__words', '.pu-talk__meta', '.pu-steps__title', '.pu-steps__label', '.pu-jobs__line', '.pu-jobs__why', '.pu-choice__text', '.pu-choice__note', '.pu-choice__name'])
    assert.equal(decl(words, 'overflow-wrap'), 'anywhere', words);
  assert.deepEqual([decl('.pu-talk__text pre', 'overflow-x'), decl('.pu-talk__text pre', 'max-inline-size')], ['auto', '100%']);
  assert.equal(decl('.pu-talk__log', 'overflow'), 'hidden auto');
  // A value of a few letters is never parted, one with no end is.
  assert.deepEqual([decl('.pu-talk__value', 'white-space'), decl('.pu-talk__value[data-long]', 'white-space')], ['pre', 'pre-wrap']);
});

test('no word that stands moves for one that comes: a line is broken once, and what shows where the next will be is out of the flow', () => {
  for (const words of ['.pu-talk__text', '.pu-talk__said']) assert.equal(decl(words, 'text-wrap'), 'wrap', `${words}: balanced lines are broken anew by every word`);
  const dot = '.pu-talk__turn[data-state="arriving"] > .pu-talk__text > :last-child:not(ul, ol)::after';
  assert.equal(decl(dot, 'position'), 'absolute');
  assert.match(decl(dot, 'animation') ?? '', /var\(--pu-duration-pulse\).*infinite alternate$/, 'by the token that is 0 where less motion is asked for');
  // The well under a value adds nothing to its line.
  assert.equal(decl('.pu-talk__value', 'line-height'), '1');
});

test('a long answer is held at whole lines, before it is known to be long as after: it never stands open and then shuts', () => {
  const held = at('.pu-talk__text:is([data-fold="held"], [data-fold="folded"])');
  assert.equal(held.length, 1);
  assert.deepEqual(held[0]!.decls.map((d) => [d.prop, d.value]), [['max-block-size', 'calc(var(--pu-talk-lines) * 1lh)'], ['overflow', 'hidden']]);
  assert.match(decl('.pu-talk__text[data-fold="folded"]', 'mask-image') ?? '', /^linear-gradient\(#000 calc\(100% - 3em\), transparent\)$/);
  assert.equal(props(blockOf(sheets, PRELUDE.raw)).get('--pu-talk-lines'), '12');
});

test('what shows under the pointer or the keyboard keeps its room: an answer’s foot by its ink alone, Back to here out of the flow', () => {
  assert.equal(decl('.pu-talk__foot', 'opacity'), 'var(--pu-talk-acts)');
  assert.equal(decl('.pu-talk__turn:is([data-last], :hover, :focus-within) > .pu-talk__foot', 'opacity'), '1');
  assert.equal(decl('.pu-talk__foot:is([data-open], [data-stays])', 'opacity'), '1', 'steps that are open are never hidden, nor is what an answer without words did');
  // The room it keeps is the room to the next turn: no empty row between two.
  assert.equal(decl('.pu-talk__turn:not(:last-child) > .pu-talk__foot:not([data-open], [data-stays])', 'margin-block-end'), 'calc(var(--pu-talk-gap) * (var(--pu-talk-acts) - 1))');
  const back = '.pu-talk__back';
  assert.deepEqual([decl(back, 'opacity'), decl(back, 'position'), decl(back, 'pointer-events'), decl(`${back} > .pu-button`, 'pointer-events')], ['var(--pu-talk-acts)', 'var(--pu-talk-back-place)', 'none', 'var(--pu-talk-back-press)']);
  assert.equal(decl(`.pu-talk__turn:is(:hover, :focus-within) > ${back}`, 'opacity'), '1');
  assert.equal(decl(`.pu-talk__turn:is(:hover, :focus-within) > ${back} > .pu-button`, 'pointer-events'), 'auto', 'not seen, it takes no press');
  for (const b of blocks) if (b.file.endsWith('talk.css')) assert.ok(!b.decls.some((d) => d.prop === 'display' && d.value === 'none'), b.path.join(' '));
});

test('changes and jobs are ruled off: each is square, with a border on its top that the first goes without', () => {
  for (const [row, first] of [['.pu-talk__change', '.pu-talk__changes > li:first-child > .pu-talk__change'], ['.pu-jobs__row', '.pu-jobs__row:first-child']] as const) {
    assert.deepEqual([decl(row, 'border-radius'), decl(row, 'border-width'), decl(row, 'border-color')], ['0', 'var(--pu-hairline) 0 0', 'var(--pu-line)'], row);
    assert.equal(decl(first, 'border-width'), '0', first);
  }
  for (const group of ['.pu-jobs', '.pu-steps', '.pu-talk__end']) assert.deepEqual([decl(group, 'border-radius'), decl(group, 'background')], ['var(--pu-radius-xl)', 'var(--pu-well)'], group);
  assert.equal(decl('.pu-steps[data-over]', 'border-radius'), '0', 'a line that is over is no box');
});

test('two acts stand on one edge where they are one under the other: the quiet one’s words where the other’s box begins, or its box where it is seen', () => {
  const quiet = '.pu-talk__acts > .pu-button[data-tone="quiet"]';
  assert.equal(decl(quiet, 'margin-inline-start'), 'calc(-1 * var(--pu-button-pad))');
  // The gap has what the quiet one gives up: side by side they are as far from each other as any two.
  assert.equal(decl('.pu-talk__acts', 'gap'), 'max(6px, var(--pu-tool-gap)) calc(max(6px, var(--pu-tool-gap)) + var(--pu-button-pad))');
  assert.deepEqual([decl(quiet, 'margin-inline-start', forced), decl('.pu-talk__acts', 'column-gap', forced)], ['0', 'max(6px, var(--pu-tool-gap))']);
});

test('an act longer than its line takes a second one: it leaves neither its card nor a job’s own words without room, and no word of it is broken', () => {
  for (const act of ['.pu-talk__acts > .pu-button', '.pu-talk__undo > .pu-button', '.pu-jobs__act', '.pu-jobs__widths > .pu-button'])
    assert.deepEqual(['white-space', 'height', 'min-height'].map((p) => decl(act, p)), ['normal', 'auto', 'var(--pu-button-h)'], act);
  assert.equal(decl('.pu-talk__undo > .pu-button', 'max-inline-size'), '75%');
  assert.equal(decl('.pu-jobs', 'grid-template-columns'), 'max-content minmax(0, 1fr) fit-content(45%)');
  assert.deepEqual([decl('.pu-jobs__widths', 'min-inline-size'), decl('.pu-jobs__widths', 'grid-template-columns')], ['min-content', 'minmax(min-content, 1fr)']);
});

test('signs, words and buttons of the jobs stand in line; what keeps the last column wide has no height, and progress takes no room', () => {
  assert.equal(decl('.pu-jobs__row', 'grid-template-columns'), 'subgrid');
  assert.deepEqual(['block-size', 'visibility', 'overflow', 'grid-column'].map((p) => decl('.pu-jobs__widths', p)), ['0', 'hidden', 'hidden', '3']);
  assert.equal(decl('.pu-jobs__act', 'justify-self'), 'stretch');
  assert.equal(decl('.pu-jobs__progress', 'position'), 'absolute');
  // The words of a job are never pushed out by its act.
  assert.equal(decl('.pu-jobs__words', 'min-inline-size'), '0');
});

test('everything turns with the page’s direction: no side is named left or right', () => {
  for (const b of blocks)
    for (const d of b.decls) assert.ok(!/(^|-)(left|right)$/.test(d.prop) && !/^(left|right)$/.test(d.value), `${b.path.join(' ')}: ${d.prop}: ${d.value}`);
  assert.equal(decl('.pu-talk__said', 'border-end-end-radius'), 'var(--pu-talk-said-corner)', 'the small corner is at the end’s foot');
});

test('less motion: the rings stand still, and the words say how it is', () => {
  for (const part of ['.pu-steps', '.pu-jobs']) assert.equal(decl(`${part} .pu-spinner::before`, 'animation', still), 'none', part);
  assert.match(decl('.pu-choice__window', 'animation') ?? '', /^pu-open var\(--pu-duration-open\)/);
});

test('the list’s ring lies over what is said and takes no press; the pill’s ring over its shadow', () => {
  assert.equal(decl('.pu-talk__log:focus-visible', 'box-shadow'), 'none', 'under a picture that has come up to the edge it would not be seen');
  assert.equal(decl('.pu-talk__log:focus-visible + .pu-talk__ring', 'box-shadow'), 'var(--pu-focus-ring)');
  assert.deepEqual(['position', 'inset', 'z-index', 'pointer-events'].map((p) => decl('.pu-talk__ring', p)), ['absolute', '0', 'var(--pu-z-raised)', 'none']);
  assert.match(decl('.pu-talk__latest:focus-visible', 'box-shadow') ?? '', /^var\(--pu-focus-ring\),/);
  assert.equal(decl('.pu-talk', 'isolation'), 'isolate', 'what floats over the turns stays under a menu of the page');
});

test('Full screen: over the page and still, its room held to what it holds; under a finger a strip that goes sideways by itself', () => {
  assert.deepEqual(['position', 'overflow', 'overscroll-behavior'].map((p) => decl('.pu-choice__layer', p)), ['fixed', 'hidden', 'contain']);
  assert.match(decl('.pu-choice__layer', 'z-index') ?? '', /^calc\(var\(--pu-z-modal\) \+ var\(--pu-layer, 0\) \* 2 \+ 1\)$/);
  assert.deepEqual(['overflow', 'overscroll-behavior'].map((p) => decl('.pu-choice__window > .pu-choice__room', p)), ['auto', 'contain']);
  const strip = '.pu-choice__sheet .pu-restoptions[data-layout] > .pu-restoptions__list[data-count]';
  assert.deepEqual(['scroll-snap-type', 'overflow', 'overscroll-behavior-x', 'touch-action'].map((p) => decl(strip, p)), ['x mandatory', 'auto hidden', 'contain', 'pan-x pan-y']);
  // The next one is seen to be there, and none is lower than the room there is, nor narrower than a picture should be.
  assert.match(decl(strip, 'grid-auto-columns') ?? '', /^min\(100% - 40px, max\(var\(--pu-choice-least\), \(100cqh - /);
  assert.equal(decl('.pu-choice__sheet > .pu-sheet__body', 'container-type'), 'size');
  // Its words are whole.
  assert.equal(decl('.pu-choice__sheet > .pu-sheet__head > .pu-sheet__title', 'white-space'), 'normal');
});

test('the sentence, the note, the pictures and the names of a choice begin on one line, wherever they stand; and the last button’s word ends on one', () => {
  const option = blocksOf('rest-options', '.pu-restoptions__option');
  assert.deepEqual([option.get('padding'), option.get('gap')], ['2px', '6px'], 'what choice-fit.ts counts with');
  assert.equal(decl('.pu-choice .pu-restoptions__list', 'margin-inline'), '-2px');
  assert.equal(decl(':is(.pu-choice, .pu-choice__layer, .pu-choice__sheet) .pu-restoptions__text', 'padding-inline'), '0');
  const large = '.pu-choice__window .pu-restoptions[data-layout] > .pu-restoptions__list[data-count]';
  assert.deepEqual(
    [decl('.pu-choice__title', 'margin-inline-start'), decl(large, 'margin-inline'), decl(large, 'grid-template-columns'), decl(large, 'gap')],
    ['var(--pu-choice-from)', 'calc(var(--pu-choice-from) - 2px) -2px', 'repeat(var(--pu-choice-columns), calc(var(--pu-choice-picture) + 4px))', 'calc(var(--pu-choice-full-gap) - 4px)'],
  );
  assert.equal(decl('.pu-choice__window > .pu-choice__room', 'padding')?.split(' ')[1], decl('.pu-choice__head', 'padding')?.split(' ')[1]);
  const strip = '.pu-choice__sheet .pu-restoptions[data-layout] > .pu-restoptions__list[data-count]';
  assert.deepEqual([decl(strip, 'padding-inline'), decl('.pu-choice__sheet > .pu-sheet__head', 'padding-inline-start')], ['calc(var(--pu-edge) - 2px)', 'var(--pu-edge)']);

  // The buttons stand in one row that gives up its end margin as a whole, whichever of them is last.
  const acts = '.pu-choice .pu-restoptions__acts:has(.pu-choice__fullscreen:last-child, > .pu-button:last-child, > .pu-restoptions__extra > .pu-button[data-tone="quiet"]:last-child)';
  assert.deepEqual([decl(acts, 'margin-inline-end'), decl(acts, 'margin-inline-end', forced)], ['max(-12px, -1 * var(--pu-button-pad))', '0']);
  // Under a finger, in a column, the words before them have a line of their own in every state.
  assert.equal(decl('.pu-choice .pu-restoptions[data-touch][data-layout="lead"] :is(.pu-restoptions__hint, .pu-restoptions__kept)', 'flex-basis'), '100%');
});

test('an answer’s foot: what a button gives up before its picture is its own, so that a line of words begins with the text; the seconds stay whole', () => {
  assert.equal(decl('.pu-talk__foot', 'margin-inline'), undefined);
  assert.equal(decl('.pu-talk__foot > .pu-talk__copy', 'margin-inline-start'), 'calc((var(--pu-icon-md) - var(--pu-iconbutton)) / 2)');
  assert.deepEqual(['flex', 'white-space'].map((p) => decl('.pu-talk__took', p)), ['none', 'nowrap']);
  // In a contrast theme a quiet button has a box, and that stands on the text's edge.
  assert.deepEqual([decl('.pu-talk__more', 'margin-inline-start'), decl('.pu-talk__more', 'margin-inline-start', forced)], ['-8px', '0']);
});

test('a contrast theme: every box and button keeps an edge, the reply that was given is the system’s pair, progress is seen', () => {
  for (const box of ['.pu-talk__said', '.pu-talk__thing', '.pu-talk__end', '.pu-talk__value', '.pu-talk__latest', '.pu-steps:not([data-over])', '.pu-jobs', '.pu-choice__window']) assert.equal(decl(box, 'border', forced), '1px solid CanvasText', box);
  for (const button of ['.pu-talk__reply', '.pu-steps__fold']) assert.equal(decl(button, 'border', forced), '1px solid ButtonText', button);
  const given = 'div.pu-talk__reply[data-given]';
  assert.deepEqual([decl(given, 'background', forced), decl(given, 'color', forced), decl(given, 'forced-color-adjust', forced)], ['Highlight', 'HighlightText', 'none']);
  assert.equal(decl('div.pu-talk__reply', 'color', forced), 'GrayText');
  assert.equal(decl('.pu-jobs__row', 'border-color', forced), 'CanvasText');
  assert.deepEqual([decl('.pu-jobs__progress', 'outline', forced), decl('.pu-jobs__progress > span', 'background', forced)], ['1px solid CanvasText', 'Highlight']);
  // A ring drawn by a shadow is not drawn there.
  assert.equal(decl('.pu-talk__turn:focus-visible', 'outline', forced), '2px solid Highlight');
});

test('the inks hold on what they are drawn on: an answer’s words at 86% and the reason of a failure 4.5 : 1, a tick and a line of progress 3 : 1', () => {
  for (const theme of THEMES)
    for (const scope of SCOPES) {
      const map = context(sheets, theme, scope);
      const col = (name: string): Rgba => colourOf(map, name);
      const panel = col('--pu-ground-panel');
      const well = over(col('--pu-well'), panel);
      for (const [ink, ground, need] of [
        ['--pu-talk-answer-ink', panel, 4.5],
        ['--pu-ink-1', over(col('--pu-danger-soft'), panel), 4.5],
        ['--pu-success', well, 3],
        ['--pu-danger', well, 3],
        ['--pu-danger', over(col('--pu-danger-soft'), panel), 3],
        ['--pu-accent', well, 3],
      ] as const) {
        const ratio = contrast(over(col(ink), ground), ground);
        assert.ok(ratio >= need, `${theme} ${scope}: ${ink} ${ratio.toFixed(2)}`);
      }
    }
});

test('no rule of any part makes a browser style a long talk whole again: what stands beside something, or in what is hovered or focused, is always named', () => {
  let read = 0;
  for (const sheet of sheets.filter((s) => s.file.startsWith('components/')))
    for (const b of sheet.blocks)
      for (const selector of whole(b)) {
        if (selector.startsWith('@')) continue;
        const all = parts(selector);
        read += 1;
        all.forEach((part, i) => {
          // `* + *`: as anything comes beside anything, all that stands in the place it came to is styled again.
          if (/[+~]/.test(part.joined)) assert.ok(names(all[i - 1]!.compound), `${sheet.file}: ${selector}`);
          // `:hover *`: the same of all that stands in whatever the pointer or the focus comes to, the page itself too.
          if (all.slice(0, i).some((before) => /:(hover|active|focus)/.test(before.compound))) assert.ok(names(part.compound), `${sheet.file}: ${selector}`);
        });
      }
  assert.ok(read > 1000, `${read} selectors read`);
  // And what holds the turns never asks what is in it: that would be asked again at every word.
  for (const b of blocks) for (const selector of whole(b)) assert.ok(!/\.pu-talk(__log|__turns)?(?![\w-])[^\s>+~]*:has\(/.test(selector), selector);
});

test('the reader of selectors it is held by: what a compound names, and what is told from what', () => {
  assert.deepEqual(parts('.a:is(:hover, .b > .c) > * + .d[x="+ >"] ~ li').map((p) => `${p.joined}|${p.compound}`), ['|.a:is(:hover, .b > .c)', '>|*', '+|.d[x="+ >"]', '~|li']);
  assert.deepEqual(['*', ':first-child', ':not(.a)', ':is(.a, .b > *)', '::before'].map(names), [false, false, false, false, false]);
  assert.deepEqual(['.a', 'li', '[x]', ':is(.a, .b > .c)', '.a:not(.b)', 'span::before'].map(names), [true, true, true, true, true, true]);
});
