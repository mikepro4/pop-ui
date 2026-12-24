// Dark or light, chosen by the reader. The word is the theme it changes to; the stylesheet shows the right one of the two.
// Its press is taken by the page's first script (first-script.ts), which also finds the choice before anything is drawn:
// a page that is only read needs nothing else.
import { createElement as h, type ReactElement } from 'react';
import { Button } from '../../src/react/button.ts';

export function ThemeSwitch(): ReactElement {
  return h('span', { className: 'doc-theme' }, h(Button, { tone: 'quiet', children: [h('span', { key: 'light', className: 'doc-to-light' }, 'Light'), h('span', { key: 'dark', className: 'doc-to-dark' }, 'Dark')] }));
}
