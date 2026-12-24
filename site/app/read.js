// A page that is read: its words, the address of the same words as text, and the script of its presses.
import { createElement as h, Fragment } from 'react';
import { made } from './made.js';

/** @template P @param {string} text @param {import('react').FunctionComponent<P>} Page @param {P} props */
export const readAt = (text, Page, props) => h(Fragment, null, h('link', { rel: 'alternate', type: text.endsWith('.md') ? 'text/markdown' : 'text/plain', href: text }), h(Page, props), h('script', { src: made().reader, defer: true }));
export const read = (address, Page, props) => readAt(`/${address}.md`, Page, props);
