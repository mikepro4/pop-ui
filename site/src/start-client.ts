// Runs the first panel where its page has it drawn (first-script.ts asks for this).
import App from '../../examples/first-panel/app.tsx';
import { wakeNear } from './islands.ts';
import { FIRST_ID } from './start-page.ts';

wakeNear(document.querySelectorAll<HTMLElement>('[data-first]'), () => FIRST_ID, async () => ({ part: App }));
