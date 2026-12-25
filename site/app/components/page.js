import { WallPage } from '../../src/wall-page.ts';
import { made } from '../made.js';
import { readAt } from '../read.js';

export const metadata = { title: 'Components · POP UI', description: 'The parts of POP UI by what they do in an editor, to be used on the page.' };

export default () => readAt('/llms.txt', WallPage, { parts: made().parts, drawn: made().wall, seen: made().seen });
