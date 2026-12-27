// Runs the editor in one file where a page has it drawn (first-script.ts asks for this): in its window, or by itself.
import OneFileEditor from '../../examples/one-file-editor/editor.tsx';
import { EDITOR_ID } from './editor-page.ts';
import { wakeNear } from './islands.ts';

wakeNear(document.querySelectorAll<HTMLElement>('[data-editor]'), () => EDITOR_ID, async () => ({ part: OneFileEditor }));
