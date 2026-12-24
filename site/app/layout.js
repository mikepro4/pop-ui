// What every page of the parts stands in. Its first script and its icon are files of the site's own (pages.mjs).
import { createElement as h } from 'react';
import { made } from './made.js';
import '../src/pages.css';

/** Kept out of search results until the documentation is launched. */
export const metadata = { robots: 'noindex' };
export const viewport = { colorScheme: 'dark light' };

export default function Layout({ children }) {
  return h('html', { lang: 'en', 'data-theme': 'dark', suppressHydrationWarning: true }, h('head', null, h('script', { src: made().firstScript }), h('link', { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' })), h('body', null, children));
}
