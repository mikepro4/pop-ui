// Words as they were written: paragraphs, values as chips, nothing else; and words that arrive are added to what stands.
import { dom } from './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToString } from 'react-dom/server';
import { paragraphsOf, PlainText, runsOf } from './talk-text.ts';

afterEach(cleanup);

const drawn = (text: string): string => mount(h(PlainText, { text })).host.innerHTML;

test('a blank line parts paragraphs; what stands round the text is none, however its lines end', () => {
  assert.deepEqual(paragraphsOf('One\nand still one\n\n  \nTwo\r\n\r\nThree\n\n'), ['One\nand still one', 'Two', 'Three']);
  assert.deepEqual(paragraphsOf(''), []);
  assert.deepEqual(paragraphsOf(' \n\n '), []);
});

test('a value in backticks is a chip, on one line; a backtick alone is a backtick', () => {
  const chips = (text: string): string[] => runsOf(text).filter((_, i) => i % 2);
  assert.deepEqual(runsOf('Set `opacity` to `40 %`.'), ['Set ', 'opacity', ' to ', '40 %', '.']);
  assert.deepEqual(chips('`one``two`'), ['one', 'two']);
  for (const text of ['It takes 5 `s', '``', '`\n`', '```', 'no value']) {
    assert.deepEqual(chips(text).filter(Boolean), [], text);
    assert.equal(runsOf(text).join(''), text);
  }
  assert.equal(drawn('Set `opacity` to 40.'), '<p class="pu-talk__paragraph" dir="auto"><span>Set </span><code class="pu-talk__value" dir="auto">opacity</code><span> to 40.</span></p>');
});

test('a value has a direction of its own, and only one longer than a line may be is broken', () => {
  const m = mount(h(PlainText, { text: '`0.4 s` \u05d5\u05d0\u05d6 `opacity: from 0.4 to 1.0` \u05d5 `https://example.com/a/long/address`' }));
  const values = Array.from(m.host.querySelectorAll('code'));
  assert.deepEqual(values.map((one) => [one.getAttribute('dir'), one.hasAttribute('data-long')]), [['auto', false], ['auto', false], ['auto', true]]);
});

test('nothing else is read into it: a link, markup and HTML stay text', () => {
  const text = 'See https://example.com/a?b=1 and **this** <img src=x onerror=alert(1)>\n# not a head\n- not a list';
  const m = mount(h(PlainText, { text }));
  assert.equal(m.host.textContent, text);
  assert.ok(!m.host.querySelector('a, img, strong, h1, ul'));
  assert.ok(!renderToString(h(PlainText, { text })).includes('<img'));
});

test('each paragraph reads its own way', () => {
  const m = mount(h(PlainText, { text: 'One\n\nשלום עולם\n\nTwo' }));
  assert.deepEqual(Array.from(m.host.children).map((p) => p.getAttribute('dir')), ['auto', 'auto', 'auto']);
});

test('a paragraph whose words are the same is not read again as the next one grows', (t) => {
  const stands = 'Its `opacity` ends at 1.';
  const m = mount(h(PlainText, { text: `${stands}\n\nThe glow` }));
  const split = t.mock.method(String.prototype, 'split');
  m.render(h(PlainText, { text: `${stands}\n\nThe glow follows` }));
  const read = split.mock.calls.map((call) => String(call.this));
  split.mock.restore();
  assert.ok(read.includes('The glow follows'));
  assert.ok(!read.includes(stands));
});

test('words that arrive are added to the text that stands: no text node before them is written again', () => {
  const whole = 'The title eases in. Its `opacity` ends at 1.\n\nThe glow follows it.';
  const m = mount(h(PlainText, { text: 'The' }));
  const wrote: string[] = [];
  const data = Object.getOwnPropertyDescriptor(dom.CharacterData.prototype, 'data')!;
  const standing = m.host.querySelector('span')!.firstChild as Text;
  // A selection holds to a text node and a place in it: written whole again, the node would lose both.
  Object.defineProperty(standing, 'data', { configurable: true, get: () => data.get!.call(standing) as string, set: (value: string) => void (wrote.push(value), data.set!.call(standing, value)) });
  let added = 0;
  standing.appendData = (more: string) => {
    added += 1;
    data.set!.call(standing, (data.get!.call(standing) as string) + more);
  };
  for (let i = 4; i <= whole.length; i += 1) {
    m.render(h(PlainText, { text: whole.slice(0, i) }));
    assert.ok(m.host.querySelector('span')!.firstChild === standing);
  }
  assert.equal(m.host.innerHTML, '<p class="pu-talk__paragraph" dir="auto"><span>The title eases in. Its </span><code class="pu-talk__value" dir="auto">opacity</code><span> ends at 1.</span></p><p class="pu-talk__paragraph" dir="auto"><span>The glow follows it.</span></p>');
  assert.deepEqual(wrote, []);
  assert.ok(added > 10);

  // A text that is not the same words with more after them is another text.
  m.render(h(PlainText, { text: 'Another answer.' }));
  assert.equal(m.host.textContent, 'Another answer.');
  m.render(h(PlainText, { text: 'Another' }));
  assert.equal(m.host.textContent, 'Another');
  // Something of the browser's (a translation) put an element in place of the words: they are written again.
  m.host.querySelector('span')!.innerHTML = '<font>Otra</font>';
  m.render(h(PlainText, { text: 'Another one' }));
  assert.equal(m.host.innerHTML, '<p class="pu-talk__paragraph" dir="auto"><span>Another one</span></p>');
  m.render(h(PlainText, { text: '' }));
  assert.equal(m.host.innerHTML, '');
});
