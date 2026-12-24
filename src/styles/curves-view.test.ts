// The look of CurvesView, read from its stylesheet and the Timeline's: it stands in the timeline's own columns, and what
// stays in view while the lanes scroll stands over the playhead's line. The rest of its look is CurveEditor's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRELUDE, blockOf } from '../../scripts/styles/contrast.ts';
import { loadSheets, props, selectors } from '../../scripts/styles/css.ts';

const sheets = loadSheets();
const of = (file: string) => sheets.find((s) => s.file === `components/${file}`)!.blocks;
const decl = (file: string, selector: string, prop: string): string | undefined =>
  of(file)
    .filter((b) => !b.path.some((p) => /^@(media|container)/.test(p)) && selectors(b.prelude).includes(selector))
    .flatMap((b) => b.decls)
    .findLast((d) => d.prop === prop)?.value;
const view = (selector: string, prop: string): string | undefined => decl('curves-view.css', selector, prop);
const timeline = (selector: string, prop: string): string | undefined => decl('timeline.css', selector, prop);

const IN = '.pu-curves[data-lanes]';
const STAYS = [`.pu-curves__side`, `${IN} .pu-curves__library`];

test('it has no panel of its own: the names’ column, what is docked and the lanes are the timeline’s', () => {
  assert.deepEqual([view(IN, 'background'), view(IN, 'box-shadow'), view(IN, 'border-radius')], ['none', 'none', '0']);
  assert.equal(view(IN, 'grid-template-columns'), 'var(--pu-timeline-names) var(--pu-timeline-dock) minmax(0, 1fr)');
  // Its lengths in shares of a container are of the timeline's.
  assert.equal(view(IN, 'container-type'), 'normal');
  const fixed = props(blockOf(sheets, PRELUDE.raw));
  assert.deepEqual([fixed.get('--pu-timeline-dock'), fixed.get('--pu-curvesview-fold')], ['0px', '196px']);
  // The ruler and the playhead begin where the graph does.
  const start = 'calc(var(--pu-timeline-names) + var(--pu-timeline-dock))';
  assert.deepEqual([timeline('.pu-timeline__corner', 'width'), timeline('.pu-timeline__overlay', 'left'), timeline('.pu-timeline__over', 'margin-left')], [start, start, start]);
  assert.equal(timeline('.pu-timeline__ruler-lane', 'width'), 'calc(100% - var(--pu-timeline-names) - var(--pu-timeline-dock))');
  // So does the lane of the application's line under it, which keeps its height while the graph takes the rest.
  const foot = '.pu-timeline__foot > .pu-timeline__name';
  assert.deepEqual([timeline(foot, 'width'), timeline(foot, 'padding-right'), timeline('.pu-timeline__foot', 'flex')], [start, 'calc(var(--pu-space-1) + var(--pu-timeline-dock))', 'none']);
});

test('the column, the library, the foot and the words of an empty value stay in view while the lanes scroll, over the playhead’s line', () => {
  for (const what of STAYS) assert.deepEqual([view(what, 'position'), view(what, 'z-index'), view(what, 'background')], ['sticky', '3', 'var(--pu-ground-panel)'], what);
  assert.ok(Number(view(STAYS[0]!, 'z-index')) > Number(timeline('.pu-timeline__overlay', 'z-index')));
  assert.deepEqual([view(STAYS[0]!, 'left'), view(STAYS[1]!, 'left')], ['0', 'var(--pu-timeline-names)']);
  const beside = `${IN} :is(.pu-curves__empty, .pu-curves__foot)`;
  assert.deepEqual([view(beside, 'position'), view(beside, 'left'), view(beside, 'width')], ['sticky', 'calc(var(--pu-timeline-names) + var(--pu-timeline-dock))', 'calc(100cqi - var(--pu-timeline-names) - var(--pu-timeline-dock))']);
  assert.equal(view(`${IN} .pu-curves__foot`, 'z-index'), '3');
});

test('it is as tall as the room under the ruler and never scrolls up or down; in a timeline as tall as what it holds it is 240 px', () => {
  assert.deepEqual([timeline('.pu-timeline__sheet[data-parted]', 'height'), timeline('.pu-timeline__part', 'flex'), timeline('.pu-timeline__part', 'min-height')], ['100%', '1 1 240px', '0']);
  assert.deepEqual([view(IN, 'position'), view(IN, 'inset')], ['absolute', '0']);
  assert.equal(timeline('.pu-timeline__ruler-row', 'flex'), 'none');
  assert.deepEqual([view(`${IN} .pu-curves__list`, 'overflow-y'), view('.pu-curves__folded', 'overflow')], ['auto', 'hidden auto'], 'only its list does, and the line in the list’s place');
});

test('its parts are parted by hairlines drawn in the ground, never by a border; figures hold still as the moment moves', () => {
  for (const b of of('curves-view.css')) for (const d of b.decls) assert.ok(!/^border(-|$)(?!radius)/.test(d.prop), `${b.prelude}: ${d.prop}`);
  assert.equal(view('.pu-curves__side::after', 'width'), 'var(--pu-hairline)');
  assert.deepEqual([view('.pu-curves__value-now', 'font-variant-numeric'), view('.pu-curves__value-now', 'direction')], ['tabular-nums', 'ltr']);
});
