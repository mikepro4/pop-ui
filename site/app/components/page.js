import { createElement as h } from 'react';
import { ListPage } from '../../src/part-page.ts';
import { made } from '../made.js';

export const metadata = { title: 'Components · POP UI', description: 'Every part of POP UI, by what it does in an editor.' };

export default function Components() {
  return h(ListPage, { parts: made().parts });
}
