// The look of TransitionLane, read from its stylesheet: its measures in each scope; a chip and its edge that are each
// still pressed where the other ends; chosen and the keys said by even rings; the strip's own presses between the chips;
// words and marks that are seen on their ground; and a contrast theme.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contrast, over } from '../../scripts/styles/colour.ts';
import { PRELUDE, SCOPES, THEMES, blockOf, colourOf, context } from '../../scripts/styles/contrast.ts';
import { loadSheets, props, selectors } from '../../scripts/styles/css.ts';

const sheets = loadSheets();
const blocks = ['components/transitions.css', 'components/scenes.css'].flatMap((file) => sheets.find((s) => s.file === file)!.blocks);
const FORCED = '@media (forced-colors: active)';
/** The last value a property has in the rules of one selector, outside any at-rule but `under`. */
const decl = (selector: string, prop: string, under = ''): string | undefined =>
  blocks
    .filter((b) => b.path.filter((p) => /^@(media|container)/.test(p)).join() === under && selectors(b.prelude).includes(selector))
    .flatMap((b) => b.decls)
    .findLast((d) => d.prop === prop)?.value;

const CUT = '.pu-transitions__cut';
const CHIP = '.pu-transitions__chip';
const EDGE = '.pu-transitions__edge';
const px = (value: string | undefined): number => Number(/^(\d+)px$/.exec(value ?? '')![1]);

test('every scope sets the measures: chips of 22, 28 and 44 px, never narrower than 24, 28 and 72; an edge of 20, 24 and 28', () => {
  const names = ['chip', 'least', 'plain', 'radius', 'edge', 'room'].map((name) => `--pu-transition-${name}`);
  for (const [scope, want] of Object.entries({ compact: [22, 24, 20, 6, 20, 48], comfortable: [28, 28, 26, 8, 24, 56], touch: [44, 72, 44, 12, 28, 116] })) {
    const map = props(blockOf(sheets, PRELUDE[scope as keyof typeof PRELUDE]));
    assert.deepEqual(names.map((name) => px(map.get(name))), want, scope);
    const [chip, least, plain, , , room] = want as [number, number, number, number, number, number];
    // Two chips never meet: a scene of the least room has the half of a plain cut's chip at one end and a whole chip at the other.
    assert.ok(room >= least + plain / 2, `${scope}: a scene of ${room} px has room for a chip and half a plain cut's`);
    if (scope === 'touch') assert.ok(chip >= 44 && plain >= 44, 'a finger’s target');
  }
  assert.equal(decl(CUT, 'min-width'), 'var(--pu-transition-least)');
  assert.equal(decl(CUT, 'height'), 'var(--pu-transition-chip)');
  assert.equal(decl(`${CUT}[data-plain]`, 'width'), 'var(--pu-transition-plain)');
});

test('the edge’s target lies before the chip but for 6 px, and is as tall: the narrowest chip is still pressed on 18 px of it', () => {
  assert.equal(decl(EDGE, 'left'), 'calc(6px - var(--pu-transition-edge))');
  assert.deepEqual([decl(EDGE, 'top'), decl(EDGE, 'bottom'), decl(EDGE, 'width')], ['0', '0', 'var(--pu-transition-edge)']);
  // Its grip is 3 px before the chip, at a desk 3 px wide and under a finger 6, and is rung by the ground it stands on.
  assert.deepEqual([decl(`${EDGE}::before`, 'right'), decl(`${EDGE}::before`, 'width'), decl(`${EDGE}::after`, 'width')], ['9px', '3px', '6px']);
  assert.equal(decl(`${EDGE}::before`, 'box-shadow'), '0 0 0 1px var(--pu-ground-panel)');
  // A finger has one only on what it has chosen, where it is seen; a pointer sees it as it comes.
  assert.deepEqual([decl(EDGE, 'display'), decl(`${CUT}[data-chosen] > ${EDGE}`, 'display')], ['var(--pu-desk-only)', 'block']);
  assert.deepEqual([decl(`${EDGE}::before`, 'opacity'), decl(`${EDGE}::after`, 'opacity'), decl(`${EDGE}:focus-visible::before`, 'opacity')], ['0', '1', '1']);
});

test('a cut’s place ends on the cut, a plain one stands in its middle; what opens from a cut opens from its own line', () => {
  assert.deepEqual([decl(CUT, 'translate'), decl(`${CUT}[data-plain]`, 'translate'), decl(`${CUT}[data-seam]`, 'translate')], ['-100% 0', '-50% 0', '-50% 0']);
  assert.deepEqual([decl('.pu-transitions__mark', 'right'), decl(`${CUT}:is([data-plain], [data-seam]) > .pu-transitions__mark`, 'right')], ['-1px', 'calc(50% - 1px)']);
  assert.equal(decl(`${CUT}[data-seam] > ${CHIP}`, 'visibility'), 'hidden');
  assert.equal(decl(`${CUT}[data-seam]:is(:hover, :focus-within, [data-chosen], [data-dragging]) > ${CHIP}`, 'visibility'), 'visible');
});

test('the lane takes the presses on its chips and no others, which no page scrolls; it goes while scenes are carried', () => {
  assert.equal(decl('.pu-scenes__over', 'pointer-events'), 'none');
  assert.deepEqual([decl(CUT, 'pointer-events'), decl(CUT, 'touch-action')], ['auto', 'none']);
  for (const part of ['picture', 'plain', 'name', 'mark', 'beat']) assert.equal(decl(`.pu-transitions__${part}`, 'pointer-events'), 'none', part);
  assert.equal(decl('.pu-scenes__sheet[data-carrying] > .pu-scenes__over', 'visibility'), 'hidden');
});

test('chosen and the keys are said by even rings inside the chip, one ring at a time, with no line of its own on the cut', () => {
  assert.equal(decl(CHIP, 'box-shadow'), 'inset 0 0 0 1px var(--pu-line)');
  assert.equal(decl(`${CUT}[data-chosen] > ${CHIP}`, 'box-shadow'), 'inset 0 0 0 1.5px var(--pu-accent)');
  assert.equal(decl(`${CUT}:focus-visible > ${CHIP}`, 'box-shadow'), 'var(--pu-focus-ring)');
  assert.equal(decl(`${CUT}:focus-visible`, 'box-shadow'), 'none');
  // The accent's fill says chosen and nothing else has a hue: a chip at rest and one the pointer is on have none.
  assert.match(decl(`${CUT}[data-chosen] > ${CHIP}`, 'background-color')!, /--pu-accent\)/);
  for (const at of [CHIP, `${CUT}:hover > ${CHIP}`]) assert.ok(!/accent/.test(decl(at, 'background-color')!), at);
});

test('a chip gives under a press and no longer once it is in hand, which is then the pointer’s own', () => {
  assert.equal(decl(`${CUT}:not([data-dragging]) > ${CHIP}:active`, 'scale'), 'var(--pu-press-scale)');
  assert.deepEqual([decl(CHIP, 'cursor'), decl(`${CUT}[data-moves] > ${CHIP}`, 'cursor'), decl(`${CUT}[data-dragging="cut"]`, 'cursor'), decl(EDGE, 'cursor'), decl(`${CUT}[data-dragging="edge"]`, 'cursor')], [
    'var(--pu-cursor-arrow)',
    'var(--pu-cursor-grab)',
    'var(--pu-cursor-grabbing)',
    'var(--pu-cursor-resize-ew)',
    'var(--pu-cursor-resize-ew)',
  ]);
  // Its place and its width follow the hand: nothing of them is eased.
  assert.deepEqual([decl(CUT, 'transition'), decl('.pu-transitions__band', 'transition')], [undefined, undefined]);
  assert.ok(!/width|left|translate/.test(decl(CHIP, 'transition')!));
});

test('what is on a chip holds 4.5 to 1 as words and 3 to 1 as marks, at rest and chosen, in every scope of both themes', () => {
  for (const theme of THEMES)
    for (const scope of SCOPES) {
      const map = context(sheets, theme, scope);
      const chip = colourOf(map, '--pu-ground-raised');
      const share = parseFloat(map.get('--pu-accent-soft-share')!) / 100;
      const chosen = over({ ...colourOf(map, '--pu-accent'), a: share }, chip);
      for (const [ground, on] of [['at rest', chip], ['chosen', chosen]] as const) {
        const seen = (name: string): number => contrast(over(colourOf(map, name), on), on);
        assert.ok(seen('--pu-ink-1') >= 4.5, `its name ${ground}, ${theme}, ${scope}: ${seen('--pu-ink-1').toFixed(2)}`);
        assert.ok(seen('--pu-ink-3') >= 3, `a plain cut’s icon ${ground}, ${theme}, ${scope}: ${seen('--pu-ink-3').toFixed(2)}`);
      }
      const strip = colourOf(map, '--pu-ground-panel');
      for (const name of ['--pu-success', '--pu-warning']) assert.ok(contrast(over(colourOf(map, name), strip), strip) >= 3, `${name} on the strip’s ground, ${theme}, ${scope}`);
    }
});

test('a contrast theme: a chip, chosen and the keys each their own outline; the marks, the grip, the hatch and the beat in the system’s colours', () => {
  assert.deepEqual([decl(CHIP, 'outline', FORCED), decl(`${CUT}[data-chosen] > ${CHIP}`, 'outline', FORCED), decl(`${CUT}:focus-visible > ${CHIP}`, 'outline', FORCED)], ['1px solid ButtonText', '2px solid Highlight', '2px dashed Highlight']);
  assert.equal(decl(`${CUT}:focus-visible`, 'outline', FORCED), 'none');
  const mark = `${CUT}[data-seam] > .pu-transitions__mark::before`;
  for (const what of [mark, `${EDGE}::before`, `${EDGE}::after`, '.pu-transitions__beat']) assert.deepEqual([decl(what, 'background', FORCED), decl(what, 'forced-color-adjust', FORCED)], ['CanvasText', 'none'], what);
  assert.equal(decl(`${CUT}[data-seam][data-plain] > .pu-transitions__mark::before`, 'background', FORCED), 'GrayText');
  assert.match(decl('.pu-transitions__band', 'background', FORCED)!, /Highlight/);
  // On the beat and off it are two shapes where there are no two hues.
  assert.deepEqual([decl(`${CUT}[data-beat="off"] > .pu-transitions__beat`, 'background', FORCED), decl(`${CUT}[data-beat="off"] > .pu-transitions__beat`, 'box-shadow', FORCED)], ['Canvas', 'inset 0 0 0 1px CanvasText']);
});

test('the mark of a scene’s end stands over the chip on its cut, and the ⋯ beside it, so that each is pressed where it is seen', () => {
  const sheet = '.pu-scenes__sheet[data-cuts]';
  const grip = '.pu-scenes__grip';
  assert.equal(decl(`${grip}::before`, 'height'), '14px');
  // The chip begins at half the height less half its own: the mark ends 6 px before it.
  assert.equal(decl(`${sheet} ${grip}::before`, 'top'), 'max(2px, calc(50% - var(--pu-transition-chip) / 2 - 20px))');
  assert.equal(decl(grip, 'width'), 'min(8px, 25%)');
  assert.ok(px(decl(`${sheet} ${grip}[data-pu-grip="end"] ~ .pu-scenes__more`, 'right')) >= 8);
});
