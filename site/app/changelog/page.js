import { ChangelogPage } from '../../src/changelog-page.ts';
import { made } from '../made.js';
import { read } from '../read.js';
import '../../src/changelog.css';

export const metadata = { title: 'Changelog · POP UI', description: 'What has changed in POP UI, by release.' };

export default () => read('changelog', ChangelogPage, { releases: made().releases, lead: made().released, pages: made().byName });
