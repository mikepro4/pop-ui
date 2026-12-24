// Code on a page: its comments are quieter than what they are of.
import { createElement as h, type ReactElement } from 'react';

export function drawCode(code: string): ReactElement {
  const parts = code.split(/(\/\*[\s\S]*?\*\/|(?<=^|\s)\/\/[^\n]*)/);
  return h('pre', { className: 'doc-code', tabIndex: 0 }, h('code', null, parts.map((one, i) => (i % 2 ? h('span', { key: i, className: 'doc-code__said' }, one) : one))));
}
