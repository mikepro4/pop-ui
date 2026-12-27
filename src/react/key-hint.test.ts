// Keys as the platform writes them: a Mac's signs on a Mac, words in the usual order elsewhere, and the same keys for
// aria-keyshortcuts.
import { dom } from './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, type ReactNode } from 'react';
import { formatKeys, saidKeys, SPOKEN_KEYS } from './key-format.ts';
import { ariaKeys, keyTiles, platformOf, usePlatform, writeKeys } from './key-hint.ts';
import { IconButton } from './icon-button.ts';
import { KeyHint } from './key-tiles.ts';
import { Menu } from './menu.ts';
import { MessagesProvider } from './messages-provider.ts';
import { Tooltip } from './tooltip.ts';

afterEach(() => cleanup());

test('a Mac keeps the signs as given', () => {
  assert.deepEqual(keyTiles('⇧ ⌘ Z', 'mac'), ['⇧', '⌘', 'Z']);
  assert.equal(writeKeys('⌥ ⌫', 'mac'), '⌥ ⌫');
});

test('elsewhere: Ctrl, Alt, Shift in that order, then the key, in words', () => {
  assert.deepEqual(keyTiles('⇧ ⌘ Z', 'other'), ['Ctrl', 'Shift', 'Z']);
  assert.deepEqual(keyTiles('⌥ ⌘ C', 'other'), ['Ctrl', 'Alt', 'C']);
  assert.deepEqual(keyTiles('⌥ ⌫', 'other'), ['Alt', 'Backspace']);
  // Both would be Ctrl, and Ctrl F is another key: with no spelling of its own there is nothing to press, or to write.
  assert.deepEqual(keyTiles('⌃ ⌘ F', 'other'), []);
  assert.deepEqual(keyTiles('⌃ ⌘ F', 'other', 'Ctrl Alt F'), ['Ctrl', 'Alt', 'F']);
  assert.deepEqual(keyTiles('⌃ ⌘ F', 'mac'), ['⌃', '⌘', 'F']);
  assert.equal(writeKeys('⌘ ↵', 'other'), 'Ctrl+Enter');
  assert.deepEqual(keyTiles('K', 'other'), ['K']);
});

test('aria-keyshortcuts in its own spelling', () => {
  assert.equal(ariaKeys('⇧ ⌘ Z', 'mac'), 'Shift+Meta+Z');
  assert.equal(ariaKeys('⇧ ⌘ Z', 'other'), 'Control+Shift+Z');
  assert.equal(ariaKeys('Esc', 'mac'), 'Escape');
  assert.equal(ariaKeys('⌥ ⌫', 'other'), 'Alt+Backspace');
});

test('the platform: the page’s data-os first, then what the browser says', () => {
  const doc = (os: string | null, platform: string) =>
    ({ documentElement: { getAttribute: () => os }, defaultView: { navigator: { platform, userAgent: '' } } }) as unknown as Document;
  assert.equal(platformOf(doc('windows', 'MacIntel')), 'other');
  assert.equal(platformOf(doc('ios', 'Win32')), 'mac');
  assert.equal(platformOf(doc(null, 'MacIntel')), 'mac');
  assert.equal(platformOf(doc(null, 'Linux x86_64')), 'other');
  assert.equal(platformOf(undefined), 'mac');
});

test('formatKeys: a Mac’s as written; elsewhere Ctrl, Alt, Shift, then the key in words; a spelling of its own where it is given', () => {
  assert.deepEqual(formatKeys('⌥ ⌘ 1', 'windows'), ['Ctrl', 'Alt', '1']);
  assert.deepEqual(formatKeys('⇧ ⌘ Z', 'mac'), ['⇧', '⌘', 'Z']);
  assert.deepEqual(formatKeys('↵', 'linux'), ['Enter']);
  assert.deepEqual(formatKeys('⌥ ⌘ [', 'windows', 'Ctrl Shift ['), ['Ctrl', 'Shift', '[']);
  assert.deepEqual(formatKeys('⌥ ⌘ [', 'mac', 'Ctrl Shift ['), ['⌥', '⌘', '[']);
  assert.deepEqual(formatKeys('⌃ ⌘ C', 'windows'), ['⌃', '⌘', 'C'], 'never Ctrl Ctrl C, nor Ctrl C, which is another key');
  assert.equal(ariaKeys('⌃ ⌘ C', 'other'), undefined, 'no key of that keyboard is it: nothing is said');
  assert.equal(ariaKeys('⌃ ⌘ C', 'mac'), 'Control+Meta+C');
  assert.equal(ariaKeys('⌃ ⌘ C', 'other', 'Ctrl C'), 'Control+C');
  assert.equal(ariaKeys('⌥ ⌘ [', 'windows', 'Ctrl Shift Esc'), 'Control+Shift+Escape');
  assert.equal(ariaKeys('⌃ ⌘ C', 'mac', 'Ctrl C'), 'Control+Meta+C');
});

test('saidKeys: the names a person knows the keys by, on each platform; no sign is left to be read by its Unicode name', () => {
  assert.equal(saidKeys('⌥ ⌘ 1', 'mac'), 'Option Command 1');
  assert.equal(saidKeys('⌥ ⌘ 1', 'windows'), 'Control Alt 1');
  assert.equal(saidKeys('⌘ ←', 'linux'), 'Control Left Arrow');
  assert.equal(saidKeys('⌥ ⌫', 'mac'), 'Option Delete');
  assert.equal(saidKeys('⌥ ⌫', 'other'), 'Alt Backspace');
  assert.equal(saidKeys('x', 'windows', 'Win E'), 'Windows E');
  assert.equal(saidKeys('x', 'linux', 'Win E'), 'Super E');
  assert.equal(saidKeys('⌃ ⌘ C', 'windows'), 'Control Command C');
  assert.equal(saidKeys('⌘ K', 'mac', undefined, { ...SPOKEN_KEYS, mac: { '⌘': 'Commande' } }), 'Commande K');
});

const drawn = () => Array.from(dom.document.querySelectorAll('.pu-keyhint__keys')).map((s) => [s.getAttribute('data-for'), Array.from(s.querySelectorAll('kbd')).map((k) => k.textContent).join(' '), s.querySelector('.pu-keyhint__said')!.textContent]);

test('KeyHint: both spellings in the markup where the page says its system, the stylesheet showing one; asked of the browser where it does not', () => {
  dom.document.documentElement.setAttribute('data-os', 'windows');
  const both = [['mac', '⌥ ⌘ 1', 'Option Command 1'], ['other', 'Ctrl Alt 1', 'Control Alt 1']];
  mount(h(KeyHint, { keys: '⌥ ⌘ 1' }));
  assert.deepEqual(drawn(), both);
  for (const kbd of dom.document.querySelectorAll('.pu-keyhint kbd')) assert.equal(kbd.getAttribute('aria-hidden'), 'true');
  cleanup();
  dom.document.documentElement.setAttribute('data-os', 'mac');
  mount(h(KeyHint, { keys: 'K' }));
  assert.deepEqual(drawn(), [[null, 'K', 'K']], 'one key on both: written once');
  cleanup();
  mount(h(KeyHint, { keys: '⌥ ⌘ 1' }));
  assert.equal(drawn().length, 1, 'the page says nothing: the browser is asked, and one is drawn');
  cleanup();
  mount(h(KeyHint, { keys: '⌥ ⌘ 1', platform: 'linux', look: 'text', showOnTouch: true }));
  assert.deepEqual(drawn(), [[null, 'Ctrl Alt 1', 'Control Alt 1']]);
  const hint = dom.document.querySelector('.pu-keyhint')!;
  assert.ok(hint.getAttribute('data-look') === 'text' && hint.hasAttribute('data-on-touch'));
});

test('KeyHint: the server’s markup is the browser’s first, for a page that says its system, and nothing changes after', async () => {
  const { renderToString } = await import('react-dom/server');
  const { hydrateRoot } = await import('react-dom/client');
  for (const os of ['windows', 'mac']) {
    const html = renderToString(h(KeyHint, { keys: '⇧ ⌘ Z' }));
    dom.document.documentElement.setAttribute('data-os', os);
    const host = dom.document.createElement('div');
    host.innerHTML = html;
    dom.document.body.append(host);
    const faults: string[] = [];
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => {
      root = hydrateRoot(host, h(KeyHint, { keys: '⇧ ⌘ Z' }), { onRecoverableError: (e) => faults.push(String(e)) });
    });
    assert.deepEqual(faults, []);
    assert.equal(host.innerHTML, html, os);
    act(() => root!.unmount());
    host.remove();
  }
});

test('KeyHint: a key with both ⌃ and ⌘ and no spelling of its own warns once while developing', () => {
  const warned: string[] = [];
  const before = console.warn;
  console.warn = (m: string) => void warned.push(m);
  try {
    mount(h('p', null, h(KeyHint, { keys: '⌃ ⌘ J' }), h(KeyHint, { keys: '⌃ ⌘ J' }), h(KeyHint, { keys: '⌃ ⌘ U', otherKeys: 'Ctrl Alt U' })));
  } finally {
    console.warn = before;
  }
  assert.equal(warned.length, 1);
  assert.match(warned[0]!, /⌃ ⌘ J.*`other`/);
});

test('KeyHint: on Linux a consumer’s own Linux names, beside the others’ in the markup; none of its own where they are the same', () => {
  dom.document.documentElement.setAttribute('data-os', 'linux');
  const named = (keys: string) => h(MessagesProvider, { messages: { keys: { linux: { Ctrl: 'Strg' } } }, children: h(KeyHint, { keys }) });
  mount(named('⌘ 1'));
  assert.deepEqual(drawn(), [['mac', '⌘ 1', 'Command 1'], ['other', 'Ctrl 1', 'Control 1'], ['linux', 'Ctrl 1', 'Strg 1']]);
  assert.ok(dom.document.querySelector('.pu-keyhint')!.hasAttribute('data-linux'));
  cleanup();
  dom.document.documentElement.setAttribute('data-os', 'linux');
  mount(named('⌥ 1'));
  assert.deepEqual(drawn().map((d) => d[0]), ['mac', 'other']);
  assert.ok(!dom.document.querySelector('.pu-keyhint')!.hasAttribute('data-linux'));
});

test('KeyHint: a consumer renames one key and keeps the rest, through two providers', () => {
  mount(h(MessagesProvider, { messages: { keys: { mac: { '⌘': 'Commande' } } }, children: h(MessagesProvider, { messages: { keys: { mac: { '⌥': 'Alternative' } } }, children: h(KeyHint, { keys: '⌥ ⌘ ↵', platform: 'mac' }) }) }));
  assert.equal(drawn()[0]![2], 'Alternative Commande Return');
});

test('a menu’s line, a tooltip and a KeyHint write one key the same; usePlatform names the page’s system', () => {
  dom.document.documentElement.setAttribute('data-os', 'windows');
  const seen: string[] = [];
  const Says = (): ReactNode => {
    seen.push(usePlatform());
    return null;
  };
  mount(
    h('div', null, h(Says), h(KeyHint, { keys: '⇧ ⌘ Z', platform: 'windows' }), h(Tooltip, { label: 'Undo', keys: '⇧ ⌘ Z', open: true, children: h('button', { type: 'button' }) }), h(Menu, { label: 'M', open: true, anchor: { x: 0, y: 0 }, items: [{ id: 'u', label: 'Undo', keys: '⇧ ⌘ Z' }] })),
  );
  const tiles = (where: string) => Array.from(dom.document.querySelectorAll(`${where} .pu-key-tile`)).map((k) => k.textContent);
  assert.deepEqual(tiles('.pu-keyhint'), ['Ctrl', 'Shift', 'Z']);
  assert.deepEqual(tiles('.pu-tooltip'), tiles('.pu-keyhint'));
  assert.deepEqual(tiles('.pu-menu'), tiles('.pu-keyhint'));
  assert.equal(seen.at(-1), 'windows');
});

test('a key with no form off a Mac is written nowhere there: no tile, no room, nothing said, in a menu, a tooltip and its lines, an icon button', () => {
  const keys = '⌃ ⌘ C';
  const page = (): ReactNode =>
    h('div', null,
      h(Tooltip, { label: 'Copy', keys, more: [{ words: 'As it is', keys }, { words: 'As text', keys, otherKeys: 'Ctrl Alt C' }], open: true, children: h('button', { type: 'button' }) }),
      h(IconButton, { icon: h('svg'), label: 'Copy', keys }),
      h(Menu, { label: 'M', open: true, anchor: { x: 0, y: 0 }, items: [{ id: 'a', label: 'Copy', keys }, { id: 'b', label: 'Size', keys, hint: '12 px' }, { id: 'c', label: 'Other', keys, otherKeys: 'Ctrl Alt C' }] }),
    );
  const read = () => ({
    tips: Array.from(dom.document.querySelectorAll('.pu-tooltip__keys')).map((t) => Array.from(t.children).map((k) => k.textContent).join(' ')),
    button: dom.document.querySelector('.pu-iconbutton')!.getAttribute('aria-keyshortcuts'),
    lines: Array.from(dom.document.querySelectorAll('.pu-menu__line')).map((l) => [l.querySelector('.pu-menu__keys')?.textContent ?? null, l.querySelector('.pu-menu__hint')?.textContent ?? null, l.getAttribute('aria-keyshortcuts')]),
  });
  dom.document.documentElement.setAttribute('data-os', 'windows');
  mount(page());
  assert.deepEqual(read(), { tips: ['Ctrl Alt C'], button: null, lines: [[null, null, null], [null, '12 px', null], ['CtrlAltC', null, 'Control+Alt+C']] });
  cleanup();
  dom.document.documentElement.setAttribute('data-os', 'mac');
  mount(page());
  assert.deepEqual(read(), { tips: ['⌃ ⌘ C', '⌃ ⌘ C', '⌃ ⌘ C'], button: 'Control+Meta+C', lines: [['⌃⌘C', null, 'Control+Meta+C'], ['⌃⌘C', null, 'Control+Meta+C'], ['⌃⌘C', null, 'Control+Meta+C']] });
});
