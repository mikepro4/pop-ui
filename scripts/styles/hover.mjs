// A finger that has tapped a thing is still said to hover over it, until it taps something else: a button keeps the ground that
// a pointer gives it. So what a sheet says of `:hover` holds, once it is built, only where a pointer can hover. Any pointer,
// not the first: a tablet with a trackpad beside it still says that its first is a finger. A sheet is written as if that were
// everywhere, `:hover` alone or beside something else (`:is(:hover, [data-open])`), and this is the one place that parts them:
// the rule as it is where something hovers, and, where nothing does, what is left of it when nothing ever hovers.

const [HOVERS, NONE] = ['@media (any-hover: hover)', '@media (any-hover: none)'];
/** Never so, and as heavy in the cascade as `:hover`: a rule weighs the same on both sides. */
const NEVER = ':not(:root, *)';
const HOVER = /:hover(?![\w-])/i;
/** A scrollbar's own part: no finger is ever on one (scrollbars.css), and it stands under no `:is()` or gate that is not needed. */
const BAR = /::-webkit-scrollbar/;
/** What may hold any sign and means none of them: a comment, a string, an address without quotes, a letter written with a stroke
 *  before it. One that is never closed ends with the sheet, and a string that is not with its line. */
const DUMB = /(\/\*[\s\S]*?(?:\*\/|$))|"(?:[^"\\\n]|\\[\s\S])*"?|'(?:[^'\\\n]|\\[\s\S])*'?|(?<![\w-])url\((?!\s*["'])(?:[^)\\]|\\[\s\S])*\)?|\\[\s\S]?/gi;

/** @typedef {{ start: number, open: number, end: number, prelude: string, above: Block[] }} Block */

/** Every block of a sheet in its order: where its prelude begins, its brace opens and closes (0: it is never closed). @param {string} css @returns {Block[]} */
function blocksOf(css) {
  /** @type {Block[]} */ const out = [];
  /** @type {Block[]} */ const above = [];
  let from = 0;
  for (let i = 0; i < css.length; i++) {
    if (css[i] === ';') from = i + 1;
    else if (css[i] === '{') {
      const start = from + css.slice(from, i).search(/\S|$/);
      const block = { start, open: i, end: 0, prelude: css.slice(start, i).trimEnd(), above: [...above] };
      out.push(block);
      above.push(block);
      from = i + 1;
    } else if (css[i] === '}') {
      const block = above.pop();
      if (block) block.end = i + 1;
      from = i + 1;
    }
  }
  return out;
}

/** A list's members, parted at its own commas, and where each begins. @param {string} list */
function membersOf(list) {
  /** @type {{ at: number, text: string }[]} */ const out = [];
  let [depth, from] = [0, 0];
  for (let i = 0; i <= list.length; i++) {
    if (list[i] === '(' || list[i] === '[') depth += 1;
    if (list[i] === ')' || list[i] === ']') depth -= 1;
    if (i < list.length && (list[i] !== ',' || depth > 0)) continue;
    const text = list.slice(from, i);
    out.push({ at: from + text.search(/\S|$/), text: text.trim() });
    from = i + 1;
  }
  return out;
}

/** Whether a selector says nothing without a hover: it asks for one itself, or by every member of an :is() or a :where(). @param {string} selector @returns {boolean} */
function needsHover(selector) {
  let flat = '';
  for (let i = 0; i < selector.length; i++) {
    const group = /^:(is|where|not|has|nth-[a-z-]+)\(/i.exec(selector.slice(i));
    if (!group) {
      flat += selector[i];
      continue;
    }
    let [depth, to] = [1, i + group[0].length];
    for (; depth > 0 && to < selector.length; to++) depth += selector[to] === '(' ? 1 : selector[to] === ')' ? -1 : 0;
    if (/is|where|has/i.test(group[1] ?? '') && membersOf(selector.slice(i + group[0].length, to - 1)).every(({ text }) => needsHover(text))) return true;
    i = to - 1;
  }
  return HOVER.test(flat);
}

/** Whether a block holds only where something hovers: each of its media queries asks for that, beside what else it asks for. @param {Block} block */
const isHeld = ({ prelude }) =>
  /^@media\b/i.test(prelude) && membersOf(prelude.slice(6)).every(({ text }) => /(?:^|\band)\s*\(\s*(?:any-)?hover\s*(?::\s*hover\s*)?\)/i.test(text) && !/\b(?:not|or)\b/i.test(text));

/** @param {string} sheet The sheet with what it says of `:hover` held to a pointer that hovers. */
export function gateHover(sheet) {
  // What is looked through: the same, letter for letter, with a blank for every comment and a dash for all else that means nothing.
  const css = sheet.replace(DUMB, (dumb, comment) => (comment ? ' ' : '_').repeat(dumb.length));
  const blocks = blocksOf(css);
  const hovers = blocks.flatMap(({ start, prelude }) => [...prelude.matchAll(new RegExp(HOVER, 'gi'))].map(({ index }) => start + index));
  /** What stands from one place to another, where nothing hovers. @param {number} from @param {number} to */
  const still = (from, to) => {
    let [text, at] = ['', from];
    for (const hover of hovers) {
      if (hover < from || hover >= to) continue;
      text += sheet.slice(at, hover) + NEVER;
      at = hover + ':hover'.length;
    }
    return text + sheet.slice(at, to);
  };
  let [out, from] = ['', 0];
  for (const { start, open, end, prelude, above } of blocks) {
    if (start < from || !end || prelude.startsWith('@') || !HOVER.test(prelude) || BAR.test(prelude) || above.some(isHeld)) continue;
    const members = membersOf(prelude);
    const left = members.filter(({ text }) => !needsHover(text));
    // Rules inside it weigh as much as the heaviest of the whole list, so all of it stays round them.
    const kept = css.slice(open + 1, end).includes('{') ? members : left;
    const list = kept.map(({ at, text }) => still(start + at, start + at + text.length)).join(', ');
    out += `${sheet.slice(from, start)}${HOVERS} { ${sheet.slice(start, end)} }${left.length ? ` ${NONE} { ${list} ${still(open, end)} }` : ''}`;
    from = end;
  }
  return out + sheet.slice(from);
}
