import { WallPage } from '../../src/wall-page.ts';
import { made } from '../made.js';
import { readAt } from '../read.js';

export const metadata = { title: 'Components · POP UI', description: 'Every part of POP UI, live, by what it does in an editor.' };

export default () => readAt('/llms.txt', WallPage, { parts: made().parts, drawn: made().wall, seen: made().seen });
