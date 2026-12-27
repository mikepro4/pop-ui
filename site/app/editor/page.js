import { EDITOR, EditorPage } from '../../src/editor-page.ts';
import { made } from '../made.js';
import { read } from '../read.js';

export const metadata = { title: `${EDITOR.name} · POP UI`, description: EDITOR.description };

export default () => read('editor', EditorPage, made().editor);
