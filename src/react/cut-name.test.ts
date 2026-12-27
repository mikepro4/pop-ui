// A long name cut in its middle: never through a letter as a person counts them, nor through letters that join, nor where the
// two parts would then stand the wrong way round. With the browser's own segmenter and without it.
import { mount, cleanup } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { cutHalves } from './cut-name.ts';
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

test('where there is little room the end is a word or two, and the start keeps at least as much', () => {
  for (const [name, end] of [['What a phone can do', 'can do'], ['Harbour lights at dusk 2026 final', 'final'], ['Price line of the year 2024', 'ar 2024'], ['abcdefghijklmnopqrstuvwxyz', 'tuvwxyz']] as const) {
    const cut = middleCut(name, 7)!;
    assert.deepEqual([cut.head + cut.tail, cut.tail], [name, end]);
  }
  for (let long = 17; long < 60; long += 1)
    for (const word of [3, 6, 9, 30]) {
      const name = Array.from({ length: long }, (_, i) => (i % word === word - 1 ? ' ' : 'n')).join('');
      const { head, tail } = middleCut(name, 7)!;
      assert.ok(tail.length <= 8 && head.length > tail.length, `${long}, ${word}: ${head}|${tail}`);
    }
});

test('a row draws both cuts: the start, what a wide line keeps of the end besides, and the end; together they are the name', () => {
  for (const [name, halves] of [
    ['What a phone can do', ['What a |phone ', 'can do']],
    ['Harbour lights at dusk 2026 final', ['Harbour lights at dusk |2026 ', 'final']],
    // Cut in one place at every width: one start.
    ['Harbour lighthouse midnight', ['Harbour lighthouse ', 'midnight']],
    ['Sixteen letters!', ['Sixteen letters!']],
  ] as const) {
    const m = mount(h(Timeline, { rows: [{ id: 'a', kind: 'bar', name, start: 0, end: 1 }], length: 2, fps: 30, time: 0, onTime() {} } as never));
    const title = m.find('.pu-timeline__title')!;
    assert.equal(title.textContent, name);
    assert.deepEqual([...title.children].map((half) => (half.children.length ? [...half.children].map((part) => part.textContent).join('|') : half.textContent)), halves);
    m.unmount();
  }
});

test('of letters as wide as they are tall the end keeps fewer: 4 in a narrow line and 7 in a wide one, or a word near there', () => {
  const partsOf = (name: string): string[] => {
    const m = mount(h('p', null, cutHalves(name)));
    const all = m.all('.pu-cut__start, .pu-cut__more, .pu-cut__head:not(:has(*)), .pu-cut__tail').map((one) => one.textContent);
    m.unmount();
    return all;
  };
  bothWays((how) => {
    for (const parts of [
      ['背景の写真 港の夕暮れの灯', 'りと揺', 'れる船影'],
      ['第三幕海港黄昏时分的灯光与', '摇曳的', '船影远景'],
      ['항구의 저녁 불빛과 흔들리는 ', '배 그림자 ', '최종'],
      ['港の夕暮れの灯りと揺れる船 ', '最終版 ', '2026'],
      // One or two of them in a name of others are in the room there is.
      ['Harbour lights at dusk over ', 'the ', 'bay 🌅🌊'],
      ['Opening shot of ', 'the ha', 'rbour 港'],
      // A family is one letter, however many it is made of.
      ['Harbour lights at ', 'dusk ', 'for us 👩‍👩‍👧‍👦'],
    ]) assert.deepEqual(partsOf(parts.join('')), parts, how);
  });
});

test('what is cut says so at any width, and its box holds the feet of the letters', () => {
  const css = (name: string): string => readFileSync(new URL(`../styles/components/${name}.css`, import.meta.url), 'utf8');
  const rule = (text: string, selector: string): string => text.split(`${selector} {`)[1]!.split('}')[0]!;
  const cut = css('cut-name');
  // The start keeps a letter and its ellipsis, and only then the end gives way, at an ellipsis of its own.
  assert.match(rule(cut, '.pu-cut__head:has(+ .pu-cut__tail)'), /flex-shrink: 10000;\s*min-inline-size: 1\.8em;/);
  assert.match(rule(cut, '.pu-cut__head,\n  .pu-cut__tail'), /flex: 0 1 auto;[\s\S]*text-overflow: ellipsis;/);
  // With no room for both, the start alone.
  const narrow = cut.split('@container pu-name (max-width: 9em) {')[1]!;
  assert.match(rule(narrow, '.pu-cut__tail'), /^\s*display: none;/);
  assert.match(rule(narrow, '.pu-cut__head:has(+ .pu-cut__tail)::after'), /^\s*content: "…";\s*content: "…" \/ "";/);
  // Each of the lists' names is the line these steps are taken by.
  for (const [file, name] of [['layers', '\n  .pu-layerrow__name'], ['timeline', '\n  .pu-timeline__title']] as const) assert.match(rule(css(file), name), /container: pu-name \/ inline-size;/, file);
  assert.match(rule(css('layers'), '\n  .pu-layerrow__name'), /line-height: 1\.4;/);
});
