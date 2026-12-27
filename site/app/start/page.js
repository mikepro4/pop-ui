import { BEGIN, StartPage } from '../../src/start-page.ts';
import { made } from '../made.js';
import { read } from '../read.js';
import '../../src/agents.css';

export const metadata = { title: `${BEGIN.name} · POP UI`, description: BEGIN.description };

export default () => read('start', StartPage, made().start);
