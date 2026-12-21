// The site's server: a script or a sheet whose name carries its content's hash is kept a year, immutable; the HTML and
// every other file are asked for again each time, so a deploy is seen at once and new HTML never meets an old script.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { cacheFor, createSite } from '../serve.mjs';

const YEAR = 'public, max-age=31536000, immutable';

test('cacheFor: a hashed script or sheet is kept a year, immutable; anything else is asked for again', () => {
  assert.equal(cacheFor('/out/page-7KQ2M4XA.js'), YEAR);
  assert.equal(cacheFor('/out/page-7KQ2M4XA.css'), YEAR);
  for (const file of ['/out/index.html', '/out/404.html', '/out/page.js', '/out/page.css', '/out/favicon.svg', '/out/page-7KQ2.js'])
    assert.equal(cacheFor(file), 'no-cache', file);
});

test('the server says so in its headers: the HTML no-cache, the hashed files a year and immutable', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'pop-ui-site-'));
  for (const [name, text] of [
    ['index.html', '<!doctype html><title>Page</title>'],
    ['404.html', '<!doctype html><title>Missing</title>'],
    ['page-7KQ2M4XA.js', 'export {};'],
    ['page-7KQ2M4XA.css', 'body{}'],
    ['favicon.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>'],
  ] as const)
    writeFileSync(path.join(root, name), text);
  const server = createSite(root);
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address() as AddressInfo;
  const headers = async (pathname: string) => {
    const answer = await fetch(`http://127.0.0.1:${port}${pathname}`);
    await answer.arrayBuffer();
    return { status: answer.status, cache: answer.headers.get('cache-control'), type: answer.headers.get('content-type') };
  };
  try {
    assert.deepEqual(await headers('/'), { status: 200, cache: 'no-cache', type: 'text/html; charset=utf-8' });
    assert.deepEqual(await headers('/index.html'), { status: 200, cache: 'no-cache', type: 'text/html; charset=utf-8' });
    assert.deepEqual(await headers('/page-7KQ2M4XA.js'), { status: 200, cache: YEAR, type: 'text/javascript; charset=utf-8' });
    assert.deepEqual(await headers('/page-7KQ2M4XA.css'), { status: 200, cache: YEAR, type: 'text/css; charset=utf-8' });
    assert.deepEqual(await headers('/favicon.svg'), { status: 200, cache: 'no-cache', type: 'image/svg+xml' });
    assert.deepEqual(await headers('/page.js'), { status: 404, cache: 'no-cache', type: 'text/html; charset=utf-8' }, 'an old name is gone, not kept');
  } finally {
    await new Promise<void>((done) => server.close(() => done()));
    rmSync(root, { recursive: true, force: true });
  }
});
