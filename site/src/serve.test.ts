// The site's server: a script or a sheet whose name carries its content's hash is kept a year, immutable; the HTML and
// every other file are asked for again each time, so a deploy is seen at once and new HTML never meets an old script.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { cacheFor, createSite } from '../serve.mjs';

const YEAR = 'public, max-age=31536000, immutable';

test('cacheFor: a hashed script or sheet is kept a year, immutable; anything else is asked for again', () => {
  assert.equal(cacheFor('/out/page-7KQ2M4XA.js'), YEAR);
  assert.equal(cacheFor('/out/page-7KQ2M4XA.css'), YEAR);
  assert.equal(cacheFor('/out/type/face-7KQ2M4XA.woff2'), YEAR);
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

test('nothing outside the served folder, however the path is spelt; and the 404 page is never a 200', async () => {
  const base = mkdtempSync(path.join(tmpdir(), 'pop-ui-site-'));
  const root = path.join(base, 'out');
  mkdirSync(root);
  writeFileSync(path.join(root, 'index.html'), '<!doctype html><title>Page</title>');
  writeFileSync(path.join(root, '404.html'), '<!doctype html><title>Missing</title>');
  // A file just outside the folder: a path that reached it would be answered 200.
  writeFileSync(path.join(base, 'secret.txt'), 'not for the site');
  const server = createSite(root);
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address() as AddressInfo;
  // Sent as written: fetch would resolve the dots itself before sending.
  const status = (raw: string) =>
    new Promise<number>((done, fail) => {
      const asked = request({ host: '127.0.0.1', port, path: raw, method: 'GET' }, (answer) => {
        answer.resume();
        answer.on('end', () => done(answer.statusCode ?? 0));
      });
      asked.on('error', fail);
      asked.end();
    });
  try {
    for (const raw of ['/..%2fsecret.txt', '/%2e%2e%2fsecret.txt', '/..%2f..%2fpackage.json', '/%2e%2e%2f%2e%2e%2fpackage.json', '/x/..%2f..%2fsecret.txt'])
      assert.equal(await status(raw), 404, raw);
    assert.equal(await status('/404'), 404, '/404 is not a page');
    assert.equal(await status('/404.html'), 404);
    assert.equal(await status('/nothing-here'), 404);
    assert.equal(await status('/'), 200);
  } finally {
    await new Promise<void>((done) => server.close(() => done()));
    rmSync(base, { recursive: true, force: true });
  }
});

test('a browser that takes a compressed copy is sent it; the copy has no address of its own; every answer says noindex', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'pop-ui-site-'));
  mkdirSync(path.join(root, 'components'));
  for (const name of ['index.html', '404.html', 'components/dial.html', 'components/dial.md']) writeFileSync(path.join(root, name), 'plain');
  for (const [ending, text] of [['br', 'by brotli'], ['gz', 'by gzip']] as const) writeFileSync(path.join(root, `components/dial.html.${ending}`), text);
  const server = createSite(root);
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address() as AddressInfo;
  const ask = (pathname: string, takes = '') =>
    new Promise<{ status: number; packed: string | undefined; robots: string | string[] | undefined; body: string }>((done, fail) => {
      const asked = request({ host: '127.0.0.1', port, path: pathname, headers: { 'accept-encoding': takes } }, (answer) => {
        let body = '';
        answer.setEncoding('utf8').on('data', (more: string) => void (body += more));
        answer.on('end', () => done({ status: answer.statusCode ?? 0, packed: answer.headers['content-encoding'], robots: answer.headers['x-robots-tag'], body }));
      });
      asked.on('error', fail);
      asked.end();
    });
  try {
    assert.deepEqual(await ask('/components/dial', 'gzip, deflate, br, zstd'), { status: 200, packed: 'br', robots: 'noindex', body: 'by brotli' });
    assert.deepEqual(await ask('/components/dial/', 'gzip;q=1.0, br;q=0'), { status: 200, packed: 'gzip', robots: 'noindex', body: 'by gzip' });
    assert.deepEqual(await ask('/components/dial'), { status: 200, packed: undefined, robots: 'noindex', body: 'plain' });
    assert.deepEqual(await ask('/components/dial.md', 'br'), { status: 200, packed: undefined, robots: 'noindex', body: 'plain' }, 'where there is no copy, the file itself');
    assert.equal((await ask('/components/dial.html.br', 'br')).status, 404);
  } finally {
    await new Promise<void>((done) => server.close(() => done()));
    rmSync(root, { recursive: true, force: true });
  }
});

test('the policy lets a page draw a picture made in it, and nothing else from outside its own files', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'pop-ui-site-'));
  writeFileSync(path.join(root, 'index.html'), '<!doctype html><title>Page</title>');
  const server = createSite(root);
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  try {
    const answer = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
    await answer.arrayBuffer();
    const said = Object.fromEntries((answer.headers.get('content-security-policy') ?? '').split('; ').map((one) => [one.split(' ')[0], one.split(' ').slice(1).join(' ')]));
    assert.deepEqual(said, { 'default-src': "'self'", 'style-src': "'self' 'unsafe-inline'", 'img-src': "'self' data: blob:", 'base-uri': "'none'", 'form-action': "'none'", 'frame-ancestors': "'none'" });
  } finally {
    await new Promise<void>((done) => server.close(() => done()));
    rmSync(root, { recursive: true, force: true });
  }
});
