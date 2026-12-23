'use client';
// A text is drawn nearly as it was typed. Two things are read in it and no more: a blank line begins a paragraph, and
// what stands between backticks is a value, set apart on a ground of its own. A link stays text, and so does markup. A
// consumer with a richer text draws it (`renderText`).
//
// Words arrive at the end, many times a second, while a person may be selecting what came before them. So a run of words
// grows where it stands: what arrived is added to its text. (Written whole again, as React writes a text that changed, a
// selection in it would fall together.) A paragraph whose words are the same is not looked at.
import { createElement as h, memo, useRef, useState, type JSX } from 'react';
import { useBrowserLayoutEffect } from './parts.ts';

/** The paragraphs of a text: parted by blank lines; what stands round them is none. */
export function paragraphsOf(text: string): string[] {
  return text
    .replace(/\r\n?/g, '\n')
    .trim()
    .split(/\n[^\S\n]*\n\s*/)
    .filter(Boolean);
}

/**
 * A paragraph as runs, words and values by turns: every other one is what stood between two backticks on one line. A
 * backtick with no second one yet begins a run of its own, so that the words before it stay as they are when the second
 * arrives.
 */
export function runsOf(paragraph: string): string[] {
  const runs = paragraph.split(/`([^`\n]+)`/);
  const last = runs.pop()!;
  const open = last.indexOf('`');
  // Two runs of words with no value between them.
  return open > 0 ? [...runs, last.slice(0, open), '', last.slice(open)] : [...runs, last];
}

function Words({ text }: { text: string }): JSX.Element {
  const el = useRef<HTMLSpanElement | null>(null);
  // All that React writes. What comes later is written below.
  const [first] = useState(text);
  useBrowserLayoutEffect(() => {
    const words = el.current!.firstChild;
    const has = el.current!.textContent ?? '';
    if (text === has) return;
    if (words?.nodeType === 3 && text.startsWith(has)) (words as Text).appendData(text.slice(has.length));
    else el.current!.textContent = text;
  }, [text]);
  return h('span', { ref: el }, first);
}

/** A value up to this long has room on one line of the narrowest chat, and is never broken. */
const WHOLE = 24;

/** Each paragraph reads in its own direction, and so does each value in it: "0.4 s" is not turned round among Hebrew. */
const Paragraph = memo(function Paragraph({ text }: { text: string }): JSX.Element {
  return h(
    'p',
    { className: 'pu-talk__paragraph', dir: 'auto' },
    runsOf(text).map((run, i) => (run ? (i % 2 ? h('code', { key: i, className: 'pu-talk__value', dir: 'auto', 'data-long': run.length > WHOLE || undefined }, run) : h(Words, { key: i, text: run })) : null)),
  );
});

/** A text with nothing read into it but its paragraphs and the values in it. */
export function PlainText({ text }: { text: string }): JSX.Element[] {
  return paragraphsOf(text).map((paragraph, i) => h(Paragraph, { key: i, text: paragraph }));
}

/** What stands in a line, by its element: all else is a block of its own. */
const IN_LINE = new Set('a abbr b bdi bdo cite code data del dfn em i ins kbd label mark q s samp small span strong sub sup time u var wbr'.split(' '));

/** The words of what is drawn, in one line, as a screen reader is told them. Two blocks are parted, which a page's own
 *  `innerText` does only for what it has laid out: a chat may be folded away meanwhile. */
export function wordsIn(drawn: Element | null | undefined): string {
  const read = (node: Node): string => {
    if (node.nodeType === 3) return node.textContent ?? '';
    if (node.nodeType !== 1 || (node as Element).matches('script, style, template, [hidden], [aria-hidden="true"]')) return '';
    const words = Array.from(node.childNodes, read).join('');
    return IN_LINE.has((node as Element).localName) ? words : ` ${words} `;
  };
  return drawn ? read(drawn).replace(/\s+/g, ' ').trim() : '';
}
