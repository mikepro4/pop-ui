import { ListPage } from '../../src/part-page.ts';
import { made } from '../made.js';
import { readAt } from '../read.js';

export const metadata = { title: 'Components · POP UI', description: 'Every part of POP UI, by what it does in an editor.' };

export default () => readAt('/llms.txt', ListPage, { parts: made().parts });
