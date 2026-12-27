// The audit as it is run, on three pages of its own: one with a real fault of each kind, the same page mended, and one of what only
// looks like a fault. It needs a Chrome; where there is none these tests are passed over, but never in CI.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { audit } from './audit.ts';
import { CannotRun, findChrome, startChrome } from './chrome.ts';
import { GUARD } from './guard.ts';
import { readOptions } from './options.ts';
import { RULES } from './rules/rule.ts';

const page = (name: string): string => new URL(`./fixtures/${name}.html`, import.meta.url).href;
/** Nothing is asked of any other computer. */
const ALONE = ['--chrome-flag', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost , EXCLUDE 127.0.0.1'];
const hasChrome = ((): boolean => {
  try {
    return Boolean(findChrome());
  } catch {
    return false;
  }
})();
if (process.env.CI) assert.ok(hasChrome, 'CI has a Chrome');
const skip = hasChrome ? false : 'there is no Chrome here';
const CLI = fileURLToPath(new URL('../cli.ts', import.meta.url));

/** Pages as an application serves them, by their paths: a page, an answer with another number (and so late, in ms; of 300 to 399, it leads to what stands in the page's place), or none that ever comes (null). `asked` is all that was asked for. */
async function served(pages: Record<string, string | [status: number, page: string, late?: number] | null>, work: (address: string, asked: string[]) => Promise<void>): Promise<void> {
  const asked: string[] = [];
  const server = createServer(({ url = '' }, answer) => {
    asked.push(decodeURIComponent(url));
    const name = url.replace(/\?.*/, '');
    const page = pages[name];
    if (page === null) return;
    const [status, words, late = 0] = typeof page === 'string' ? [200, page] : (page ?? [404, '']);
    answer.writeHead(status, { 'content-type': name.endsWith('.js') ? 'text/javascript' : name.endsWith('.css') ? 'text/css' : 'text/html; charset=utf-8', ...(status >= 300 && status < 400 ? { location: words } : {}) });
    setTimeout(() => answer.end(words.replaceAll('{port}', String((server.address() as AddressInfo).port))), late);
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  try {
    await work(`http://localhost:${(server.address() as AddressInfo).port}/`, asked);
  } finally {
    server.close();
    server.closeAllConnections();
  }
}
/** One look at one page of those, by the rules named. */
const looked = (address: string, rules: string) => audit(readOptions([address, '--views', 'desk-light', '--only', rules, ...ALONE]));
const until = async (is: () => boolean, most: number): Promise<boolean> => {
  for (const end = Date.now() + most; Date.now() < end; await new Promise((done) => setTimeout(done, 50))) if (is()) return true;
  return is();
};

test('it finds the one fault of each kind, where it is, and says how much it is off', { skip }, async () => {
  const { kinds, pages } = await audit(readOptions([page('faults'), '--views', 'desk,360', ...ALONE]));
  assert.ok(pages[0]!.controls >= 10 && pages[0]!.texts >= 15);
  const said = kinds.map(({ rule, says, places }) => [rule, places.map((one) => one.selector).join(' | '), says.replace(/#[0-9a-f]{6}/g, '#')]);
  const of = (rule: string) => said.filter(([name]) => name === rule).map(([, ...rest]) => rest);
  // (The page has no part of the kit, which the first rule is about: it has a test of its own.)
  assert.deepEqual([...new Set(said.map(([rule]) => rule))], RULES.slice(1));
  assert.deepEqual(of('keyboard'), [
    ['.code', 'Tab does not get out of it, nor does Esc'],
    ['.nav__link[href="#films"] | .nav__link[href="#pricing"] | .nav__link[href="#help"]', 'the keyboard comes here, and not one pixel shows it'],
  ]);
  assert.deepEqual(of('name'), [
    ['.row:nth-of-type(4) > .icon | .row:nth-of-type(5) > .icon', 'no name: a screen reader says “button”, and no more'],
    ['.switch', 'a switch that does not say whether it is on'],
    ['.cell', 'the keyboard stops here, and nothing says what it is'],
  ]);
  assert.deepEqual(of('sideways'), [['.table', 'at 360 px the page scrolls sideways by 296: this is 640 px wide']]);
  assert.deepEqual(of('contrast').map(([where]) => where), ['h1', '.quiet', '.quiet', '.field']);
  assert.match(of('contrast').map(([, says]) => says).join('\n'), /^1\.3\d to 1 .*\n2\.41 to 1 \(# on #\)\n2\.96 to 1 \(# on #\)\nthe placeholder is 4\.\d\d to 1/);
  assert.deepEqual(of('target'), [['.row:nth-of-type(4) > .icon | .row:nth-of-type(5) > .icon', '18 × 18 px to press']]);
  assert.deepEqual(of('menu'), [['.row:nth-of-type(8)', 'a right click opens the browser’s menu']]);
  assert.equal(of('option').length, 1);
  assert.match(of('option')[0]![1]!, /^it stands on [23] lines$/);
  assert.equal(of('pill').length, 1);
  // By a pixel or two more or less, as the computer's own typeface is drawn.
  assert.match(of('pill')[0]!.join(), /^\.button,its word is [3-6](?:\.\d)? px too low$/);
  assert.deepEqual(of('circle'), [['.avatar', 'a circle of 40 × 34 px']]);
  assert.deepEqual(of('edge'), [['.note', 'a coloured line of 4 px along the left edge of a rounded shape']]);
});

for (const [name, what] of [['clean', 'the same page mended'], ['alike', 'what only looks like a fault']] as const)
  test(`it says nothing of ${what}`, { skip }, async () => {
    const { kinds } = await audit(readOptions([page(name), ...ALONE]));
    assert.deepEqual(kinds.map(({ rule, says, places }) => `${rule}: ${says} at ${places.map((one) => `${one.selector} ${one.where}`).join(', ')}`), []);
  });

test('a page’s reset outside any layer is told once: what of it wins over the parts, how many it reaches, and the file to mend. What only comes of it is not told; in a layer nothing is', { skip }, () => {
  const reset = '*, *::before { box-sizing: border-box; margin: 0; padding: 0 } a { color: inherit } [type="button"] { font-weight: 700 }';
  const of = (sheet: string): string => `<!doctype html><link rel="stylesheet" href="${sheet}"><link rel="stylesheet" href="/print.css" media="print"><style>
      @layer reset, pop-ui;
      @layer pop-ui { :root { --pu-ink-rgb: 23 24 28 } .pu-button { margin: 0 4px; padding: 0 12px; height: 28px; border: 0; font: 500 13px/1 sans-serif } .pu-row { display: flex; margin: 8px 0; padding: 0 8px } }
      p { margin: 0 }
    </style><h1>Low tide</h1><p>A <button>word</button></p><div class="pu-row"><button class="pu-button" type="button">Play</button><button class="pu-button pu-loop" type="button">Loop</button></div>`;
  return served({
    '/': of('/chunks/%5Broot%5D__1.css?v=3'),
    '/built': of('/chunks/1a2b.css'),
    '/written': of(`data:text/css,${encodeURIComponent(reset)}`),
    '/mended': of('/chunks/layered.css'),
    // As Next.js gives it out while one works on it: every file in one, each with its name before it.
    '/chunks/%5Broot%5D__1.css': `/* [project]/app/type.css [app-client] (css) */\nh1 { font-size: 40px }\n/* [project]/app/globals.css [app-client] (css) */\n${reset} main, body { button { font-size: 20px } }`,
    '/chunks/1a2b.css': reset,
    '/chunks/layered.css': `@layer reset { ${reset} }`,
    '/print.css': 'button { display: none }',
  }, async (address) => {
    const { kinds } = await looked(address, 'styles,target');
    assert.deepEqual(kinds.map(({ rule, says, needs, todo, places }) => ({ rule, says, needs, todo, places: places.map((one) => one.selector) })), [{
      rule: 'styles',
      says: '* { margin: 0px; padding: 0px } in app/globals.css and 2 more are outside any layer and so win over the parts’ own styles: 2 of their 3 elements look otherwise',
      needs: null,
      todo: 'put what is said of bare elements in app/globals.css into @layer reset { … }, which the parts’ stylesheet sets before its own. All else is looked at with that done',
      places: ['.pu-button:nth-of-type(1)'],
    }]);
    assert.deepEqual((await looked(address, 'target')).kinds.map(({ rule, says }) => `${rule}: ${says}`), ['target: it touches “Loop”'], 'which comes of it');
    assert.match((await looked(`${address}built`, 'styles')).kinds[0]!.says, / in 1a2b\.css and 1 more are /);
    assert.match((await looked(`${address}written`, 'styles')).kinds[0]!.says, / in the page itself and 1 more are /);
    assert.deepEqual((await looked(`${address}mended`, 'styles,target')).kinds, []);
  });
});

test('what a grid or a row keeps as wide as what it holds is told to give way, where that is enough', { skip }, () => {
  // A card at the end of the page's line. It holds a drawing that is as wide as it is let, and asks for 900 px where nothing says how wide.
  const of = (round: string, holds: string): string => `<!doctype html><meta name="viewport" content="width=device-width"><style>
      .round { ${round}; width: 300px; margin: 0 0 0 auto } .drawing { container-type: inline-size; contain-intrinsic-inline-size: 900px; height: 80px } .long { width: 900px; height: 80px }
    </style><h1>Low tide</h1><div class="round"><div class="card"><div class="${holds}"></div></div></div>`;
  return served({ '/': of('display: grid', 'drawing'), '/row': of('display: flex', 'drawing'), '/long': of('display: grid', 'long') }, async (address) => {
    const told = async (path: string): Promise<string[][]> => (await looked(address + path, 'sideways')).kinds.map(({ says, todo, places }) => [places.map((one) => one.selector).join(), says, todo]);
    const [says, enough] = ['at 1280 px the page scrolls sideways by 592: this stands 592 px past the edge', 'min-width: 0 on it: a grid or a row makes nothing narrower than what it holds until that is said'];
    assert.deepEqual(await told(''), [['.card', says, enough]]);
    assert.deepEqual(await told('row'), [['.card', says, enough]]);
    assert.deepEqual(await told('long'), [['.card', says, 'move it in, or cut it off (overflow: clip)']], 'it would stand out of its card');
  });
});

test('what it is told to leave alone it leaves alone', { skip }, async () => {
  const { kinds } = await audit(readOptions([page('faults'), '--views', 'desk-light', '--only', 'name,circle,edge,contrast', '--ignore', 'edge', '--ignore', '.row', '--ignore', 'contrast:.hero, .avatar', ...ALONE]));
  assert.deepEqual(kinds.map(({ rule, places }) => `${rule} ${places.map((one) => one.selector).join()}`), ['name .cell', 'contrast .quiet', 'circle .avatar']);
});

test('the command ends with 1 where something was found, 0 where nothing was, and 2 where it could not look', { skip }, () => {
  const run = (...words: string[]) => spawnSync(process.execPath, [CLI, 'audit', ...words, ...ALONE], { encoding: 'utf8' });
  const found = run(page('faults'), '--views', 'desk-light', '--only', 'circle', '--json');
  assert.equal(found.status, 1, found.stderr);
  assert.equal((JSON.parse(found.stdout) as { faults: unknown[] }).faults.length, 1);
  const none = run(page('clean'), '--views', 'desk-light', '--only', 'circle');
  assert.equal(none.status, 0, none.stderr);
  assert.match(none.stdout, /Nothing found\./);
  const unknown = run('http://localhost:9/', '--views', 'desk-light');
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /^http:\/\/localhost:9\/ did not answer \(/);
  const wrong = run(page('clean'), '--ignore', '.a[');
  assert.equal(wrong.status, 2);
  assert.match(wrong.stderr, /^--ignore \.a\[: this is no selector, and no rule\.\n$/);
});

test('a page that is not there is said to be not there', { skip }, () =>
  served({ '/': [404, '<h1>Not here</h1>'] }, async (address) => {
    const { pages } = await looked(address, 'circle');
    assert.equal(pages[0]!.status, 404);
  }));

test('a link that says it opens a menu and leads to another page is not pressed, and a tag may have a colon in it', { skip }, () =>
  served({ '/': '<h1>Low tide</h1><a href="/films" aria-haspopup="true">Films</a> <a href="#more" aria-haspopup="true">More</a><p><o:p style="color: #ccc">Words out of a letter</o:p></p>' }, async (address, asked) => {
    const { kinds, pages } = await looked(address, 'contrast,option');
    assert.deepEqual(kinds.map(({ rule, places }) => [rule, places.map((one) => one.selector).join()]), [['contrast', 'o\\:p']]);
    assert.ok(!asked.includes('/films'), asked.join(' '));
    assert.deepEqual(pages[0]!.notes, ['has a link that says it opens a menu, and leads to another page. It was not pressed, nor its menu looked at: a[href="/films"]']);
  }));

test('a frame of another site has the guard before its first script, and one in it too', { skip }, () =>
  served({
    '/': '<h1>Low tide</h1><iframe src="http://127.0.0.1:{port}/frame" title="A frame"></iframe>',
    '/frame': '<script>fetch("/said?frame " + String(print))</script><iframe src="http://localhost:{port}/deep"></iframe>',
    '/deep': '<script>Promise.allSettled([navigator.credentials.get({}), navigator.mediaDevices.getDisplayMedia()]).then((all) => fetch("/said?deep " + String(print) + all.map((one) => " " + one.reason?.message)))</script>',
    '/said': '',
  }, async (address, asked) => {
    const { pages, kinds } = await looked(address, 'name');
    assert.deepEqual(asked.filter((one) => one.startsWith('/said')).sort(), ['/said?deep () => undefined Not while it is looked at., Not while it is looked at.', '/said?frame () => undefined'], 'print is the guard’s, in both');
    assert.deepEqual(kinds, []);
    assert.deepEqual(pages[0]!.notes, ['has a frame in it: what is in a frame is looked at only by its own address.']);
  }));

/** Ways for a page to open a tab, by a press on something of its own. In some the tab keeps its opener, and stands in the same thread; the three with a key held, or of the middle button, are not let through. */
const TABS = {
  blank: '<a href="/tab?blank" target="_blank"></a>',
  named: '<a href="/tab?named" target="films"></a>',
  opener: '<a href="/tab?opener" target="_blank" rel="opener"></a>',
  form: '<form action="/tab" target="more"><input name="form" type="hidden"></form>',
  meta: '<a href="/tab?meta"></a>',
  shift: '<a href="/tab?shift"></a>',
  middle: '<a href="/tab?middle"></a>',
  written: '',
  picture: '',
} as const;
const BY: Partial<Record<keyof typeof TABS, string>> = {
  form: 'on.requestSubmit()',
  meta: 'on.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, metaKey: true, ctrlKey: true }))',
  shift: 'on.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, shiftKey: true }))',
  middle: 'on.dispatchEvent(new MouseEvent("auxclick", { button: 1 }))',
  written: 'document.open("/tab?written", "written", "")',
  picture: 'documentPictureInPicture.requestWindow().then((one) => one.document.body.append(Object.assign(one.document.createElement("script"), { textContent: "opener.fetch(\'/said?picture \' + String(print))" })))',
};

test('a tab that the page opens has the guard before its first script, in whatever way it is opened, and the audit goes on', { skip }, () =>
  served({
    '/': `<h1>Low tide</h1>${Object.entries(TABS).map(([way, html]) => `<div class="${way}">${html}</div><button class="open-${way}" aria-haspopup="menu">Open ${way}</button>`).join('')}<script>
      const by = {${Object.entries(BY).map(([way, does]) => `${way}: (on) => ${does}`).join(', ')}};
      for (const one of document.querySelectorAll('button')) one.onclick = () => { const way = one.className.slice(5), on = document.querySelector('.' + way).firstChild; fetch('/pressed?' + way); (by[way] ?? (() => on.click()))(on); };
    </script>`,
    '/focus': '<h1>Low tide</h1><button onfocus="document.querySelector(\'a\').click()">Open</button><a href="/tab?focus" target="focus">Films</a><button>Last</button>',
    '/tab': '<script>fetch("/said?" + location.search.slice(1) + " " + String(print)); alert("Here I am")</script><h1>Films</h1>',
    '/said': '',
    '/pressed': '',
  }, async (address, asked) => {
    const from = Date.now();
    assert.deepEqual((await looked(address, 'option')).kinds, []);
    assert.deepEqual((await looked(`${address}focus`, 'keyboard')).pages[0]!.notes, []);
    assert.ok(Date.now() - from < 100_000, `${Date.now() - from} ms`);
    assert.deepEqual(asked.filter((one) => one.startsWith('/pressed')).map((one) => one.slice(9)).sort(), Object.keys(TABS).sort());
    assert.deepEqual(asked.filter((one) => one.startsWith('/said') && !one.endsWith(' () => undefined')), [], 'whatever ran in one of them ran with the guard over it');
    assert.deepEqual(asked.filter((one) => /^\/tab\?(?:meta|shift|middle)$/.test(one)), []);
  }));

test('a page that waits for its worker is looked at once the worker has come', { skip }, () =>
  served({
    '/': '<h1>Low tide</h1><p>One moment</p><img src="/late" alt=""><script>navigator.serviceWorker.register("/worker.js").then(() => navigator.serviceWorker.ready).then(() => { document.querySelector("p").outerHTML = `<p style="color: #ccc">Too faint to read</p>`; })</script>',
    '/worker.js': 'addEventListener("activate", (event) => event.waitUntil(clients.claim()));',
    '/late': [404, '', 1500],
  }, async (address) => {
    assert.deepEqual((await looked(address, 'contrast')).kinds.map((one) => one.places.map((spot) => spot.words)), [['Too faint to read']]);
  }));

test('an address of another program is not gone to: by the page, by a frame in it, by a tab it opens', { skip }, () => {
  const goes = (who: string, how: string) => `<h1>Low tide</h1><script>navigation.addEventListener("navigate", ({ destination, defaultPrevented }) => fetch("/said?${who} " + destination.url + " " + defaultPrevented))</script>${how}`;
  return served({
    '/': goes('page', '<script>location.href = "popui-nobody:hello"</script><iframe src="http://127.0.0.1:{port}/frame" title="A frame"></iframe>'),
    '/frame': goes('frame', '<meta http-equiv="refresh" content="0; url=popui-nobody:hello">'),
    '/said': '',
  }, async (address, asked) => {
    const { pages } = await looked(address, 'contrast');
    assert.equal(pages[0]!.led, address);
    assert.deepEqual(asked.filter((one) => one.startsWith('/said')).sort(), ['/said?frame popui-nobody:hello true', '/said?page popui-nobody:hello true']);
  });
});

// Were the audit wrong, this would open the mail program of whoever runs it: it is for a computer that is nobody's. What Chrome
// opens there is said by programs of the system's names that stand before them, and only write down what they are asked.
const isNobodys = Boolean(process.env.CI) && process.platform === 'linux';
test('nobody’s mail program is opened, in whatever way a page goes to it', { skip: skip || (!isNobodys && 'for CI alone') }, () =>
  served({
    '/page': '<h1>Low tide</h1><script>location.href = "mailto:page@example.org"</script>',
    '/': `<h1>Low tide</h1><script>location.href = "mailto:href@example.org"</script><iframe src="mailto:frame@example.org" title="A"></iframe><iframe sandbox="allow-scripts allow-popups allow-top-navigation" srcdoc="<script>location.href = 'mailto:boxed@example.org'</script>" title="B"></iframe><iframe src="/answered" title="C"></iframe><a href="mailto:tab@example.org" target="mail">Write</a><button aria-haspopup="menu" onclick="document.querySelector('a').click()">Open</button>`,
    '/answered': [302, 'mailto:answered@example.org'],
  }, async (address, asked) => {
    const dir = mkdtempSync(path.join(tmpdir(), 'pop-ui-mail-'));
    const PATH = process.env.PATH;
    const said = (): string => (existsSync(path.join(dir, 'said')) ? readFileSync(path.join(dir, 'said'), 'utf8') : '');
    for (const [name, answer] of Object.entries({ 'xdg-email': '', 'xdg-open': '', 'xdg-mime': 'echo nobody.desktop', 'xdg-settings': 'echo no' }))
      writeFileSync(path.join(dir, name), `#!/bin/sh\necho "${name} $*" >> "${dir}/said"\n${answer}\n`, { mode: 0o755 });
    process.env.PATH = `${dir}:${PATH}`;
    try {
      // First without what holds it back, in a profile of its own: so it would be.
      const bare = await startChrome(findChrome(), [`--user-data-dir=${path.join(dir, 'profile')}`, ALONE[1]!]);
      const { browserContextId } = await bare.send('Target.createBrowserContext', { disposeOnDetach: false });
      await bare.send('Target.createTarget', { url: `${address}page`, browserContextId, width: 800, height: 600 });
      await until(() => said().includes('xdg-email'), 15_000);
      await bare.stop();
      assert.match(said(), /^xdg-email mailto:page@example\.org$/m);
      await looked(address, 'option');
      assert.ok(asked.includes('/answered'), asked.join(' '));
      assert.deepEqual(said().split('\n').filter((one) => /^xdg-(?:email|open)/.test(one)), ['xdg-email mailto:page@example.org']);
    } finally {
      process.env.PATH = PATH;
      rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    }
  }));

test('where the keyboard is lost on its way, the page is said to be walked only so far', { skip }, () =>
  served({ '/': '<h1>Low tide</h1><button class="one">One</button><button class="two" onfocus="this.blur()">Two</button><button class="three">Three</button>', '/whole': '<h1>Low tide</h1><button>One</button><button>Two</button>' }, async (address) => {
    assert.deepEqual((await looked(address, 'keyboard')).pages[0]!.notes, ['loses the keyboard between .one and .two: from there on it was not walked.']);
    assert.deepEqual((await looked(`${address}whole`, 'keyboard')).pages[0]!.notes, []);
  }));

test('the keyboard is not lost where it does not go: on a link in a text that is edited, behind a dialog that is open', { skip }, () =>
  served({
    '/': '<h1>Low tide</h1><button>One</button><div contenteditable role="textbox" aria-label="Text">Words, and <a href="/films">a link</a> among them</div>',
    '/dialog': '<h1>Low tide</h1><button>One</button><a href="/films">Films</a><dialog aria-label="Before you go on"><button>Yes</button><button>No</button></dialog><script>document.querySelector("dialog").showModal()</script>',
    '/trap': '<h1>Low tide</h1><button>One</button><div role="dialog" aria-modal="true" aria-label="Before you go on"><button>Yes</button><button>No</button></div><script>const [one, yes, no] = document.querySelectorAll("button"); yes.focus(); addEventListener("keydown", (event) => { if (event.key !== "Tab") return; event.preventDefault(); (document.activeElement === yes ? no : yes).focus(); })</script>',
  }, async (address) => {
    const behind = 'has a dialog open that keeps the keyboard: what is behind it was not walked.';
    for (const [page, notes] of [['', []], ['dialog', [behind]], ['trap', [behind]]] as const) assert.deepEqual((await looked(address + page, 'keyboard')).pages[0]!.notes, notes, page);
  }));

test('a page that goes elsewhere while it is looked at is told of in a line', { skip }, () =>
  served({
    '/': '<h1>Low tide</h1><button aria-haspopup="menu" onclick="location = \'/films\'">Films</button>',
    '/films': '<h1>Films</h1>',
    '/again': '<h1>Low tide</h1><button aria-haspopup="menu" onclick="location.reload()">Again</button>',
    '/focus': '<h1>Low tide</h1><button onfocus="location.href = \'/films\'">One</button><button>Two</button>',
    '/scroll': '<h1>Low tide</h1><p style="height: 400vh">Far</p><script>addEventListener("scroll", () => { location.href = "/films"; })</script>',
  }, async (address) => {
    const told = (words: string) => (error: Error) => error instanceof CannotRun && error.message.startsWith(words);
    await assert.rejects(looked(address, 'option'), told(`${address} goes on to ${address}films while it is looked at.`));
    await assert.rejects(looked(`${address}focus`, 'keyboard'), told(`${address}focus goes on to ${address}films while it is looked at.`));
    await assert.rejects(looked(`${address}scroll`, 'contrast'), told(`${address}scroll goes on to ${address}films while it is looked at.`));
    await assert.rejects(looked(`${address}again`, 'option'), told(`${address}again is loaded anew again and again`));
  }));

test('a view that takes too long is said to be missing, and what the others have found stands', { skip }, () =>
  served({ '/': '<!doctype html><html lang="en"><title>Slow</title><main><h1>Slow</h1><p style="color: #ccc">Too faint to read.</p></main><script>if (matchMedia("(prefers-color-scheme: dark)").matches) addEventListener("load", () => setTimeout(() => { while (true); }));</script></html>' }, async (address) => {
    const { kinds, pages, isWhole } = await audit(readOptions([address, '--views', 'desk', '--only', 'contrast', ...ALONE]), { longest: 12_000 });
    assert.equal(isWhole, false);
    assert.deepEqual(pages[0]!.notes, ['took longer than 0.2 minutes as desk-dark: that view is missing here. Ask for it alone: --views desk-dark']);
    assert.deepEqual(kinds.map((one) => [one.rule, one.places.map((spot) => spot.words)]), [['contrast', ['Too faint to read.']]]);
  }));

test('nothing of the clipboard and no print is asked for by the old commands of a text either', () => {
  const done: string[] = [];
  class Document {
    execCommand(name: string): boolean {
      return done.push(name) > 0;
    }
  }
  const none = class {};
  const page: Record<string, unknown> = { Document, EventTarget: class { dispatchEvent(): void {} }, Navigator: none, HTMLElement: class { click(): void {} }, HTMLInputElement: none, HTMLSelectElement: none };
  page.window = page;
  runInNewContext(GUARD, page);
  assert.deepEqual(['copy', 'cut', 'paste', 'print', 'PRINT', 'bold'].map((name) => new Document().execCommand(name)), [false, false, false, false, false, true]);
  assert.deepEqual(done, ['bold']);
});

/** What the audit is given for a Chrome that starts and never says a word, in a place of its own: `left` is what is still there of either. */
async function mute(work: (chrome: string, dir: string, left: () => string[]) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(path.join(tmpdir(), 'pop-ui-mute-'));
  const chrome = path.join(dir, 'chrome');
  writeFileSync(chrome, `#!/bin/sh\necho $$ > "${dir}/its"\nexec sleep 90\n`, { mode: 0o755 });
  const left = (): string[] => {
    const folders = readdirSync(dir).filter((one) => one.startsWith('pop-ui-audit-'));
    try {
      process.kill(Number(readFileSync(path.join(dir, 'its'), 'utf8')), 0);
      return [...folders, 'the program'];
    } catch {
      return folders;
    }
  };
  try {
    await work(chrome, dir, left);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const noSh = process.platform === 'win32' && 'there is no sh here';

test('what never answers is no Chrome: it is waited for so long and no longer, and nothing of it is left', { skip: noSh }, () =>
  mute(async (chrome, dir, left) => {
    const TMPDIR = process.env.TMPDIR;
    process.env.TMPDIR = dir;
    try {
      const starts = startChrome(chrome, [], { first: 1500 });
      assert.ok(await until(() => left().length === 2, 1400), 'it runs');
      await assert.rejects(starts, (error: Error) => error instanceof CannotRun && error.message === `${chrome} did not answer within 1.5 seconds. Is it a Chrome?`);
      assert.deepEqual(left(), []);
    } finally {
      if (TMPDIR === undefined) delete process.env.TMPDIR;
      else process.env.TMPDIR = TMPDIR;
    }
  }));

test('told to stop while it waits for the first answer the command stops, once told or twice, and leaves nothing', { skip: noSh }, () =>
  mute(async (chrome, dir, left) => {
    const child = spawn(process.execPath, [CLI, 'audit', page('clean'), '--chrome', chrome], { stdio: 'ignore', env: { ...process.env, TMPDIR: dir } });
    const ended = new Promise((done) => child.once('exit', done));
    assert.ok(await until(() => left().length === 2, 15_000), 'it runs');
    const from = Date.now();
    child.kill('SIGINT');
    // As npm does: the terminal has told both of them, and it hands on what it was told.
    await new Promise((done) => setTimeout(done, 30));
    child.kill('SIGINT');
    assert.equal(await ended, 130);
    assert.ok(Date.now() - from < 10_000, `${Date.now() - from} ms`);
    assert.deepEqual(left(), []);
  }));

test('it stops when it is told to: while Chrome starts, and while a page loads', { skip }, () =>
  served({ '/': '<h1>Low tide</h1><img src="/never">', '/never': null }, async (address, asked) => {
    const from = Date.now();
    await assert.rejects(audit(readOptions([address, ...ALONE]), { signal: AbortSignal.abort() }));
    const child = spawn(process.execPath, [CLI, 'audit', address, ...ALONE], { stdio: 'ignore' });
    const ended = new Promise((done) => child.once('exit', done));
    assert.ok(await until(() => asked.includes('/never'), 30_000), 'the page is asked for');
    child.kill('SIGTERM');
    assert.equal(await ended, 130);
    // A page that does not load is waited for by itself for half a minute.
    assert.ok(Date.now() - from < 25_000, `${Date.now() - from} ms`);
  }));

test('no Chrome is left where the audit was killed', { skip: skip || (process.platform === 'win32' && 'there is no ps here') }, () =>
  served({ '/': '<h1>Low tide</h1><img src="/never">', '/never': null }, async (address, asked) => {
    const dir = mkdtempSync(path.join(tmpdir(), 'pop-ui-killed-'));
    const isRunning = (): boolean => spawnSync('ps', ['-axo', 'args='], { encoding: 'utf8' }).stdout.includes(`--user-data-dir=${dir}`);
    try {
      const child = spawn(process.execPath, [CLI, 'audit', address, ...ALONE], { stdio: 'ignore', env: { ...process.env, TMPDIR: dir } });
      assert.ok(await until(() => asked.includes('/never'), 30_000), 'the page is asked for');
      assert.ok(isRunning());
      child.kill('SIGKILL');
      assert.ok(await until(() => !isRunning(), 10_000), 'Chrome ends by itself');
    } finally {
      rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    }
  }));

test('the command ends once it has said what it found, whatever holds on to its pipes', { skip: skip || (process.platform === 'win32' && 'there is no sh here') }, async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'pop-ui-held-'));
  const chrome = path.join(dir, 'chrome');
  // As the system's updater does, once Chrome has woken it: it has the pipes of whoever started it, and lives on.
  writeFileSync(chrome, `#!/bin/sh\nsleep 90 &\necho $! > "${dir}/helper"\nexec "${findChrome()}" "$@"\n`, { mode: 0o755 });
  try {
    const child = spawn(process.execPath, [CLI, 'audit', page('clean'), '--views', 'desk-light', '--only', 'circle', '--chrome', chrome, ...ALONE], { stdio: ['ignore', 'pipe', 'ignore'] });
    let said = 0;
    child.stdout.on('data', () => (said ||= Date.now()));
    assert.equal(await new Promise((done) => child.once('exit', done)), 0);
    assert.ok(Date.now() - said < 5000, `${Date.now() - said} ms after its last word`);
  } finally {
    if (existsSync(path.join(dir, 'helper'))) process.kill(Number(readFileSync(path.join(dir, 'helper'), 'utf8')));
    rmSync(dir, { recursive: true, force: true });
  }
});
