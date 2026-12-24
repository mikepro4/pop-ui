import { TokensPage } from '../../../src/foundations-page.ts';
import { made } from '../../made.js';
import { read } from '../../read.js';
import '../../../src/foundations.css';

export const metadata = { title: 'The parts’ tokens · POP UI', description: 'The variables each part of POP UI has of its own, with their values.' };

export default () => read('foundations/tokens', TokensPage, { page: made().tokens });
