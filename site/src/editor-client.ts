// Runs the editor in one file where a page has it drawn (first-script.ts asks for this): in its window, or by itself.
import OneFileEditor from '../../examples/one-file-editor/editor.tsx';
import { EDITOR_ID } from './editor-page.ts';
import { wakeNear } from './islands.ts';

wakeNear(document.querySelectorAll<HTMLElement>('[data-editor]'), () => EDITOR_ID, async () => ({ part: OneFileEditor }));

// Where it stands in a page that is read, the keys a reader has there stay the page's until the keyboard is in the editor: Space
// turns the page, and ⌘ D keeps it. By itself the editor has them from the start.
if (!document.querySelector('.one-all')) {
  document.addEventListener('keydown', (event) => {
    if (event.target === document.body && (event.key === ' ' || event.key === 'd')) event.stopImmediatePropagation();
  }, true);
}
