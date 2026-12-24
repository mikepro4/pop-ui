// A long name cut in its middle: never through a letter as a person counts them, nor through letters that join, nor where the
// two parts would then stand the wrong way round. With the browser's own segmenter and without it.
import { mount, cleanup } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { middleCut } from './middle-cut.ts';
import { Timeline } from './timeline.ts';

afterEach(cleanup);

const letters = (text: string): string[] => Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text), ({ segment }) => segment);
/** The same with a browser that has no segmenter. */
function bothWays(run: (how: string) => void): void {
  run('segmenter');
  const own = Intl.Segmenter;
  (Intl as { Segmenter?: unknown }).Segmenter = undefined;
  try {
    run('none');
  } finally {
    (Intl as { Segmenter?: unknown }).Segmenter = own;
  }
}

test('no letter is cut: a family, a flag, a tone of skin, a sign with its accent, a syllable of Hangul', () => {
  const long = '👩‍👩‍👧‍👦🇫🇷🇯🇵👍🏽e\u0301\u0323한각❤️1️⃣';
  const places: [string, string, string][] = [];
  bothWays((how) => {
    for (let before = 0; before < 14; before += 1) for (const name of [`${'x'.repeat(before)}${long}${long}`, `${'x'.repeat(before)}${long}abc`]) places.push([how, name, middleCut(name)?.tail ?? '']);
  });
  for (const [how, name, tail] of places) {
    if (letters(name).length <= 16) assert.equal(tail, '', `${how}: ${name} stands whole`);
    else assert.deepEqual(letters(name).slice(-letters(tail).length).join(''), tail, `${how}: ${name} → ${tail}`);
  }
  assert.equal(middleCut('👩‍👩‍👧‍👦'.repeat(16)), null, 'sixteen letters, though 176 units');
});

test('letters that join are parted at a space alone, and with none near the end the name is not cut there', () => {
  bothWays((how) => {
    for (const name of ['المشهد الافتتاحي للفيلم الطويل', 'शहर की रोशनी शाम के समय']) {
      const cut = middleCut(name)!;
      assert.equal(cut.head + cut.tail, name);
      assert.match(cut.head, / $/, `${how}: ${name}`);
    }
    assert.equal(middleCut('والاستقلالياتوالاستقلاليات'), null, how);
  });
});

test('words that read the other way inside a name stay together: their parts would change places', () => {
  bothWays((how) => {
    // The Hebrew is one run in a Latin name, with its number; the Latin one in a Hebrew name.
    for (const [name, run] of [['Opening שלום עולם יפה 2024', 'שלום עולם יפה 2024'], ['סצנת הפתיחה Harbour lights v2', 'Harbour lights v2']] as const) {
      const cut = middleCut(name);
      const at = name.indexOf(run);
      if (cut) assert.ok(cut.head.length <= at || cut.head.length >= at + run.length, `${how}: ${cut.head}|${cut.tail}`);
    }
    const hebrew = middleCut('אורות הנמל בשעת ערב 2026')!;
    assert.ok(hebrew.tail.endsWith('ערב 2026'), `${how}: ${hebrew.tail}`);
    assert.equal(middleCut('אאאאאאאאאאאאאאאאא123456789012')?.tail ?? '123456789012', '123456789012', 'a number is one');
  });
});

test('in the timeline a name takes the direction of its own words', () => {
  const m = mount(h(Timeline, { rows: [{ id: 'a', kind: 'bar', name: 'אורות הנמל בשעת ערב 2026', start: 0, end: 1 }], length: 2, fps: 30, time: 0, onTime() {} } as never));
  assert.equal(m.find('.pu-timeline__title')!.getAttribute('dir'), 'auto');
});

test('what is cut says so at any width, and its box holds the feet of the letters', () => {
  const css = (name: string): string => readFileSync(new URL(`../styles/components/${name}.css`, import.meta.url), 'utf8');
  const rule = (file: string, selector: string): string => css(file).split(`  ${selector} {`).at(-1)!.split('}')[0]!;
  // The start keeps a letter and its ellipsis, and only then the end gives way, at an ellipsis of its own.
  for (const [file, start, tail] of [['cut-name', '.pu-cut__head:has(+ .pu-cut__tail)', '.pu-cut__tail'], ['layers', '.pu-layerrow__head', '.pu-layerrow__tail']] as const) {
    assert.match(rule(file, start), /min-inline-size: 1\.8em;/, file);
    const end = css(file).split(`\n  ${tail} {`).slice(1).map((part) => part.split('}')[0]!).find((part) => part.includes('flex'))!;
    assert.match(end, /flex: 0 1 auto;/, file);
  }
  // With no room for both, the start alone.
  for (const [file, start, tail] of [['timeline', '.pu-timeline__title > .pu-cut__head:has(+ .pu-cut__tail)::after', '.pu-timeline__title > .pu-cut__tail'], ['layers', '.pu-layerrow__head::after', '.pu-layerrow__tail']] as const) {
    const narrow = css(file).split('@container pu-name (max-width: 8em) {')[1]!;
    assert.match(narrow.split(`${tail} {`)[1]!, /^\s*display: none;/, file);
    assert.match(narrow.split(`${start} {`)[1]!, /^\s*content: "…";\s*content: "…" \/ "";/, file);
  }
  assert.match(css('layers').split('\n  .pu-layerrow__name {')[1]!.split('}')[0]!, /line-height: 1\.4;/);
});
