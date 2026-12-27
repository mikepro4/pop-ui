// A finger that has tapped a thing is still said to hover over it, until it taps something else: a button keeps the ground that
// a pointer gives it. So what a sheet says of `:hover` holds, once it is built, only where a pointer can hover. Any pointer,
// not the first: a tablet with a trackpad beside it still says that its first is a finger. A sheet is written as if that were
// everywhere, `:hover` alone or beside something else (`:is(:hover, [data-open])`), and this is the one place that parts them:
// the rule as it is where something hovers, and, where nothing does, what is left of it when nothing ever hovers.

const [HOVERS, NONE] = ['@media (any-hover: hover)', '@media (any-hover: none)'];
/** Never so, and as heavy in the cascade as `:hover`: a rule weighs the same on both sides. */
const NEVER = ':not(:root, *)';
const HOVER = /:hover(?![\w-])/;
/** A scrollbar's own part: no finger is ever on one (scrollbars.css), and it stands under no `:is()` or gate that is not needed. */
const BAR = /::-webkit-scrollbar/;

/** @typedef {{ start: number, open: number, end: number, prelude: string, above: Block[] }} Block */

/** Every block of a sheet in its order: where its prelude begins, its brace opens and closes. @param {string} css @returns {Block[]} */
function blocksOf(css) {
  /** @type {Block[]} */ const out = [];
  /** @type {Block[]} */ const above = [];
  let from = 0;
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === '\\') i += 1;
    else if (c === '/' && css[i + 1] === '*') {
      const bare = css.slice(from, i).trim() === '';
      i = css.indexOf('*/', i + 2) + 1;
      if (bare) from = i + 1;
    } else if (c === '"' || c === "'") {
      do i = css.indexOf(c, i + 1);
      while (css[i - 1] === '\\');
    } else if (c === ';') from = i + 1;
    else if (c === '{') {
      const start = from + css.slice(from, i).search(/\S|$/);
      const block = { start, open: i, end: 0, prelude: css.slice(start, i).trim(), above: [...above] };
      out.push(block);
      above.push(block);
      from = i + 1;
    } else if (c === '}') {
      const block = above.pop();
      if (block) block.end = i + 1;
      from = i + 1;
    }
  }
  return out;
}

/** A list's members, parted at its own commas. @param {string} list */
function membersOf(list) {
  const out = [];
  let [depth, from] = [0, 0];
  for (let i = 0; i < list.length; i++) {
    if (list[i] === '(' || list[i] === '[') depth += 1;
    if (list[i] === ')' || list[i] === ']') depth -= 1;
    if (list[i] === ',' && depth === 0) {
      out.push(list.slice(from, i).trim());
      from = i + 1;
    }
  }
  return [...out, list.slice(from).trim()];
}

/** Whether a selector says nothing without a hover: it asks for one itself, or by every member of an :is() or a :where(). @param {string} selector @returns {boolean} */
function needsHover(selector) {
  let flat = '';
  for (let i = 0; i < selector.length; i++) {
    const group = /^:(is|where|not|has|nth-[a-z-]+)\(/.exec(selector.slice(i));
    if (!group) {
      flat += selector[i];
      continue;
    }
    let [depth, to] = [1, i + group[0].length];
    for (; depth > 0; to++) depth += selector[to] === '(' ? 1 : selector[to] === ')' ? -1 : 0;
    if (/is|where|has/.test(group[1] ?? '') && membersOf(selector.slice(i + group[0].length, to - 1)).every(needsHover)) return true;
    i = to - 1;
  }
  return HOVER.test(flat);
}

/** @param {string} css The sheet with what it says of `:hover` held to a pointer that hovers. */
export function gateHover(css) {
  const blocks = blocksOf(css);
  const asks = blocks.filter((one) => !one.prelude.startsWith('@') && HOVER.test(one.prelude) && !BAR.test(one.prelude));
  let [out, from] = ['', 0];
  for (const one of asks) {
    if (one.start < from || one.above.some((up) => /^@media\b.*\bhover\s*:\s*hover/.test(up.prelude))) continue;
    const rule = css.slice(one.start, one.end);
    const left = membersOf(one.prelude.replace(/\/\*[\s\S]*?\*\//g, '')).filter((selector) => !needsHover(selector));
    const still = left.length ? `${left.join(', ')} ${css.slice(one.open, one.end)}`.replace(new RegExp(HOVER, 'g'), NEVER) : '';
    out += `${css.slice(from, one.start)}${HOVERS} { ${rule} }${still && ` ${NONE} { ${still} }`}`;
    from = one.end;
  }
  return out + css.slice(from);
}
