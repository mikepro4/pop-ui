// The stages: what is copied is what stands there before a hand is on it. For each, with its props as they begin and then set at
// random, the code a reader would copy is built and drawn by itself, and must be the very same marks as the part on its stage;
// and every such code is checked against the package's types, as an application would check it: with nothing in it left unread.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BUNDLE, SEEN, readStages, shownBy, startCode, type Staged } from '../stages.mjs';
import type { Value, Values } from './knob.ts';
import type { Knob } from './panel-of.ts';
import { printed } from './print.ts';
import { findParts } from './specs.ts';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const parts = await findParts();
const { stages, Stage, drawn } = await readStages(parts);

/** The same numbers every run, so that a failure can be had again. */
let seed = 20;
const chance = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
const one = <T>(of: readonly T[]): T => of[Math.floor(chance() * of.length)]!;

function anyOf(knob: Knob, start: Value): Value {
  if (knob.optional && chance() < 0.3) return undefined;
  switch (knob.kind) {
    case 'number':
      return start ?? knob.fallback;
    case 'two':
      return start;
    case 'text':
      return knob.name === 'keys' ? '⇧ ⌘ L' : one(['A word', 'It’s “so”', 'a "b" & <c> {d}', "l'eau\\"]);
    case 'switch':
      return chance() < 0.5;
    case 'reason':
      return one([true, 'The layer is locked']);
    case 'named':
      return { named: one(knob.named ?? []) };
    case 'icon':
      return { icon: one(['PlusIcon', 'StarIcon']) };
    case 'choice':
      return one(knob.options ?? []);
  }
}

const settings = (stage: Staged): Values[] => [stage.start, ...Array.from({ length: 6 }, () => Object.fromEntries(stage.knobs.map((knob) => [knob.name, anyOf(knob, stage.start[knob.name])])))];

/** What stands on the stage, without the ids React numbers by their place in the whole. */
const marks = (html: string): string => html.replace(/_R_[\w]*_/g, 'id');

test('what is copied is what stands on the stage, whatever its props', async () => {
  const dir = path.join(site, '.made', `copied-${process.pid}`);
  mkdirSync(dir, { recursive: true });
  try {
    const cases = [...stages].flatMap(([slug, stage]) => settings(stage).map((values, i) => ({ slug, stage, values, file: `${slug}-${i}.tsx`, code: printed(stage.code, stage.knobs.map((knob) => knob.name), values, i % 3 === 2 ? 'touch' : undefined), scope: i % 3 === 2 })));
    for (const { file, code } of cases) writeFileSync(path.join(dir, file), code + '\n');
    await build({ ...BUNDLE, entryPoints: cases.map(({ file }) => path.join(dir, file)), outdir: dir, outExtension: { '.js': '.mjs' }, splitting: true });
    for (const { slug, stage, values, file, code, scope } of cases) {
      const copied = ((await import(pathToFileURL(path.join(dir, file.replace('.tsx', '.mjs'))).href)) as { default: ComponentType }).default;
      const whole = marks(renderToStaticMarkup(createElement(Stage, { name: slug, ...stage, start: values, part: drawn.get(slug)! })));
      const mine = marks(renderToStaticMarkup(createElement(copied)));
      const inner = scope ? mine.replace(/^<div data-density="touch">|<\/div>$/g, '') : mine;
      assert.ok(inner.length > 20 && whole.includes(inner), `${file}: what is copied draws something else than the stage:\n${code}\n${inner.slice(0, 600)}`);
    }
    const config = path.join(dir, 'tsconfig.json');
    writeFileSync(config, JSON.stringify({ extends: '../../../tsconfig.json', compilerOptions: { rootDir: '../../..', noUnusedLocals: true, noUnusedParameters: true, paths: Object.fromEntries(Object.entries(BUNDLE.alias).map(([name, file]) => [name, [file]])) }, include: ['*.tsx'] }));
    const checked = spawnSync(process.execPath, [path.join(site, '..', 'node_modules', 'typescript', 'bin', 'tsc'), '-p', config], { encoding: 'utf8' });
    // The package's own sources are read along with them, and have a check of their own: here only what is said of the copies counts.
    const said = checked.stdout.split('\n').filter((line) => /: error TS\d+:/.test(line));
    assert.ok(checked.status === 0 || said.length, checked.stdout + checked.stderr);
    assert.deepEqual(said.filter((line) => line.includes(path.basename(dir))).slice(0, 20), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('every part can be tried on its page, or its page says in one sentence where it is seen', () => {
  assert.equal(stages.size + Object.keys(SEEN).length, parts.length);
  assert.deepEqual(shownBy(parts, stages), []);
  assert.ok(readFileSync(new URL('../../README.md', import.meta.url), 'utf8').includes(`all ${parts.length} parts on one page, ${stages.size} of them live`), 'the README counts them');
  for (const [slug, says] of Object.entries(SEEN)) assert.match(says, /^[^.]+\.$/, `${slug}: one sentence`);
  // What the build says of a part that comes without either, of a sentence left behind, and of one that leads nowhere.
  const [told = ''] = shownBy([...parts, { slug: 'a-new-part' }], stages);
  assert.match(told, /^a-new-part cannot be tried: give it a stage \(site\/stages\/a-new-part\.tsx\)/);
  assert.equal(shownBy(parts, stages, { ...SEEN, dial: 'Seen in {menu}.' }).length, 1);
  assert.equal(shownBy(parts, stages, { ...SEEN, look: 'Seen in {nothing}.' }).length, 1);
  assert.equal(shownBy(parts, stages, { ...SEEN, gone: 'Seen in {menu}.' }).length, 1);
});

test('the code of a stage carries nothing of the site’s own, and no line of it runs off the page', () => {
  for (const [slug, stage] of stages) {
    const code = startCode(stage);
    assert.doesNotMatch(code, /\bknobs?\b|useKnob|StageOf|undefined|\.\.\//, slug);
    for (const line of code.split('\n')) assert.ok(line.length <= 100, `site/stages/${slug}.tsx: a line of ${line.length} runs off the page: ${line.trim()}`);
  }
});
