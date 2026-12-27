// What a link to a page shows: the page's own words, one picture of the size it is asked for in, and one address for the page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { linked, LINK } from './link.ts';

const page = '<html><head><title>Dial · POP UI</title><meta name="description" content="A number under a thumb: &quot;large&quot; and $&amp; exact."/></head><body></body></html>';

test('a link shows the page’s own title and sentence, and says where the page and the picture are in whole addresses', () => {
  const html = linked(page, '/components/dial', '/link-0123456789.png');
  const said = Object.fromEntries([...html.matchAll(/<meta (?:property|name)="((?:og|twitter):[^"]+)" content="([^"]*)"\/>/g)].map(([, name, content]) => [name, content]));
  assert.deepEqual(said, {
    'og:type': 'website', 'og:url': 'https://ui.poppp.design/components/dial',
    'og:title': 'Dial · POP UI', 'og:description': 'A number under a thumb: &quot;large&quot; and $&amp; exact.',
    'og:image': 'https://ui.poppp.design/link-0123456789.png', 'og:image:width': '1200', 'og:image:height': '630', 'og:image:alt': LINK.alt,
    'twitter:card': 'summary_large_image', 'twitter:image': 'https://ui.poppp.design/link-0123456789.png',
  });
  assert.match(html, /<link rel="canonical" href="https:\/\/ui\.poppp\.design\/components\/dial"\/>/);
  assert.throws(() => linked('<head><title>Dial</title></head>', '/components/dial', '/a.png'), /\/components\/dial has no sentence of its own/);
});

test('the picture is as large as it says, and light enough for every place that shows one', () => {
  const body = readFileSync(new URL('../../docs/pictures/link.png', import.meta.url));
  assert.deepEqual([body.toString('latin1', 1, 4), body.readUInt32BE(16), body.readUInt32BE(20)], ['PNG', LINK.width, LINK.height]);
  assert.ok(body.length < 300_000, `${body.length} bytes`);
});
