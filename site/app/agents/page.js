import { AgentsPage } from '../../src/agents-page.ts';
import { made } from '../made.js';
import { read } from '../read.js';
import '../../src/agents.css';

export const metadata = { title: 'Agents · POP UI', description: 'Give a coding agent POP UI: a prompt to copy, and the line that keeps its rules in a project.' };

export default () => read('agents', AgentsPage, { install: made().install });
