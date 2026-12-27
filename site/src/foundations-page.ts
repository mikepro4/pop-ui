// The pages of the foundations, drawn from foundations.ts. What a row shows is made of the variable itself (a swatch is
// painted with it, a lane is timed by it), so that what is seen is the code at work, and the words beside it are read from
// the same sheet.
import { createElement as h, Fragment, type CSSProperties, type ReactElement, type ReactNode } from 'react';
import { Button } from '../../src/react/button.ts';
import { ICON_PATHS, iconMarkup, ShapeGlyph, type IconName, type ShapeGlyphId } from '../../src/icons/index.ts';
import type { Foundation, FoundationBlock, FoundationSection, How, PartTokens, ShownBlock, TokenBlock, TokenRow } from './foundations.ts';
import { byPress, copies, drawBlock, Find, Shell, Jump, prose } from './part-page.ts';
import { Samples } from './samples.ts';
import { PACKAGE } from './sections.ts';

const styled = (style: Record<string, string | number>): { style: CSSProperties } => ({ style: style as CSSProperties });
const held = (name: string): string => `var(${name})`;
const short = (name: string): string => name.slice('--pu-'.length);

/** What an attribute of a cell sets for what is in it. */
const scopeOf = (head: string): Record<string, string> => (/^(?:Dark|Light)$/.test(head) ? { 'data-theme': head.toLowerCase() } : /^(?:Compact|Comfortable|Touch)$/.test(head) ? { 'data-density': head.toLowerCase() } : {});

const isDepth = (name: string): boolean => /shadow|focus-ring/.test(name);
const swatch = (name: string): ReactElement => h('i', { className: 'doc-swatch', ...styled(isDepth(name) ? { boxShadow: held(name) } : { background: held(name) }) });

/** A curve as the browser reads it: time along, distance up. */
function curve(text: string): ReactElement {
  const [x1 = 0, y1 = 0, x2 = 1, y2 = 1] = (text.match(/-?[\d.]+/g) ?? []).map(Number);
  const at = (x: number, y: number): string => `${x * 160} ${100 - y * 100}`;
  return h('svg', { className: 'doc-curve', viewBox: '-4 -4 168 108', 'aria-hidden': true },
    h('path', { className: 'doc-curve__arms', d: `M${at(0, 0)}L${at(x1, y1)}M${at(1, 1)}L${at(x2, y2)}` }),
    h('path', { className: 'doc-curve__line', d: `M${at(0, 0)}C${at(x1, y1)} ${at(x2, y2)} ${at(1, 1)}` }),
    [[x1, y1], [x2, y2]].map(([x = 0, y = 0], i) => h('circle', { key: i, cx: x * 160, cy: 100 - y * 100, r: 3 })));
}

/** What is seen of a token in one cell of its row, before the words of it. */
function seen(how: How, { name }: TokenRow, cell: string, at: number): ReactNode {
  const one = short(name);
  switch (how) {
    case 'colours':
      return swatch(name);
    case 'inks':
      return one === 'ink-rgb' ? null : h('span', { className: 'doc-ink', 'aria-hidden': true, ...styled({ color: held(name), ...(one === 'ink-inverse' ? { background: held('--pu-ink-1') } : {}) }) }, 'Aa');
    case 'type':
      return h('span', { className: `doc-word pu-type-${one.slice('font-'.length)}` }, /number|big|field/.test(one) ? '128.50' : one === 'font-code' ? 'x + 24' : one === 'font-caption' ? '24 frames a second' : 'Office tour');
    case 'words':
      return h('span', { className: 'doc-word', ...styled(one.startsWith('weight') ? { fontWeight: held(name) } : one.startsWith('font') ? { fontFamily: held(name) } : { fontStretch: held(name) }) }, 'Office tour');
    case 'space':
      return h('i', { className: 'doc-bar', ...styled({ width: held(name) }) });
    case 'corners':
      return h('i', { className: 'doc-corner', ...styled({ borderRadius: held(name) }) });
    case 'curves':
      return h(Fragment, null, curve(cell), h('i', { className: 'doc-lane doc-lane--curve', ...styled({ '--doc-ease': held(name) }) }));
    case 'durations':
      return at === 0 ? h('i', { className: 'doc-lane', ...styled({ '--doc-time': held(name) }) }) : null;
    case 'sizes':
      if (one.startsWith('type')) return h('span', { className: 'doc-word', ...styled({ fontSize: held(name) }) }, 'Aa');
      if (one.startsWith('icon')) return h('span', { className: 'doc-size-icon', ...styled({ '--doc-size': held(name) }), dangerouslySetInnerHTML: { __html: iconMarkup(ICON_PATHS.shape) } });
      return h('i', { className: 'doc-box', ...styled({ width: held(name), height: held(name) }) });
    default:
      return null;
  }
}

const nameOf = (one: TokenRow): ReactElement => h(Fragment, null, copies(one.name, h('code', null, one.name)), one.note ? h('span', { className: 'doc-note' }, prose(one.note)) : null);

/** The tiles of a table whose values are one word each. */
const tiles = (block: TokenBlock): ReactElement =>
  h('ul', { className: `doc-tiles doc-tiles--${block.how}` }, block.rows.map((one) => h('li', { key: one.name, 'data-find': one.name, ...(block.how === 'cursors' ? styled({ cursor: held(one.name) }) : {}) }, block.how === 'palette' ? swatch(one.name) : null, copies(one.name, h('code', null, one.name)), h('span', { className: 'doc-value' }, one.cells[0]))));

/** The tokens of the stack, one over another: each stands where its own z-index puts it, and not where it is written. */
const stack = (block: TokenBlock): ReactElement =>
  h('div', { className: 'doc-stack', 'aria-hidden': true }, block.rows.map((one, i) => h('span', { key: one.name, ...styled({ zIndex: held(one.name), '--doc-at': i }) }, short(one.name).slice(2))).reverse());

function drawTokens(block: TokenBlock): ReactElement {
  const listed = block.how === 'palette' || block.how === 'cursors' ? tiles(block)
    : h('table', { className: `doc-tokens doc-tokens--${block.how}`, 'data-across': block.heads.length },
        h('thead', null, h('tr', null, h('th', { scope: 'col' }, h('span', { className: 'doc-hidden' }, 'Token')), block.heads.map((one) => h('th', { key: one, scope: 'col' }, one)))),
        h('tbody', null, block.rows.map((row) => h('tr', { key: row.name, 'data-find': row.name },
          h('th', { scope: 'row' }, nameOf(row)),
          row.cells.map((cell, i) => h('td', { key: i, ...scopeOf(block.heads[i] ?? '') }, seen(block.how, row, cell, i), h('span', { className: 'doc-value' }, cell)))))));
  return h('div', { className: 'doc-part', 'data-finds': '' },
    block.title ? h('h3', null, block.title) : null,
    block.how === 'durations' ? h('div', { className: 'doc-play' }, h('span', { 'data-play': '' }, h(Button, { children: 'Play' })), h('span', { 'data-slow': '' }, h(Button, { pressed: false, tone: 'quiet', children: 'Ten times slower' }))) : null,
    block.how === 'stack' ? stack(block) : null,
    listed);
}

const pascal = (name: string): string => name.split('-').map((one) => `${one[0]?.toUpperCase()}${one.slice(1)}`).join('');

function drawShown(block: ShownBlock): ReactElement {
  const says = h('p', null, prose(block.text));
  switch (block.what) {
    case 'icons':
      return h('div', { className: 'doc-part' }, says, h(Find, { label: 'Find an icon', within: 'icons-all', one: 'icon', many: 'icons' }),
        h('ul', { className: 'doc-icons', id: 'icons-all' }, block.names.map((one) => h('li', { key: one, 'data-find': one }, h('button', { type: 'button', className: 'doc-copy', 'data-copy': `import { ${pascal(one)}Icon } from '${PACKAGE}/icons';` }, h('span', { 'aria-hidden': true, dangerouslySetInnerHTML: { __html: iconMarkup(ICON_PATHS[one as IconName]) } }), h('span', null, one))))));
    case 'shapes':
      return h('div', { className: 'doc-part' }, says, h('ul', { className: 'doc-icons' }, block.names.map((one) => h('li', { key: one }, h('button', { type: 'button', className: 'doc-copy', 'data-copy': `<ShapeGlyph id="${one}" />` }, h(ShapeGlyph, { id: one as ShapeGlyphId }), h('span', null, one))))));
    case 'densities':
      return h('div', { className: 'doc-part' }, says, h('div', { className: 'doc-samples' }, block.names.map((one) => h('figure', { key: one }, h('figcaption', null, one), h('div', { className: 'doc-sample', 'data-density': one, inert: true }, h(Samples))))));
    case 'yours':
      return h('div', { className: 'doc-part' }, says, h('div', { className: 'doc-samples doc-samples--yours' }, block.names.map((one, i) => h('div', { key: one, className: 'doc-sample', 'data-theme': one, 'data-density': 'comfortable', inert: true, ...styled(block.styles?.[i] ?? {}) }, h(Samples)))));
  }
}

const draw = (block: FoundationBlock): ReactElement => (block.kind === 'tokens' ? drawTokens(block) : block.kind === 'shown' ? drawShown(block) : drawBlock(block));

const drawSection = (one: FoundationSection): ReactElement =>
  h('section', { key: one.id, className: 'doc-section doc-section--wide', 'aria-labelledby': one.id },
    h('div', null, h('h2', { id: one.id }, one.title), h('p', { className: 'doc-section__says' }, prose(one.says), one.press ? byPress(one.press) : null), one.more ? h('p', { className: 'doc-section__more' }, 'In full: ', h('a', { href: `/components/${one.more.slug}` }, one.more.name)) : null),
    h('div', { className: 'doc-section__body' }, one.blocks.map((block, i) => h(Fragment, { key: i }, draw(block)))));

export function FoundationsPage({ page }: { page: Foundation }): ReactElement {
  return h(Shell, { address: 'foundations' },
    h('main', null,
      h('div', { className: 'doc-title' }, h('h1', null, page.name), h('p', { className: 'doc-lead' }, page.lead, byPress(page.press))),
      h(Jump, { to: [...page.sections.map((one) => ({ id: one.id, name: one.title })), { id: 'parts', name: 'The parts’ own' }] }),
      page.sections.map(drawSection),
      h('section', { className: 'doc-section', 'aria-labelledby': 'parts' }, h('h2', { id: 'parts' }, 'The parts’ own'), h('div', { className: 'doc-section__body' }, h('p', null, 'Each part has variables of its own as well, set from these. ', h('a', { href: '/foundations/tokens' }, 'All of them, by part'), '.')))));
}

export type TokenList = { name: string; lead: string; parts: readonly PartTokens[] };

export function TokensPage({ page: { name, lead, parts } }: { page: TokenList }): ReactElement {
  const all = parts.reduce((sum, one) => sum + one.tables.reduce((rows, table) => rows + table.rows.length, 0), 0);
  return h(Shell, { address: 'foundations/tokens' },
    h('main', null,
      h('div', { className: 'doc-title' }, h('h1', null, name), h('p', { className: 'doc-lead' }, prose(lead)), h(Find, { label: `Find in ${all} tokens`, within: 'tokens-all', one: 'token', many: 'tokens' })),
      h('div', { id: 'tokens-all' }, parts.map((one) => h('section', { key: one.name, className: 'doc-section doc-section--wide', 'aria-labelledby': `of-${one.slug ?? 'none'}`, 'data-finds': '' },
        h('h2', { id: `of-${one.slug ?? 'none'}` }, one.slug ? h('a', { href: `/components/${one.slug}` }, one.name) : one.name),
        h('div', { className: 'doc-section__body' }, one.tables.map((table, i) => h(Fragment, { key: i }, drawTokens(table)))))))));
}
