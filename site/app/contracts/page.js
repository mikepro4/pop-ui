import { createElement as h, Fragment } from 'react';
import { ContractsPage } from '../../src/contracts-page.ts';
import { made } from '../made.js';
import { read } from '../read.js';
import '../../src/contracts.css';

export const metadata = { title: 'Contracts · POP UI', description: 'What an application must know to get an editor right: undo, typing, keys, scrolling, touch and accessibility.' };

export default () => h(Fragment, null, h('link', { rel: 'stylesheet', href: made().livesSheet }), read('contracts', ContractsPage, { page: made().contracts, drawn: made().drawn }));
