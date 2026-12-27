// Who is here, before anything of them is drawn: the colour each has and keeps, and the letters that stand for a name. The seven
// colours themselves are read from the sheet: words on each, and how far they are from one another.
import './dom.test-helper.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { colourOf, context } from '../../scripts/styles/contrast.ts';
import { contrast, luminance, over, parseColour, toOklab } from '../../scripts/styles/colour.ts';
import { loadSheets, selectors } from '../../scripts/styles/css.ts';
import { initialsOf, personColours, type Person } from './people.ts';

const some = (count: number, of = 'p'): Person[] => Array.from({ length: count }, (_, i) => ({ id: `${of}${i}`, name: `Person ${i}` }));
const coloursOf = (people: readonly Person[]): (string | undefined)[] => people.map(({ id }) => personColours(people).get(id));

test('two people here have two colours as long as there are enough, and then nobody shares one more often than need be', () => {
  for (let round = 0; round < 40; round += 1) {
    const seven = some(7, `r${round}-`);
    assert.equal(new Set(coloursOf(seven)).size, 7, `round ${round}`);
  }
  const counts = new Map<string | undefined, number>();
  for (const colour of coloursOf(some(17, 'many'))) counts.set(colour, (counts.get(colour) ?? 0) + 1);
  assert.deepEqual([...counts.values()].sort(), [2, 2, 2, 2, 3, 3, 3]);
});

test('who has a colour keeps it, whoever comes and goes and in whatever order they are given', () => {
  const people = some(6, 'keeps');
  const had = new Map(personColours(people));
  assert.deepEqual(new Map(personColours([...people].reverse())), new Map([...had].reverse()));
  for (const left of [1, 3, 5]) for (const [id, colour] of personColours(people.slice(left))) assert.equal(colour, had.get(id), id);
  const more = personColours([...some(1, 'new'), ...people]);
  for (const { id } of people) assert.equal(more.get(id), had.get(id), id);
  assert.ok(![...had.values()].includes(more.get('new0')!), 'the new one has the colour nobody had');
});

test('two who were met apart with one colour part as they meet: the second takes another, and keeps that', () => {
  const alone = new Map<string, string[]>();
  for (const one of some(30, 'apart')) alone.set(personColours([one]).get(one.id)!, [...(alone.get(personColours([one]).get(one.id)!) ?? []), one.id]);
  const [a, b] = [...alone.values()].find((ids) => ids.length > 1)!;
  const both = [a!, b!].map((id) => ({ id, name: id }));
  const [first, second] = coloursOf(both);
  assert.equal(first, personColours([both[0]!]).get(a!));
  assert.notEqual(second, first);
  assert.equal(personColours([both[1]!]).get(b!), second);
});

test('a colour that is given is theirs and takes none of the seven', () => {
  const people = [...some(7, 'given'), { id: 'own', name: 'Own', colour: 'rebeccapurple' }];
  assert.equal(personColours(people).get('own'), 'rebeccapurple');
  assert.equal(new Set(coloursOf(people)).size, 8);
});

test('the same id twice in a list is one person', () => {
  const twice = [...some(2, 'twice'), ...some(2, 'twice')];
  assert.equal(personColours(twice).size, 2);
  assert.equal(new Set(personColours(twice).values()).size, 2);
});

test('the letters of a name: of its first and its last word, whole as they are read; one where a script has no capitals', () => {
  for (const [name, letters] of [
    ['Ana Reyes', 'AR'],
    ['ana', 'A'],
    ['  Élodie   de la  Tour ', 'ÉT'],
    ['Mary-Jane O’Neil', 'MO'],
    ['(Ben) Okafor', 'BO'],
    ['Ångström Øst', 'ÅØ'],
    ['Ольга Иванова', 'ОИ'],
    ['田中 千代', '田'],
    ['김 민준', '김'],
    ['محمد علي', 'م'],
    ['अनिल कुमार', 'अ'],
    ['Agent 7', 'A'],
    ['7', '7'],
    ['👩🏽‍🚀 Ana', '👩🏽‍🚀'],
    ['—', ''],
    ['', ''],
  ] as const)
    assert.equal(initialsOf(name), letters, name);
});

const sheets = loadSheets();
const HUES = ['1', '2', '3', '4', '5', '6', '7'];

test('white words can be read on each of the seven colours, which are the same in both themes and as far apart as that lets them be', () => {
  const white = parseColour('#fff');
  const [dark, light] = (['dark', 'light'] as const).map((theme) => HUES.map((n) => colourOf(context(sheets, theme, 'compact'), `--pu-person-${n}`)));
  assert.deepEqual(dark, light);
  for (const [i, colour] of dark!.entries()) {
    assert.ok(contrast(white, colour) >= 4.5, `--pu-person-${i + 1}: ${contrast(white, colour).toFixed(2)}`);
    for (const [j, other] of dark!.entries()) {
      if (j <= i) continue;
      const [a, b] = [toOklab(colour), toOklab(other)];
      assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 0.12, `--pu-person-${i + 1} and -${j + 1}`);
    }
  }
});

test('what is drawn in a person’s colour is drawn on what has it: their disc, their name, their pointer, their place at the edge, their lines', () => {
  const read = sheets.find(({ file }) => file === 'components/presence.css')!.blocks.filter(({ decls }) => decls.some(({ value }) => value.includes('var(--pu-person)')));
  assert.ok(read.length > 8, `${read.length} rules`);
  for (const { path } of read) for (const one of selectors(path.at(-1)!)) assert.match(one, /(?:\.pu-person|\.pu-people__)[^ >]*$|> path$/, one);
});

test('words on a colour of one’s own are black where white is read less well: the sheet’s own sum, for every step of light', () => {
  const rule = sheets.find(({ file }) => file === 'components/presence.css')!.blocks.find((b) => b.path.some((at) => at.startsWith('@supports')))!;
  const said = rule.decls.find(({ prop }) => prop === '--pu-on-person')!.value;
  const [, from, by] = /clamp\(0, \((0\.\d+) - y\) \* (\d+), 1\)/.exec(said)!.map(Number);
  const [white, black] = [parseColour('#fff'), parseColour('#000')];
  for (let step = 0; step <= 255; step += 1) {
    const ground = parseColour(`rgb(${step} ${step} ${step})`);
    const y = luminance(ground);
    const light = Math.min(1, Math.max(0, (from! - y) * by!));
    const words = over({ ...white, a: light }, black);
    // (Within a hair of the turn it is neither: no colour of eight bits is there.)
    assert.ok(contrast(words, ground) >= 4.5, `${step}: ${contrast(words, ground).toFixed(2)}`);
    assert.equal(light, y < from! ? 1 : 0, `${step}`);
  }
});
