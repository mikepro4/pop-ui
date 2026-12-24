import { FoundationsPage } from '../../src/foundations-page.ts';
import { made } from '../made.js';
import { read } from '../read.js';
import '../../src/foundations.css';

export const metadata = { title: 'Foundations · POP UI', description: 'Every value of POP UI’s look: colour in dark and light, type, space, corners, motion, icons, density and layers.' };

export default () => read('foundations', FoundationsPage, { page: made().foundations });
