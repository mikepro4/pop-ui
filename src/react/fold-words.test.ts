// Words as a search compares them: no case, no accents, and the same in a browser of any language. A Turkish one makes a
// capital I an ı where no language is named, and a search that let it do so found no Inter for "inter".
import { turkishBrowser } from './dom.test-helper.ts';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { finds } from './ease-words.ts';
import { foldWords } from './fold-words.ts';
import { searchFonts } from './font-search.ts';

const NAMES = ['IBM Plex Sans', 'Inter', 'Istok Čeština', 'Işık', 'İnce'].map((family) => ({ family }));
const found = (query: string): string => searchFonts(NAMES, query).map((font) => font.family).join();
/** What is found, and by what it is asked for. */
const ANSWERS: [string, string][] = [['ibm', 'IBM Plex Sans'], ['INTER', 'Inter'], ['istok', 'Istok Čeština'], ['cestina', 'Istok Čeština'], ['ışık', 'Işık'], ['isik', 'Işık'], ['ince', 'İnce']];

test('case and accents are left out, and an ı is an i', () => {
  assert.deepEqual(['Écru', 'ZÜRICH', 'Işık', 'İSTANBUL', 'Ώmega', 'plain'].map(foldWords), ['ecru', 'zurich', 'isik', 'istanbul', 'ωmega', 'plain']);
});

test('a sigma at the end of a word is a sigma: a word is found as it is typed, letter by letter, in capitals too', () => {
  assert.deepEqual(['ΟΔΟΣ', 'οδός', 'ΟΔΟΣΗΜΑ'].map(foldWords), ['οδοσ', 'οδοσ', 'οδοσημα']);
});

test('in a browser whose language is Turkish a font and an easing are found as in any other', (t) => {
  for (const [query, name] of ANSWERS) assert.equal(found(query), name, query);
  t.after(turkishBrowser());
  assert.equal('INTER'.toLocaleLowerCase(), 'ınter');
  // Families of its own: what a name comes to is kept with it.
  const again = (query: string): string => searchFonts(NAMES.map((font) => ({ ...font })), query).map((font) => font.family).join();
  for (const [query, name] of ANSWERS) assert.equal(again(query), name, query);
  assert.ok(finds('In and out', 'in') && finds('Linear', 'LIN') && finds('Into it', 'in'));
  assert.equal(finds('Out', 'in'), false);
});

test('and under a Turkish locale told to Node itself', (t) => {
  const script = `
    import { searchFonts } from ${JSON.stringify(new URL('./font-search.ts', import.meta.url).href)};
    const [names, asked] = ${JSON.stringify([NAMES, ANSWERS.map(([query]) => query)])};
    console.log(JSON.stringify(['I Č'.toLocaleLowerCase(), asked.map((query) => searchFonts(names, query).map((font) => font.family).join())]));`;
  const env: NodeJS.ProcessEnv = { ...process.env, LC_ALL: 'tr_TR.UTF-8' };
  delete env['NODE_OPTIONS'];
  delete env['NODE_TEST_CONTEXT'];
  const run = spawnSync(process.execPath, ['--input-type=module', '--eval', script], { env, encoding: 'utf8', timeout: 30_000 });
  assert.equal(run.status, 0, run.stderr);
  const [lowered, got] = JSON.parse(run.stdout) as [string, string[]];
  if (lowered !== 'ı č') {
    t.skip('this Node takes no locale from its environment');
    return;
  }
  assert.deepEqual(got, ANSWERS.map(([, name]) => name));
});
